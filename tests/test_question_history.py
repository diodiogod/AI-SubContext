import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

from app.config import TranslationSettings
from app.job_manager import JobManager
from app.models import SubtitleLine, TranslationJob, VisualDoubt, VisualObservation
from app.subtitle_formatting import (protect_subtitle_formatting, restore_subtitle_formatting,
                                     strip_subtitle_formatting, subtitle_formatting_matches)


class QuestionHistory(unittest.IsolatedAsyncioTestCase):
    def test_alignment_is_owned_by_the_app(self):
        source = r"{\an8}<i>Wait!</i>"
        self.assertEqual(protect_subtitle_formatting(source).model_text, "[[SUBFMT_0]]Wait![[SUBFMT_1]]")
        self.assertEqual(strip_subtitle_formatting(source), "Wait!")
        for draft in ("Espere!", "{an8}Espere!", "{vAn8}Espere!", r"{\an8}Espere!"):
            result = restore_subtitle_formatting(source, draft)
            self.assertEqual(result, r"{\an8}<i>Espere!</i>")
            self.assertTrue(subtitle_formatting_matches(source, result))
        self.assertFalse(subtitle_formatting_matches(source, "<i>{an8}</i>"))
        self.assertEqual(restore_subtitle_formatting(source, "<i>{an8}</i>"), "")

    async def test_questions_survive_without_frame_history(self):
        manager = object.__new__(JobManager)
        manager._save_state = Mock()
        manager.vision = Mock()
        manager.translator = Mock()
        source = [SubtitleLine(position=0, text="Here!", start_time="00:00:03,000")]
        draft = [SubtitleLine(position=0, text="Aqui!")]
        job = TranslationJob(filename="test.srt", title="test", original_lines=source, original_srt="",
                             settings=TranslationSettings(base_url="local", model="test",
                                                          source_language="en", target_language="pt"))
        doubt = VisualDoubt(position=0, category="on_screen_text", current_translation="Aqui!",
                            alternative_translation="Ali!", translation_impact="Determines the location",
                            question="How should the nickname 'Ace' be translated in Portuguese?")
        stats = SimpleNamespace(visual_doubts=[doubt])
        manager.vision.extract_for_doubts = AsyncMock(return_value=[
            SimpleNamespace(id="test", timestamp_ms=3000, related_positions=[0])])
        async def check(*args, **kwargs):
            self.assertEqual(job.visual_questions[-1].status, "pending")
            return draft, [VisualObservation(position=0, category="on_screen_text",
                                            answer="inconclusive", confidence="low")]
        manager.translator.clarify_visual_doubts = check
        await manager._apply_adaptive_vision(job, 1, source, draft, None, stats)
        manager.vision.extract_for_doubts.assert_not_awaited()
        doubt.question = "Which word is visible on the sign?"
        await manager._apply_adaptive_vision(job, 1, source, draft, None, stats)
        job.visual_frames.clear()
        history = TranslationJob.model_validate_json(job.model_dump_json()).visual_questions
        self.assertEqual([q.status for q in history], ["rejected", "unchanged"])
        self.assertEqual(history[1].frame_count, 1)
        self.assertEqual(history[1].answer, "inconclusive")
        self.assertIsNotNone(history[1].elapsed_seconds)
