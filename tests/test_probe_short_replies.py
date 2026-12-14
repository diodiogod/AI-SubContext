import unittest
from importlib.util import find_spec

from scripts.probe_short_replies import calls, compare, refine, speaker_only


def cues(*texts):
    return [dict(text=text, start_time=f"00:00:0{2*i},000", end_time=f"00:00:0{2*i+2},000")
            for i, text in enumerate(texts)]


class ShortReplies(unittest.TestCase):
    def test_direct_call_needs_consistent_listener(self):
        lines = cues("Yes.", "Honey!", "You dropped this.", "Thanks!")
        roles = {"a": "masculine", "b": "feminine", "c": "masculine"}
        ids = ["a", None, None, "c"]
        self.assertEqual(calls(lines, ids, roles), {1: {"honey": "masculine"}})
        for variant in (["a", None, None, "b"], ["a", "a", None, "c"], ids[:-1]+[None]):
            self.assertFalse(calls(lines, variant, roles))
        lines[2]["start_time"] = ""
        self.assertFalse(calls(lines, ids, roles))
        lines[2]["start_time"] = "00:00:05,000"
        self.assertFalse(calls(lines, ids, roles))

    def test_listener_never_uses_revised_speaker(self):
        lines = cues("Are you ready?", "Thank you!")
        result = speaker_only(lines, ["a", "b"], {"a": "feminine", "b": "masculine"}, ["a", "a"])
        self.assertEqual(result, [{"are you": "masculine"}, {"thank you": "feminine"}])

    @unittest.skipUnless(find_spec("numpy"), "optional speaker dependencies")
    def test_only_unanimous_long_examples_vote(self):
        lines = cues("Hi", "Yes", "Sure", "Thanks!")
        lines[-1]["end_time"] = "00:00:07,000"
        vectors = [[1., 0.]] * 4
        self.assertEqual(refine(lines, list("aaab"), vectors), list("aaaa"))
        report = compare(lines, list("aaab"), {"a": "feminine", "b": "masculine"}, vectors)
        self.assertEqual(report["variants"][0]["speaker_only"], [
            {"cue": 4, "before": {"thanks": "masculine"}, "after": {"thanks": "feminine"}}
        ])
        self.assertEqual(refine(lines, list("aabb"), vectors), list("aabb"))
        vectors[0] = [0., 1.]
        self.assertEqual(refine(lines, list("aaab"), vectors), list("aaab"))
