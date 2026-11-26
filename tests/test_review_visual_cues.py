from __future__ import annotations

import asyncio
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

from app import main
from app.config import TranslationSettings
from app.job_manager import JobManager
from app.models import (
    JobStatus,
    SubtitleLine,
    TranslationJob,
    VisualFrameLineDetail,
    VisualFrameRecord,
    VisualSceneContext,
)


class ReviewVisualCuesTests(unittest.TestCase):
    def setUp(self) -> None:
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.state = Path(directory.name) / "state.json"
        with patch.object(JobManager, "_default_state_file", return_value=self.state):
            self.manager = JobManager()
        manager_patch = patch.object(main, "job_manager", self.manager)
        manager_patch.start()
        self.addCleanup(manager_patch.stop)
        self.client = TestClient(main.app)
        self.addCleanup(self.client.close)
        lines = [
            SubtitleLine(position=position, text="Where is the train?",
                         start_time="00:00:04,000", end_time="00:00:06,000")
            for position in range(3)
        ]
        self.job = TranslationJob(
            filename="source.srt", title="Test", original_srt="",
            original_lines=lines, translated_lines=[
                line.model_copy(update={"text": "Onde está o trem?"}) for line in lines
            ],
            settings=TranslationSettings(
                base_url="http://127.0.0.1:1234/v1", model="test-model",
                source_language="en", target_language="pt-BR",
            ),
            status=JobStatus.COMPLETED,
            visual_frames=[
                VisualFrameRecord(
                    id="b2-t4900", batch_index=2, timestamp_ms=4900, related_positions=[1],
                    details=[
                        VisualFrameLineDetail(position=1, category="object_identity", answer="A train."),
                        VisualFrameLineDetail(position=2, category="object_identity", answer="Other cue."),
                    ],
                ),
                VisualFrameRecord(id="b3-t5100", batch_index=3, timestamp_ms=5100, related_positions=[2]),
            ],
            visual_scene_contexts=[
                VisualSceneContext(
                    scene_index=1, start_position=0, end_position=1,
                    frame_ids=["b-1-t5000", "b-1-t5400"], summary="A railway station.",
                ),
            ],
        )
        self.manager.jobs[self.job.id] = self.job
        self.path = f"/api/jobs/{self.job.id}"
        for batch, timestamp in [(2, 4900), (-1, 5000)]:
            frame_path = self.manager.vision.frame_path(self.job.id, batch, timestamp)
            frame_path.parent.mkdir(parents=True, exist_ok=True)
            frame_path.write_bytes(b"test jpeg bytes")

    def test_compact_index_and_per_line_evidence_include_older_scene_frames(self) -> None:
        review = self.client.get(f"{self.path}?view=review").json()
        self.assertEqual(review["visual_cue_ranges"], [[0, 2]])
        self.assertNotIn("visual_frames", review)
        frames = self.client.get(f"{self.path}/lines/1/visual-cues").json()["frames"]
        self.assertEqual([frame["id"] for frame in frames], ["b2-t4900", "b-1-t5000", "b-1-t5400"])
        self.assertEqual([frame["available"] for frame in frames], [True, True, False])
        self.assertEqual(frames[0]["observation"]["answer"], "A train.")
        self.assertEqual(frames[1]["scene_summary"], "A railway station.")
        image = self.client.get(f"{self.path}/vision/frames/b-1-t5000")
        self.assertEqual(image.status_code, 200)
        self.assertEqual(image.content, b"test jpeg bytes")

    def test_only_an_explicit_related_available_frame_enters_the_model_request(self) -> None:
        chat = AsyncMock(return_value={"text": "Onde está o comboio?"})
        endpoint = f"{self.path}/lines/1/retranslate"
        with patch.object(self.manager.translator, "_chat_json", chat):
            for frame_id in ["b3-t5100", "b-1-t5400"]:
                self.assertEqual(self.client.post(endpoint, json={"visual_frame_id": frame_id}).status_code, 422)
            chat.assert_not_awaited()
            self.assertEqual(self.client.post(endpoint, json={"extra_instruction": ""}).status_code, 200)
            self.assertIsInstance(chat.await_args.args[1][1]["content"], str)
            response = self.client.post(endpoint, json={"visual_frame_id": "b2-t4900"})
        self.assertEqual(response.status_code, 200)
        messages = chat.await_args.args[1]
        content = messages[1]["content"]
        self.assertEqual([part["type"] for part in content], ["text", "image_url"])
        self.assertTrue(content[1]["image_url"]["url"].startswith("data:image/jpeg;base64,"))
        evidence = json.loads(content[0]["text"])["visual_evidence"]
        self.assertEqual(evidence["timestamp_ms"], 4900)
        self.assertEqual(evidence["observation"]["answer"], "A train.")

    def test_queued_frame_choice_survives_a_restart(self) -> None:
        self.job.status = JobStatus.PROCESSING
        response = self.client.post(f"{self.path}/lines/0/retranslate", json={"visual_frame_id": "b-1-t5000"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["queued"])
        with patch.object(JobManager, "_default_state_file", return_value=self.state):
            recovered = JobManager()
        job = recovered.jobs[self.job.id]
        self.assertEqual(job.pending_retranslations[0].visual_frame_id, "b-1-t5000")
        chat = AsyncMock(return_value={"text": "Onde está o comboio?"})
        with patch.object(recovered.translator, "_chat_json", chat):
            asyncio.run(recovered._process_pending_retranslations(job, "test recovery"))
        content = chat.await_args.args[1][1]["content"]
        self.assertEqual(json.loads(content[0]["text"])["visual_evidence"]["scene_summary"], "A railway station.")
        self.assertFalse(job.pending_retranslations)

    def test_model_rejection_preserves_the_subtitle_and_exposes_a_recovery_path(self) -> None:
        request = httpx.Request("POST", "http://127.0.0.1:1234/v1/chat/completions")
        response = httpx.Response(400, request=request)
        chat = AsyncMock(side_effect=httpx.HTTPStatusError("Image not supported", request=request, response=response))
        with patch.object(self.manager.translator, "_chat_json", chat):
            result = self.client.post(f"{self.path}/lines/1/retranslate", json={"visual_frame_id": "b2-t4900"})
        self.assertEqual(result.status_code, 502)
        self.assertIn("turn off the frame option", result.json()["detail"])
        self.assertEqual(self.job.translated_lines[1].text, "Onde está o trem?")
        self.assertEqual(chat.await_count, 1)
