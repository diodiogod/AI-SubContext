from __future__ import annotations

import asyncio
import json
import os
import time
from collections import Counter
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile

from app.batching import dialogue_ends
from app.subtitle_formatting import restore_recovery_layout
from app.speakers import DialogueEvidence, prepare as prepare_speakers
from app.models import (
    BatchContextSnapshot,
    BatchModelAttempt,
    BatchTimingSample,
    JobLogEntry,
    JobStatus,
    QueuedLineRetranslation,
    ReloadJobFile,
    ReloadJobReferenceFile,
    ReloadJobResponse,
    ReloadJobVideo,
    ReferenceSubtitleTrack,
    SessionContext,
    StoredReferenceUpload,
    SubtitleLine,
    SubtitleValidationIssue,
    TranslationJob,
    VisualFrameRecord,
    VisualFrameLineDetail,
    VisualQuestion,
    VisualSceneContext,
)
from app.srt_utils import (
    align_reference_track,
    align_review_subtitle_positions,
    compose_review_srt,
    compose_translated_srt,
    parse_srt_text,
    parse_uploaded_srt,
    strip_ai_disclosure_line,
    timestamp_to_milliseconds,
)
from app.translator import (
    BatchProcessingStats,
    ModelResponseError,
    OpenAICompatibleTranslator,
    ReviewPauseRequested,
    TranslationStopRequested,
    _language_prompt_label,
    _line_looks_untranslated,
    _looks_like_ambiguous_unchanged_fragment,
    _looks_like_unchanged_proper_name,
    _validate_translated_batch,
)
from app.vision import ExtractedVisualFrame, VideoFrameProvider, visual_rejection_reason, build_visual_scene_windows, validate_visual_doubts


class DuplicateActiveJobError(RuntimeError):
    def __init__(self, job: TranslationJob):
        self.job = job
        super().__init__(f"An active job already exists for this subtitle: {job.id}")


class VisualContextReuseError(RuntimeError):
    pass


class LineRetranslationSupersededError(RuntimeError):
    pass


class VisualCueUnavailableError(RuntimeError):
    pass


