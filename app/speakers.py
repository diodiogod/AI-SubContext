"""Automatic first-pass speaker and addressee evidence for English subtitles."""
import asyncio
import base64
import hashlib
import json
import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

from app import voice
from app.dialogue import analyze, guarded_partitions, person_hints, turns
from app.inflection import candidates, select_forms, single_request
from app.models import SpeakerAnalysis, SubtitleLine, TranslationJob


logger = logging.getLogger(__name__)


@dataclass
class DialogueEvidence:
    source: list[SubtitleLine]
    analysis: SpeakerAnalysis

    def recovery_fields(self, position):
        hints = self.analysis.hints.get(position)
        if not hints:
            return {}
        fields = {"person_agreement": hints}
        forms = {k: v for k, v in self.analysis.forms.get(position, {}).items() if k in hints}
        if forms:
            fields["agreement_forms"] = forms
        return fields

    def attach(self, payload, lines):
        """Attach by global position even on retries of a subset of a batch."""
        start, end = min(x["position"] for x in lines), max(x["position"] for x in lines) + 1
        payload["before"] = [x.text for x in self.source[max(0, start - 5):start]]
        payload["after"] = [x.text for x in self.source[end:end + 5]]
        for line in lines:
            hints = self.analysis.hints.get(line["position"])
            if hints:
                line["person_agreement"] = hints
        return (
            " Before and after are read-only source context. Translate only lines. "
            "For each marked phrase, person_agreement gives likely grammatical agreement for "
            "the person described. Use it on the corresponding translated word even if the "
            "speaker differs. Neutral wording is valid. Never include metadata in subtitles."
        )


def cast_request(video, cues, examples):
    with TemporaryDirectory(prefix="subtitle-voices-") as directory:
        path = Path(directory) / "grid.jpg"
        voice.render_grid(dict(video_path=video, original_lines=cues), examples, path, workers=3)
        image = base64.b64encode(path.read_bytes()).decode("ascii")
    data = {key: {str(n): cues[n-1]["text"] for n in numbers} for key, numbers in examples.items()}
    item = dict(type="object", properties={
        "character": {"type": "string"},
        "speaker": {"type": "string", "enum": ["male", "female", "unknown"]},
    }, required=["character", "speaker"], additionalProperties=False)
    schema = dict(type="object", properties=dict.fromkeys(examples, item),
                  required=list(examples), additionalProperties=False)
    instruction = (
        "English dialogue grouped by anonymous voice. Each image row contains shots during "
        "lines of ONE voice. Some shots show a listener. Read the numbered lines in chronological "
        "order, compare rows, decide which character speaks each group and describe the likely "
        "speaking character briefly before choosing male, female or unknown. Account for camera "
        "cuts showing the listener. Use dialogue continuity and visual evidence."
    )
    return [dict(role="system", content=instruction), dict(role="user", content=[
        dict(type="text", text=json.dumps(data)),
        dict(type="image_url", image_url=dict(url="data:image/jpeg;base64," + image)),
    ])], schema


def audio_identity(video, track, cues):
    """Invalidate when the file, embedding model, track or eligible speech spans change."""
    try:
        media = Path(video).stat()
        model = (voice.MODEL_DIR / voice.MODEL_NAME).stat()
    except OSError:
        return "", None
    spans = [(c["start_time"], c["end_time"], len(turns(c["text"])) == 1,
              len(c["text"].split()) >= 3) for c in cues]
    identity = ["voice-v1", media.st_dev, media.st_ino or str(Path(video).resolve()),
                media.st_size, media.st_mtime_ns, track["index"], track.get("channel_layout"),
                voice.MODEL_NAME, model.st_size, model.st_mtime_ns, spans]
    return hashlib.sha256(json.dumps(identity).encode()).hexdigest(), media


