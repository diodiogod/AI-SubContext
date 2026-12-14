"""Job controls must work before the scheduled worker starts."""

import asyncio
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import AsyncMock, patch

from pydantic import ValidationError

from app.config import TranslationSettings
from app.job_manager import JobManager
from app.models import JobStatus, SessionContext, SubtitleValidationIssue
from app.translator import BatchProcessingStats, ModelResponseError


SOURCE_SRT = "1\n00:00:01,000 --> 00:00:02,000\nHello there.\n"


class JobLifecycleTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp_dir = TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.state_file = Path(temp_dir.name) / "jobs.json"
        with patch.object(JobManager, "_default_state_file", return_value=self.state_file):
            self.manager = JobManager()
        self.settings = TranslationSettings(
            base_url="http://127.0.0.1:1234/v1",
            model="test-model",
            source_language="en",
            target_language="pt-BR",
            structured_context=False,
        )

    def create_job(self):
        return self.manager.create_job("sample.srt", "Sample", SOURCE_SRT, self.settings)

    async def test_dialogue_plan_survives_pause_and_restart(self):
        settings = self.settings.model_copy(update={"intelligent_batching": True, "batch_size": 10})
        source = "".join(
            f"{i}\n00:00:{i:02},000 --> 00:00:{i:02},850\nHello there.\n\n"
            for i in range(1, 18)
        )
        received = []

        async def translate(_settings, lines, _context, **kwargs):
            received.append([line.position for line in lines])
            if len(received) == 1:
                self.manager.request_pause(job.id)
            return lines, None, BatchProcessingStats()

        with patch.object(self.manager.translator, "translate_batch", side_effect=translate):
            job = self.manager.create_job("dialogue.srt", "Dialogue", source, settings)
            await self.manager.tasks[job.id]
        self.assertEqual(job.status, JobStatus.PAUSED)
        self.assertEqual(job.batch_ends, [8, 17])
        with patch.object(JobManager, "_default_state_file", return_value=self.state_file):
            manager = JobManager()
        restored = manager.get_job(job.id)
        self.assertEqual(restored.batch_lines(2)[0].position, 8)
        with patch.object(manager.translator, "translate_batch", side_effect=translate), \
                patch("app.job_manager.dialogue_ends", side_effect=AssertionError("replanned")):
            self.assertTrue(manager.resume(job.id))
            await manager.tasks[job.id]
        self.assertEqual(restored.status, JobStatus.COMPLETED)
        self.assertEqual(received, [list(range(8)), list(range(8, 17))])
        self.assertEqual(restored.batch_context_snapshots[1].start_position, 8)

    async def test_exhausted_response_recovery_persists_and_resumes_only_missing_cues(self):
        source = (SOURCE_SRT + "\n2\n00:00:03,000 --> 00:00:04,000\nTake this with you.\n"
                  "\n3\n00:00:05,000 --> 00:00:06,000\nRemove this cue.\n")
        expected = {0: "Olá, tudo bem?", 1: "Leve isto com você."}
        requests = []
        resuming = False

        async def chat(_settings, messages, schema_name, schema, log_event=None, attempt=None):
            payload = json.loads(messages[-1]["content"])
            positions = (
                [line["position"] for line in payload["lines"]]
                if "lines" in payload else [payload["line"]["position"]]
            )
            requests.append((schema_name, positions))
            if not resuming and attempt.stage == "initial":
                attempt.finish_reason = "length"
                attempt.output_token_limit = attempt.completion_tokens = 1800
                return {"translations": [{"position": 0, "text": expected[0]}]}
            if not resuming:
                raise ModelResponseError("No JSON object found in model response")
            self.assertEqual(positions, [1])
            self.assertNotIn("state_update", schema["properties"])
            return {"translations": [{"position": 1, "text": expected[1]}]}

        with patch.object(self.manager.translator, "_chat_json", side_effect=chat):
            job = self.manager.create_job("clip.srt", "Clip", source, self.settings)
            await self.manager.tasks[job.id]

        self.assertEqual(job.status, JobStatus.FAILED)
        self.assertIn("ran out of recovery attempts", job.error)
        self.assertEqual(job.current_batch, 0)
        self.assertEqual(job.translated_lines[0].text, expected[0])
        self.assertEqual(job.batch_context_snapshots[0].pending_response_positions, [1, 2])
        self.assertEqual(job.validation_stats.error_subtitles, 2)
        self.manager.update_translated_line(job.id, 2, "", "remove")
        for number in range(405):
            self.manager._append_log(job, "info", f"Later event {number}", save=False)
        self.manager._save_state()
        with patch.object(JobManager, "_default_state_file", return_value=self.state_file):
            manager = JobManager()
        recovered = manager.get_job(job.id)
        attempts = recovered.batch_context_snapshots[0].model_attempts
        self.assertEqual((attempts[0].finish_reason, attempts[0].missing_cues), ("length", 2))
        self.assertTrue(any(attempt.response_invalid for attempt in attempts))

        resuming = True
        with patch.object(manager.translator, "_chat_json", side_effect=chat):
            self.assertTrue(manager.resume(job.id))
            await manager.tasks[job.id]

        self.assertEqual(recovered.status, JobStatus.COMPLETED)
        self.assertEqual([line.text for line in recovered.translated_lines], [*expected.values(), ""])
        self.assertEqual(recovered.batch_context_snapshots[0].pending_response_positions, [])
        self.assertEqual(len(recovered.batch_context_snapshots[0].model_attempts), len(attempts) + 1)
        self.assertEqual(recovered.validation_stats.error_subtitles, 0)
        self.assertEqual(recovered.validation_stats.auto_fixed_subtitles, 1)
        self.assertIn("missing_output", next(issue for issue in recovered.validation_issues if issue.position == 1).original_reason_codes)

    def test_failed_state_write_keeps_the_saved_file_and_cleans_temporary_data(self):
        self.manager._save_state()
        previous = self.state_file.read_bytes()
        with patch("app.job_manager.os.fsync", side_effect=OSError("disk full")):
            with self.assertRaisesRegex(OSError, "disk full"):
                self.manager._save_state()
        self.assertEqual(self.state_file.read_bytes(), previous)
        self.assertEqual(list(self.state_file.parent.glob("tmp*")), [])

    async def test_failed_job_creation_leaves_no_worker_and_can_be_retried(self):
        with patch.object(self.manager, "_save_state", side_effect=OSError("disk full")):
            with self.assertRaisesRegex(OSError, "disk full"):
                self.create_job()
        await asyncio.sleep(0)
        self.assertEqual(self.manager.tasks, {})
        self.assertEqual(self.manager.jobs, {})

        retried = self.create_job()
        worker = self.manager.tasks[retried.id]
        self.assertTrue(self.manager.request_stop(retried.id))
        await asyncio.gather(worker, return_exceptions=True)

    async def test_stop_before_worker_starts_is_persisted_as_cancelled(self):
        job = self.create_job()
        worker = self.manager.tasks[job.id]

        self.assertTrue(self.manager.request_stop(job.id))
        await asyncio.gather(worker, return_exceptions=True)

        self.assertEqual(job.status, JobStatus.CANCELLED)
        self.assertIsNotNone(job.completed_at)
        self.assertNotIn(job.id, self.manager.tasks)
        with patch.object(JobManager, "_default_state_file", return_value=self.state_file):
            recovered = JobManager().get_job(job.id)
        self.assertEqual(recovered.status, JobStatus.CANCELLED)

    async def test_restart_honors_an_active_stop_before_cancellation_finishes(self):
        entered = asyncio.Event()

        async def translate(*args, **kwargs):
            entered.set()
            await asyncio.Future()

        with patch.object(self.manager.translator, "translate_batch", translate):
            job = self.create_job()
            worker = self.manager.tasks[job.id]
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                self.assertTrue(self.manager.request_stop(job.id))
                with patch.object(JobManager, "_default_state_file", return_value=self.state_file):
                    recovered = JobManager().get_job(job.id)
                self.assertEqual(recovered.status, JobStatus.CANCELLED)
                self.assertIsNotNone(recovered.completed_at)
                self.assertIsNone(recovered.task_name)
            finally:
                worker.cancel()
                await asyncio.gather(worker, return_exceptions=True)

    async def test_invalid_resume_overrides_leave_the_paused_job_unchanged(self):
        self.settings = self.settings.model_copy(update={"max_completion_tokens": 1800})
        job = self.create_job()
        worker = self.manager.tasks[job.id]
        self.manager.request_pause(job.id)
        await asyncio.gather(worker, return_exceptions=True)

        with self.assertRaises(ValidationError):
            self.manager.update_runtime_settings(job.id, {"request_timeout_seconds": 0, "max_completion_tokens": "2100"})

        self.assertEqual(job.status, JobStatus.PAUSED)
        self.assertEqual(job.settings.request_timeout_seconds, 120)
        self.assertEqual(job.settings.max_completion_tokens, 1800)
        self.assertNotIn(job.id, self.manager.tasks)

        self.assertTrue(self.manager.resume(job.id, {"max_completion_tokens": "2100", "batch_size": 1}))
        self.assertEqual(job.settings.max_completion_tokens, 2100)
        self.assertEqual(job.settings.batch_size, 10)
        worker = self.manager.tasks[job.id]
        self.manager.request_stop(job.id)
        await asyncio.gather(worker, return_exceptions=True)

    async def test_pause_and_resume_before_start_runs_only_one_worker(self):
        entered = asyncio.Event()
        release = asyncio.Event()

        async def translate_batch(_settings, source_lines, _context, **_kwargs):
            entered.set()
            await release.wait()
            translated = [line.model_copy(update={"text": "Olá."}) for line in source_lines]
            return translated, None, BatchProcessingStats()

        translate = AsyncMock(side_effect=translate_batch)
        with patch.object(self.manager.translator, "translate_batch", translate):
            job = self.create_job()
            original_worker = self.manager.tasks[job.id]
            self.assertTrue(self.manager.request_pause(job.id))
            self.assertTrue(self.manager.resume(job.id))
            resumed_worker = self.manager.tasks[job.id]
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                self.assertEqual(translate.await_count, 1)
                self.assertIs(self.manager.tasks[job.id], resumed_worker)
            finally:
                release.set()
                await asyncio.gather(original_worker, resumed_worker, return_exceptions=True)

        self.assertEqual(job.status, JobStatus.COMPLETED)
        self.assertNotIn(job.id, self.manager.tasks)

    async def test_revision_queued_during_final_validation_is_applied_before_pause(self):
        entered = asyncio.Event()
        release = asyncio.Event()

        async def adjudicate(_job, force=False):
            if force:
                entered.set()
                await release.wait()

        async def revise(_settings, _source, target, _context, **_kwargs):
            return target.model_copy(update={"text": "Revisado."}), BatchProcessingStats()

        async def translate(_settings, lines, _context, **_kwargs):
            return [lines[0].model_copy(update={"text": "Olá."})], None, BatchProcessingStats()

        with (
            patch.object(self.manager, "_adjudicate_deferred_unchanged", adjudicate),
            patch.object(self.manager.translator, "translate_batch", translate),
            patch.object(self.manager.translator, "retranslate_line", revise),
        ):
            job = self.create_job()
            worker = self.manager.tasks[job.id]
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                _, queued = await self.manager.request_line_retranslation(job.id, 0)
                self.assertTrue(queued)
                self.assertTrue(self.manager.request_pause(job.id))
            finally:
                release.set()
                await worker
            self.assertEqual(job.status, JobStatus.PAUSED)
            self.assertEqual(job.pending_retranslations, [])
            self.assertEqual(job.translated_lines[0].text, "Revisado.")
            self.assertTrue(self.manager.resume(job.id))
            await self.manager.tasks[job.id]
            self.assertEqual(job.status, JobStatus.COMPLETED)
            self.assertIn("Revisado.", job.translated_srt)

    async def test_paused_review_can_resume_validation(self):
        translated = "1\n00:00:01,000 --> 00:00:02,000\nBom dia para você.\n"
        job = self.manager.create_review_job("source.srt", "translated.srt", "Review", SOURCE_SRT, translated, self.settings)
        worker = self.manager.tasks[job.id]
        await asyncio.sleep(0)
        self.assertEqual(job.status, JobStatus.PROCESSING)
        self.assertTrue(self.manager.request_pause(job.id))
        await worker
        self.assertEqual(job.status, JobStatus.PAUSED)

        self.assertTrue(self.manager.resume(job.id))
        await self.manager.tasks[job.id]
        self.assertEqual(job.status, JobStatus.COMPLETED)
        self.assertEqual(job.progress, 100)

    async def test_context_edit_during_a_model_call_reaches_the_next_batch(self):
        entered = asyncio.Event()
        release = asyncio.Event()
        received_cards = []
        edited = SessionContext(scene_context="The passengers are waiting outside.")
        initial = SessionContext(scene_context="They enter the station.")

        async def translate_batch(_settings, source_lines, context, **kwargs):
            received_cards.append(context)
            if kwargs["batch_index"] == 1:
                entered.set()
                await release.wait()
            translated = [line.model_copy(update={"text": "Olá."}) for line in source_lines]
            return translated, SessionContext(scene_context="The model guessed the scene."), BatchProcessingStats()

        source = SOURCE_SRT + "\n2\n00:00:03,000 --> 00:00:04,000\nA second cue.\n"
        settings = self.settings.model_copy(update={"structured_context": True, "batch_size": 1})
        with patch.object(self.manager.translator, "translate_batch", AsyncMock(side_effect=translate_batch)):
            job = self.manager.create_job("sample.srt", "Sample", source, settings)
            self.assertTrue(self.manager.update_context(job.id, initial))
            worker = self.manager.tasks[job.id]
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                self.assertTrue(self.manager.update_context(job.id, edited))
                self.assertIsNotNone(self.manager.update_batch_context_snapshot(job.id, 1, edited))
            finally:
                release.set()
                await worker

        self.assertEqual(job.status, JobStatus.COMPLETED)
        self.assertEqual(received_cards, [initial, edited])
        self.assertEqual(job.batch_context_snapshots[0].input_context, edited)

    async def test_manual_line_edits_survive_live_recovery_and_later_batches(self):
        entered = asyncio.Event()
        release = asyncio.Event()
        during_recovery = []

        async def translate_batch(_settings, source_lines, _context, **kwargs):
            line = source_lines[0].model_copy(update={"text": "Proposta automática."})
            issue = SubtitleValidationIssue(position=line.position, status="error")
            if kwargs["batch_index"] == 1:
                kwargs["partial_update"]([line], [], "checking translation", [])
                entered.set()
                await release.wait()
                retried = line.model_copy(update={"text": "Outra proposta automática."})
                kwargs["partial_update"]([retried], [issue], "recovery complete", [line.position])
                during_recovery.extend(item.text for item in job.translated_lines)
            return [line], None, BatchProcessingStats(error_count=1, issues=[issue])

        source = SOURCE_SRT + "\n2\n00:00:03,000 --> 00:00:04,000\nA second cue.\n"
        settings = self.settings.model_copy(update={"batch_size": 1})
        with patch.object(self.manager.translator, "translate_batch", AsyncMock(side_effect=translate_batch)):
            job = self.manager.create_job("sample.srt", "Sample", source, settings)
            worker = self.manager.tasks[job.id]
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                self.manager.update_translated_line(job.id, 0, "Primeira edição manual.")
                self.manager.update_translated_line(job.id, 1, "Segunda edição manual.")
            finally:
                release.set()
                await worker

        expected = ["Primeira edição manual.", "Segunda edição manual."]
        self.assertEqual(during_recovery, expected)
        self.assertEqual([line.text for line in job.translated_lines], expected)
        self.assertEqual([issue.status for issue in job.validation_issues], ["manual_fixed", "manual_fixed"])
        self.assertEqual(job.validation_stats.error_subtitles, 0)
        self.assertEqual(job.validation_stats.manual_fixed_subtitles, 2)
        for text in expected:
            self.assertIn(text, job.translated_srt)

    async def test_retranslation_does_not_overwrite_a_subtitle_saved_while_waiting(self):
        entered = asyncio.Event()
        release = asyncio.Event()

        async def retranslate(_settings, _source, target, _context, **_kwargs):
            entered.set()
            await release.wait()
            return target.model_copy(update={"text": "Proposta automática."}), BatchProcessingStats()

        job = self.create_job()
        worker = self.manager.tasks[job.id]
        self.manager.request_stop(job.id)
        await asyncio.gather(worker, return_exceptions=True)
        self.manager.update_translated_line(job.id, 0, "Edição inicial.")

        with patch.object(self.manager.translator, "retranslate_line", AsyncMock(side_effect=retranslate)):
            request = asyncio.create_task(self.manager.request_line_retranslation(job.id, 0))
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                self.manager.update_translated_line(job.id, 0, "Edição mais recente.")
            finally:
                release.set()
                await asyncio.gather(request, return_exceptions=True)

        self.assertEqual(job.translated_lines[0].text, "Edição mais recente.")
        self.assertIn("Edição mais recente.", job.translated_srt)

    async def test_failed_queued_retranslation_does_not_abort_other_revisions_or_export(self):
        async def translate_batch(_settings, source_lines, _context, **_kwargs):
            lines = [line.model_copy(update={"text": "Tradução inicial."}) for line in source_lines]
            return lines, None, BatchProcessingStats()

        source = SOURCE_SRT + "\n2\n00:00:03,000 --> 00:00:04,000\nA second cue.\n"
        job = self.manager.create_job("sample.srt", "Sample", source, self.settings)
        revised = job.original_lines[1].model_copy(update={"text": "Segunda versão."})
        retranslate = AsyncMock(side_effect=[RuntimeError("Model unavailable"), (revised, BatchProcessingStats())])
        with (
            patch.object(self.manager.translator, "translate_batch", AsyncMock(side_effect=translate_batch)),
            patch.object(self.manager.translator, "retranslate_line", retranslate),
        ):
            await self.manager.request_line_retranslation(job.id, 0)
            await self.manager.request_line_retranslation(job.id, 1)
            await self.manager.tasks[job.id]

        self.assertEqual(retranslate.await_count, 2)
        self.assertEqual(job.status, JobStatus.COMPLETED)
        self.assertEqual(job.pending_retranslations, [])
        self.assertEqual([line.text for line in job.translated_lines], ["Tradução inicial.", "Segunda versão."])
        self.assertTrue(any("Model unavailable" in entry.message for entry in job.logs))
