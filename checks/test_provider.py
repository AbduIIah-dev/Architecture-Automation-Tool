"""Local contract tests; no hosted credentials or network calls."""
from io import BytesIO
from unittest import TestCase,main
from unittest.mock import patch
import json
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from interpreter import form_request

class ProviderContract(TestCase):
    def run_fixture(self,body,output):
        def respond(request,timeout):
            payload=json.loads(request.data)
            self.assertTrue(payload["response_format"]["json_schema"]["strict"])
            self.assertEqual(payload["model"],"fixture-model")
            self.assertNotIn("siteCoordinates",payload["messages"][1]["content"])
            return BytesIO(json.dumps({"choices":[{"message":{"content":json.dumps(output)}}]}).encode())
        with patch.dict("os.environ",{"OPENAI_API_KEY":"fixture-only"}),patch("interpreter.urlopen",respond):
            return form_request("OpenAI-compatible","fixture-model","http://fixture.invalid",body)
    def test_harmless_check(self):
        self.assertEqual(self.run_fixture({"task":"check","siteCoordinates":"private"},{"connection":"ok"})["status"],"Live request succeeded")
    def test_hosted_extraction_and_suggestion_contract(self):
        facts=[{"level":"1","field":"waitingSeats","value":"12"}]
        self.assertEqual(self.run_fixture({"task":"extract","text":"Level 1: 12 waiting seats"},{"floors":facts})["floors"],facts)
        result=self.run_fixture({"task":"suggest","field":"consultations","current":"2"},{"value":"2","reason":"Two simultaneous clinicians"})
        self.assertEqual(result["value"],"2")
    def test_bad_scope_and_contradictions(self):
        for entries in [[{"level":"9","field":"people","value":"12"}],[{"level":"0","field":"people","value":"12"},{"level":"0","field":"people","value":"16"}]]:
            with self.assertRaises(ValueError):self.run_fixture({"task":"extract","text":"12 people"},{"floors":entries})
    def test_bad_units(self):
        with self.assertRaises(ValueError):self.run_fixture({"task":"suggest","field":"waitingSeats"},{"value":"12 kg","reason":"example"})
if __name__=="__main__":main()
