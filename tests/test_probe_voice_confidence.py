import json
import unittest
from scripts.probe_voice_confidence import MODES, voice_band, vote_agreement, with_voice


class VoiceProbeTests(unittest.TestCase):
    def test_global_positions_and_original_prompt(self):
        inputs = [{"role": "system", "content": "Translate."}, {"role": "user", "content": json.dumps({
            "lines": [{"position": 21, "text": "Thanks."}, {"position": 33, "text": "Okay."}]})}]
        saved = json.dumps(inputs)
        evidence = {21: ("V1", "F", 95), 99: ("V9", "M", 55)}
        for mode in MODES:
            with self.subTest(mode=mode):
                msg = with_voice(inputs, evidence, mode)
                data = json.loads(msg[1]["content"])
                self.assertEqual(json.dumps(inputs), saved)
                self.assertNotIn("V9", msg[1]["content"])
                self.assertEqual(data["lines"][1], {"position": 33, "text": "Okay."})
                self.assertEqual(data["lines"][0]["text"], "[V1 F95%] Thanks." if mode == "prefix" else "Thanks.")
                if mode == "category":
                    self.assertEqual(data["lines"][0]["confidence"], "high")
                if mode == "numeric":
                    self.assertEqual(data["lines"][0]["confidence"], "95%")

    def test_band_requires_all_indicators(self):
        self.assertEqual(voice_band(.55, .30, 1.5), 95)
        self.assertEqual(voice_band(.54, .30, 1.5), 75)
        self.assertEqual(voice_band(.60, -.01, 2.5), 55)
        self.assertEqual(voice_band(.60, .40, .60), 55)

    def test_missing_votes_abstain(self):
        self.assertEqual(vote_agreement(["unknown", "feminine", "masculine"]), "unknown")
        self.assertEqual(vote_agreement(["masculine", "feminine", "feminine"]), "feminine")
        self.assertEqual(vote_agreement(["masculine", "masculine", "unknown"]), "masculine")
