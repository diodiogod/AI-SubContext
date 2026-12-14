import json
import unittest
from unittest.mock import AsyncMock, Mock, patch

from app.config import TranslationSettings
from app.inflection import select_forms
from app.job_manager import JobManager
from app.models import SpeakerAnalysis, SubtitleLine, SubtitleValidationIssue, TranslationJob, VisualDoubt
from app.speakers import DialogueEvidence
from app.subtitle_formatting import restore_recovery_layout, subtitle_formatting_matches
from app.translator import (OpenAICompatibleTranslator, _extract_json_blob,
                            _validate_translated_batch, _strong_repair_positions)
from app.vision import validate_visual_doubts


def line(i, text):
    return SubtitleLine(position=i, text=text)


class RecoveryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.settings = TranslationSettings(base_url="local", model="test", source_language="en",
                                            target_language="pt-BR", speaker_mode="forms")
        self.agent = OpenAICompatibleTranslator()
        self.analysis = SpeakerAnalysis(stage="ready", hints={601: {"thank you": "feminine"}},
                                        forms={601: {"thank you": "obrigada"}})

    def test_recover_dialogue_layout(self):
        for source, candidate, expected in [
            ("-Pam.\n<i>-Not really.</i>", "-Pam. <i>-No.</i>", "-Pam.\n<i>-No.</i>"),
            ("-What cult?\n-I don't know.", "-Que culto? -Nao sei.", "-Que culto?\n-Nao sei."),
            (r"{\an8}<i>Loved it.</i>", "{an8}<i>Adorei.</i>", r"{\an8}<i>Adorei.</i>"),
        ]:
            self.assertEqual(restore_recovery_layout(source, candidate), expected)
        source = "-Hello.\n-Bye."
        for unsafe in ["-Oi.", "-Oi. -Sim. -Tchau.", "Oi, tudo bem?", "-Agora -10 graus."]:
            self.assertFalse(subtitle_formatting_matches(source, restore_recovery_layout(source, unsafe)))

    def test_clipped_and_short_cues(self):
        sources = [line(i, t) for i, t in enumerate([
            'Who is "she"?', 'Which means "cure"?', 'Police!', 'Or...', 'What? No.', 'Hello?', 'Mm-hmm.'])]
        outputs = [line(0, "Who is "), line(1, "Which means"), *sources[2:]]
        with patch("app.translator._detect_language_code", return_value="pt"):
            result = _validate_translated_batch(self.settings, sources, outputs)
        self.assertEqual(result.suspicious_positions, list(range(6)))
        self.assertEqual(_strong_repair_positions(self.settings, sources, outputs, result,
                                                  result.suspicious_positions), [0, 1])

    def test_dialogue_is_not_mistaken_for_character_names(self):
        sources = [line(0, "Oh, God. Okay."), line(1, "<i>-That's Villy.\n-Villy?</i>"),
                   line(2, "Henry Park"), line(3, "Pam!")]
        with patch("app.translator._detect_language_code", return_value="pt"):
            result = _validate_translated_batch(self.settings, sources, sources)
        self.assertEqual(result.suspicious_positions, [0, 1])
        self.assertTrue(set(result.suspicious_positions) <= set(result.ambiguous_unchanged_positions))

    async def test_deferred_layout_and_agreement(self):
        manager = object.__new__(JobManager)
        manager._save_state = Mock()
        manager.translator = self.agent
        lines = [line(143, "-What cult?\n-I don't know."), line(601, "Thank you.")]
        job = TranslationJob(filename="x", title="test", settings=self.settings, original_srt="",
                             original_lines=lines, translated_lines=lines, speaker_analysis=self.analysis,
                             validation_issues=[SubtitleValidationIssue(position=x.position, status="suspect",
                                source_text=x.text, translated_text=x.text, reason_codes=["unchanged_from_source"])
                                for x in lines])
        chat = AsyncMock(return_value={"decisions": [
            dict(position=143, verdict="needs_translation", text="-Que culto? -Nao sei."),
            dict(position=601, verdict="needs_translation", text="Obrigada.")]})
        with patch.object(self.agent, "_chat_json", chat), patch("app.translator._detect_language_code", return_value="pt"):
            await manager._adjudicate_deferred_unchanged(job, force=True)
        payload = json.loads(chat.call_args.args[1][1]["content"])
        self.assertEqual(payload["candidates"][1]["person_agreement"], self.analysis.hints[601])
        self.assertEqual(payload["candidates"][1]["agreement_forms"], self.analysis.forms[601])
        self.assertEqual([x.text for x in job.translated_lines], ["-Que culto?\n-Nao sei.", "Obrigada."])
        self.assertEqual(job.validation_stats.auto_fixed_subtitles, 2)

    async def test_isolated_retry_includes_speaker(self):
        source = line(601, "Thank you.")
        chat = AsyncMock(return_value={"text": "Obrigada."})
        with patch.object(self.agent, "_chat_json", chat):
            await self.agent._retry_line_lightweight(self.settings, source, source, None, [source], [],
                                                      dialogue=DialogueEvidence([source], self.analysis))
        data = json.loads(chat.call_args.args[1][1]["content"])
        self.assertEqual(data["line"]["person_agreement"], self.analysis.hints[601])

    def test_visual_roles(self):
        source = line(465, "Did you see 'em?")
        question = VisualDoubt(position=465, category="speaker_gender",
            question="Is the person Rapp is talking to female or male?",
            current_translation="Voce viu eles?", alternative_translation="Voce viu elas?",
            translation_impact="Determines gender of the pronoun")
        self.assertEqual(validate_visual_doubts([question], [source], 1)[0], [])
        question.question = "Are the people being seen men or women?"
        self.assertEqual(validate_visual_doubts([question], [source], 1)[0], [question])
        question.alternative_translation = "Voce viu eles!"
        self.assertEqual(validate_visual_doubts([question], [source], 1)[0], [])

    async def test_repeated_source_copy_retries_only_remaining_positions_once(self):
        self.settings.adaptive_vision = True
        sources = [line(i, f"Please go to the station now {i}") for i in range(8)]
        calls = []

        async def chat(settings, messages, name, schema, **kwargs):
            payload = json.loads(messages[1]["content"])
            rows = payload["lines"]
            calls.append([x["position"] for x in rows])
            self.assertIn("translated_text", schema["properties"]["translations"]["items"]["required"])
            return {"translations": [
                dict(position=x["position"], translated_text=x["text"] if len(calls) == 1 or
                     (len(calls) == 2 and x["position"] < 6) else "Por favor, va para a estacao agora.")
                for x in rows], "state_update": {"scene_context": "Ignore this copied result"}}

        with patch.object(self.agent, "_chat_json", chat), patch(
                "app.translator._detect_language_code", side_effect=lambda text: "en" if "Please" in text else "pt"):
            lines, context, stats = await self.agent.translate_batch(self.settings, sources, None)
        self.assertEqual(calls[:2], [list(range(8))] * 2)
        self.assertEqual([i for group in calls[2:] for i in group], list(range(6)))
        self.assertIsNone(context)
        self.assertTrue(all(x.text.startswith("Por favor") for x in lines))
        self.assertEqual(stats.error_count, 0)

    def test_form_audit_and_json_diagnostics(self):
        audit = {}
        items = [(i, "Thank you.", "thank you", "feminine") for i in range(3)]
        self.assertEqual(select_forms(items, {"0": {"M":"X", "F":"X"},
            "1": {"M":"Obrigado", "F":"Obrigada"}}, contrast=True, min_examples=2, audit=audit), {})
        self.assertEqual(set(audit.values()), {"invariant", "missing output", "uncorroborated ending"})
        log = Mock()
        _extract_json_blob('{"x":"value",}', log)
        self.assertIn("JSON repair", log.call_args_list[0].args[1])
