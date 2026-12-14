import unittest

from scripts.probe_batching import plan, signals


def cue(text):
    return {"start_time": "00:00:00,000", "end_time": "00:00:00,000", "text": text}


class BoundaryTests(unittest.TestCase):
    def test_hard_cap_keeps_the_minimum_call_count(self):
        for target, radius in [(2, 1), (9, 3), (25, 6)]:
            for length in range(1, 131):
                cues = [cue("Ready?" if i % 3 else "Done.") for i in range(length)]
                cuts = plan(cues, target, radius, timing="guarded", hard_cap=True)
                self.assertEqual(len(cuts), (length + target - 1) // target)
                self.assertEqual(cuts[-1], length)
                for start, end in zip([0] + cuts, cuts):
                    self.assertTrue(0 < end - start <= target)
                if length % target == 0:
                    self.assertEqual(cuts, list(range(target, length + 1, target)))

    def test_coverage_size_and_repeatability(self):
        for target, radius in [(1, 0), (4, 3), (9, 2), (25, 3)]:
            for length in range(101):
                cues = [cue("What?" if i % 4 else "Done.") for i in range(length)]
                cuts = plan(cues, target, radius, timing="guarded", move_cost=3)
                self.assertEqual(cuts, plan(cues, target, radius, timing="guarded", move_cost=3))
                self.assertEqual(len(cuts), (length + target - 1) // target)
                self.assertEqual(cuts[-1] if cuts else 0, length)
                for i, (start, end) in enumerate(zip([0] + cuts, cuts)):
                    self.assertGreater(end, start)
                    self.assertLessEqual(end - start, target + radius)
                    if end != length:
                        self.assertGreaterEqual(end - start, target - radius)
                        self.assertLessEqual(abs(end - (i+1)*target), radius)

    def test_fixed_and_invalid(self):
        self.assertEqual(plan([cue("x")] * 51, 25, 0), [25, 50, 51])
        with self.assertRaises(ValueError):
            plan([], 5, 5)

    def test_keep_replies_and_continuations(self):
        for a, b in [("Ready?", "Yes."), ("I think,", "perhaps."), ("I did it.", "Thank you!")]:
            cues = list(map(cue, ["One.", "Two.", a, b, "Five.", "Six."]))
            self.assertNotIn(3, plan(cues, 3, 1, timing="guarded", move_cost=3))

    def test_pause_in_context(self):
        cues = [cue("Done.") for _ in range(5)]
        cues[2]["start_time"] = "00:00:02,000"
        fast = [4, 2000, 4, 4]
        slow = [2000] * 4
        self.assertEqual(signals(cues, 2, "guarded", fast)["pause"], 2)
        self.assertEqual(signals(cues, 2, "guarded", slow)["pause"], 1)
        self.assertEqual(plan(cues, 3, 1, timing="guarded", move_cost=3), [3, 5])
