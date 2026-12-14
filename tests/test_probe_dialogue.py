import unittest

from app.batching import plan
from scripts.probe_dialogue import (
    analyze, diagnostics, dialogue_context, dialogue_payload, guarded_partitions,
    named_listeners, partitions, person_hints, title_memory,
)


def lines(*texts):
    def stamp(second):
        return f"00:{second // 60:02}:{second % 60:02},000"

    return [dict(text=text, start_time=stamp(i), end_time=stamp(i+1))
            for i, text in enumerate(texts)]


class DialogueTests(unittest.TestCase):
    def test_sparse_preserves_positions_without_voice_legend(self):
        cues = lines("Hi.", "Are you ready?", "Yes.")
        args = (cues, ["b", "a", "b"], {"a": "feminine", "b": "masculine"}, 1, 2)
        compact = dialogue_payload(*args)
        full = dialogue_payload(*args, "phrases")
        sparse = dialogue_payload(*args, "sparse")
        self.assertNotIn("person_agreement", compact["lines"][0])
        self.assertEqual(full["lines"][0]["to"], "b")
        self.assertEqual(sparse, dict(before=["Hi."], after=["Yes."], lines=[
            dict(position=1, text="Are you ready?", person_agreement={"are you": "masculine"})
        ]))
        with self.assertRaises(ValueError):
            dialogue_payload(*args, "other")

    def test_person_hints_follow_subject_within_cue(self):
        def hints(text):
            return person_hints(text, "feminine", "masculine")

        self.assertEqual(hints("You've been great. Thank you!"),
                         {"you've been": "masculine", "thank you": "feminine"})
        self.assertEqual(hints("You need to be honest."), {"you need to be": "masculine"})
        self.assertEqual(hints("I’m ready. Are you ready?"),
                         {"i'm": "feminine", "are you": "masculine"})
        self.assertFalse(hints("Are you both okay?"))
        self.assertFalse(hints("-Thank you.\n-I'm tired."))
        self.assertFalse(hints("The table is ready."))
        self.assertFalse(person_hints("You're ready.", "feminine", "unknown"))

    def test_diagnostics_count_one_exchange_across_two_cuts(self):
        cues = lines("Hi.", "Are you sure?", "Yes.")
        report = diagnostics(cues, ["a", "b", "a"], size=1)
        self.assertEqual(report["two_sided"], 1)
        for method in ("text", "speaker", "guarded"):
            self.assertEqual(report[method]["linked_cues_split"], 1)
            self.assertEqual(report[method]["ends"], [1, 2, 3])
            self.assertEqual(report[method]["after_question"], 1)

    def test_both_replies_and_conflicts(self):
        cues = lines("Hi.", "Are you serious?", "Absolutely.")
        links, costs = analyze(cues, ["a", "b", "a"])
        self.assertEqual(links[1].listener, "a")
        self.assertEqual(links[1].evidence, (0, 2))
        self.assertGreater(costs[2], 0)
        self.assertFalse(analyze(cues, ["a", "b", "c"])[0])
        with self.assertRaises(ValueError):
            analyze(cues, ["a"])

    def test_no_guess_across_unmarked_gaps_or_mixed_turns(self):
        cues = lines("You look tired.", "Well...", "Yes.")
        self.assertFalse(analyze(cues, ["a", None, "b"])[0])
        self.assertFalse(analyze(cues, [None, "a", "b"])[0])
        cues[1]["text"] = "-Hi.\n-Hello."
        self.assertFalse(analyze(cues, ["a", "a", "b"])[0])
        cues = lines("You look tired.", "Yes.")
        cues[1]["start_time"] = "00:00:08,000"
        self.assertFalse(analyze(cues, ["a", "b"])[0])
        self.assertFalse(analyze(lines("You both look tired.", "Yes."), ["a", "b"])[0])

    def test_across_cut(self):
        cues = lines("You need to be honest.", "Okay.", "I can explain.")
        self.assertEqual(analyze(cues, ["a", "b", "b"])[0][0].listener, "b")

    def test_title_evidence(self):
        history = lines("Mr. Smith!", "I met Mr. Smith.", "Dr. Cross.", "Miss Hayes.")
        self.assertEqual(title_memory([history]), {"Smith": "masculine"})
        self.assertEqual(title_memory([history, lines("Mrs. Smith.")]), {})
        self.assertEqual(title_memory([lines("Mr. Smith! Mr. Smith!")]), {})
        cues = lines("Smith!", "You're fast.", "You won.", "You did it.")
        self.assertEqual(set(named_listeners(cues, title_memory([history]))), {1, 2})
        cues[1]["text"] = "No."
        self.assertFalse(named_listeners(cues, title_memory([history])))

    def test_cap_and_fallback(self):
        for n in range(70):
            cues = lines(*(["Hey.", "You okay?", "Sure."] * 24)[:n])
            for size in (1, 4, 25):
                old = plan(cues, size, min(6, size-1), timing="guarded", hard_cap=True)
                for fn in (partitions, guarded_partitions):
                    self.assertEqual(fn(cues, [None]*n, size), old)
                    cuts = fn(cues, (["a", "b"]*35)[:n], size)
                    self.assertEqual(len(cuts), len(old))
                    self.assertEqual(cuts[-1:] or [0], [n])
                    self.assertTrue(all(0 < b-a <= size for a, b in zip([0]+cuts, cuts)))

    def test_context_includes_neighbor_without_changing_source(self):
        cues = lines("Hi.", "Are you sure?", "Absolutely.")
        data = dialogue_context(cues, ["x", "a", "b"], {"a": "unknown", "b": "feminine"}, 0, 1)
        self.assertEqual(data["before"], [])
        self.assertEqual(data["after"], [["a", "Are you sure?"], ["b", "Absolutely."]])
        self.assertEqual(data["agreement"], {"b": "feminine"})
        data = dialogue_context(cues, [None, "a", "b"], {}, 1, 2)
        self.assertEqual(data["metadata"], [{"from": "a", "to": "b"}])
        self.assertEqual(data["before"], [[None, "Hi."]])
        self.assertEqual(cues[1]["text"], "Are you sure?")
        with self.assertRaises(ValueError):
            dialogue_context(cues, ["a"]*3, {}, 0, 4)

    def test_explicit_name_can_work_without_voice_labels(self):
        cues = lines("Smith!", "You're early.")
        data = dialogue_context(cues, [None, None], {}, 1, 2, memory={"Smith": "masculine"})
        self.assertEqual(data["metadata"], [{"to": "Smith", "to_agreement": "masculine"}])
