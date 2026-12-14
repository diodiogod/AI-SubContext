import json
import unittest

from scripts.probe_prompts import PT, ROLES, agreement_words, role_output, selective_output, variant


class PromptTests(unittest.TestCase):
    def setUp(self):
        self.messages = [
            dict(role="system", content="Translate. Before and after are read-only. Translate only lines."),
            dict(role="user", content=json.dumps({"lines": [{"position": 2, "text": "Hi."}]})),
        ]

    def test_system_variants_leave_payload_untouched(self):
        original = json.dumps(self.messages)
        self.assertEqual(variant(self.messages, "base"), self.messages)
        for mode in ("roles", "pt", "examples", "short", "short_pt", "think"):
            result = variant(self.messages, mode)
            self.assertEqual(result[1], self.messages[1])
            self.assertIn(PT if mode in ("pt", "short_pt") else ROLES, result[0]["content"])
        self.assertEqual(json.dumps(self.messages), original)

    def test_user_placement_moves_identical_instruction(self):
        result = variant(self.messages, "user")
        self.assertEqual(result[0], self.messages[0])
        data = json.loads(result[1]["content"])
        self.assertEqual(data.pop("instruction"), ROLES)
        self.assertEqual(data, json.loads(self.messages[1]["content"]))

    def test_compact_json_preserves_source(self):
        result = variant(self.messages, "compact_json")
        self.assertEqual(result[1], self.messages[1])
        self.assertTrue(result[0]["content"].startswith(self.messages[0]["content"]))
        self.assertIn("minified JSON", result[0]["content"])

    def test_forms_only_for_marked_phrases(self):
        item = dict(position=4, text="You've been very, very helpful.[[SUBBR_0]]Thanks!",
                    person_agreement={"you've been": "feminine", "thanks": "masculine"})
        self.assertEqual(agreement_words(item), {
            "you've been very, very helpful": "prestativa", "thanks": "obrigado",
        })
        schema = dict(properties={"translations": {}}, required=["translations"])
        self.assertEqual(selective_output(self.messages, schema), (self.messages, schema))
        user = json.dumps({"lines": [item, dict(position=5, text="Hi.")]})
        self.messages[1]["content"] = user
        _, trial = selective_output(self.messages, schema)
        self.assertEqual(trial["properties"]["forms"]["required"], ["4"])
        self.assertEqual(schema["required"], ["translations"])
        messages, untouched = selective_output(self.messages, schema, lexical=True)
        lines = json.loads(messages[1]["content"])["lines"]
        self.assertEqual(lines[0]["agreement_forms"]["thanks"], "obrigado")
        self.assertNotIn("agreement_forms", lines[1])
        self.assertEqual(untouched, schema)
        self.assertEqual(self.messages[1]["content"], user)
        self.assertEqual(selective_output(self.messages, schema, lexical=True, skip_thanks_only=True),
                         (messages, schema))
        self.messages[1]["content"] = json.dumps({"lines": [
            dict(position=4, text="Thanks.", person_agreement={"thanks": "feminine"})
        ]})
        self.assertEqual(selective_output(self.messages, schema, lexical=True, skip_thanks_only=True),
                         (self.messages, schema))

    def test_agreement_word_depends_on_role_and_sense(self):
        def words(text, phrase, gender):
            return agreement_words(dict(text=text, person_agreement={phrase: gender}))

        self.assertEqual(words("You might be right.", "you might be", "masculine"),
                         {"you might be right": "certo"})
        self.assertEqual(words("You're right.", "you're", "feminine"), {"you're right": "certa"})
        self.assertFalse(words("You're right behind me.", "you're", "feminine"))
        self.assertFalse(words("You're right.", "you're", "unknown"))
        self.assertFalse(words("Thanks to the rain.", "thanks", "masculine"))
        self.assertEqual(words("You're a predator.", "you're", "feminine"),
                         {"you're a predator": "predadora"})

    def test_role_output_keeps_control_and_position_constraints(self):
        item = dict(properties={"position": {"enum": [2]}, "text": {"maxLength": 500}},
                    required=["position", "text"])
        schema = dict(properties={"translations": {"items": item}})
        original = json.dumps([self.messages, schema])
        messages, trial = role_output(self.messages, schema)
        changed = trial["properties"]["translations"]["items"]
        self.assertEqual(changed["required"], ["position", "speaker", "listener", "text"])
        self.assertEqual(changed["properties"]["position"]["enum"], [2])
        self.assertEqual(changed["properties"]["text"]["maxLength"], 500)
        self.assertEqual(changed["properties"]["speaker"]["enum"], ["M", "F", "U"])
        self.assertEqual(messages[1], self.messages[1])
        self.assertEqual(json.dumps([self.messages, schema]), original)
        paired_messages, paired = role_output(self.messages, schema, paired=True)
        fields = paired["properties"]["translations"]["items"]
        self.assertEqual(fields["required"], ["position", "roles", "text"])
        self.assertEqual(sorted(fields["properties"]), fields["required"])
        self.assertEqual(set(fields["properties"]["roles"]["enum"]),
                         {s + t for s in "MFU" for t in "MFU"})
        self.assertIn("speaker first, listener second", paired_messages[0]["content"])
        self.messages[0]["content"] += (
            " Use character gender only as a grammar hint and prefer unknown over guessing. Keep markers."
        )
        choice, unchanged = role_output(self.messages, schema, paired=True, explicit_choice=True)
        self.assertEqual(unchanged, paired)
        self.assertNotIn("prefer unknown", choice[0]["content"])
        self.assertIn("Keep markers.", choice[0]["content"])
        self.assertIn("best estimate", choice[0]["content"])

    def test_short_portuguese_does_not_silently_drop_evidence_rules(self):
        self.messages[0]["content"] += " Use person_agreement."
        with self.assertRaises(ValueError):
            variant(self.messages, "short_pt")
