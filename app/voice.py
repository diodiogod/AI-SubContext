"""Local speaker embeddings and representative frames. Optional dependencies load on use."""
import json
import os
import shutil
import subprocess
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from importlib.util import find_spec
from pathlib import Path

from app.batching import milliseconds
from app.dialogue import turns


MODEL_NAME = "wespeaker_en_voxceleb_resnet34_LM.onnx"
MODEL_DIR = Path(os.getenv("SUBTITLE_SPEAKER_MODELS") or
                 Path(__file__).resolve().parents[1] / "data" / "speaker_models")


def setup_error():
    missing = [tool for tool in ("ffmpeg", "ffprobe") if not shutil.which(tool)]
    if missing:
        return "Speaker analysis needs " + " and ".join(missing) + " on PATH."
    if any(find_spec(pkg) is None for pkg in ("numpy", "scipy", "sherpa_onnx", "PIL")):
        return "Install requirements-speakers.txt in the app environment to enable speaker analysis."
    if not (MODEL_DIR / MODEL_NAME).is_file():
        return f"Speaker analysis needs {MODEL_NAME} in the speaker models folder."
    return ""


def choose_stream(streams, stream_id=-1):
    """Select an English audio track, avoiding dubbed or commentary tracks by default."""
    if stream_id >= 0:
        for track in streams:
            if track["index"] == stream_id:
                return track
        raise ValueError(f"Audio stream {stream_id} was not found")
    english = []
    for track in streams:
        tags = track.get("tags", {})
        lang = tags.get("language", "").lower().split("-")[0]
        if lang in ("en", "eng", "english") or (len(streams) == 1 and lang in ("", "und")):
            english.append(track)
    if not english:
        raise ValueError("No identifiable English audio. Choose an audio stream in the job settings.")

    def rank(track):
        title = track.get("tags", {}).get("title", "").lower()
        flags = track.get("disposition", {})
        secondary = flags.get("comment") or flags.get("visual_impaired") or any(
            word in title for word in ("commentary", "audio description", "descriptive audio"))
        return not secondary, track.get("channels", 0) >= 3, flags.get("default", 0)

    return max(english, key=rank)


def audio_tracks(video):
    raw = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "a", "-show_streams", "-of", "json",
        "-protocol_whitelist", "file,pipe", video,
    ], timeout=60)
    return json.loads(raw).get("streams", [])


def probe_stream(video, stream_id):
    return choose_stream(audio_tracks(video), stream_id)


def speech_sections(groups):
    """Skip long gaps. Keep a seek preroll and a bounded decoded section."""
    for chunk, entries in sorted(groups.items()):
        offset = chunk * 180
        part = []
        end = offset
        for entry in sorted(entries, key=lambda x: x[1]):
            if entry[1] - end >= 20:
                if part:
                    yield offset, part
                part = []
                offset = int(entry[1]) - 2
            part.append(entry)
            end = max(end, entry[2])
        if part:
            yield offset, part


def cuda_vectors(audio, spans, offset, embed):
    import numpy as np
    clips, positions = [], []
    result = [None] * len(spans)
    for i, span in enumerate(spans):
        a, b = (round((t-offset) * 16000) for t in span)
        if a >= 0 and b <= len(audio) and b-a >= 6400 and np.any(audio[a:b]):
            clips.append(audio[a:b])
            positions.append(i)
    if clips:
        for i, vector in zip(positions, embed(clips), strict=True):
            result[i] = vector
    return result


