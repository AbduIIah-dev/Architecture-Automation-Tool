"""Offline scope and range checks for a single structured field."""
import unittest
from generation_contracts import ProviderError, schema, fields_reply


class Recommendation(unittest.TestCase):
    def setUp(self):
        self.identity = dict(version=1, revision=3, floorId="f0", areaId="a0", use="Software House")
        self.context = dict(**self.identity, level=0, mode="recommend", requested=["desks"],
                            definitions={"desks": dict(type="integer", minimum=25, maximum=25)})

    def validate(self, fields):
        value = dict(**self.identity, fields=fields, reason="Peak staff")
        fields_reply(value, self.context)
        return value["fields"]

    def test_exact_peak_and_required_key(self):
        fields = schema("fields", self.context)["properties"]["fields"]
        self.assertEqual(fields["required"], ["desks"])
        self.assertEqual(fields["properties"]["desks"]["minimum"], 25)
        self.assertEqual(self.validate({"desks": "25"}), {"desks": 25})
        for fields in [{}, {"desks": 24}, {"desks": True}, {"desks": 26},
                       {"desks": 25, "people": 50}, {"desks": "2.5"}]:
            with self.assertRaises(ProviderError):
                self.validate(fields)

    def test_enum_and_floor_scope(self):
        self.context.update(requested=["access"], definitions={"access": dict(type="string", enum=["shared", "independent"])})
        with self.assertRaises(ProviderError):
            self.validate({"access": "shared"})
        self.context.update(level=1)
        self.assertEqual(self.validate({"access": "shared"}), {"access": "shared"})
        with self.assertRaises(ProviderError):
            self.validate({"access": "yes"})

    def test_stale_and_multiple_fields(self):
        self.context["revision"] += 1
        with self.assertRaises(ProviderError):
            self.validate({"desks": 25})
        self.context["requested"].append("people")
        with self.assertRaises(ProviderError):
            schema("fields", self.context)
