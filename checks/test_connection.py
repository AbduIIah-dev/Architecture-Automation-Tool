"""Offline discovery and credential binding tests. No real accounts."""
import io
import json
import os
import unittest
from urllib.error import HTTPError
from unittest.mock import patch
import providers as api


class Discovery(unittest.TestCase):
    @patch.object(api,"exchange")
    def test_transient_failure_can_repeat_only_the_interrupted_check(self,exchange):
        settings=dict(provider="Gemini",secret="synthetic-only",model="sample")
        exchange.return_value={"value":{"fields":{"people":7}}}
        first=api.handle(dict(settings,task="test-access"))["ticket"]
        deadline=api.TESTS[first][0]
        outage=api.ProviderError("Temporarily unavailable","HTTP_503","http")
        outage.diagnostic={"http":503}
        exchange.side_effect=outage
        with self.assertRaises(api.ProviderError):
            api.handle(dict(settings,task="test-fields",ticket=first))
        self.assertTrue(outage.diagnostic["retryableStep"])
        self.assertEqual(api.TESTS[first][0],deadline)
        exchange.side_effect=None
        second=api.handle(dict(settings,task="test-fields",ticket=first))["ticket"]
        self.assertNotIn(first,api.TESTS)
        with self.assertRaises(api.ProviderError):
            api.handle(dict(settings,task="test-fields",ticket=first))
        with self.assertRaises(api.ProviderError):
            api.handle(dict(settings,task="save",ticket=second))
        self.assertEqual([c.args[1] for c in exchange.call_args_list],["complete","fields","fields"])

    @patch.object(api,"build_opener")
    def test_gemini_speech_can_advertise_generate_content(self,opener):
        p=api.profile(dict(provider="Gemini",secret="fixture-only"))
        def row(name,title,**kw):
            return dict(name="models/"+name,displayName=title,supportedGenerationMethods=["generateContent"],**kw)
        # Gemini may omit modality arrays. Keep a genuine mixed-output model.
        rows=[row("speech","Studio Preview TTS"),
              row("sound","Studio",description="Text-to-speech"),
              row("art","Studio Image Preview"),
              row("unsupported","Studio",supportedOutputModalities=["AUDIO"]),
              row("mixed","Studio Audio",outputModalities=["AUDIO","TEXT"]),
              row("basic","Studio Text",inputModalities=["TEXT","IMAGE"]),
              row("plain","Studio Lite",outputModalities=["TEXT"]),
              row("duplicate","Studio",supportedInputModalities=["VIDEO"])]
        rows[6]["supportedGenerationMethods"].append("createCachedContent")
        opener.return_value.open.return_value=io.BytesIO(json.dumps(dict(models=rows)).encode())
        self.assertEqual(api.exchange(p,"discover",{})["models"],["plain","mixed","basic"])

    @patch.object(api,"build_opener")
    def test_rate_limit_shares_only_the_retry_duration(self,opener):
        p=api.profile(dict(provider="Gemini",secret="fixture-only",model="fixture"))
        for headers,delay,expected in [({"Retry-After":"12"},"1s",12),({},"4.2s",5),({},"invalid",None)]:
            body={"error":{"message":"fixture-only","details":[{"retryDelay":delay}]}}
            opener.return_value.open.side_effect=HTTPError("",429,"",headers,io.BytesIO(json.dumps(body).encode()))
            with self.assertRaises(api.ProviderError) as caught:
                api.exchange(p,"check",{})
            error=caught.exception
            self.assertEqual(error.code,"HTTP_429")
            self.assertEqual(error.diagnostic.get("retryAfterSeconds"),expected)
            self.assertNotIn("fixture-only",str(error)+str(error.diagnostic))

    def test_capability_filter_and_paging(self):
        for vendor in api.REGISTRY:
            with self.subTest(provider=vendor), patch.dict(os.environ,{"CEDAR_TRUSTED_ENDPOINTS":"https://compatible.invalid/v1"}), patch.object(api,"build_opener") as opener:
                p=api.profile(dict(provider=vendor,secret="fixture-secret",base="https://compatible.invalid/v1" if vendor=="Compatible" else ""))
                def page(name,more):
                    rows=[dict(id=name,supportedGenerationMethods=["generateContent"]),dict(id="text-embedding-invalid",capabilities=["embedding"]),dict(id="image-only",outputModalities=["image"]),dict(id="audio-only",outputModalities=["audio"]),dict(id=name,supportedGenerationMethods=["generateContent"])]
                    if vendor=="Gemini":
                        return dict(models=rows+[dict(name="models/no-generation",supportedGenerationMethods=["embedContent"])],nextPageToken="one two" if more else None)
                    return dict(data=rows,has_more=more,last_id="more")
                opener.return_value.open.side_effect=[io.BytesIO(json.dumps(page("gpt-example-"+str(i),i==0)).encode()) for i in range(2)]
                self.assertEqual(api.exchange(p,"discover",{})["models"],["gpt-example-0","gpt-example-1"])
                requests=[call.args[0] for call in opener.return_value.open.call_args_list]
                self.assertEqual(len(requests),2)
                for req in requests:
                    self.assertTrue(req.full_url.startswith(p["base"]+"/"))
                    self.assertNotIn("fixture-secret",req.full_url)
                if vendor=="Claude":
                    self.assertIn("after_id=",requests[-1].full_url)
                if vendor=="Gemini":
                    self.assertIn("pageToken=one+two",requests[-1].full_url)

    @patch.object(api,"exchange",return_value={"status":"synthetic"})
    def test_proof_is_short_lived_single_use_and_cannot_be_rebound(self,_exchange):
        data=dict(provider="Claude",secret="fixture-only",model="claude-test")
        def test():
            _exchange.return_value={"value":{"fields":{"people":7}}}
            access=api.handle(dict(data,task="test-access"))["ticket"]
            fields=api.handle(dict(data,task="test-fields",ticket=access))["ticket"]
            context=dict(version=2,rooms=[dict(level=0),dict(level=1)])
            return api.handle(dict(data,task="test-design",ticket=fields,context=context))["ticket"]
        for change in [dict(secret="different"),dict(provider="OpenAI"),dict(model="different")]:
            with self.assertRaises(api.ProviderError):
                api.handle(dict({**data,**change},task="save",ticket=test()))
        with self.assertRaises(api.ProviderError):
            api.handle(dict(data,task="save"))
        ticket=test()
        ref=api.handle(dict(data,task="save",ticket=ticket))["ref"]
        self.assertNotIn("secret",api.handle(dict(ref=ref,task="status")))
        with self.assertRaises(api.ProviderError):
            api.handle(dict(data,task="save",ticket=ticket))
        with self.assertRaises(api.ProviderError):
            api.handle(dict(ref=ref,task="discover",provider="Gemini"))
        api.handle(dict(ref=ref,task="remove"))
        with self.assertRaises(api.ProviderError):
            api.handle(dict(ref=ref,task="status"))

    def test_synthetic_design_rejects_status_only_or_outside_geometry(self):
        for value in [dict(ok=True),dict(units="m",room=dict(id="cafe",x=4,z=1,w=3,d=2),door="South")]:
            with self.assertRaises(api.ProviderError):
                api.validate("test-design",value,{})
        api.validate("test-design",dict(units="m",room=dict(id="cafe",x=2,z=1,w=3,d=2),door="South"),{})

