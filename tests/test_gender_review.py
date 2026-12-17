import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app import main
from app.config import TranslationSettings
from app.gender_review import candidate, review
from app.models import JobStatus, SpeakerAnalysis, SubtitleLine, TranslationJob


class GenderReviewTests(unittest.TestCase):
    def setUp(self):
        source = SubtitleLine(position=0, text="Thank you.", start_time="00:00:01,000", end_time="00:00:03,000")
        self.job = TranslationJob(
            filename="test.srt", title="Test", original_srt="", original_lines=[source],
            translated_lines=[source.model_copy(update={"text": "Obrigado."})],
            settings=TranslationSettings(base_url="http://localhost:8081/v1", model="test",
                                         source_language="en", target_language="pt-BR"),
            speaker_analysis=SpeakerAnalysis(speakers=["V1"], agreement={"V1": "feminine"},
                                             hints={0: {"thank you": "feminine"}}),
            status=JobStatus.COMPLETED,
        )
        self.client = TestClient(main.app)
        self.addCleanup(self.client.close)
        jobs = patch.dict(main.job_manager.jobs, {self.job.id: self.job})
        jobs.start()
        self.addCleanup(jobs.stop)
        self.path = f"/api/jobs/{self.job.id}/lines/0"

    def test_conflict_and_fallback(self):
        self.assertEqual(review(self.job)["items"][0]["words"], ["obrigado"])
        self.job.translated_lines[0].text = "Obrigada."
        self.assertFalse(review(self.job)["items"])
        self.job.speaker_analysis = None
        self.assertEqual(review(self.job)["items"][0]["kind"], "check")
        self.assertEqual(candidate("Babe!", "Querida!", {}, True)["words"], ["querida"])
        self.assertEqual(candidate("You need to be honest.", "Você precisa ser honesta.",
                                   {"you need to be": "masculine"}, True)["expected"], "masculine")
        self.assertIsNone(candidate("The door is open.", "A porta está aberta.", {}, False))
        self.assertIsNone(candidate("Thank you.", "Obrigado.", {"I": "masculine", "you": "feminine"}, True))

    def test_language_scope(self):
        for language in ("pt-PT", "es", "fr"):
            self.job.settings.target_language = language
            self.assertIsNone(review(self.job))
            self.assertEqual(self.client.post(self.path + "/agreement?gender=feminine").status_code, 404)

    def test_preview_keeps_job_unchanged(self):
        before = self.job.model_dump()
        proposed = self.job.translated_lines[0].model_copy(update={"text": "Obrigada."})
        with patch.object(main.job_manager.translator, "retranslate_line", new_callable=AsyncMock,
                          return_value=(proposed, None)) as model:
            response = self.client.post(self.path + "/agreement?gender=feminine")
        self.assertEqual(response.json(), {"before": "Obrigado.", "after": "Obrigada."})
        self.assertIn("feminine", model.call_args.kwargs["extra_instruction"])
        self.assertEqual(before, self.job.model_dump())
        self.assertEqual(self.client.post(self.path + "/agreement?gender=invalid").status_code, 422)
        self.assertEqual(self.client.get(self.path + "/clip").status_code, 404)

    def test_stale_preview_cannot_overwrite_edit(self):
        with patch.object(main.job_manager, "update_translated_line") as save:
            response = self.client.patch(self.path, json={"text": "Obrigada.", "expected_text": "Old text"})
            self.assertEqual(response.status_code, 409)
            save.assert_not_called()
