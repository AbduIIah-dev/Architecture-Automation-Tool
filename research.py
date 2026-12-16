"""Retrieve public design references by activity category. User text stays off the search URL."""
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from html.parser import HTMLParser
import json
import re
import subprocess
from time import time
from urllib.parse import urlencode, urlsplit, urljoin

# Match a generic use locally. Only public catalogue URLs and fixed vocabulary leave the machine.
GUIDES = [
    (r"ceramic.*(?:conservation|restoration)|conservation.*ceramic", "ceramic conservation",
     "https://www.canada.ca/en/conservation-institute/services/preventive-conservation/guidelines-collections/ceramics-glass-preventive-conservation.html",
     "Handling ceramics and glass", "padded boxes", "padded-handling",
     "Place a padded handling bench and transport-box storage together inside the laboratory."),
    (r"hospital|opd|consult|clinic|treatment|ward", "clinical consultation",
     "https://healthfacilityguidelines.com.au/component/consult-room-1",
     "Consult Room · CONS", "private consultation", "private-consult",
     "Enclose the consultation and examination area and keep visitor waiting outside."),
    (r"workplace|office|software house", "office",
     "https://www.gsa.gov/governmentwide-initiatives/federal-highperformance-buildings/highperformance-building-clearinghouse/workplace-strategies/project-guidance/space-reconfiguration-renovation-and-construction",
     "Work zones", "mix of work zones", "work-zones",
     "Group focused workstations apart from collaborative and visitor seating.")
]
DOMAINS = {"healthfacilityguidelines.com.au","www.canada.ca", "www.england.nhs.uk", "www.gsa.gov", "www.gov.uk"}
# Each application below is an inferred response. Evidence and the proposed response are stored separately.
RESPONSES = {
    "padded-handling": ("Receive object → inspect on padded bench → pack", "Padded bench and transport boxes", "Box storage beside the handling surface", "Restrict handling to staff"),
    "private-consult": ("Check in → wait → consult → examine", "Consultation desk and examination couch", "Private consult room off public waiting", "Visual and conversational privacy"),
    "work-zones": ("Arrive → meet → collaborate or focus", "Grouped desks and lounge seating", "Lounge at the daylit facade", "Shield quiet work from visitor movement"),
    "secure-storage": ("Receive → secure → issue to staff", "Lockable cabinet", "Storage at the staff work area", "Controlled staff access"),
    "handwashing": ("Approach → wash → work", "Dedicated washbasin", "Wash point beside the activity area", "Confirm hygiene separation locally"),
    "inspection": ("Receive → inspect → record", "Inspection bench", "Clear space for handling beside the bench", "Keep visitor circulation outside the work area")
}
cache = {}
lock = Lock()

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.words = []
        self.links = []
    def handle_starttag(self,tag,attrs):
        if tag=="a":
            self.links.append(dict(attrs).get("href",""))
    def handle_data(self, data):
        self.words.append(data.strip())

def read(url):
    if urlsplit(url).scheme != "https" or urlsplit(url).hostname not in DOMAINS:
        raise ValueError("untrusted source")
    # Some public hosts require compressed transport. Use a bounded HTTPS GET.
    result=subprocess.run(["curl","--silent","--show-error","--fail","--compressed","--max-time","20",
                           "--max-filesize","2500000","--proto","=https",url],capture_output=True,timeout=22)
    if result.returncode:
        raise OSError("reference unavailable")
    return result.stdout.decode("utf8","replace")

def category(use):
    for pattern, topic, *_ in GUIDES:
        if re.search(pattern, use, re.I):
            return topic
    for word in ("laboratory", "archive", "library", "museum", "workshop", "theatre", "bakery", "gallery", "studio", "atelier", "warehouse", "laundry", "salon", "restaurant"):
        if re.search(r"\b"+word+r"\b", use, re.I):
            return word
    return None

ACTIVITY_TERMS=[
    (r"\b(?:store|storage|archive|pack|packing)\b","storage"),
    (r"\b(?:inspect|inspection|examine)\b","inspection"),
    (r"\b(?:wash|washing|cleaning|handwash)\b","washing"),
    (r"\b(?:deliveries|receiving|dispatch)\b","deliveries"),
    (r"\b(?:conservation|conserve|restoration|restore)\b","conservation"),
    (r"\b(?:display|exhibition|exhibit)\b","exhibition"),
]

def research_terms(description):
    return tuple(word for pattern,word in ACTIVITY_TERMS if re.search(pattern,description,re.I))

def retrieve(topic, region, activities):
    question="Which activity or piece of equipment most changes the floor layout?"
    failure={"status":"Reliable guidance unavailable","question":question}
    try:
        guides=[g[2:] for g in GUIDES if g[1]==topic]
        discovery=None
        if topic=="ceramic conservation":
            index="https://www.canada.ca/en/conservation-institute/services/care-objects/ceramics-glass.html"
            page=Page()
            try:
                page.feed(read(index))
                urls={urljoin(index,link) for link in page.links}
                selected=[g for g in guides if g[0] in urls]
                if selected:
                    discovery=index;guides=selected
            except (OSError,subprocess.TimeoutExpired):
                pass
        if not guides:
            if not topic:
                return failure
            query=urlencode({"q":" ".join((topic,*activities,"premises facilities")), "count":4, "filter_format":"guidance"})
            discovery="https://www.gov.uk/api/search.json?"+query
            hits=json.loads(read(discovery))
            for hit in hits.get("results",[]):
                link=hit.get("link","")
                if link.startswith("/") and not link.startswith("//"):
                    guides.append(("https://www.gov.uk"+link,hit.get("title","Guidance"),"secure storage","secure-storage","Provide lockable storage at the staff work area."))
        for url,section,needle,action,impact in guides:
            parser=Page()
            try:
                parser.feed(read(url))
            except (OSError,subprocess.TimeoutExpired):
                continue
            body=" ".join(" ".join(parser.words).split())
            if action=="secure-storage":
                if topic not in body.lower():
                    continue
                rules=[(needle,action,impact),("hand washing facilities","handwashing","Provide a dedicated wash point beside the activity area."),
                       ("inspection bench","inspection","Place a staff inspection bench beside the handling area.")]
                match=next((rule for rule in rules if rule[0] in body.lower()),None)
                if not match:
                    continue
                needle,action,impact=match
            at=body.lower().find(needle)
            if at>=0:
                return dict(status="Source retrieved",url=url,section=section,evidence=body[max(0,at-40):at+105],action=action,impact=impact,
                            designAssumptions=dict(zip(("journey","equipment","adjacency","privacy"), RESPONSES[action])),
                            discovery=discovery,region=region,authority="Imported design reference. Local rules require review.",retrieved=int(time()))
    except (OSError,ValueError,TimeoutError,subprocess.TimeoutExpired):
        pass
    return failure

def research(uses,region,description=""):
    activities=research_terms(description)
    def one(use):
        topic=category(use)
        key=(topic,region,activities)
        with lock:
            expires,data=cache.get(key,(0,None))
        if time()>=expires:
            data=retrieve(topic,region,activities)
            with lock:
                if len(cache)>=256:
                    cache.pop(next(iter(cache)))
                cache[key]=(time()+(604800 if data.get("url") else 60),data)
        return dict(data,use=use,activityTerms=list(activities))
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(one,uses))
