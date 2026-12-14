import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

from app.config import TranslationSettings
from app.job_manager import JobManager
from app.models import BatchModelAttempt, JobStatus, SpeakerAnalysis, SubtitleLine
from app.speakers import DialogueEvidence
from app.translator import OpenAICompatibleTranslator
from app.voice import choose_stream


def settings(**options):
    return TranslationSettings(base_url="http://127.0.0.1:8081/v1", model="test", source_language="en",
                               target_language="pt-BR", structured_context=False, **options)


class AudioTracks(unittest.TestCase):
    def test_english_beats_default_dub_and_commentary(self):
        tracks = [
            dict(index=1, tags=dict(language="rus"), channels=6, disposition=dict(default=1)),
            dict(index=3, tags=dict(language="eng", title="Director commentary"), channels=6),
            dict(index=5, tags=dict(language="en-US"), channels=2),
            dict(index=7, tags=dict(language="ENG"), channels=6),
        ]
        self.assertEqual(choose_stream(tracks)["index"], 7)
        self.assertEqual(choose_stream(tracks[:3])["index"], 5)
        self.assertEqual(choose_stream(tracks, 1)["index"], 1)
        with self.assertRaises(ValueError):
            choose_stream(tracks, 2)

    def test_ambiguous_untagged_audio_requires_selection(self):
        self.assertEqual(choose_stream([dict(index=4)])["index"], 4)
        for tracks in ([], [dict(index=1), dict(index=2)], [dict(index=1, tags=dict(language="rus"))]):
            with self.assertRaises(ValueError):
                choose_stream(tracks)


class SpeakerContext(unittest.IsolatedAsyncioTestCase):
    async def test_neighbors_and_optional_word_forms_survive_format_protection(self):
        lines = [SubtitleLine(position=i, text=t) for i, t in enumerate(
            ["Wait.", "<i>You're ready.</i>", "Thank you!", "Go."])]
        hints = SpeakerAnalysis(stage="ready", hints={1: {"you're": "feminine"}, 2: {"thank you": "masculine"}},
                                forms={1: {"you're": "pronta"}, 2: {"thank you": "obrigado"}})
        translator = OpenAICompatibleTranslator()
        chat = AsyncMock(return_value={"translations": [
            {"position": 1, "text": "Você está pronta."}, {"position": 2, "text": "Obrigado!"}]})
        with patch.object(translator, "_chat_json", chat):
            for extra in ("", "strict retry"):
                attempt = BatchModelAttempt(stage="retry" if extra else "initial", requested_cues=2)
                await translator._translate_batch_once(
                    settings(speaker_mode="forms"), lines[1:3], None,
                    dialogue=DialogueEvidence(lines, hints), extra_instruction=extra, attempt=attempt)
                self.assertEqual(attempt.hints_sent, hints.hints)
                self.assertEqual(attempt.forms_sent, hints.forms)
                self.assertEqual(attempt.hinted_output[2], "Obrigado!")
                self.assertIsNotNone(attempt.elapsed_seconds)
                payload = json.loads(chat.call_args.args[1][1]["content"])
                self.assertEqual(payload["before"], ["Wait."])
                self.assertEqual(payload["after"], ["Go."])
                self.assertEqual(payload["lines"][1]["person_agreement"], {"thank you": "masculine"})
                self.assertIn("agreement_forms", payload["lines"][0])
                self.assertNotIn("<i>", payload["lines"][0]["text"])
            await translator._translate_batch_once(settings(), lines[1:3], None)
            plain = json.loads(chat.call_args.args[1][1]["content"])
            self.assertNotIn("before", plain)
            self.assertNotIn("person_agreement", plain["lines"][1])

    async def test_cached_analysis_after_pause_and_restart(self):
        with TemporaryDirectory() as tmp, patch.object(JobManager, "_default_state_file",
                                                       return_value=Path(tmp) / "state.json"):
            manager = JobManager()
            source = ("1\n00:00:00,000 --> 00:00:01,000\nYou're ready.\n\n"
                      "2\n00:00:01,100 --> 00:00:02,100\nThank you!\n")
            async def cast(*args, **kwargs):
                manager.request_pause(job.id)
                return {"A": {"speaker": "male"}, "B": {"speaker": "female"}}

            with patch("app.voice.probe_stream", return_value={"index": 4}), \
                    patch("app.voice.analyze_audio", return_value={
                        "speakers": ["A", "B"], "examples": {"A": [1], "B": [2]}}), \
                    patch("app.speakers.cast_request", return_value=([], {})), \
                    patch.object(manager.translator, "_chat_json", side_effect=cast):
                job = manager.create_job("test.srt", "Test", source,
                                         settings(speaker_mode="hints", intelligent_batching=True),
                                         video_path="video.mkv", video_managed=False)
                await manager.tasks[job.id]
            self.assertEqual(job.status, JobStatus.PAUSED)
            self.assertEqual(job.speaker_analysis.stream, 4)
            restored = JobManager()
            with patch("app.voice.analyze_audio", side_effect=AssertionError("Repeated extraction")), \
                    patch.object(restored.translator, "_chat_json", return_value={
                        "translations": [{"position": 0, "text": "Você está pronta."},
                                         {"position": 1, "text": "Obrigada!"}]}) as chat:
                self.assertTrue(restored.resume(job.id))
                await restored.tasks[job.id]
                payload = json.loads(chat.call_args_list[0].args[1][1]["content"])
            self.assertEqual(restored.jobs[job.id].status, JobStatus.COMPLETED)
            self.assertEqual(payload["lines"][0]["person_agreement"], {"you're": "feminine"})
            self.assertEqual(payload["lines"][1]["person_agreement"], {"thank you": "feminine"})