def analyze_audio(video, track, cues, interrupted, on_chunk=None, device="cpu", on_device=None):
    """Bound decoded PCM memory even on a feature film. Preserve original cue order."""
    import sherpa_onnx as so

    started = time.perf_counter()
    extractor = embed = None
    vectors = [None] * len(cues)
    center = track.get("channel_layout", "").split("(")[0] in {
        "3.0", "3.1", "5.0", "5.1", "6.1", "7.1"
    }
    groups = {}
    for i, cue in enumerate(cues):
        start, end = (milliseconds(cue[k]) / 1000 for k in ("start_time", "end_time"))
        if 0.4 <= end - start <= 30 and len(turns(cue["text"])) == 1:
            groups.setdefault(int(start // 180), []).append((i, start, end))
    def read_section(offset, entries):
        if interrupted():
            return None
        duration = max(end for _, _, end in entries) - offset + 0.5
        tick = time.perf_counter()
        audio = decode(video, track["index"], offset, duration, center)
        return audio, offset, time.perf_counter() - tick

    # Read one section ahead while the CPU embeds the current section. Never
    # have two FFmpeg audio readers seeking through the same media at once.
    sections = list(speech_sections(groups))
    skipped = sum(max(e[2] for e in items) + .5 - chunk * 180 for chunk, items in groups.items())
    skipped -= sum(max(e[2] for e in items) + .5 - offset for offset, items in sections)
    decode_seconds = embed_seconds = 0.0
    with ThreadPoolExecutor(max_workers=1) as reader, ExitStack() as stack:
        pending = reader.submit(read_section, *sections[0]) if sections else None
        if device != "cpu" and pending:
            from app import voice_cuda
            try:
                name = next((d["name"] for d in voice_cuda.devices() if d["id"] == device), None)
                if not name:
                    raise RuntimeError("Selected GPU unavailable")
                embed = stack.enter_context(voice_cuda.worker(device, MODEL_DIR / MODEL_NAME))
                if on_device:
                    on_device(name, "")
            except (OSError, RuntimeError) as exc:
                if on_device:
                    on_device("CPU", str(exc))
        for number, (_, entries) in enumerate(sections, 1):
            if interrupted():
                return None
            if on_chunk:
                on_chunk(number, len(sections))
            result = pending.result()
            if result is None or interrupted():
                return None
            audio, offset, elapsed = result
            decode_seconds += elapsed
            if number < len(sections):
                pending = reader.submit(read_section, *sections[number])
            tick = time.perf_counter()
            spans = [(start, end) for _, start, end in entries]
            if embed:
                try:
                    values = cuda_vectors(audio, spans, offset, embed)
                except (OSError, RuntimeError, ValueError) as exc:
                    stack.close()
                    embed = None
                    if on_device:
                        on_device("CPU", str(exc))
            if not embed:
                if extractor is None:
                    extractor = so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(
                        model=str(MODEL_DIR / MODEL_NAME), num_threads=3))
                values = cue_vectors(audio, spans, MODEL_DIR, offset, extractor=extractor)
            for (i, _, _), vector in zip(entries, values, strict=True):
                if interrupted():
                    return None
                vectors[i] = vector
            embed_seconds += time.perf_counter() - tick
    tick = time.perf_counter()
    result = filter_short_groups(episode_groups(vectors, adaptive=True), cues, limit=6)
    result["timings"] = dict(skipped_media=round(skipped, 3), decode=round(decode_seconds, 3), embedding=round(embed_seconds, 3),
                             clustering=round(time.perf_counter()-tick, 3),
                             audio=round(time.perf_counter()-started, 3))
    return result


def decode(video, stream, offset, duration, center):
    import numpy as np
    args = ["ffmpeg", "-v", "error", "-ss", str(offset), "-i", str(video),
            "-t", str(duration), "-map", f"0:{stream}"]
    if center:
        args += ["-af", "pan=mono|c0=FC"]
    raw = subprocess.check_output(args + ["-ar", "16000", "-ac", "1", "-f", "f32le", "-"],
                                  timeout=max(120, duration * 2))
    return np.frombuffer(raw, dtype="<f4")


def cue_vectors(audio, spans, models, offset=0, min_seconds=0.4, *, extractor=None):
    """16 kHz mono input. Use None for cues with multiple marked speakers."""
    import numpy as np
    import sherpa_onnx as so
    model = extractor or so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(
        model=str(models / MODEL_NAME), num_threads=3))
    for span in spans:
        if span is None:
            yield None
            continue
        a, b = (round((t-offset) * 16000) for t in span)
        if a < 0 or b > len(audio) or b-a < min_seconds * 16000 or not np.any(audio[a:b]):
            yield None
            continue
        stream = model.create_stream()
        stream.accept_waveform(16000, audio[a:b])
        stream.input_finished()
        if not model.is_ready(stream):
            yield None
            continue
        vec = np.asarray(model.compute(stream))
        norm = np.linalg.norm(vec)
        yield vec / norm if np.isfinite(norm) and norm > 0 else None