class JobManager:
    def __init__(self) -> None:
        self.jobs: dict[str, TranslationJob] = {}
        self.tasks: dict[str, asyncio.Task] = {}
        self.translator = OpenAICompatibleTranslator()
        self.state_file = self._default_state_file()
        self.video_dir = self.state_file.parent / "videos"
        self.vision = VideoFrameProvider(self.state_file.parent / "vision_cache")
        self._load_state()

    def _default_state_file(self) -> Path:
        project_root = Path(__file__).resolve().parent.parent
        data_dir = project_root / "data"
        data_dir.mkdir(parents=True, exist_ok=True)
        return data_dir / "jobs.json"

    def _delete_job_video(self, job: TranslationJob) -> None:
        if not job.video_path or not job.video_managed:
            return
        try:
            video_path = Path(job.video_path).resolve()
            video_dir = self.video_dir.resolve()
            if video_path.parent == video_dir:
                video_path.unlink(missing_ok=True)
        except OSError:
            return

    def _save_state(self) -> None:
        payload = {
            "jobs": [job.model_dump(mode="json") for job in self.jobs.values()],
        }

        self.state_file.parent.mkdir(parents=True, exist_ok=True)
        temp_path = None
        try:
            with NamedTemporaryFile("w", delete=False, dir=self.state_file.parent, encoding="utf-8") as tmp:
                temp_path = Path(tmp.name)
                json.dump(payload, tmp, ensure_ascii=False, indent=2)
                tmp.flush()
                os.fsync(tmp.fileno())
            temp_path.replace(self.state_file)
        finally:
            if temp_path is not None:
                temp_path.unlink(missing_ok=True)

    def _recover_job_after_restart(self, job: TranslationJob) -> TranslationJob:
        retained_issues: list[SubtitleValidationIssue] = []
        for issue in job.validation_issues:
            false_positive = (
                "unchanged_from_source" in issue.reason_codes
                and _looks_like_unchanged_proper_name(
                    issue.source_text,
                    issue.translated_text,
                    job.session_context,
                )
            )
            if false_positive:
                continue
            retained_issues.append(issue)
        job.validation_issues = retained_issues
        self._sync_validation_counts(job)

        for frame in job.visual_frames:
            if frame.status == "pending":
                frame.status = "failed"
        if job.status in {JobStatus.PROCESSING, JobStatus.QUEUED}:
            if job.stop_requested:
                self._mark_job_stopped(job)
            else:
                job.status = JobStatus.PAUSED
                job.message = "Recovered after restart; resume to continue"
            job.pause_requested = False
            job.task_name = None
        elif job.status == JobStatus.PAUSED:
            job.message = job.message or "Paused and ready to resume"
        job.completed_at = job.completed_at if job.status in {JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED} else None
        job.active_batch_index = None
        job.active_batch_positions = []
        job.active_recovery_positions = []
        return job

    def _load_state(self) -> None:
        if not self.state_file.exists():
            return

        try:
            payload = json.loads(self.state_file.read_text(encoding="utf-8"))
            jobs = payload.get("jobs") or []
            for raw_job in jobs:
                try:
                    job = TranslationJob.model_validate(raw_job)
                    job = self._recover_job_after_restart(job)
                    self.jobs[job.id] = job
                except Exception:
                    continue
        except Exception:
            return

    def list_jobs(self) -> list[TranslationJob]:
        return sorted(self.jobs.values(), key=lambda job: job.created_at, reverse=True)

    def get_job(self, job_id: str) -> TranslationJob | None:
        return self.jobs.get(job_id)

    def build_reload_payload(self, job_id: str) -> ReloadJobResponse | None:
        job = self.jobs.get(job_id)
        if job is None:
            return None

        warnings: list[str] = []
        source_filename = job.source_filename or ""
        if not source_filename:
            if job.job_kind == "review":
                source_filename = "source.srt"
                warnings.append("This older review job did not preserve the original source filename, so a generic name was used.")
            else:
                source_filename = job.filename or "source.srt"
        translated_file = None
        if job.job_kind == "review":
            translated_content = job.translated_srt or ""
            if translated_content:
                translated_file = ReloadJobFile(
                    filename=job.filename or "translated.srt",
                    content=translated_content,
                )
            else:
                warnings.append("The translated review subtitle is no longer stored for this job.")

        reference_files = [
            ReloadJobReferenceFile(
                filename=item.filename or "reference.srt",
                language=item.language,
                content=item.content,
            )
            for item in job.reference_uploads
            if item.content
        ]
        if job.reference_tracks and not reference_files:
            warnings.append("Reference subtitle uploads were not stored for this older job, so they could not be reloaded.")

        video_available = bool(job.video_filename and job.video_path and Path(job.video_path).is_file())
        if job.video_filename and not video_available:
            warnings.append("The original video file is no longer available, so visual features will need a new upload.")

        return ReloadJobResponse(
            job_id=job.id,
            job_kind=job.job_kind,
            title=job.title,
            settings=job.settings,
            source_file=ReloadJobFile(
                filename=source_filename,
                content=job.original_srt,
            ),
            translated_file=translated_file,
            reference_files=reference_files,
            video_file=ReloadJobVideo(
                filename=job.video_filename or "",
                available=video_available,
            ),
            visual_context_available=bool(job.visual_scene_contexts),
            visual_context_count=len(job.visual_scene_contexts),
            warnings=warnings,
        )

    def _append_log(
        self,
        job: TranslationJob,
        level: str,
        message: str,
        batch_index: int | None = None,
        save: bool = True,
    ) -> None:
        job.logs.append(
            JobLogEntry(
                level=level,
                message=message,
                batch_index=batch_index,
            )
        )
        if save:
            self._save_state()

    def _apply_validation_stats(self, job: TranslationJob, stats, manual_positions: set[int]) -> None:
        issues = [issue for issue in stats.issues if issue.position not in manual_positions]
        resolved_positions = set(job.active_batch_positions) - manual_positions - {issue.position for issue in issues}
        job.validation_issues = [issue for issue in job.validation_issues if issue.position not in resolved_positions]
        job.validation_stats.retried_batches += int(getattr(stats, "retried_batches", 0) or 0)
        job.validation_stats.split_batches += int(getattr(stats, "split_batches", 0) or 0)
        self._merge_validation_issues(job, issues)
        self._sync_validation_counts(job)

    @staticmethod
    def _sync_validation_counts(job: TranslationJob) -> None:
        counts = Counter(issue.status for issue in job.validation_issues)
        job.validation_stats.suspicious_subtitles = counts["suspect"]
        job.validation_stats.error_subtitles = counts["error"]
        job.validation_stats.auto_fixed_subtitles = counts["auto_fixed"]
        job.validation_stats.manual_fixed_subtitles = counts["manual_fixed"]

    def _merge_batch_lines(self, job: TranslationJob, lines: list[SubtitleLine]) -> set[int]:
        manual_positions = {issue.position for issue in job.validation_issues if issue.status == "manual_fixed"}
        translated_by_position = {line.position: line for line in job.translated_lines}
        translated_by_position.update((line.position, line) for line in lines if line.position not in manual_positions)
        job.translated_lines = [translated_by_position[position] for position in sorted(translated_by_position)]
        return manual_positions

    async def _apply_adaptive_vision(
        self,
        job: TranslationJob,
        batch_index: int,
        batch_lines: list[SubtitleLine],
        translated_lines: list[SubtitleLine],
        session_context: SessionContext | None,
        stats,
    ) -> list[SubtitleLine]:
        doubts = list(getattr(stats, "visual_doubts", []) or [])
        if not doubts:
            return translated_lines

        job.vision_stats.doubts_requested += len(doubts)
        approved, rejected = validate_visual_doubts(
            doubts,
            batch_lines,
            max_doubts=job.settings.vision_max_doubts,
            translated_lines=translated_lines,
        )
        job.vision_stats.doubts_approved += len(approved)
        job.vision_stats.doubts_rejected += len(rejected)
        started = time.monotonic()
        records = {}
        sources = {line.position: line for line in batch_lines}
        approved_ids = {id(d) for d in approved}
        for doubt in doubts:
            source = sources.get(doubt.position)
            accepted = id(doubt) in approved_ids
            reason = "" if accepted else (
                visual_rejection_reason(doubt, source.text if source else "")
                or "Outside the batch limit or failed validation"
            )
            record = VisualQuestion(
                position=doubt.position, category=doubt.category, batch_index=batch_index,
                question=doubt.question[:500], source_text=source.text if source else "",
                provisional_translation=doubt.current_translation,
                alternative_translation=doubt.alternative_translation, translation_impact=doubt.translation_impact,
                status="pending" if accepted else "rejected", reason=reason,
            )
            job.visual_questions.append(record)
            if accepted:
                records[doubt.position] = record
            self._append_log(job, "info",
                f"Visual question ({record.status}) · line {doubt.position + 1} "
                f"{source.start_time if source else ''} · {record.question} {reason}".strip(),
                batch_index=batch_index, save=False)
        if rejected:
            self._append_log(
                job,
                "info",
                f"Rejected {len(rejected)} visual doubt(s) that exceeded limits or failed validation",
                batch_index=batch_index,
                save=False,
            )
        if not approved:
            return translated_lines

        frames = []
        try:
            frames = await self.vision.extract_for_doubts(
                job.id,
                job.video_path,
                batch_index,
                batch_lines,
                approved,
                max_frames=job.settings.vision_max_frames,
                max_side=job.settings.vision_frame_max_side,
            )
            if not frames:
                raise RuntimeError("No usable frames were selected")
            framed_positions = {
                position for frame in frames for position in frame.related_positions
            }
            unframed = [
                doubt for doubt in approved if doubt.position not in framed_positions
            ]
            if unframed:
                for doubt in unframed:
                    records[doubt.position].status = "rejected"
                    records[doubt.position].reason = "No frame selected"
                job.vision_stats.doubts_approved -= len(unframed)
                job.vision_stats.doubts_rejected += len(unframed)
                approved = [
                    doubt for doubt in approved if doubt.position in framed_positions
                ]
                self._append_log(
                    job,
                    "info",
                    f"Rejected {len(unframed)} visual doubt(s) because no frame was selected for them",
                    batch_index=batch_index,
                    save=False,
                )
            if not approved:
                return translated_lines
            job.vision_stats.clarification_requests += 1
            for doubt in approved:
                records[doubt.position].frame_count = sum(doubt.position in f.related_positions for f in frames)
            before = {line.position: line.text for line in translated_lines}
            self._record_visual_frames(
                job,
                batch_index,
                frames,
                approved,
                batch_lines,
                before,
                before,
                [],
                [],
                status="pending",
            )
            self._save_state()
            revised_lines, observations = await self.translator.clarify_visual_doubts(
                job.settings,
                batch_lines,
                translated_lines,
                session_context,
                approved,
                frames,
                dialogue=DialogueEvidence(job.original_lines, job.speaker_analysis) if job.speaker_analysis else None,
                log_event=lambda level, message: self._append_log(
                    job,
                    level,
                    message,
                    batch_index=batch_index,
                ),
            )
            source_by_position = {line.position: line for line in batch_lines}
            provisional_by_position = {line.position: line for line in translated_lines}
            validated_lines: list[SubtitleLine] = []
            rejected_revisions = 0
            for line in revised_lines:
                provisional = provisional_by_position.get(line.position, line)
                source = source_by_position.get(line.position)
                if source is None or line.text == provisional.text:
                    validated_lines.append(line)
                    continue
                validation = _validate_translated_batch(
                    job.settings,
                    [source],
                    [line],
                    session_context,
                )
                untranslated = _line_looks_untranslated(
                    source.text,
                    line.text,
                    session_context,
                ) and not _looks_like_unchanged_proper_name(
                    source.text,
                    line.text,
                    session_context,
                )
                unchanged_source = (
                    " ".join(source.text.split()).strip().casefold()
                    == " ".join(line.text.split()).strip().casefold()
                    and not _looks_like_unchanged_proper_name(
                        source.text,
                        line.text,
                        session_context,
                    )
                )
                if (
                    unchanged_source
                    or untranslated
                    or validation.failed
                    or validation.suspicious_positions
                ):
                    validated_lines.append(provisional)
                    rejected_revisions += 1
                else:
                    validated_lines.append(line)
            revised_lines = validated_lines
            decisions = {item.position: item for item in observations or []}
            final = {line.position: line.text for line in revised_lines}
            for doubt in approved:
                record = records[doubt.position]
                decision = decisions.get(doubt.position)
                record.answer = decision.answer if decision else ""
                record.confidence = decision.confidence if decision else "unknown"
                record.final_translation = final.get(doubt.position, before.get(doubt.position, ""))
                record.revised = record.final_translation != before.get(doubt.position, "")
                record.status = "revised" if record.revised else "unchanged"
                record.elapsed_seconds = round(time.monotonic() - started, 2)
                self._append_log(job, "info",
                    f"Visual answer · line {doubt.position + 1} · {record.answer or 'No answer'} "
                    f"({record.confidence} confidence) · {record.status} · {record.elapsed_seconds}s",
                    batch_index=batch_index, save=False)
            if rejected_revisions:
                self._append_log(
                    job,
                    "warn",
                    f"Rejected {rejected_revisions} visual revision(s) that failed translation validation",
                    batch_index=batch_index,
                    save=False,
                )
            revised_count = sum(
                1
                for line in revised_lines
                if line.position in before and line.text != before[line.position]
            )
            revised_positions = [
                line.position
                for line in revised_lines
                if line.position in before and line.text != before[line.position]
            ]
            job.vision_stats.lines_revised += revised_count
            if observations:
                job.visual_observations.extend(observations)
                job.visual_observations = job.visual_observations[-200:]
            self._record_visual_frames(
                job,
                batch_index,
                frames,
                approved,
                batch_lines,
                before,
                {line.position: line.text for line in revised_lines},
                observations,
                revised_positions,
                status="used",
            )
            self._append_log(
                job,
                "info",
                f"Visual clarification completed; revised {revised_count}/{len(approved)} requested line(s)",
                batch_index=batch_index,
                save=False,
            )
            return revised_lines
        except Exception as exc:
            job.vision_stats.clarification_failures += 1
            for record in records.values():
                if record.status == "pending":
                    record.status = "failed"
                    record.reason = type(exc).__name__
                    record.elapsed_seconds = round(time.monotonic() - started, 2)
            if frames:
                self._record_visual_frames(
                    job,
                    batch_index,
                    frames,
                    approved,
                    batch_lines,
                    {line.position: line.text for line in translated_lines},
                    {line.position: line.text for line in translated_lines},
                    [],
                    [],
                    status="failed",
                )
            self._append_log(
                job,
                "warn",
                f"Visual clarification failed; keeping provisional translations: {exc}",
                batch_index=batch_index,
                save=False,
            )
            return translated_lines

    def _visual_contexts_for_lines(
        self,
        job: TranslationJob,
        batch_lines: list[SubtitleLine],
    ) -> list[VisualSceneContext]:
        if not batch_lines or not job.visual_scene_contexts:
            return []
        start_position = batch_lines[0].position
        end_position = batch_lines[-1].position
        return [
            context
            for context in job.visual_scene_contexts
            if context.end_position >= start_position
            and context.start_position <= end_position
        ]

    @staticmethod
    def _is_scene_frame(frame: VisualFrameRecord) -> bool:
        return "scene_context" in frame.categories or frame.id.startswith("b-")

    @staticmethod
    def _recover_scene_frame(scene: VisualSceneContext, frame_id: str) -> VisualFrameRecord | None:
        # Older jobs kept the newest frame records even though earlier JPEGs
        # and their IDs in completed scene guides were still saved.
        prefix = f"b-{scene.scene_index}-t"
        timestamp = frame_id.removeprefix(prefix)
        if timestamp == frame_id or not timestamp.isascii() or not timestamp.isdecimal():
            return None
        return VisualFrameRecord(
            id=frame_id,
            batch_index=scene.scene_index,
            timestamp_ms=int(timestamp),
            categories=["scene_context"],
            status="scene",
        )

    def visual_frame_path(self, job: TranslationJob, frame: VisualFrameRecord) -> Path:
        cache_batch = -frame.batch_index if self._is_scene_frame(frame) else frame.batch_index
        return self.vision.frame_path(job.id, cache_batch, frame.timestamp_ms)

    def get_visual_frame(self, job: TranslationJob, frame_id: str) -> VisualFrameRecord | None:
        recorded = next((frame for frame in job.visual_frames if frame.id == frame_id), None)
        if recorded is not None:
            return recorded
        for scene in job.visual_scene_contexts:
            if frame_id in scene.frame_ids:
                return self._recover_scene_frame(scene, frame_id)
        return None

    def visual_cue_ranges(self, job: TranslationJob) -> list[list[int]]:
        positions = {position for frame in job.visual_frames for position in frame.related_positions}
        ranges = sorted(
            [(position, position) for position in positions]
            + [(scene.start_position, scene.end_position) for scene in job.visual_scene_contexts if scene.frame_ids]
        )
        merged: list[list[int]] = []
        for start, end in ranges:
            if merged and start <= merged[-1][1] + 1:
                merged[-1][1] = max(merged[-1][1], end)
            else:
                merged.append([start, end])
        return merged

    def _visual_frames_for_line(
        self, job: TranslationJob, line: SubtitleLine,
    ) -> dict[str, tuple[VisualFrameRecord, VisualSceneContext | None]]:
        scenes = {
            frame_id: scene
            for scene in self._visual_contexts_for_lines(job, [line])
            for frame_id in scene.frame_ids
        }
        frames = {
            frame.id: (frame, scenes.get(frame.id))
            for frame in job.visual_frames
            if frame.id in scenes or line.position in frame.related_positions
        }
        for frame_id, scene in scenes.items():
            if frame_id not in frames and (frame := self._recover_scene_frame(scene, frame_id)):
                frames[frame_id] = (frame, scene)
        return frames

    @staticmethod
    def _visual_observation_for_line(frame: VisualFrameRecord, position: int) -> dict[str, str]:
        detail = next((detail for detail in frame.details if detail.position == position), None)
        if detail is None:
            return {}
        return {"question": detail.question, "answer": detail.answer, "confidence": detail.confidence}

    def line_visual_cues(self, job: TranslationJob, position: int) -> list[dict] | None:
        source = self._line_by_position(job.original_lines, position)
        if source is None:
            return None
        midpoint = (timestamp_to_milliseconds(source.start_time) + timestamp_to_milliseconds(source.end_time)) // 2
        frames = sorted(
            self._visual_frames_for_line(job, source).values(),
            key=lambda item: (
                self._is_scene_frame(item[0]),
                abs(item[0].timestamp_ms - midpoint),
                item[0].timestamp_ms,
            ),
        )
        return [
            {
                "id": frame.id,
                "timestamp_ms": frame.timestamp_ms,
                "kind": "scene" if self._is_scene_frame(frame) else "line",
                "scene_summary": scene.summary if scene else "",
                "observation": self._visual_observation_for_line(frame, position),
                "available": self.visual_frame_path(job, frame).is_file(),
            }
            for frame, scene in frames
        ]

    def _line_visual_input(
        self, job: TranslationJob, source: SubtitleLine, frame_id: str,
    ) -> tuple[ExtractedVisualFrame, dict]:
        selected = self._visual_frames_for_line(job, source).get(frame_id)
        if selected is not None:
            frame, scene = selected
            path = self.visual_frame_path(job, frame)
            if path.is_file():
                evidence = {}
                if scene and scene.summary:
                    evidence["scene_summary"] = scene.summary
                observation = self._visual_observation_for_line(frame, source.position)
                if observation.get("answer"):
                    evidence["observation"] = observation
                return ExtractedVisualFrame(frame.id, path, frame.timestamp_ms, [source.position]), evidence
        raise VisualCueUnavailableError(
            "This frame is unavailable for the selected subtitle. Choose another frame or turn off the frame option."
        )

    async def _build_visual_scene_contexts(self, job: TranslationJob) -> None:
        scenes = build_visual_scene_windows(job.original_lines)
        if not scenes:
            return
        self._append_log(
            job,
            "info",
            f"Building visual scene context from {len(scenes)} scene window(s)",
            save=False,
        )
        job.vision_stats.scene_cards_total = len(scenes)
        completed = {item.scene_index: item for item in job.visual_scene_contexts}
        previous_scene: VisualSceneContext | None = None
        for scene in scenes:
            if job.stop_requested:
                raise TranslationStopRequested("Translation stopped by user")
            if job.pause_requested and job.visual_scene_contexts:
                break
            if scene.scene_index in completed:
                previous_scene = completed[scene.scene_index]
                continue
            try:
                job.message = f"Preparing visual scene guide {scene.scene_index}/{len(scenes)}"
                job.context_activity = job.message
                frames = await self.vision.extract_for_scene(
                    job.id,
                    job.video_path,
                    scene,
                    frame_count=job.settings.visual_scene_frames,
                    max_side=job.settings.visual_scene_frame_max_side,
                )
                existing = {item.id: item for item in job.visual_frames}
                for frame in frames:
                    existing[frame.id] = VisualFrameRecord(
                        id=frame.id,
                        batch_index=scene.scene_index,
                        timestamp_ms=frame.timestamp_ms,
                        related_positions=list(frame.related_positions),
                        categories=["scene_context"],
                        status="pending",
                    )
                job.visual_frames = sorted(
                    existing.values(),
                    key=lambda item: (item.timestamp_ms, item.batch_index),
                )
                self._save_state()
                context = await self.translator.analyze_visual_scene(
                    job.settings,
                    scene.scene_index,
                    scene.lines,
                    job.session_context,
                    previous_scene,
                    frames,
                    log_event=lambda level, message, scene_no=scene.scene_index: self._append_log(
                        job,
                        level,
                        message,
                        batch_index=None,
                    ),
                )
                job.visual_scene_contexts.append(context)
                job.visual_scene_contexts.sort(key=lambda item: item.scene_index)
                for frame in job.visual_frames:
                    if frame.id in context.frame_ids:
                        frame.status = "scene"
                job.vision_stats.scene_cards_created += 1
                previous_scene = context
                job.message = f"Prepared visual scene guide {scene.scene_index}/{len(scenes)}"
                self._append_log(
                    job,
                    "info",
                    f"Visual scene {scene.scene_index}/{len(scenes)} ready",
                    save=False,
                )
                self._save_state()
            except TranslationStopRequested:
                raise
            except Exception as exc:
                job.vision_stats.scene_context_failures += 1
                for frame in job.visual_frames:
                    if frame.batch_index == scene.scene_index and frame.status == "pending":
                        frame.status = "failed"
                self._append_log(
                    job,
                    "warn",
                    f"Visual scene {scene.scene_index} failed and will be skipped: {exc}",
                    save=False,
                )
                self._save_state()
        job.message = f"Visual scene guides ready: {len(job.visual_scene_contexts)}/{len(scenes)}"

    def _record_visual_frames(
        self,
        job: TranslationJob,
        batch_index: int,
        frames,
        doubts,
        batch_lines: list[SubtitleLine],
        provisional_by_position: dict[int, str],
        final_by_position: dict[int, str],
        observations,
        revised_positions: list[int],
        status: str,
    ) -> None:
        category_by_position = {doubt.position: doubt.category for doubt in doubts}
        doubt_by_position = {doubt.position: doubt for doubt in doubts}
        source_by_position = {line.position: line.text for line in batch_lines}
        observation_by_position = {item.position: item for item in observations}
        existing = {frame.id: frame for frame in job.visual_frames}
        for frame in frames:
            categories = list(
                dict.fromkeys(
                    category_by_position[position]
                    for position in frame.related_positions
                    if position in category_by_position
                )
            )
            details: list[VisualFrameLineDetail] = []
            for position in frame.related_positions:
                doubt = doubt_by_position.get(position)
                if doubt is None:
                    continue
                observation = observation_by_position.get(position)
                details.append(
                    VisualFrameLineDetail(
                        position=position,
                        category=doubt.category,
                        question=doubt.question,
                        alternative_translation=doubt.alternative_translation,
                        translation_impact=doubt.translation_impact,
                        source_text=source_by_position.get(position, ""),
                        provisional_translation=provisional_by_position.get(position, ""),
                        final_translation=final_by_position.get(position, ""),
                        answer=observation.answer if observation else "",
                        confidence=observation.confidence if observation else "unknown",
                        revised=position in revised_positions,
                    )
                )
            existing[frame.id] = VisualFrameRecord(
                id=frame.id,
                batch_index=batch_index,
                timestamp_ms=frame.timestamp_ms,
                related_positions=list(frame.related_positions),
                categories=categories,
                revised_positions=[
                    position for position in frame.related_positions if position in revised_positions
                ],
                details=details,
                status=status,
            )
        job.visual_frames = sorted(
            existing.values(),
            key=lambda frame: (frame.timestamp_ms, frame.batch_index),
        )

    def _merge_validation_issues(self, job: TranslationJob, issues) -> None:
        if not issues:
            return
        existing = {issue.position: issue for issue in job.validation_issues}
        for issue in issues:
            previous = existing.get(issue.position)
            if previous is not None and previous is not issue:
                issue.original_reason_codes = self._original_issue_reasons(previous, issue.original_reason_codes)
            issue.notes = self._notes_with_previous_context(
                previous,
                issue.status,
                list(issue.notes or []),
            )
            existing[issue.position] = issue
        job.validation_issues = [existing[position] for position in sorted(existing)]
        self._sync_validation_counts(job)

    @staticmethod
    def _original_issue_reasons(previous: SubtitleValidationIssue, current: list[str]) -> list[str]:
        original = previous.original_reason_codes
        if not original and previous.status in {"suspect", "error"}:
            original = previous.reason_codes
        return list(dict.fromkeys([*original, *current]))

    def _notes_with_previous_context(
        self,
        previous_issue: SubtitleValidationIssue | None,
        status: str,
        notes: list[str],
    ) -> list[str]:
        merged: list[str] = []
        seen: set[str] = set()

        def add_note(value: str) -> None:
            note = str(value or "").strip()
            if not note or note in seen:
                return
            seen.add(note)
            merged.append(note)

        for note in notes:
            add_note(note)

        # When a retry fixes a previously flagged subtitle, keep the prior findings
        # so users can understand what was wrong before the fix.
        if (
            previous_issue
            and status == "auto_fixed"
            and (previous_issue.original_reason_codes or previous_issue.status in {"suspect", "error"})
        ):
            previous_codes = [
                str(code or "").strip()
                for code in (previous_issue.original_reason_codes or previous_issue.reason_codes)
                if str(code or "").strip()
            ]
            if previous_codes:
                add_note(f"Previous reason codes: {', '.join(previous_codes)}")
            for note in previous_issue.notes or []:
                cleaned = str(note or "").strip()
                if not cleaned:
                    continue
                if not cleaned.startswith("Previous "):
                    add_note(f"Previous issue: {cleaned}")

        return merged

    def _line_by_position(self, lines: list[SubtitleLine], position: int) -> SubtitleLine | None:
        for line in lines:
            if line.position == position:
                return line
        return None

    def _store_translated_line(self, job: TranslationJob, line: SubtitleLine) -> None:
        for index, existing in enumerate(job.translated_lines):
            if existing.position == line.position:
                job.translated_lines[index] = line
                return
        job.translated_lines.append(line)
        job.translated_lines.sort(key=lambda item: item.position)

    def _build_reference_tracks(
        self,
        primary_lines: list[SubtitleLine],
        reference_sources: list[dict[str, str]] | None = None,
    ) -> list[ReferenceSubtitleTrack]:
        tracks: list[ReferenceSubtitleTrack] = []
        for source in reference_sources or []:
            language = str(source.get("language") or "").strip()
            content = str(source.get("content") or "")
            filename = str(source.get("filename") or "reference.srt").strip() or "reference.srt"
            if not language:
                continue
            _, reference_lines = parse_uploaded_srt(content, filename)
            tracks.append(
                align_reference_track(
                    primary_lines,
                    reference_lines,
                    filename=filename,
                    language=language,
                )
            )
        return tracks

    def _build_reference_uploads(
        self,
        reference_sources: list[dict[str, str]] | None = None,
    ) -> list[StoredReferenceUpload]:
        uploads: list[StoredReferenceUpload] = []
        for source in reference_sources or []:
            uploads.append(
                StoredReferenceUpload(
                    filename=str(source.get("filename") or "reference.srt").strip() or "reference.srt",
                    language=str(source.get("language") or "").strip(),
                    content=str(source.get("content") or ""),
                )
            )
        return uploads

    def _reference_payload_for_positions(
        self,
        job: TranslationJob,
        positions: list[int],
    ) -> dict[int, list[dict[str, object]]]:
        if not job.reference_tracks or not positions:
            return {}

        wanted = set(positions)
        payload: dict[int, list[dict[str, object]]] = {}
        for track in job.reference_tracks:
            for match in track.aligned_lines:
                if match.position not in wanted or not match.text.strip():
                    continue
                payload.setdefault(match.position, []).append(
                    {
                        "language": track.language,
                        "filename": track.filename,
                        "text": match.text,
                        "alignment_confidence": round(float(match.confidence or 0.0), 4),
                        "alignment_mode": track.alignment_mode,
                    }
                )

        for references in payload.values():
            references.sort(
                key=lambda item: float(item.get("alignment_confidence") or 0.0),
                reverse=True,
            )
        return payload

    def _record_batch_context_snapshot(
        self,
        job: TranslationJob,
        batch_index: int,
        batch_lines: list[SubtitleLine],
        input_context: SessionContext | None,
        output_context: SessionContext | None,
        model_attempts: list[BatchModelAttempt] | None = None,
        pending_response_positions: list[int] | None = None,
    ) -> None:
        if not batch_lines:
            return
        existing = {item.batch_index: item for item in job.batch_context_snapshots}
        previous = existing.get(batch_index)
        input_context_edited = previous is not None and previous.input_context_edited
        if input_context_edited:
            input_context = previous.input_context
        snapshot = BatchContextSnapshot(
            batch_index=batch_index,
            start_position=batch_lines[0].position,
            end_position=batch_lines[-1].position,
            input_context=deepcopy(input_context) if input_context else None,
            input_context_edited=input_context_edited,
            output_context=deepcopy(output_context) if output_context else None,
            model_attempts=[*(previous.model_attempts if previous else []), *(model_attempts or [])],
            pending_response_positions=pending_response_positions or [],
        )
        existing[batch_index] = snapshot
        job.batch_context_snapshots = [existing[index] for index in sorted(existing)]

    def _record_batch_timing(
        self,
        job: TranslationJob,
        batch_index: int,
        line_count: int,
        duration_seconds: float,
    ) -> None:
        duration = max(0.001, float(duration_seconds or 0.0))
        sample = BatchTimingSample(
            batch_index=batch_index,
            line_count=max(0, int(line_count or 0)),
            duration_seconds=round(duration, 3),
            lines_per_second=round(max(0.0, float(line_count or 0) / duration), 6),
        )
        existing = {item.batch_index: item for item in job.batch_timing_samples}
        existing[batch_index] = sample
        job.batch_timing_samples = [existing[index] for index in sorted(existing)][-40:]
        self._refresh_job_eta(job)

    def _refresh_job_eta(self, job: TranslationJob) -> None:
        if job.status in {JobStatus.COMPLETED, JobStatus.CANCELLED, JobStatus.FAILED}:
            job.eta_seconds = None
            job.estimated_completion_at = None
            return

        total_lines = len(job.original_lines)
        completed_lines = len({line.position for line in job.translated_lines})
        remaining_lines = max(0, total_lines - completed_lines)
        samples = [sample for sample in job.batch_timing_samples if sample.line_count > 0 and sample.duration_seconds > 0]
        if not remaining_lines or not samples:
            job.eta_seconds = None
            job.estimated_completion_at = None
            return

        # Recent batches should dominate because model latency changes as context,
        # retries, and batch complexity change over a long subtitle job.
        weighted_duration_per_line = 0.0
        weight_total = 0.0
        recent_samples = samples[-8:]
        for offset, sample in enumerate(recent_samples, start=1):
            duration_per_line = sample.duration_seconds / max(1, sample.line_count)
            weight = float(offset)
            weighted_duration_per_line += duration_per_line * weight
            weight_total += weight

        if weight_total <= 0:
            job.eta_seconds = None
            job.estimated_completion_at = None
            return

        eta_seconds = max(1, int(round((weighted_duration_per_line / weight_total) * remaining_lines)))
        job.eta_seconds = eta_seconds
        job.estimated_completion_at = datetime.now(timezone.utc) + timedelta(seconds=eta_seconds)

    def _batch_lines_for_index(self, job: TranslationJob, batch_index: int) -> list[SubtitleLine]:
        return job.batch_lines(batch_index)

    def _context_for_line(self, job: TranslationJob, position: int) -> SessionContext | None:
        issue = None
        for candidate in job.validation_issues:
            if candidate.position == position:
                issue = candidate
                break

        if issue and issue.batch_index is not None:
            for snapshot in job.batch_context_snapshots:
                if snapshot.batch_index == issue.batch_index:
                    return deepcopy(snapshot.input_context or snapshot.output_context)

        for snapshot in job.batch_context_snapshots:
            if snapshot.start_position <= position <= snapshot.end_position:
                return deepcopy(snapshot.input_context or snapshot.output_context)

        return deepcopy(job.session_context) if job.session_context else None

    def _update_validation_issue(
        self,
        job: TranslationJob,
        position: int,
        status: str,
        translated_text: str,
        notes: list[str],
        reason_codes: list[str] | None = None,
        batch_index: int | None = None,
    ) -> SubtitleValidationIssue:
        issue = None
        for candidate in job.validation_issues:
            if candidate.position == position:
                issue = candidate
                break
        if issue is None:
            source_line = self._line_by_position(job.original_lines, position)
            issue = SubtitleValidationIssue(
                position=position,
                source_text=source_line.text if source_line else "",
                translated_text=translated_text,
                batch_index=batch_index,
            )
            job.validation_issues.append(issue)
            job.validation_issues.sort(key=lambda item: item.position)

        merged_notes = self._notes_with_previous_context(issue, status, notes)
        issue.original_reason_codes = self._original_issue_reasons(issue, [])
        issue.status = status
        issue.translated_text = translated_text
        issue.reason_codes = list(reason_codes or [])
        issue.notes = merged_notes
        if batch_index is not None:
            issue.batch_index = batch_index

        self._sync_validation_counts(job)
        return issue

    def _refresh_translated_srt(self, job: TranslationJob) -> None:
        if job.job_kind == "review":
            if job.review_cue_properties is None:
                # Older jobs only stored these attributes in their last SRT.
                subtitles, stored_lines = parse_srt_text(job.translated_srt or "")
                positions = align_review_subtitle_positions(job.translated_lines, strip_ai_disclosure_line(stored_lines))
                job.review_cue_properties = {
                    line.position: subtitle.proprietary
                    for line, subtitle in zip(positions, subtitles)
                    if subtitle.proprietary
                }
            job.translated_srt = compose_review_srt(job.original_lines, job.translated_lines, job.review_cue_properties)
            return
        subtitles, _ = parse_srt_text(job.original_srt)
        job.translated_srt = compose_translated_srt(subtitles, job.translated_lines)

    def update_batch_context_snapshot(
        self,
        job_id: str,
        batch_index: int,
        context: SessionContext,
    ) -> TranslationJob | None:
        job = self.jobs.get(job_id)
        if not job:
            return None

        target = None
        for snapshot in job.batch_context_snapshots:
            if snapshot.batch_index == batch_index:
                target = snapshot
                break
        if target is None:
            batch_lines = self._batch_lines_for_index(job, batch_index)
            if not batch_lines:
                return None
            target = BatchContextSnapshot(
                batch_index=batch_index,
                start_position=batch_lines[0].position,
                end_position=batch_lines[-1].position,
            )
            job.batch_context_snapshots.append(target)
            job.batch_context_snapshots.sort(key=lambda item: item.batch_index)

        target.input_context = deepcopy(context)
        target.input_context_edited = True
        job.message = f"Batch {batch_index} snapshot updated"
        self._append_log(job, "info", f"Updated saved context snapshot for batch {batch_index}", batch_index=batch_index, save=False)
        self._save_state()
        return job

    async def generate_job_context(self, job_id: str) -> SessionContext | None:
        job = self.jobs.get(job_id)
        if not job:
            return None
        generated = await self.translator.generate_context_from_full_subtitle(
            job.settings,
            job.original_lines,
            base_context=job.session_context,
            log_event=lambda level, message: self._append_log(job, level, message),
        )
        return generated

    async def generate_batch_context_snapshot(self, job_id: str, batch_index: int) -> SessionContext | None:
        job = self.jobs.get(job_id)
        if not job:
            return None
        target = None
        for snapshot in job.batch_context_snapshots:
            if snapshot.batch_index == batch_index:
                target = snapshot
                break
        batch_lines = self._batch_lines_for_index(job, batch_index)
        if not batch_lines:
            return None
        generated = await self.translator.generate_context_from_lines(
            job.settings,
            batch_lines,
            base_context=(target.input_context if target else None) or job.session_context,
            scope_label=f"batch {batch_index}",
            max_lines=len(batch_lines) or 120,
            log_event=lambda level, message: self._append_log(
                job,
                level,
                message,
                batch_index=batch_index,
            ),
        )
        return generated

    def update_translated_line(
        self,
        job_id: str,
        position: int,
        text: str,
        resolution_mode: str = "save",
    ) -> TranslationJob | None:
        job = self.jobs.get(job_id)
        if not job:
            return None

        target = self._line_by_position(job.translated_lines, position)
        if target is None:
            target = self._line_by_position(job.original_lines, position)
            if target is None:
                return None

        self._store_translated_line(job, target.model_copy(update={"text": text}))
        job.pending_retranslations = [request for request in job.pending_retranslations if request.position != position]
        self._refresh_translated_srt(job)
        if resolution_mode == "resolve":
            notes = ["Confirmed as correct from the review panel."]
            reason_codes = ["manual_fix"]
        elif resolution_mode == "remove":
            notes = ["Subtitle removed from the review panel."]
            reason_codes = ["manual_fix", "missing_output"]
        else:
            notes = ["Manually updated from the review panel."]
            reason_codes = ["manual_fix"]
        self._update_validation_issue(
            job,
            position,
            "manual_fixed",
            text,
            notes,
            reason_codes=reason_codes,
        )

        if resolution_mode == "resolve":
            log_message = f"Line {position + 1} marked resolved from review panel"
            job.message = f"Line {position + 1} marked resolved"
        elif resolution_mode == "remove":
            log_message = f"Line {position + 1} removed from review panel"
            job.message = f"Line {position + 1} removed"
        else:
            log_message = f"Line {position + 1} manually updated from review panel"
            job.message = f"Line {position + 1} updated"
        self._append_log(job, "info", log_message, save=False)
        self._save_state()
        return job

    async def request_line_retranslation(
        self,
        job_id: str,
        position: int,
        extra_instruction: str = "",
        *,
        visual_frame_id: str = "",
    ) -> tuple[TranslationJob, bool] | None:
        job = self.jobs.get(job_id)
        if not job:
            return None
        source = self._line_by_position(job.original_lines, position)
        if source is None:
            return None

        normalized_instruction = extra_instruction.strip()
        if job.status in {JobStatus.PROCESSING, JobStatus.QUEUED}:
            if visual_frame_id:
                self._line_visual_input(job, source, visual_frame_id)
            pending = QueuedLineRetranslation(
                position=position,
                extra_instruction=normalized_instruction,
                visual_frame_id=visual_frame_id,
            )
            for index, request in enumerate(job.pending_retranslations):
                if request.position == position:
                    job.pending_retranslations[index] = pending
                    break
            else:
                job.pending_retranslations.append(pending)
            self._append_log(
                job,
                "info",
                f"Queued retranslation for line {position + 1}"
                + (" with extra instruction" if normalized_instruction else "")
                + (" with a visual frame" if visual_frame_id else ""),
                save=False,
            )
            job.message = f"Queued retranslation for line {position + 1}"
            self._save_state()
            return job, True

        applied = await self._run_line_retranslation(
            job, position, normalized_instruction, trigger="manual", visual_frame_id=visual_frame_id,
        )
        self._save_state()
        if not applied:
            raise LineRetranslationSupersededError("The subtitle changed while retranslation was running.")
        return job, False

    async def _run_line_retranslation(
        self,
        job: TranslationJob,
        position: int,
        extra_instruction: str = "",
        trigger: str = "manual",
        *,
        visual_frame_id: str = "",
    ) -> bool:
        source_line = self._line_by_position(job.original_lines, position)
        if source_line is None:
            raise ValueError(f"Subtitle line {position + 1} not found")
        saved_line = self._line_by_position(job.translated_lines, position)
        translated_line = saved_line if saved_line is not None else source_line.model_copy(update={"text": ""})
        visual_options = {}
        if visual_frame_id:
            frame, evidence = self._line_visual_input(job, source_line, visual_frame_id)
            try:
                frame_image = frame.as_data_url()
            except OSError as exc:
                raise VisualCueUnavailableError("The visual frame could not be read. Choose another frame or turn off the frame option.") from exc
            visual_options = {
                "visual_frame_data_url": frame_image,
                "visual_evidence": {"timestamp_ms": frame.timestamp_ms, **evidence},
            }

        self._append_log(
            job,
            "info",
            f"Running retranslation for line {position + 1}"
            + (" with extra instruction" if extra_instruction else "")
            + (" with a visual frame" if visual_frame_id else "")
            + (f" ({trigger})" if trigger else ""),
            save=False,
        )
        if job.speaker_analysis:
            visual_options["dialogue"] = DialogueEvidence(job.original_lines, job.speaker_analysis)
        revised_line, stats = await self.translator.retranslate_line(
            job.settings,
            source_line,
            translated_line,
            self._context_for_line(job, position),
            reference_subtitles=self._reference_payload_for_positions(job, [position]).get(position, []),
            extra_instruction=extra_instruction,
            log_event=lambda level, message: self._append_log(job, level, message, save=False),
            **visual_options,
        )
        if self.jobs.get(job.id) is not job:
            return False
        if self._line_by_position(job.translated_lines, position) is not saved_line:
            self._append_log(job, "info", f"Kept the newer edit to line {position + 1}", save=False)
            return False
        self._store_translated_line(job, translated_line.model_copy(update={"text": revised_line.text}))
        self._refresh_translated_srt(job)
        if stats.issues:
            for issue in stats.issues:
                self._update_validation_issue(
                    job,
                    issue.position,
                    issue.status,
                    issue.translated_text,
                    list(issue.notes),
                    reason_codes=list(issue.reason_codes),
                    batch_index=issue.batch_index,
                )
        job.validation_stats.retried_batches += 1
        if stats.issues:
            last_issue = stats.issues[-1]
            if last_issue.status == "auto_fixed":
                job.message = f"Line {position + 1} retranslated successfully"
            elif last_issue.status == "error":
                job.message = f"Line {position + 1} still looks suspicious after retranslation"
        else:
            job.message = f"Line {position + 1} retranslated"
        return True

    async def _process_pending_retranslations(self, job: TranslationJob, trigger: str) -> None:
        if not job.pending_retranslations:
            return
        job.pending_retranslations = list({item.position: item for item in job.pending_retranslations}.values())
        self._append_log(
            job,
            "info",
            f"Processing {len(job.pending_retranslations)} queued retranslation request(s) at {trigger}",
            save=False,
        )
        while job.pending_retranslations and not (job.job_kind == "review" and job.pause_requested):
            request = job.pending_retranslations[0]
            try:
                await self._run_line_retranslation(
                    job, request.position, request.extra_instruction,
                    trigger=trigger, visual_frame_id=request.visual_frame_id,
                )
            except Exception as exc:
                self._append_log(job, "warn", f"Queued retranslation of line {request.position + 1} failed: {exc}", save=False)
            job.pending_retranslations = [item for item in job.pending_retranslations if item is not request]
            self._save_state()

    def delete_job(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if not job:
            return False
        if job.status in {JobStatus.PROCESSING, JobStatus.QUEUED}:
            return False
        self.tasks.pop(job_id, None)
        self.jobs.pop(job_id, None)
        self.vision.remove_job_cache(job_id)
        self._delete_job_video(job)
        self._save_state()
        return True

    def clear_finished_jobs(self) -> int:
        removable_statuses = {JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED}
        removable_ids = [job.id for job in self.jobs.values() if job.status in removable_statuses]
        for job_id in removable_ids:
            job = self.jobs[job_id]
            self.tasks.pop(job_id, None)
            self.jobs.pop(job_id, None)
            self.vision.remove_job_cache(job_id)
            self._delete_job_video(job)
        if removable_ids:
            self._save_state()
        return len(removable_ids)

    def create_job(
        self,
        filename: str,
        title: str,
        original_srt: str,
        settings,
        reference_sources: list[dict[str, str]] | None = None,
        video_filename: str = "",
        video_path: str = "",
        video_managed: bool = True,
        reuse_visual_context_job_id: str = "",
    ) -> TranslationJob:
        duplicate = next(
            (
                job
                for job in self.jobs.values()
                if job.job_kind == "translation"
                and job.status in {JobStatus.QUEUED, JobStatus.PROCESSING}
                and job.original_srt == original_srt
                and job.settings.source_language == settings.source_language
                and job.settings.target_language == settings.target_language
                and job.settings.model == settings.model
                and job.settings.base_url.rstrip("/") == settings.base_url.rstrip("/")
            ),
            None,
        )
        if duplicate is not None:
            raise DuplicateActiveJobError(duplicate)

        _, lines = parse_uploaded_srt(original_srt, filename)
        reference_tracks = self._build_reference_tracks(lines, reference_sources)
        reference_uploads = self._build_reference_uploads(reference_sources)
        job = TranslationJob(
            filename=filename,
            source_filename=filename,
            title=title or filename.rsplit(".", 1)[0],
            settings=settings,
            original_srt=original_srt,
            original_lines=lines,
            batch_ends=(
                dialogue_ends(lines, settings.batch_size, settings.source_language)
                if settings.intelligent_batching else []
            ),
            reference_tracks=reference_tracks,
            reference_uploads=reference_uploads,
            video_filename=video_filename,
            video_path=video_path,
            video_managed=video_managed,
        )
        if reuse_visual_context_job_id:
            source_job = self.jobs.get(reuse_visual_context_job_id)
            if source_job is None or source_job.original_srt != original_srt:
                raise VisualContextReuseError(
                    "Completed visual scene guides can only be reused with the same source subtitle."
                )
            if not source_job.visual_scene_contexts:
                raise VisualContextReuseError("The selected job has no completed visual scene guides to reuse.")

            job.visual_scene_contexts = deepcopy(source_job.visual_scene_contexts)
            job.vision_stats.scene_cards_total = max(
                len(job.visual_scene_contexts),
                source_job.vision_stats.scene_cards_total,
            )
            job.vision_stats.scene_cards_created = len(job.visual_scene_contexts)
            cloned_frame_count = self.vision.clone_scene_cache(source_job.id, job.id)
            if cloned_frame_count:
                job.visual_frames = deepcopy(
                    [
                        frame
                        for frame in source_job.visual_frames
                        if "scene_context" in frame.categories or frame.id.startswith("b-")
                    ]
                )
        self._append_log(job, "info", f"Job created for {filename}", save=False)
        if reuse_visual_context_job_id:
            self._append_log(
                job,
                "info",
                f"Reused {len(job.visual_scene_contexts)} completed visual scene guide(s) from job "
                f"{reuse_visual_context_job_id}; translation restarted from line 1",
                save=False,
            )
        if reference_tracks:
            self._append_log(job, "info", f"Loaded {len(reference_tracks)} reference subtitle track(s)", save=False)
            for track in reference_tracks:
                self._append_log(
                    job,
                    "info",
                    (
                        f"Reference {track.language} ({track.filename}) aligned "
                        f"{track.matched_lines}/{len(lines)} primary lines "
                        f"with average confidence {track.average_confidence:.2f} via {track.alignment_mode}"
                    ),
                    save=False,
                )
        if video_path:
            modes = []
            if settings.visual_scene_context:
                modes.append("visual scene context")
            if settings.adaptive_vision:
                modes.append("adaptive clarification")
            if settings.speaker_mode != "off":
                modes.append("speaker analysis")
            self._append_log(
                job,
                "info",
                f"Vision video loaded for {', '.join(modes)}: {video_filename} "
                f"({'workspace copy' if video_managed else 'original file, no copy'})",
                save=False,
            )
        return self._register_new_job(job)

    def create_review_job(
        self,
        source_filename: str,
        translated_filename: str,
        title: str,
        source_srt: str,
        translated_srt: str,
        settings,
        reference_sources: list[dict[str, str]] | None = None,
    ) -> TranslationJob:
        _, source_lines = parse_uploaded_srt(source_srt, source_filename)
        translated_subtitles, translated_lines = parse_uploaded_srt(translated_srt, translated_filename)
        translated_lines = align_review_subtitle_positions(source_lines, strip_ai_disclosure_line(translated_lines))
        cue_properties = {
            line.position: subtitle.proprietary
            for line, subtitle in zip(translated_lines, translated_subtitles)
            if subtitle.proprietary
        }
        reference_tracks = self._build_reference_tracks(source_lines, reference_sources)
        reference_uploads = self._build_reference_uploads(reference_sources)
        job = TranslationJob(
            filename=translated_filename,
            source_filename=source_filename,
            title=title or translated_filename.rsplit(".", 1)[0],
            job_kind="review",
            settings=settings,
            original_srt=source_srt,
            original_lines=source_lines,
            batch_ends=(
                dialogue_ends(source_lines, settings.batch_size, settings.source_language)
                if settings.intelligent_batching else []
            ),
            translated_srt=translated_srt,
            translated_lines=translated_lines,
            review_cue_properties=cue_properties,
            reference_tracks=reference_tracks,
            reference_uploads=reference_uploads,
        )
        self._append_log(
            job,
            "info",
            f"Validation review created for {translated_filename} against source {source_filename}",
            save=False,
        )
        if reference_tracks:
            self._append_log(job, "info", f"Loaded {len(reference_tracks)} reference subtitle track(s)", save=False)
            for track in reference_tracks:
                self._append_log(
                    job,
                    "info",
                    (
                        f"Reference {track.language} ({track.filename}) aligned "
                        f"{track.matched_lines}/{len(source_lines)} primary lines "
                        f"with average confidence {track.average_confidence:.2f} via {track.alignment_mode}"
                    ),
                    save=False,
                )
        return self._register_new_job(job)

    def _register_new_job(self, job: TranslationJob) -> TranslationJob:
        self.jobs[job.id] = job
        try:
            self._start_task(job.id)
        except Exception:
            self._cancel_queued_task(job)
            del self.jobs[job.id]
            self.vision.remove_job_cache(job.id)
            raise
        return job

    def _start_task(self, job_id: str) -> None:
        task = asyncio.create_task(self._run_job(job_id), name=f"ai-subcontext-{job_id}")
        self.tasks[job_id] = task
        job = self.jobs[job_id]
        job.task_name = task.get_name()
        self._save_state()

    def _cancel_queued_task(self, job: TranslationJob) -> None:
        task = self.tasks.pop(job.id, None)
        if task and not task.done():
            task.cancel()
        job.task_name = None

    def request_pause(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if not job or job.stop_requested:
            return False
        if job.status == JobStatus.PROCESSING:
            job.pause_requested = True
            job.message = "Pause requested; waiting for current batch to finish"
            self._append_log(job, "info", "Pause requested; waiting for current batch to finish", save=False)
            self._save_state()
            return True
        if job.status == JobStatus.QUEUED:
            self._cancel_queued_task(job)
            self._mark_job_paused(job, "Paused before processing")
            return True
        return job.status == JobStatus.PAUSED

    def _mark_job_paused(self, job: TranslationJob, message: str) -> None:
        job.pause_requested = False
        job.status = JobStatus.PAUSED
        job.estimated_completion_at = None
        job.message = message
        self._append_log(job, "info", message, batch_index=job.current_batch or None, save=False)
        self._save_state()

    def request_stop(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if not job:
            return False
        if job.status in {JobStatus.PAUSED, JobStatus.QUEUED}:
            self._cancel_queued_task(job)
            self._mark_job_stopped(job)
            self._save_state()
            return True
        if job.status == JobStatus.PROCESSING:
            if job.stop_requested:
                return True
            job.stop_requested = True
            job.pause_requested = False
            job.message = "Stop requested; cancelling active request"
            self._append_log(job, "warn", job.message, save=False)
            task = self.tasks.get(job_id)
            if task and not task.done():
                task.cancel()
            self._save_state()
            return True
        return False

    def _mark_job_stopped(self, job: TranslationJob) -> None:
        job.status = JobStatus.CANCELLED
        job.completed_at = datetime.now(timezone.utc)
        job.eta_seconds = None
        job.estimated_completion_at = None
        job.message = "Job stopped by user"
        self._append_log(job, "warn", job.message, batch_index=job.current_batch or None, save=False)

    def resume(self, job_id: str, runtime_settings: dict[str, object] | None = None) -> bool:
        job = self.jobs.get(job_id)
        if not job or job.status not in {JobStatus.PAUSED, JobStatus.FAILED}:
            return False
        if runtime_settings:
            self.update_runtime_settings(job_id, runtime_settings)
        was_failed = job.status == JobStatus.FAILED
        job.status = JobStatus.QUEUED
        job.pause_requested = False
        job.stop_requested = False
        job.completed_at = None
        job.error = None
        if job.job_kind == "review":
            job.message = "Queued to restart subtitle validation"
            self._append_log(job, "info", job.message, save=False)
        elif was_failed:
            job.message = f"Queued to resume from batch {job.current_batch + 1}"
            self._append_log(
                job,
                "info",
                f"Failed job resumed from batch {job.current_batch + 1}",
                save=False,
            )
        else:
            job.message = "Queued to resume translation"
            self._append_log(job, "info", "Job resumed", save=False)
        self._start_task(job_id)
        self._save_state()
        return True

    def update_runtime_settings(self, job_id: str, values: dict[str, object]) -> bool:
        job = self.jobs.get(job_id)
        if not job or job.status not in {JobStatus.PAUSED, JobStatus.FAILED}:
            return False

        allowed_fields = {
            "max_completion_tokens",
            "request_timeout_seconds",
            "prompt_translation_system",
            "prompt_translation_strict_retry",
            "prompt_initial_context_system",
            "prompt_full_context_refresh_system",
            "prompt_batch_context_refresh_system",
            "prompt_line_revision_system",
        }
        overrides = {name: values[name] for name in allowed_fields & values.keys()}
        if not overrides:
            return True
        settings = type(job.settings).model_validate(job.settings.model_dump() | overrides)
        changed = [name for name in overrides if getattr(settings, name) != getattr(job.settings, name)]

        if changed:
            job.settings = settings
            self._append_log(
                job,
                "info",
                "Updated runtime settings before resume: " + ", ".join(sorted(changed)),
                save=False,
            )
            self._save_state()
        return True

    def update_context(self, job_id: str, context: SessionContext, target_language_tips: str | None = None) -> bool:
        job = self.jobs.get(job_id)
        if not job or job.job_kind == "review":
            return False
        if job.status not in {
            JobStatus.QUEUED,
            JobStatus.PROCESSING,
            JobStatus.PAUSED,
            JobStatus.COMPLETED,
            JobStatus.FAILED,
            JobStatus.CANCELLED,
        }:
            return False
        self._record_context(job, context)
        if target_language_tips is not None:
            job.settings.target_language_tips = str(target_language_tips or "").strip()
        if job.status in {JobStatus.QUEUED, JobStatus.PROCESSING, JobStatus.PAUSED}:
            job.message = "Context updated; next batch will use the edited card"
        else:
            job.message = "Context updated; future line retranslations will use the edited card"
        self._append_log(job, "info", "Context updated from UI", save=False)
        self._save_state()
        return True

    def _record_context(self, job: TranslationJob, context: SessionContext) -> None:
        snapshot = context.model_dump()
        if job.session_context and job.session_context.model_dump() != snapshot:
            job.session_context_history = [snapshot] + job.session_context_history[:1]
        elif not job.session_context:
            job.session_context_history = [snapshot] + job.session_context_history[:1]
        job.session_context = context
        self._save_state()

    async def _adjudicate_deferred_unchanged(
        self,
        job: TranslationJob,
        *,
        force: bool = False,
    ) -> None:
        source_by_position = {line.position: line for line in job.original_lines}
        candidates = [
            issue
            for issue in job.validation_issues
            if issue.status == "suspect"
            and _looks_like_ambiguous_unchanged_fragment(
                issue.source_text,
                issue.translated_text,
                job.session_context,
            )
        ]
        chunk_size = max(1, int(job.settings.batch_size or 1))
        dialogue = DialogueEvidence(job.original_lines, job.speaker_analysis) if job.speaker_analysis else None
        if len(candidates) < chunk_size and not force:
            return
        chunks = [
            candidates[index:index + chunk_size]
            for index in range(0, len(candidates), chunk_size)
        ] if force else [candidates[:chunk_size]]

        for chunk in chunks:
            translated_by_position = {line.position: line for line in job.translated_lines}
            payload: list[dict[str, object]] = []
            for issue in chunk:
                neighbors = [
                    {
                        "position": line.position,
                        "source_text": line.text,
                        "current_translation": translated_by_position.get(
                            line.position,
                            SubtitleLine(position=line.position, text=""),
                        ).text,
                    }
                    for line in job.original_lines
                    if 0 < abs(line.position - issue.position) <= 1
                ]
                payload.append(
                    {
                        "position": issue.position,
                        "source_text": issue.source_text,
                        "current_translation": issue.translated_text,
                        "nearby_lines": neighbors,
                        **(dialogue.recovery_fields(issue.position) if dialogue else {}),
                    }
                )
            try:
                decisions = await self.translator.adjudicate_unchanged_lines(
                    job.settings,
                    payload,
                    job.session_context,
                    log_event=lambda level, message: self._append_log(
                        job,
                        level,
                        message,
                        save=False,
                    ),
                )
            except Exception as exc:
                self._append_log(
                    job,
                    "warn",
                    f"Deferred unchanged-subtitle adjudication failed: {str(exc).strip() or exc.__class__.__name__}",
                    save=False,
                )
                continue

            translated_by_position = {line.position: line for line in job.translated_lines}
            issues_by_position = {issue.position: issue for issue in job.validation_issues}
            decided_positions: set[int] = set()
            for decision in decisions:
                position = int(decision["position"])
                issue = issues_by_position.get(position)
                source_line = source_by_position.get(position)
                if issue is None or issue.status != "suspect" or source_line is None or issue not in chunk:
                    continue
                decided_positions.add(position)
                if decision["verdict"] == "valid_unchanged":
                    job.validation_issues = [
                        item for item in job.validation_issues if item.position != position
                    ]
                    self._sync_validation_counts(job)
                    self._append_log(
                        job,
                        "info",
                        f"Deferred adjudication accepted unchanged line {position + 1}",
                        save=False,
                    )
                    continue

                corrected_text = str(decision.get("text") or "").strip()
                proposed = corrected_text
                corrected_text = restore_recovery_layout(source_line.text, proposed)
                corrected_line = SubtitleLine(
                    position=position,
                    text=corrected_text,
                    start_time=source_line.start_time,
                    end_time=source_line.end_time,
                )
                validation = _validate_translated_batch(
                    job.settings,
                    [source_line],
                    [corrected_line],
                    job.session_context,
                    nearby_translation=" ".join(
                        line.text for neighbor, line in translated_by_position.items() if 0 < abs(neighbor - position) <= 2
                    ),
                )
                if corrected_text and not validation.suspicious_positions and not validation.failed:
                    if corrected_text != proposed:
                        self._append_log(job, "info", f"Restored layout for corrected cue {position + 1}", save=False)
                    if dialogue and position in dialogue.analysis.hints:
                        self._append_log(job, "info", f"Corrected cue {position + 1} with agreement hints "
                                         f"{dialogue.analysis.hints[position]} · {corrected_text[:180]!r}", save=False)
                    translated_by_position[position] = corrected_line
                    replacement = SubtitleValidationIssue(
                        position=position,
                        status="auto_fixed",
                        source_text=source_line.text,
                        translated_text=corrected_text,
                        reason_codes=["unchanged_adjudication", "retry_fixed"],
                        notes=["Batched adjudication determined that this unchanged fragment needed translation."],
                        batch_index=issue.batch_index,
                    )
                elif validation.weak_language_positions or (
                    validation.ambiguous_unchanged_positions and not validation.failed
                ):
                    continue
                else:
                    replacement = SubtitleValidationIssue(
                        position=position,
                        status="error",
                        source_text=source_line.text,
                        translated_text=translated_by_position.get(position, source_line).text,
                        reason_codes=["unchanged_adjudication", "unchanged_from_source"],
                        notes=["Batched adjudication requested a translation but did not return one that passed validation.",
                               validation.reason or "Candidate did not clear the unchanged-text check.",
                               f"Rejected candidate · {corrected_text}" if corrected_text else "No candidate returned."],
                        batch_index=issue.batch_index,
                    )
                self._merge_validation_issues(job, [replacement])

            missing = [issue.position + 1 for issue in chunk if issue.position not in decided_positions]
            if missing:
                self._append_log(
                    job,
                    "warn",
                    f"Deferred adjudication omitted line(s) {missing[:8]}; they remain suspect",
                    save=False,
                )
            job.translated_lines = [translated_by_position[position] for position in sorted(translated_by_position)]
        self._save_state()

    async def _prepare_context(self, job: TranslationJob) -> None:
        if job.settings.structured_context and job.session_context is None:
            job.message = "Building initial context card"
            job.context_activity = job.message
            self._append_log(job, "info", job.message, save=False)
            initial_context = await self.translator.build_initial_context(
                job.settings, job.original_lines,
                log_event=lambda level, message: self._append_log(job, level, message),
            )
            if job.session_context is None:
                self._record_context(job, initial_context)
                self._append_log(job, "info", "Initial context card ready", save=False)
            self._save_state()
        if job.settings.visual_scene_context and job.video_path and not (job.pause_requested or job.stop_requested):
            await self._build_visual_scene_contexts(job)

    async def _prepare_translation(self, job: TranslationJob) -> DialogueEvidence | None:
        if job.settings.speaker_mode == "off" or not job.video_path:
            try:
                await self._prepare_context(job)
            finally:
                job.context_activity = ""
            return None
        args = (job, self.translator._chat_json, _language_prompt_label(job.settings.target_language),
                lambda level, message: self._append_log(job, level, message, save=False), self._save_state)
        # Only local audio work may overlap the context pipeline. Keep requests
        # to the user's model serial, including when the audio is already cached.
        audio = None
        if not job.speaker_analysis or job.speaker_analysis.stage == "audio":
            audio = asyncio.create_task(prepare_speakers(
                *args, previous=tuple(self.jobs.values()), audio_only=True))
        try:
            await self._prepare_context(job)
            job.context_activity = ""
            if audio:
                await audio
        finally:
            job.context_activity = ""
            if audio and not audio.done():
                audio.cancel()
                await asyncio.gather(audio, return_exceptions=True)
        if not (job.pause_requested or job.stop_requested):
            await prepare_speakers(*args)
            if job.speaker_analysis and job.speaker_analysis.stage == "ready":
                return DialogueEvidence(job.original_lines, job.speaker_analysis)
        return None

    async def _run_job(self, job_id: str) -> None:
        job = self.jobs[job_id]
        try:
            if job.status != JobStatus.QUEUED:
                return
            if job.job_kind == "review":
                await self._run_review_job(job)
                return
            job.status = JobStatus.PROCESSING
            if job.started_at is None:
                job.started_at = datetime.now(timezone.utc)
            self._append_log(job, "info", "Translation started", save=False)
            self._append_log(job, "info",
                f"Runtime · {job.settings.model} · thinking {job.settings.thinking_mode} · "
                f"{job.settings.max_completion_tokens} output tokens · batch size {job.settings.batch_size} · "
                f"speaker mode {job.settings.speaker_mode} · adaptive vision {job.settings.adaptive_vision}",
                save=False)
            subtitles, _ = parse_srt_text(job.original_srt)
            dialogue = await self._prepare_translation(job)
            if job.stop_requested:
                raise TranslationStopRequested
            if job.pause_requested:
                self._mark_job_paused(job, "Paused during translation preparation")
                return
            batches = job.batches()
            job.total_batches = len(batches)
            self._refresh_job_eta(job)

            for batch_index in range(job.current_batch, len(batches)):
                if job.stop_requested:
                    raise TranslationStopRequested

                context_at_batch_start = job.session_context
                current_context = deepcopy(context_at_batch_start) if context_at_batch_start else None
                batch_started = time.monotonic()
                batch_lines = batches[batch_index]
                previous_attempt = next((
                    snapshot for snapshot in job.batch_context_snapshots
                    if snapshot.batch_index == batch_index + 1 and snapshot.pending_response_positions
                ), None)
                work_lines = batch_lines
                if previous_attempt is not None:
                    locked = {issue.position for issue in job.validation_issues if issue.status in {"manual_fixed", "auto_fixed"}}
                    pending = set(previous_attempt.pending_response_positions) - locked
                    work_lines = [line for line in batch_lines if line.position in pending]
                    saved_context = previous_attempt.input_context if previous_attempt.input_context_edited else previous_attempt.output_context
                    current_context = deepcopy(saved_context or current_context)
                batch_positions = [line.position for line in work_lines]
                job.active_batch_index = batch_index + 1
                job.active_batch_positions = batch_positions
                job.active_recovery_positions = []
                self._append_log(
                    job,
                    "info",
                    f"Starting batch {batch_index + 1}/{len(batches)} with {len(work_lines)} subtitle lines",
                    batch_index=batch_index + 1,
                    save=False,
                )

                def publish_partial_batch(
                    lines: list[SubtitleLine],
                    issues: list[SubtitleValidationIssue],
                    stage: str,
                    recovery_positions: list[int],
                ) -> None:
                    manual_positions = self._merge_batch_lines(job, lines)
                    self._merge_validation_issues(job, [issue for issue in issues if issue.position not in manual_positions])
                    job.active_recovery_positions = list(dict.fromkeys(
                        position for position in recovery_positions if position not in manual_positions
                    ))
                    job.message = f"Batch {batch_index + 1}: {stage}"

                if work_lines:
                    recovery_options = {"recovery_only": True} if previous_attempt is not None else {}
                    if dialogue:
                        recovery_options["dialogue"] = dialogue
                    translated_batch, updated_context, batch_stats = await self.translator.translate_batch(
                        job.settings,
                        work_lines,
                        current_context,
                        reference_subtitles_by_position=self._reference_payload_for_positions(job, batch_positions),
                        visual_scene_contexts=self._visual_contexts_for_lines(job, work_lines),
                        batch_index=batch_index + 1,
                        should_stop=lambda active_job=job: bool(active_job.stop_requested),
                        log_event=lambda level, message, batch_no=batch_index + 1: self._append_log(
                            job, level, message, batch_index=batch_no, save=False,
                        ),
                        partial_update=publish_partial_batch,
                        **recovery_options,
                    )
                else:
                    translated_batch, updated_context, batch_stats = [], current_context, BatchProcessingStats()
                if previous_attempt is None and job.settings.adaptive_vision and job.video_path:
                    translated_batch = await self._apply_adaptive_vision(
                        job,
                        batch_index + 1,
                        batch_lines,
                        translated_batch,
                        updated_context,
                        batch_stats,
                    )
                manual_positions = self._merge_batch_lines(job, translated_batch)
                if previous_attempt is not None:
                    findings = {issue.position for issue in batch_stats.issues}
                    source_by_position = {line.position: line for line in work_lines}
                    for line in translated_batch:
                        if line.text.strip() and line.position not in findings:
                            batch_stats.issues.append(SubtitleValidationIssue(
                                position=line.position, batch_index=batch_index + 1, status="auto_fixed",
                                source_text=source_by_position[line.position].text, translated_text=line.text,
                                reason_codes=["retry_fixed"], notes=["Validation cleared after resuming the batch."],
                            ))
                self._apply_validation_stats(job, batch_stats, manual_positions)
                pending = set(batch_stats.pending_response_positions)
                if previous_attempt is not None:
                    pending.update(line.position for line in translated_batch if not line.text.strip())
                pending_positions = sorted(pending - manual_positions)
                self._record_batch_context_snapshot(
                    job,
                    batch_index + 1,
                    batch_lines,
                    previous_attempt.input_context if previous_attempt else current_context,
                    updated_context,
                    model_attempts=batch_stats.model_attempts,
                    pending_response_positions=pending_positions,
                )
                if pending_positions:
                    cue_numbers = ", ".join(str(position + 1) for position in pending_positions)
                    raise ModelResponseError(f"Batch {batch_index + 1} ran out of recovery attempts. Resume to retry cues {cue_numbers}.")
                if updated_context is not None and job.session_context is context_at_batch_start:
                    self._record_context(job, updated_context)

                await self._adjudicate_deferred_unchanged(job)

                job.current_batch = batch_index + 1
                job.active_batch_index = None
                job.active_batch_positions = []
                job.active_recovery_positions = []
                job.progress = int((job.current_batch / len(batches)) * 100)
                self._record_batch_timing(
                    job,
                    job.current_batch,
                    len(batches[batch_index]),
                    time.monotonic() - batch_started,
                )
                job.message = f"Processed batch {job.current_batch}/{len(batches)}"
                self._append_log(
                    job,
                    "info",
                    (
                        f"Finished batch {job.current_batch}/{len(batches)}"
                        + (f"; ETA {job.eta_seconds}s" if job.eta_seconds else "")
                    ),
                    batch_index=job.current_batch,
                    save=False,
                )
                self._save_state()

                if job.pause_requested:
                    await self._process_pending_retranslations(job, "pause boundary")
                    self._mark_job_paused(job, "Paused after current batch")
                    return

                if job.stop_requested:
                    raise TranslationStopRequested

            await self._process_pending_retranslations(job, "job end")
            await self._adjudicate_deferred_unchanged(job, force=True)
            # A review-panel request may arrive while the final model call is running.
            await self._process_pending_retranslations(job, "final validation")
            if job.pause_requested:
                self._mark_job_paused(job, "Paused after final validation")
                return
            job.translated_srt = compose_translated_srt(subtitles, job.translated_lines)
            job.active_batch_index = None
            job.active_batch_positions = []
            job.active_recovery_positions = []
            job.status = JobStatus.COMPLETED
            job.progress = 100
            job.eta_seconds = None
            job.estimated_completion_at = None
            job.completed_at = datetime.now(timezone.utc)
            job.message = "Translation completed"
            self._append_log(job, "info", "Translation completed", save=False)
            self._save_state()
        except (asyncio.CancelledError, TranslationStopRequested):
            job.active_batch_index = None
            job.active_batch_positions = []
            job.active_recovery_positions = []
            if job.stop_requested:
                self._mark_job_stopped(job)
                self._save_state()
                return
            raise
        except Exception as exc:
            job.active_batch_index = None
            job.active_batch_positions = []
            job.active_recovery_positions = []
            error_text = str(exc).strip() or exc.__class__.__name__
            job.status = JobStatus.FAILED
            job.error = error_text
            job.completed_at = datetime.now(timezone.utc)
            job.eta_seconds = None
            job.estimated_completion_at = None
            job.message = f"Translation failed: {error_text}"
            self._append_log(job, "error", f"Translation failed: {error_text}", save=False)
            self._save_state()
        finally:
            if self.tasks.get(job_id) is asyncio.current_task():
                self.tasks.pop(job_id)

    async def _run_review_job(self, job: TranslationJob) -> None:
        job.status = JobStatus.PROCESSING
        if job.started_at is None:
            job.started_at = datetime.now(timezone.utc)
        self._append_log(job, "info", "Validation review started", save=False)
        self._save_state()

        try:
            issues, stats = await self.translator.validate_existing_translation(
                job.settings,
                job.original_lines,
                job.translated_lines,
                log_event=lambda level, message: self._append_log(job, level, message, save=False),
                should_pause=lambda: job.pause_requested,
                source_batches=job.batches(),
            )
        except ReviewPauseRequested:
            self._mark_job_paused(job, "Review paused. Resume to restart subtitle validation.")
            return

        issues_by_position = {issue.position: issue for issue in issues}
        for previous in job.validation_issues:
            if previous.status == "manual_fixed" or (previous.status == "auto_fixed" and previous.position not in issues_by_position):
                issues_by_position[previous.position] = previous
        job.validation_issues = [issues_by_position[position] for position in sorted(issues_by_position)]
        counts = Counter(issue.status for issue in job.validation_issues)
        stats.suspicious_subtitles = counts["suspect"]
        stats.error_subtitles = counts["error"]
        stats.manual_fixed_subtitles = counts["manual_fixed"]
        stats.auto_fixed_subtitles = counts["auto_fixed"]
        stats.retried_batches = job.validation_stats.retried_batches
        job.validation_stats = stats
        await self._process_pending_retranslations(job, "review end")
        if job.pause_requested:
            self._mark_job_paused(job, "Review paused. Resume to restart subtitle validation.")
            return
        job.progress = 100
        job.status = JobStatus.COMPLETED
        job.completed_at = datetime.now(timezone.utc)
        findings = stats.suspicious_subtitles + stats.error_subtitles
        if findings:
            job.message = f"Validation found {findings} subtitle(s) to review"
        else:
            job.message = "Validation found no obvious untranslated subtitle lines"
        self._append_log(job, "info", job.message, save=False)
        self._save_state()


job_manager = JobManager()