def reuse_analysis(job, previous, media, log):
    """Reuse derived data only. Recompute dialogue links and partition the new job independently."""
    state = job.speaker_analysis
    if not job.settings.reuse_speaker_analysis or not state.audio_key:
        return
    best = 0
    for old in reversed(previous):
        cached = old.speaker_analysis
        if (old.id == job.id or old.status != "completed" or not cached or cached.stage != "ready"
                or not cached.examples or cached.stream != state.stream
                or len(cached.speakers) != len(job.original_lines)):
            continue
        legacy = not cached.audio_key
        if legacy:
            # Pre-cache jobs have no saved file ID. Only accept the original unchanged local path.
            if (old.video_path != job.video_path or old.original_srt != job.original_srt
                    or max(media.st_mtime, media.st_ctime) > old.created_at.timestamp()):
                continue
        elif cached.audio_key != state.audio_key:
            continue
        same_model = all(getattr(old.settings, k) == getattr(job.settings, k)
                         for k in ("base_url", "model", "thinking_mode", "temperature"))
        cast = (same_model and old.original_srt == job.original_srt
                and (cached.cast_complete or (legacy and all(
                    cached.agreement.get(k) in ("masculine", "feminine") for k in cached.examples))))
        forms = (cast and job.settings.speaker_mode == "forms" and old.settings.speaker_mode == "forms"
                 and old.settings.target_language == job.settings.target_language
                 and (cached.forms_complete or (legacy and bool(cached.forms))))
        rank = 3 if forms else 2 if cast else 1
        if rank <= best:
            continue
        best = rank
        source, prior = old.id, cached
        if forms or (cast and job.settings.speaker_mode == "hints"):
            break
    if not best:
        return
    state.speakers = prior.speakers.copy()
    state.examples = {k: v.copy() for k, v in prior.examples.items()}
    if best >= 2:
        state.agreement = prior.agreement.copy()
        state.cast_complete = True
    if best == 3:
        state.forms = {k: v.copy() for k, v in prior.forms.items()}
        state.forms_complete = True
    state.reused = ("", "voice groups", "voice groups and roles", "voice groups, roles and word forms")[best]
    log("info", f"Reused {state.reused} from job {source} · {state.audio_label}")


