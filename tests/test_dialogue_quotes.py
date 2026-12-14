import json
import unittest
from unittest.mock import AsyncMock, patch

from app.config import TranslationSettings
from app.models import GlossaryEntry, SessionCharacter, SessionContext, SubtitleLine
from app.subtitle_formatting import normalize_dialogue_quotes, protect_subtitle_formatting
from app.translator import (OpenAICompatibleTranslator, _line_looks_untranslated, _validate_translated_batch,
                            _strong_repair_positions, _normalize_text)


class DialogueQuotes(unittest.TestCase):
    def setUp(self):
        self.settings = TranslationSettings(base_url="local", model="test", source_language="en",
                                            target_language="pt-BR")
        self.context = SessionContext(characters=[SessionCharacter(name="Henry")],
            glossary=[GlossaryEntry(term="The Long Night of the Soul", keep=True)])

    def test_unicode_input(self):
        for source, expected in [
            ('Who is "she"?', 'Who is “she”?'),
            ('<font color="red">"Hello."</font>', '<font color="red">“Hello.”</font>'),
            ('He said,\n"Wait!"', 'He said,\n“Wait!”'),
            ('"Started here', '“Started here'),
            ('and ended here."', 'and ended here.”'),
            ('"Chapter 2" then "3"', '“Chapter 2” then “3”'),
            ('A 12" screen', 'A 12" screen'),
            ("It's 'fine'.", "It's 'fine'."),
        ]:
            with self.subTest(source=source):
                self.assertEqual(normalize_dialogue_quotes(source), expected)
                self.assertEqual(normalize_dialogue_quotes(expected), expected)
                self.assertEqual(normalize_dialogue_quotes(protect_subtitle_formatting(source).model_text),
                                 protect_subtitle_formatting(expected).model_text)

    def test_retained_terms_and_glossary(self):
        for source, output in [
            ('They call it "Sabbats."', 'Chamam isso de “Sabbats”.'),
            ('Call him "Henry."', "Chame-o de 'Henry'."),
            ('"Henry."', '“Henry.”'),
            ('"The Long Night of the Soul"', '«The Long Night of the Soul»'),
            ('Read "The Long Night of the Soul".', 'Leia “The Long Night of the Soul”.'),
            ('"I love you," he said.', '“Eu te amo”, disse ele.'),
            ('T-H -- "I got this"?', 'T-H -- "Eu cuido disso"?'),
        ]:
            with self.subTest(source=source):
                self.assertFalse(_line_looks_untranslated(source, output, self.context))
        self.assertEqual(_normalize_text("I don't know."), "I don't know.")
        self.assertEqual(_normalize_text("He said 'I don't know.'"), 'He said "I don\'t know."')

    def test_speech_is_not_exempt(self):
        for source, output in [
            ('He said "I love you."', 'Ele disse “I love you.”'),
            ('He said "I do not want to go home."', 'Ele disse I do not want to go home.'),
            ('He said "Stop!"', 'He said “Pare!”'),
            ('Who is "she"?', 'Who is'),
            ('Who is "she"?', 'Quem é'),
            ('Call him "Henry."', 'Chame-o de'),
            ('"Not looking good."', '“Não parece bom.'),
            ('"Intrigued"?', '“Intrigued”?'),
            ('They call it "Sabbats."', 'They call it “Sabbats.”'),
        ]:
            with self.subTest(source=source):
                self.assertTrue(_line_looks_untranslated(source, output, self.context))

    def test_mask_only_retained_terms_for_language_detection(self):
        source = [SubtitleLine(position=0, text='Read "The Long Night of the Soul".'),
                  SubtitleLine(position=1, text='He said "I love you".')]
        output = [SubtitleLine(position=0, text='Leia “The Long Night of the Soul”.'),
                  SubtitleLine(position=1, text='Ele disse “I love you”.')]
        with patch("app.translator._detect_language_code", return_value="pt") as detector:
            validation = _validate_translated_batch(self.settings, source, output, self.context)
        sample = detector.call_args.args[0]
        self.assertNotIn("Long Night", sample)
        self.assertIn("I love you", sample)
        self.assertEqual(validation.suspicious_positions, [1])
        self.assertEqual(_strong_repair_positions(self.settings, source, output, validation, [1], self.context), [1])


class QuoteRequests(unittest.IsolatedAsyncioTestCase):
    async def test_only_model_input_changes(self):
        settings = TranslationSettings(base_url="local", model="test", source_language="en",
                                       target_language="pt-BR", thinking_mode="on")
        source = SubtitleLine(position=0, text='<font color="red">Call him "Henry."</font>')
        agent = OpenAICompatibleTranslator()
        chat = AsyncMock(return_value={"translations": [
            {"position": 0, "translated_text": "[[SUBFMT_0]]Chame-o de “Henry”.[[SUBFMT_1]]"}]})
        with patch.object(agent, "_chat_json", chat):
            for extra in ("", "strict retry"):
                output, _, _ = await agent._translate_batch_once(settings, [source], None, extra_instruction=extra)
                payload = json.loads(chat.call_args.args[1][1]["content"])
                self.assertEqual(payload["lines"][0]["text"], "[[SUBFMT_0]]Call him “Henry.”[[SUBFMT_1]]")
                self.assertEqual(output[0].text, '<font color="red">Chame-o de “Henry”.</font>')
            chat.return_value = {"text": "Chame-o de “Henry”."}
            await agent._retry_line_lightweight(settings, source, None, None, [source], [])
            self.assertIn("“Henry.”", json.loads(chat.call_args.args[1][1]["content"])["line"]["source_text"])
            chat.return_value = {"decisions": []}
            candidate = dict(position=0, source_text=source.text, current_translation=source.text)
            await agent.adjudicate_unchanged_lines(settings, [candidate])
            sent = json.loads(chat.call_args.args[1][1]["content"])["candidates"][0]
            self.assertEqual(sent["source_text"], '<font color="red">Call him “Henry.”</font>')
            self.assertEqual(sent["current_translation"], sent["source_text"])
        self.assertEqual(source.text, '<font color="red">Call him "Henry."</font>')
        self.assertEqual(candidate["source_text"], source.text)
