import unittest

from unittest.mock import patch

from scripts.probe_diarization import (
    adaptive_groups, attribute, choose_examples, filter_short_groups, match_voice, track_probe,
)


class AudioProbeTests(unittest.TestCase):
    def test_short_reply_filter_only_affects_added_groups(self):
        examples = {v: [] for v in "abcdf"}
        groups = dict(speakers=list("abcddff"), examples=examples)
        lines = [dict(text=s) for s in ["Hi."] * 4 + ["Yes I did."] * 3]
        result = filter_short_groups(groups, lines)
        self.assertEqual(result["speakers"], ["a", "b", "c", None, None, "f", "f"])
        self.assertEqual(list(result["examples"]), list("abcf"))
        self.assertEqual(list(filter_short_groups(groups, lines, limit=3)["examples"]), list("abc"))
        with self.assertRaises(ValueError):
            filter_short_groups(groups, lines, limit=2)
        with self.assertRaises(ValueError):
            filter_short_groups(groups, lines[:-1])

    def test_adaptive_uses_track_share_and_diverse_samples(self):
        speakers = ["V1"]*100 + ["V2"]*80 + ["V3"]*60 + ["V4"]*20 + ["V5"]*10 + ["V6"]*9
        speakers.extend([None]*(500-len(speakers)))
        examples = {f"V{i}": [i, i+20, i+40] for i in range(1, 7)}
        examples["V4"] = [250]
        result = adaptive_groups(dict(speakers=speakers, examples=examples))
        self.assertEqual(list(result["examples"]), ["V1", "V2", "V3", "V5"])
        self.assertEqual(len(result["speakers"]), 500)
        self.assertIsNone(result["speakers"][240])
        self.assertEqual(result["speakers"][260], "V5")
        self.assertIsNone(result["speakers"][270])
        self.assertEqual(speakers[240], "V4")

    def test_adaptive_caps_grids_and_handles_small_cast(self):
        self.assertEqual(adaptive_groups(dict(speakers=[None], examples={}))["speakers"], [None])
        examples = {f"V{i}": [i, i+20, i+40] for i in range(1, 11)}
        groups = dict(speakers=list(examples)*6, examples=examples)
        self.assertEqual(len(adaptive_groups(groups)["examples"]), 9)
        groups["speakers"] = list(examples)*5
        self.assertEqual(len(adaptive_groups(groups)["examples"]), 3)

    def test_diverse_examples_keep_the_best_and_sort_for_display(self):
        self.assertEqual(choose_examples([41, 40, 45, 21, 63, 85]), [21, 41, 63])
        self.assertEqual(choose_examples([1, 2, 3]), [1])
        self.assertEqual(choose_examples([]), [])

    def test_overlap_clips_to_cue(self):
        segments = [(0, 1.1, 4), (1.1, 3, 0)]
        self.assertEqual(attribute(1, 2, segments), 0)
        self.assertIsNone(attribute(3, 4, segments))
        self.assertIsNone(attribute(2, 2, segments))

    def test_abstain_on_short_or_competing_speech(self):
        self.assertIsNone(attribute(0, 1, [(0, .2, 1)]))
        self.assertIsNone(attribute(0, 1, [(0, .5, 1), (.5, 1, 2)]))
        self.assertIsNone(attribute(0, 1, [(0, .9, 1), (.1, 1, 2)]))

    def test_same_voice_union(self):
        self.assertEqual(attribute(0, 1, [(0, .2, 3), (.4, .6, 3)]), 3)
        self.assertIsNone(attribute(0, 1, [(0, .2, 3), (0, .2, 3)]))

    def test_reference_matching(self):
        self.assertEqual(match_voice({"a": .3, "b": .55}), "a")
        self.assertIsNone(match_voice({"a": .61}))
        self.assertIsNone(match_voice({"a": .3, "b": .34}))
        self.assertIsNone(match_voice({}))

    def test_track_skips_two_speakers_and_preserves_indices(self):
        lines = [dict(start_time="00:00:01,100", end_time="00:00:02,100",
                      text=t) for t in ["Hi", "-Oh.\n-Hi.", "Bye"]]
        job = dict(video_path="unused", original_lines=lines)
        with patch("scripts.probe_diarization.decode", return_value=[]) as decode, \
             patch("scripts.probe_diarization.cue_vectors", return_value=[1, None, 1]) as vec, \
             patch("scripts.probe_diarization.cluster_vectors", side_effect=lambda items: items):
            result = track_probe(job, 2, None, center=True, size=2)
        decode.assert_called_once_with("unused", 2, 0, 3.1, True)
        self.assertEqual(vec.call_args.args[1], [(1.1, 2.1), None, (1.1, 2.1)])
        self.assertEqual([x for b in result["batches"] for x in b["speakers"]], [1, None, 1])
        self.assertEqual(result["batches"][-1]["last_cue"], 3)
