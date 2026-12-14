import asyncio
import threading
import unittest
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, Mock, patch

from app import speakers, voice
from app.config import TranslationSettings
from app.job_manager import JobManager
from app.models import JobStatus, SessionContext, SpeakerAnalysis, SubtitleLine, TranslationJob


class VoiceReuse(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.video = root / "video.mkv"
        self.video.write_bytes(b"test")
        (root / voice.MODEL_NAME).write_bytes(b"model")
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.object(voice, "MODEL_DIR", root))
        stack.enter_context(patch.object(voice, "probe_stream", return_value={"index": 2}))
        self.job = TranslationJob(
            title="Test", filename="test.srt", video_path=str(self.video), original_srt="source",
            original_lines=[SubtitleLine(position=0, text="Thanks!", start_time="00:00:00,000",
                                         end_time="00:00:01,000")],
            settings=TranslationSettings(base_url="local", model="q", source_language="en",
                                         target_language="pt", speaker_mode="forms"))
        self.old = self.job.model_copy(deep=True)
        self.old.id = "old"
        self.old.status = JobStatus.COMPLETED
        key, _ = speakers.audio_identity(self.video, {"index": 2}, [self.job.original_lines[0].model_dump()])
        self.old.speaker_analysis = SpeakerAnalysis(
            audio_key=key, stream=2, stage="ready", speakers=["A"], examples={"A": [1]},
            cast_complete=True, forms_complete=True, agreement={"A": "feminine"},
            forms={0: {"thanks": "obrigada"}})
        self.chat = AsyncMock()
        self.analyze = stack.enter_context(patch.object(voice, "analyze_audio", return_value={
            "speakers": ["B"], "examples": {"B": [1]}}))

    async def prepare(self, **options):
        await speakers.prepare(self.job, self.chat, "Portuguese", Mock(), Mock(),
                               previous=[self.old], **options)
        return self.job.speaker_analysis

    async def test_reuse_across_batch_sizes_and_token_limits(self):
        self.job.settings.batch_size = 23
        self.job.settings.intelligent_batching = True
        self.job.settings.max_completion_tokens = 4800
        result = await self.prepare()
        self.analyze.assert_not_called()
        self.chat.assert_not_awaited()
        self.assertEqual(result.stage, "ready")
        self.assertEqual(result.hints, {0: {"thanks": "feminine"}})
        self.assertEqual(result.forms, self.old.speaker_analysis.forms)
        self.assertEqual(self.job.batch_ends, [1])
        result.forms[0].clear()
        self.assertTrue(self.old.speaker_analysis.forms[0])

    async def test_legacy_job_requires_same_subtitles(self):
        self.old.speaker_analysis.audio_key = ""
        self.old.speaker_analysis.cast_complete = False
        self.old.speaker_analysis.forms_complete = False
        result = await self.prepare()
        self.assertTrue(result.forms_complete)
        self.analyze.assert_not_called()
        self.job.speaker_analysis = None
        self.job.original_srt = "edited"
        await self.prepare(audio_only=True)
        self.analyze.assert_called_once()

    async def test_partial_reuse(self):
        self.job.settings.target_language = "es"
        result = await self.prepare(audio_only=True)
        self.assertTrue(result.cast_complete)
        self.assertFalse(result.forms)
        self.job.speaker_analysis = None
        self.job.settings.model = "other"
        result = await self.prepare(audio_only=True)
        self.assertEqual(result.speakers, ["A"])
        self.assertFalse(result.agreement)
        self.analyze.assert_not_called()

    async def test_cache_misses(self):
        for reason in ["timing", "stream", "incomplete", "disabled", "file"]:
            with self.subTest(reason=reason):
                self.job.speaker_analysis = None
                self.analyze.reset_mock()
                self.job.original_lines[0].end_time = "00:00:02,000" if reason == "timing" else "00:00:01,000"
                self.old.speaker_analysis.stream = 4 if reason == "stream" else 2
                self.old.status = JobStatus.PAUSED if reason == "incomplete" else JobStatus.COMPLETED
                self.job.settings.reuse_speaker_analysis = reason != "disabled"
                if reason == "file":
                    self.video.write_bytes(b"changed")
                result = await self.prepare(audio_only=True)
                self.assertEqual(result.speakers, ["B"])
                self.analyze.assert_called_once()

    async def test_overlap_audio_with_context_but_serialize_chat(self):
        manager = object.__new__(JobManager)
        manager.jobs = {self.job.id: self.job}
        manager._save_state = Mock()
        manager._record_context = Mock()
        manager.translator = Mock()
        self.job.settings.speaker_mode = "hints"
        self.job.settings.visual_scene_context = True
        audio_started, scene_started = threading.Event(), threading.Event()
        events = []

        def audio(*args):
            audio_started.set()
            if not scene_started.wait(3):
                raise RuntimeError("no overlap")
            return {"speakers": ["A"], "examples": {"A": [1]}}

        async def card(*args, **kwargs):
            self.assertTrue(await asyncio.to_thread(audio_started.wait, 3))
            events.append("card")
            return SessionContext()

        async def scenes(*args):
            scene_started.set()
            await asyncio.sleep(0.03)
            events.append("scene")

        async def chat(*args):
            events.append("roles")
            return {"A": {"speaker": "female"}}

        self.analyze.side_effect = audio
        manager.translator.build_initial_context = card
        manager._build_visual_scene_contexts = scenes
        manager.translator._chat_json = chat
        with patch.object(speakers, "cast_request", return_value=([], {})):
            await manager._prepare_translation(self.job)
        self.assertEqual(events, ["card", "scene", "roles"])
