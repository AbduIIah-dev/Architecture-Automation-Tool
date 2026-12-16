"""Native generateContent response contracts. No request or reply bodies are logged."""
import json
import re

class ProviderError(Exception):
    def __init__(self,message,code="SCHEMA",stage="validation",field="$"):
        super().__init__(message)
        self.code,self.stage,self.field=code,stage,field
        self.diagnostic=None

def obj(fields,required=None):
    return dict(type="object",properties=fields,required=list(fields) if required is None else required,additionalProperties=False)

def choice(*values):
    return dict(type="string",enum=list(values))

def seq(item):
    # Exact counts and dependencies are checked after decoding. Repeating a large
    # constrained array here exceeds Gemini's structured decoding complexity limit.
    return dict(type="array",items=item)

def schema(task,c):
    num={"type":"number"}
    string={"type":"string"}
    integer={"type":"integer"}
    if task=="briefPlan":
        pair=obj(dict(key=string,value=string))
        allocations=seq(obj(dict(id=string,fields=seq(pair))))
        return obj(dict(version=integer,revision=integer,reason=string,ruleIds=seq(string),allocations=allocations))
    if task=="complete":
        return obj(dict(suffix=string,reason=string))
    if task=="explain":
        return obj(dict(explanation=string))
    if task=="edit":
        return obj(dict(action=choice("meeting","unsupported"),minSeats=integer))
    if task=="fields" and c.get("version")==1:
        recommend=c.get("mode")=="recommend"
        if recommend and len(c["requested"])!=1:
            raise ProviderError("Request one recommendation",field="$.requested")
        fields={}
        for key in c["requested"]:
            if not re.fullmatch("[a-zA-Z]{1,40}",key) or (key in ("access","tenure") and not c["level"]):
                raise ProviderError("Field out of scope",field="$.requested")
            spec=c["definitions"][key]
            fields[key]=choice(*spec["enum"]) if spec.get("enum") else (
                dict(type="integer",minimum=0,maximum=500) if spec["type"]=="integer" else string)
            if recommend and spec["type"]=="integer":
                low,high=spec.get("minimum",0),spec.get("maximum",500)
                if type(low)!=int or type(high)!=int or not 0<=low<=high<=500:
                    raise ProviderError("Invalid recommendation range",field="$.definitions")
                fields[key].update(minimum=low,maximum=high)
        return obj(dict(version=integer,revision=integer,floorId=string,areaId=string,use=string,
                        reason=string,fields=obj(fields,None if recommend else [])))
    if task!="design" or c.get("version")!=2:
        return None
    point=seq(num)
    zone=dict(id=string,x=num,z=num,arrangement=choice("original","mirror-x","mirror-z"))
    if not c.get("compactReply"):
        zone.update(door=seq(string),window=choice("North","South","East","West","None"),
                    near=seq(string),wet={"type":"boolean"})
    option=dict(optionId=choice(*c["options"]),reason=string,zones=seq(obj(zone)))
    if not c.get("compactReply"):
        route=dict(level=integer,area=num,walk=seq(point),services=seq(point),
                   stairs=seq(point),lifts=seq(point),supports=seq(point))
        option["routes"]=seq(obj(route))
    return obj(dict(version=integer,revision=integer,units=choice("m"),options=seq(obj(option))))

def fields_reply(v,c):
    if set(v)!={"version","revision","floorId","areaId","use","fields","reason"}:
        raise ProviderError("Brief identity or fields missing",field="$.fields")
    for k in ("version","revision","floorId","areaId","use"):
        if type(v[k]) is not type(c[k]) or v[k]!=c[k]:
            raise ProviderError("Brief scope changed","STALE",field="$."+k)
    if not isinstance(v["reason"],str) or len(v["reason"])>1200 or not isinstance(v["fields"],dict):
        raise ProviderError("Invalid brief patch",field="$.fields")
    if c.get("mode")=="recommend":
        specs=schema("fields",c)["properties"]["fields"]["properties"]
        if set(v["fields"])!=set(specs) or not v["reason"].strip():
            raise ProviderError("Missing or unexpected recommendation",field="$.fields")
        for key,spec in specs.items():
            x=v["fields"][key]
            if spec["type"]=="integer":
                if isinstance(x,str) and re.fullmatch("[0-9]{1,3}",x):
                    x=v["fields"][key]=int(x)
                valid=type(x)==int and spec["minimum"]<=x<=spec["maximum"]
            else:
                valid=isinstance(x,str) and x in spec.get("enum",[])
            if not valid:
                raise ProviderError("Invalid recommendation",field="$.fields."+key)
    # Optional values are reviewed independently by the same UI field definitions.
    v["fields"]={k:x for k,x in v["fields"].items() if k in c["requested"] and
                 not (k in ("access","tenure") and not c["level"])}

def gemini_text(body,diag):
    if not isinstance(body,dict) or "error" in body:
        raise ProviderError("Invalid Gemini response envelope","ENVELOPE","envelope")
    if (body.get("promptFeedback") or {}).get("blockReason"):
        raise ProviderError("Prompt blocked by provider","BLOCKED","prompt")
    items=body.get("candidates")
    diag["candidates"]=len(items) if isinstance(items,list) else 0
    if not diag["candidates"]:
        raise ProviderError("No Gemini candidate","NO_CANDIDATE","candidate")
    if len(items)!=1 or not isinstance(items[0],dict):
        raise ProviderError("Unexpected candidate count","CANDIDATES","candidate")
    c=items[0]
    finish=c.get("finishReason")
    diag["finish"]=finish if finish in ("STOP","MAX_TOKENS","SAFETY","RECITATION","BLOCKLIST","PROHIBITED_CONTENT","SPII","OTHER") else "UNKNOWN"
    if finish=="MAX_TOKENS":
        raise ProviderError("Output was truncated","TRUNCATED","finish")
    if finish in ("SAFETY","RECITATION","BLOCKLIST","PROHIBITED_CONTENT","SPII","IMAGE_SAFETY"):
        raise ProviderError("Output blocked by provider","BLOCKED","finish")
    if finish!="STOP":
        raise ProviderError("Incomplete Gemini response","INCOMPLETE","finish")
    parts=(c.get("content") or {}).get("parts")
    if not isinstance(parts,list):
        raise ProviderError("No visible text returned","NO_TEXT","parts")
    visible=[]
    for part in parts:
        if not isinstance(part,dict):raise ProviderError("Invalid content part","PART","parts")
        if part.get("thought") is True:continue
        if any(k in part for k in ("functionCall","functionResponse","inlineData","fileData","executableCode","codeExecutionResult")):
            raise ProviderError("Expected text, received a tool or media part","NON_TEXT","parts")
        if len(parts)==1 and isinstance(part.get("text"),dict):return part["text"]
        if not isinstance(part.get("text"),str):raise ProviderError("No visible text returned","NO_TEXT","parts")
        visible.append(part["text"])
    return "".join(visible)

def decode(text,diag):
    if isinstance(text,str):
        if not text.strip():raise ProviderError("No visible text returned","NO_TEXT","parts")
        try:
            value=json.loads(text,parse_constant=lambda x: (_ for _ in ()).throw(ValueError()))
        except ValueError:
            raise ProviderError("Malformed JSON in design or brief","MALFORMED","decode") from None
    else:value=text
    diag["root"]={dict:"object",list:"array",type(None):"null",str:"string",bool:"boolean"}.get(type(value),"number")
    if not isinstance(value,dict):
        raise ProviderError("Expected one JSON object, received "+diag["root"],"ROOT","decode")
    return value

