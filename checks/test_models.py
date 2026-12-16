"""Synthetic protocol and destination tests. No external requests or real keys."""
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import providers as service


class Models(unittest.TestCase):
    def setup_profile(self, vendor):
        return service.profile({"provider":vendor, "model":"example-1", "secret":"fixture-only",
                                "base":"https://example.invalid/v1" if vendor=="Compatible" else ""})

    def test_adapters(self):
        body = json.dumps({"ok":True})
        for name, path, reply in [
            ("Claude", "/messages", {"content":[{"text":body}]}),
            ("OpenAI", "/chat/completions", {"choices":[{"message":{"content":body}}]}),
            ("Compatible", "/chat/completions", {"choices":[{"message":{"content":body}}]}),
            ("Gemini", ":generateContent", {"candidates":[{"finishReason":"STOP","content":{"parts":[{"text":body}]}}]}),
            ("Ollama", "/api/chat", {"message":{"content":body}})]:
            with self.subTest(name=name),patch.dict(os.environ,{"CEDAR_TRUSTED_ENDPOINTS":"https://example.invalid/v1"}),patch.object(service,"build_opener") as opener:
                p=self.setup_profile(name)
                opener.return_value.open.return_value=io.BytesIO(json.dumps(reply).encode())
                result=service.exchange(p,"check",{})
                self.assertEqual(result["value"],{"ok":True})
                request=opener.return_value.open.call_args.args[0]
                self.assertTrue(request.full_url.endswith(path))
                self.assertNotIn("fixture-only",request.full_url+request.data.decode())
                self.assertNotIn("fixture-only",str(result))

    def test_http_and_network_errors(self):
        for reason, expected in [(HTTPError("",401,"",{},None),"Authentication"),(HTTPError("",404,"",{},None),"Unsupported"),
                                 (HTTPError("",429,"",{},None),"Rate limited"),(TimeoutError(),"Timeout"),(URLError("unavailable"),"Offline")]:
            with self.subTest(reason=expected),patch.object(service,"build_opener") as op:
                op.return_value.open.side_effect=reason
                with self.assertRaisesRegex(service.ProviderError,expected):
                    service.exchange(self.setup_profile("OpenAI"),"check",{})

    def test_invalid_reply(self):
        with patch.object(service,"build_opener") as op:
            op.return_value.open.return_value=io.BytesIO(b'not json')
            with self.assertRaisesRegex(service.ProviderError,"Invalid structured reply"):
                service.exchange(self.setup_profile("Gemini"),"check",{})

    def test_missing_key_and_rejected_host(self):
        with patch.dict(os.environ,{},clear=True):
            for profile in [{"provider":"OpenAI"},{"provider":"Compatible","base":"http://test.invalid"},
                            {"provider":"Ollama","base":"https://test.invalid"}]:
                with self.assertRaises(service.ProviderError):
                    service.profile(profile)
        with self.assertRaises(service.ProviderError):
            service.NoRedirect().redirect_request(None)

    def test_profile_store_is_private_and_revocable(self):
        with tempfile.TemporaryDirectory() as d,patch.object(service,"STORE",Path(d)/"profiles"):
            for keep in (True,False):
                p=self.setup_profile("Claude")
                ref=service.save_profile(p,keep)
                self.assertEqual(service.read_profile(ref),p)
                if keep:self.assertEqual((service.STORE/ref).stat().st_mode&0o777,0o600)
                service.handle({"task":"remove","ref":ref})
                with self.assertRaises(service.ProviderError):
                    service.read_profile(ref)

    def test_session_expiry_and_binding(self):
        with patch.dict(os.environ,{"OPENAI_API_KEY":"fixture-only","CEDAR_TRUSTED_ENDPOINTS":"https://example.invalid/v1"},clear=True):
            with self.assertRaisesRegex(service.ProviderError,"Missing credential"):
                service.profile({"provider":"Compatible","base":"https://example.invalid/v1"})
            ref=service.save_profile(self.setup_profile("OpenAI"),False)
            with patch.object(service,"IDLE_SECONDS",0), self.assertRaisesRegex(service.ProviderError,"expired"):
                service.read_profile(ref)
            self.assertNotIn(ref,service.SESSIONS)

    def test_secret_echo_rejected(self):
        with patch.object(service,"build_opener") as op:
            op.return_value.open.return_value=io.BytesIO(b'{"model":"fixture-only"}')
            with self.assertRaisesRegex(service.ProviderError,"Rejected provider response"):
                service.exchange(self.setup_profile("OpenAI"),"check",{})

    def test_typed_design_all_adapters(self):
        intent={k:"fixture" for k in "adjacency circulation openings furniture facade services support tradeoffs assumptions questions".split()}
        proposal=dict(intent,version=1,revision=2,units="m",optionId="entry",ruleIds=[],zones=[dict(id="0-0",polygon=[[0,0],[2,0],[2,2],[0,2]])])
        context=dict(revision=2,options=["entry"],ruleIds=[],rooms=[dict(id="0-0")])
        service.validate("design",proposal,context)
        for invalid in [dict(proposal,revision=1),dict(proposal,approved=True),dict(proposal,zones=[dict(id="0-0",polygon=[[0,0],[1,float('nan')],[0,2]])])]:
            with self.assertRaises(service.ProviderError):service.validate("design",invalid,context)
        with patch.dict(os.environ,{"CEDAR_TRUSTED_ENDPOINTS":"https://example.invalid/v1"}):
            for name in service.REGISTRY:
                profile=self.setup_profile(name)
                _,headers,payload=service.protocol(profile,"design",context)
                self.assertNotIn("fixture-only",str(payload))
                self.assertIn("0-0",str(payload))
                profile["budget"]=10
                with self.assertRaisesRegex(service.ProviderError,"too long"):
                    service.protocol(profile,"design",context)

    def test_model_output_limits(self):
        with self.assertRaisesRegex(service.ProviderError,"Unknown rule"):
            service.validate("design",{"version":1,"revision":3,"optionId":"a","units":"m","ruleIds":["unverified"]},{"revision":3,"options":["a"],"ruleIds":[]})
        with self.assertRaisesRegex(service.ProviderError,"Unknown field"):
            service.validate("fields",{"fields":{"private":"bad"},"reason":"x"},{"requested":["bedrooms"]})


if __name__=="__main__":
    unittest.main()
