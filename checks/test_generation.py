"""Offline adapter regressions for the two separate Gemini contracts."""
import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
import providers
from generation_contracts import ProviderError, decode, gemini_text, schema

def reply(*parts):
    return {"candidates":[{"finishReason":"STOP","content":{"parts":list(parts)}}]}

class Generation(unittest.TestCase):
    def setUp(self):
        self.p=providers.profile(dict(provider="Gemini",model="fixture-model",secret="fixture-only"))
        self.c=dict(version=1,revision=22,floorId="floor1",areaId="department1",use="Software House",
            level=0,requested=["people"],definitions={"people":{"type":"integer"}})
        self.patch={k:self.c[k] for k in ("version","revision","floorId","areaId","use")}
        self.patch.update(fields={"people":25,"access":"unexpected"},reason="example")

    def test_whole_building_contract(self):
        c=dict(version=1,revision=42,regulations=dict(constraints=[dict(id="source-row")]),
               departments=[dict(id="0-0",allowed=["people"]),dict(id="1-0",allowed=["desks"])])
        allocations=[dict(id="0-0",fields=[dict(key="people",value="25")]),dict(id="1-0",fields=[])]
        result=dict(version=1,revision=42,reason="Shared reception",ruleIds=["source-row"],allocations=allocations)
        with patch.object(providers,"build_opener") as op:
            op.return_value.open.return_value=io.BytesIO(json.dumps(reply({"text":json.dumps(result)})).encode())
            actual=providers.exchange(self.p,"briefPlan",c)
            self.assertEqual(actual["value"],result)
            payload=json.loads(op.return_value.open.call_args.args[0].data)
            self.assertIn("allocations",payload["generationConfig"]["responseJsonSchema"]["properties"])
            self.assertIn("regulations.constraints",payload["systemInstruction"]["parts"][0]["text"])
        for change in (dict(revision=12),dict(ruleIds=["invented"]),dict(allocations=allocations[:1]),
                       dict(allocations=allocations[::-1]*2),dict(allocations=[allocations[0],allocations[0]]),
                       dict(allocations=[dict(id="0-0",fields=[dict(key="secret",value="x")]),allocations[1]])):
            with self.assertRaises(ProviderError):
                providers.validate("briefPlan",{**result,**change},c)

    def test_native_contract_and_multipart(self):
        s=json.dumps(self.patch)
        with patch.object(providers,"build_opener") as op:
            op.return_value.open.return_value=io.BytesIO(json.dumps(reply(
                {"thought":True,"text":"never include"},{"text":s[:10]},{"text":s[10:]})).encode())
            result=providers.exchange(self.p,"fields",self.c)
            req=op.return_value.open.call_args.args[0]
            self.assertTrue(req.full_url.endswith(":generateContent"))
            config=json.loads(req.data)["generationConfig"]
            self.assertNotIn("access",config["responseJsonSchema"]["properties"]["fields"]["properties"])
            self.assertEqual(result["value"]["fields"],{"people":25})
            self.assertEqual(result["diagnostic"]["root"],"object")
            for word in ("fixture-only","never include","unexpected"):
                self.assertNotIn(word,json.dumps(result["diagnostic"]))

    def test_no_cross_candidate_join_or_partial_finish(self):
        for v,code in [({"promptFeedback":{"blockReason":"SAFETY"}},"BLOCKED"),({},"NO_CANDIDATE"),
              ({"candidates":[{},{}]},"CANDIDATES"),(reply({"functionCall":{}}),"NON_TEXT"),
              ({"candidates":[{"finishReason":"MAX_TOKENS","content":{"parts":[{"text":"{}"}]}}]},"TRUNCATED"),
              ({"candidates":[{"finishReason":"SAFETY"}]},"BLOCKED"),({"candidates":[{}]},"INCOMPLETE")]:
            with self.subTest(code=code),self.assertRaises(ProviderError) as e:
                gemini_text(v,{})
            self.assertEqual(e.exception.code,code)

    def test_wrong_roots_malformed_and_empty(self):
        for text,code in (("null","ROOT"),("[]","ROOT"),("true","ROOT"),('"{}"',"ROOT"),
                          ("","NO_TEXT"),('{"x":NaN}',"MALFORMED"),('prose {}',"MALFORMED"),('{',"MALFORMED")):
            with self.assertRaises(ProviderError) as e:decode(text,{})
            self.assertEqual(e.exception.code,code)
        self.assertIs(decode(self.patch,{}),self.patch)

    def test_http_precedes_json(self):
        for status in [400,401,403,404,429,503]:
            with patch.object(providers,"build_opener") as op:
                op.return_value.open.side_effect=HTTPError("",status,"",{},io.BytesIO(b'{"message":"unsupported schema"}'))
                with self.assertRaises(ProviderError) as e:providers.exchange(self.p,"fields",self.c)
                self.assertEqual(e.exception.diagnostic["stage"],"http")
                self.assertEqual(e.exception.diagnostic["http"],status)
                self.assertEqual(op.return_value.open.call_count,1)

    def test_flash_budget_and_returned_version(self):
        p={**self.p,"model":"gemini-3.5-flash"}
        _,_,payload=providers.protocol(p,"fields",self.c)
        config=payload["generationConfig"]
        self.assertEqual(config["thinkingConfig"],{"thinkingLevel":"MINIMAL"})
        self.assertGreaterEqual(config["maxOutputTokens"],4096)
        with patch.object(providers,"build_opener") as op:
            data={**reply({"text":json.dumps(self.patch)}),"modelVersion":"gemini-3.6-flash"}
            op.return_value.open.return_value=io.BytesIO(json.dumps(data).encode())
            meta=providers.exchange(p,"fields",self.c)["diagnostic"]
        self.assertEqual(meta["model"],"gemini-3.6-flash")
        self.assertEqual(meta["requestedModel"],"gemini-3.5-flash")

    def test_scope_and_ground_schema(self):
        for k in ["floorId","areaId","revision","use"]:
            with self.assertRaises(ProviderError):providers.validate("fields",{**self.patch,k:None},self.c)
        with self.assertRaises(ProviderError):schema("fields",{**self.c,"requested":["access"]})

    def test_compact_geometry_integrity(self):
        c=dict(version=2,options=["one","two"],revision=2,rooms=[dict(id="0-0",level=0)],compactReply=True)
        v=dict(version=2,units="m",revision=2,options=[
            dict(optionId=k,reason="fixture",zones=[dict(id="0-0",x=i,z=1,arrangement="original")])
            for i,k in enumerate(c["options"])])
        self.assertNotIn("routes",schema("design",c)["properties"]["options"]["items"]["properties"])
        providers.validate("design",v,c)
        for field,bad in [("x",True),("z",float("inf")),("id","unknown")]:
            zone=v["options"][0]["zones"][0]
            with patch.dict(zone,{field:bad}),self.assertRaises(ProviderError):providers.validate("design",v,c)
        v["options"][1]["zones"]=[]
        with self.assertRaises(ProviderError):providers.validate("design",v,c)