async def prepare(job: TranslationJob, chat, language, log, save, *, previous=(), audio_only=False):
    """Checkpoint between expensive steps. A failed optional step never loses the job."""
    if job.speaker_analysis is None:
        job.speaker_analysis = SpeakerAnalysis()
    state = job.speaker_analysis
    if state.stage in ("ready", "skipped"):
        return
    cues = [line.model_dump() for line in job.original_lines]
    settings = job.settings
    started = time.monotonic()
    cancelled = threading.Event()

    def interrupted():
        return cancelled.is_set() or job.stop_requested or job.pause_requested

    def progress(message):
        job.message = message
        log("info", message)

    try:
        if state.stage == "audio":
            if interrupted():
                return
            state.audio_progress = ""
            progress("Detecting recurring voices in source audio")
            track = await asyncio.to_thread(voice.probe_stream, job.video_path, settings.speaker_audio_stream)
            state.stream = track["index"]
            tags = track.get("tags", {})
            state.audio_label = " · ".join(filter(None, [
                f"Stream #{state.stream}", tags.get("language"), tags.get("title", "")[:100],
                track.get("channel_layout"), track.get("codec_name"),
            ]))
            state.audio_key, media = await asyncio.to_thread(audio_identity, job.video_path, track, cues)
            reuse_analysis(job, previous, media, log)
            loop = asyncio.get_running_loop()

            def update_chunk(number, total):
                if not interrupted() and state.stage == "audio":
                    state.audio_progress = f"Audio section {number}/{total}"
                    job.message = f"Analyzing voices · audio section {number}/{total} · {state.audio_label}"

            if not state.reused:
                reason = ("disabled" if not settings.reuse_speaker_analysis else
                          "file metadata unavailable" if not state.audio_key else
                          "no compatible completed job")
                log("info", f"Speaker cache · {reason}")
                def device_changed(name, error):
                    if interrupted():
                        return
                    state.device = name
                    if error:
                        log("warn", f"Voice GPU unavailable · {error} · continuing on CPU")
                    progress(f"Analyzing audio on {name} · {state.audio_label}")

                extra = ()
                if settings.speaker_device == "cpu":
                    device_changed("CPU", "")
                else:
                    state.device = "CUDA"
                    progress(f"Starting voice GPU · {state.audio_label}")
                    extra = (settings.speaker_device,
                             lambda *args: loop.call_soon_threadsafe(device_changed, *args))
                groups = await asyncio.to_thread(
                    voice.analyze_audio, job.video_path, track, cues, interrupted,
                    lambda *args: loop.call_soon_threadsafe(update_chunk, *args), *extra,
                )
                if groups is None:
                    return
                state.speakers = groups["speakers"]
                state.examples = groups["examples"]
                state.timings = groups.get("timings", {})
                if state.timings:
                    log("info", "Voice timing · " + " · ".join(f"{k} {v}s" for k, v in state.timings.items()))
            state.audio_progress = ""
            if not state.examples:
                state.stage = "skipped"
                log("warn", "No recurring voices found. Continuing without speaker hints.")
                return
            state.stage = "cast"
            progress(f"Detected {len(state.examples)} recurring voices covering "
                     f"{sum(bool(v) for v in state.speakers)}/{len(cues)} cues")
            if settings.intelligent_batching and not (job.current_batch or job.batch_context_snapshots):
                ends = guarded_partitions(cues, state.speakers, settings.batch_size)
                moved = sum(a != b for a, b in zip(job.batch_ends, ends))
                job.batch_ends = ends
                job.total_batches = len(ends)
                progress(f"Speaker-aware batching moved {moved} boundaries across {len(ends)} batches")
            if not audio_only and not state.reused:
                save()

        if audio_only and not state.cast_complete:
            return
        if state.stage == "cast":
            rows = list(state.examples.items())
            for offset in range(0, len(rows), 3):
                if interrupted():
                    return
                group = dict(rows[offset:offset+3])
                if group.keys() <= state.agreement.keys():
                    continue
                progress(f"Matching voices to dialogue and frames · grid {offset//3+1}/{(len(rows)+2)//3}")
                try:
                    messages, schema = await asyncio.to_thread(cast_request, job.video_path, cues, group)
                    if interrupted():
                        return
                    response = await chat(settings, messages, "speaker_roles", schema)
                    for key in group:
                        label = response.get(key, {}).get("speaker")
                        if label not in ("male", "female", "unknown"):
                            state.cast_failed = True
                        state.agreement[key] = {"male": "masculine", "female": "feminine"}.get(label, "unknown")
                except Exception as exc:
                    state.cast_failed = True
                    log("warn", f"Speaker grid unavailable ({type(exc).__name__}). Check the vision model.")
                    state.agreement.update(dict.fromkeys(group, "unknown"))
                save()
            state.cast_complete = not state.cast_failed and state.examples.keys() <= state.agreement.keys()
            links, _ = analyze(cues, state.speakers)
            for i, cue in enumerate(cues):
                speaker = state.agreement.get(state.speakers[i])
                listener = state.agreement.get(links[i].listener) if i in links else None
                hints = person_hints(cue["text"], speaker, listener)
                if hints:
                    state.hints[i] = hints
            state.stage = "forms" if settings.speaker_mode == "forms" and state.hints and not state.forms_complete else "ready"
            progress(f"Found {len(links)} likely listeners and {len(state.hints)} cues with agreement hints")
            if state.stage == "forms" and not audio_only:
                save()

        if state.stage == "forms":
            if audio_only:
                return
            items = candidates([dict(position=i, text=cues[i]["text"], person_agreement=state.hints[i])
                                for i in sorted(state.hints)])
            for start in range(0, len(items), 25):
                if interrupted():
                    return
                if start in state.pending_pairs:
                    continue
                chunk = items[start:start+25]
                progress(f"Generating optional word forms · group {start//25+1}/{(len(items)+24)//25}")
                answers = []
                for gender in ("masculine", "feminine"):
                    if interrupted():
                        return
                    messages, schema = single_request(chunk, language, gender)
                    answers.append(await chat(settings, messages, "agreement_forms", schema))
                for i in range(len(chunk)):
                    m, f = (answer.get(str(i), "") for answer in answers)
                    state.pending_pairs[start+i] = dict(M=m, F=f) if isinstance(m, str) and isinstance(f, str) else {}
                save()
            audit = {}
            state.forms = select_forms(items, {str(k): v for k, v in state.pending_pairs.items()},
                                       contrast=True, min_examples=2, audit=audit)
            for i, (position, _, phrase, _) in enumerate(items):
                pair = state.pending_pairs.get(i, {})
                values = [" ".join(pair.get(key, "").split())[:180] for key in ("M", "F")]
                log("info", f"Word forms · cue {position + 1} · {phrase} · {audit[(position, phrase)]} "
                            f"· M {values[0]!r} · F {values[1]!r}")
            state.pending_pairs.clear()
            state.forms_complete = True
            state.stage = "ready"
    except Exception as exc:
        logger.warning("Speaker preparation failed during %s", state.stage, exc_info=True)
        detail = str(exc) if isinstance(exc, ValueError) else type(exc).__name__
        log("warn", f"Speaker preparation stopped during {state.stage} ({detail}). "
            "Continuing with available evidence.")
        state.pending_pairs.clear()
        state.stage = "ready" if state.hints else "skipped"
    finally:
        cancelled.set()
        state.seconds += time.monotonic() - started
        if state.stage == "ready":
            progress(f"Speaker analysis ready in {state.seconds:.1f}s · {len(state.hints)} hinted cues, "
                     f"{len(state.forms)} with generated forms")
        save()