def cluster_vectors(vectors, threshold=0.85):
    """Return local IDs with missing entries retained in original order."""
    from scipy.cluster.hierarchy import fcluster, linkage
    from scipy.spatial.distance import pdist
    usable = [v for v in vectors if v is not None]
    labels = [1]
    if len(usable) > 1:
        tree = linkage(pdist(usable, "cosine"), method="average")
        labels = fcluster(tree, threshold, criterion="distance")
    ids = iter(labels)
    return [int(next(ids)) if v is not None else None for v in vectors]


def choose_examples(ranked, spacing=20, limit=3):
    """Prefer different parts of the story over consecutive frames."""
    chosen = []
    for number in ranked:
        if all(abs(number-other) >= spacing for other in chosen):
            chosen.append(number)
            if len(chosen) == limit:
                break
    return sorted(chosen)


def adaptive_groups(groups):
    """Keep the three leading clusters, then add recurring voices with diverse examples."""
    speakers = groups["speakers"]
    counts = Counter(speakers)
    minimum = max(6, (len(speakers) + 49) // 50)
    examples = {}
    for voice, samples in groups["examples"].items():
        if len(examples) >= 9:
            break
        if len(examples) < 3 or (counts[voice] >= minimum and len(samples) >= 3):
            examples[voice] = samples
    return dict(speakers=[v if v in examples else None for v in speakers], examples=examples)


def filter_short_groups(groups, lines, *, limit=9):
    """Experimental follow-up. Drop added clusters dominated by short replies."""
    if limit < 3:
        raise ValueError("Keep at least the three original groups")
    counts = Counter()
    longer = Counter()
    for voice, line in zip(groups["speakers"], lines, strict=True):
        if voice:
            counts[voice] += 1
            longer[voice] += len(line["text"].split()) >= 3
    examples = {key: samples for i, (key, samples) in enumerate(groups["examples"].items())
                if i < 3 or 2 * longer[key] > counts[key]}
    examples = dict(list(examples.items())[:limit])
    return dict(speakers=[v if v in examples else None for v in groups["speakers"]], examples=examples)


def episode_groups(vectors, *, adaptive=False):
    """Return recurring IDs and examples. Do not export voice features."""
    import numpy as np
    labels = cluster_vectors(vectors)
    common = Counter(x for x in labels if x is not None).most_common(None if adaptive else 3)
    result = [None] * len(labels)
    examples = {}
    for index, (label, count) in enumerate(common, 1):
        if count < 3:
            continue
        voice = f"V{index}"
        members = [i for i, value in enumerate(labels) if value == label]
        centroid = np.mean([vectors[i] for i in members], axis=0)
        ranked = sorted(members, key=lambda i: -np.dot(vectors[i], centroid))
        examples[voice] = choose_examples(i+1 for i in ranked)
        for i in members:
            result[i] = voice
    groups = dict(speakers=result, examples=examples)
    return adaptive_groups(groups) if adaptive else groups


def render_grid(job, examples, path, *, workers=1):
    """Write a local JPEG of the selected subtitle midpoints."""
    from io import BytesIO
    from PIL import Image, ImageDraw, ImageFont

    grid = Image.new("RGB", (1344, 756))
    draw = ImageDraw.Draw(grid)
    try:
        font = ImageFont.truetype("arialbd.ttf", 21)
    except OSError:
        font = ImageFont.load_default()

    def extract(tile):
        cue = job["original_lines"][tile[-1]-1]
        midpoint = sum(milliseconds(cue[k]) for k in ("start_time", "end_time")) / 2000
        return subprocess.check_output([
            "ffmpeg", "-v", "error", "-ss", str(midpoint), "-threads", "4",
            "-i", job["video_path"], "-frames:v", "1", "-vf", "scale=448:252",
            "-f", "image2pipe", "-vcodec", "png", "-"], timeout=60)

    tiles = [(row, col, voice, number) for row, (voice, numbers) in enumerate(examples.items())
             for col, number in enumerate(numbers)]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for (row, col, voice, number), raw in zip(tiles, pool.map(extract, tiles), strict=True):
            x, y = col*448, row*252
            with Image.open(BytesIO(raw)) as frame:
                grid.paste(frame, (x, y))
            draw.text((x+6, y+6), f"{voice} #{number}", font=font, fill="white",
                      stroke_width=2, stroke_fill="black")
    with path.open("xb") as dest:
        grid.save(dest, format="JPEG", quality=92)
