import json
import unittest

from scripts.probe_inflection import add_forms, candidates, select_forms, single_request


class InflectionTests(unittest.TestCase):
    def test_two_prompts_do_not_leak_selected_gender(self):
        lines = [dict(position=8, text="You're[[SUBBR_0]]ready.",
                      person_agreement={"you're": "feminine"}),
                 dict(position=9, text="Hi.")]
        items = candidates(lines)
        self.assertEqual(items, [(8, "You're ready.", "you're", "feminine")])
        m, schema = single_request(items, "Italian", "masculine")
        f, _ = single_request(items, "Italian", "feminine")
        self.assertEqual(m[1], f[1])
        self.assertEqual(json.loads(m[1]["content"]), {"0": "you're ready"})
        self.assertEqual(schema["required"], ["0"])
        self.assertIn("Italian", m[0]["content"])
        with self.assertRaises(ValueError):
            single_request(items, "Italian", "unknown")

    def test_select_one_change_in_full_fragment(self):
        items = [(8, "You're ready.", "you're", "feminine")]
        def forms(m, f):
            return select_forms(items, {"0": {"M": m, "F": f}}, contrast=True)

        self.assertEqual(forms("Sei pronto!", "Sei pronta!"), {8: {"you're": "pronta"}})
        self.assertFalse(forms("Va bene.", "Va bene."))
        self.assertFalse(forms("Sei pronto.", "Tu sei pronta."))
        self.assertFalse(forms("Sei pronto e felice.", "Sei pronta e contenta."))
        self.assertFalse(forms("Sei pronto.", "Sei gentile."))

    def test_gratitude_cannot_select_an_addressee_word(self):
        items = [(0, "Thank you all.", "thank you", "feminine")]
        self.assertFalse(select_forms(items, {"0": dict(M="Gracias a todos", F="Gracias a todas")},
                                      contrast=True))
        result = select_forms(items, {"0": dict(M="Obrigado a todos", F="Obrigada a todas")},
                              contrast=True)
        self.assertEqual(result, {0: {"thank you": "obrigada"}})
        data = dict(lines=[dict(position=0, text="Thank you all.",
                                person_agreement={"thank you": "feminine"})])
        messages = [dict(content="Translate."), dict(content=json.dumps(data))]
        self.assertIs(add_forms(messages, result, skip_thanks_only=True), messages)
        self.assertIs(add_forms(messages, {0: {"i am": "other"}}), messages)
        changed = add_forms(messages, result)
        self.assertEqual(json.loads(changed[1]["content"])["lines"][0]["agreement_forms"], result[0])
        self.assertEqual(json.loads(messages[1]["content"]), data)

    def test_repeated_lines_do_not_establish_an_ending_pattern(self):
        items = [(i, "I'm ready", "i'm", "feminine") for i in range(4)]
        pairs = {"0": dict(M="pronto", F="pronta"), "1": dict(M="feito", F="feita"),
                 "2": dict(M="peixes", F="peixe"), "3": dict(M="peixes", F="peixe")}
        self.assertEqual(select_forms(items, pairs, contrast=True, min_examples=2),
                         {0: {"i'm": "pronta"}, 1: {"i'm": "feita"}})
