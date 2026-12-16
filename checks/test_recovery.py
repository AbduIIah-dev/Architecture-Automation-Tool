"""Stage-specific regression, no private provider and no project notes."""
from unittest import TestCase
from unittest.mock import patch
import io
import json
from providers import exchange, ProviderError, text_candidate

class Recovery(TestCase):
    def setUp(self):
        self.profile=dict(provider="Gemini",base="https://example.invalid",model="fixture",secret="fixture-only",budget=64000)
        rooms=[dict(id=f"{i}-{n}",level=i,width=3,depth=3,role="work") for i in range(2) for n in range(14)]
        options=["one","two"]
        seeds=[dict(optionId=k,zones=[dict(id=r["id"],x=n*4+1,z=j+1) for n,r in enumerate(rooms)]) for j,k in enumerate(options)]
        self.context=dict(version=2,revision=8,rooms=rooms,options=options,fitSeeds=seeds,compactReply=True)
        self.value=dict(version=2,units="m",revision=8,options=[dict(optionId=s["optionId"],reason="Synthetic",
                        zones=[dict(z,arrangement="original") for z in s["zones"]]) for s in seeds])
    def run_exchange(self):
        reply=dict(candidates=[dict(finishReason="STOP",content=dict(parts=[dict(text=json.dumps(self.value))]))])
        with patch("providers.build_opener") as op:
            op.return_value.open.return_value=io.BytesIO(json.dumps(reply).encode())
            return exchange(self.profile,"design",self.context)
    def test_recover_only_known_room_slots(self):
        zones=self.value["options"][0]["zones"]
        del zones[12:14]
        result=self.run_exchange()
        d=result["diagnostic"]
        self.assertEqual(len(d["received"]["one"]),26)
        self.assertEqual([z["id"] for z in d["recovered"]],["0-12","0-13"])
        self.assertEqual(len(result["value"]["options"][0]["zones"]),28)
        self.context.pop("fitSeeds")
        with self.assertRaisesRegex(ProviderError,"Missing geometry for 0-12,0-13"):
            self.run_exchange()
    def test_no_repair_of_typo_duplicate_or_cross_floor(self):
        zone=self.value["options"][0]["zones"][12]
        for bad in ["O-12","1-12",12,"0-13"]:
            zone["id"]=bad
            with self.assertRaises(ProviderError):self.run_exchange()
    def test_additional_modalities_and_unfamiliar_name(self):
        for modes,expected in [(["TEXT","IMAGE"],True),(["VOICE"],False)]:
            self.assertEqual(text_candidate("Gemini","studio-image-19",dict(supportedGenerationMethods=["generateContent"],outputModalities=modes)),expected)

