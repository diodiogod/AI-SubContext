"""Offline CPU speaker attribution experiment. Input times are in seconds."""
import json
import subprocess
import time
from collections import Counter
from pathlib import Path


from app.voice import (
    adaptive_groups, choose_examples, cluster_vectors, cue_vectors, decode, episode_groups,
    filter_short_groups, render_grid,
)


def attribute(start, end, segments, min_fraction=0.25, margin=0.15):
    """Return an anonymous speaker only for unambiguous overlap."""
    if end <= start:
        return None
    spans = {}
    for a, b, speaker in segments:
        if min(end, b) > max(start, a):
            spans.setdefault(speaker, []).append((max(start, a), min(end, b)))
    scores = []
    for speaker, ranges in spans.items():
        last, total = start, 0
        for a, b in sorted(ranges):
            total += max(0, b - max(last, a))
            last = max(last, b)
        scores.append((total / (end - start), speaker))
    scores.sort(reverse=True)
    if not scores or scores[0][0] < min_fraction:
        return None
    if len(scores) > 1 and scores[0][0] - scores[1][0] < margin:
        return None
    return scores[0][1]


def diarize(samples, offset, models, threshold=0.5, count=-1):
    import sherpa_onnx as so
    config = so.OfflineSpeakerDiarizationConfig(
        segmentation=so.OfflineSpeakerSegmentationModelConfig(
            pyannote=so.OfflineSpeakerSegmentationPyannoteModelConfig(model=str(models / "seg.onnx")),
            num_threads=3),
        embedding=so.SpeakerEmbeddingExtractorConfig(
            model=str(models / "wespeaker_en_voxceleb_resnet34_LM.onnx"), num_threads=3),
        clustering=so.FastClusteringConfig(num_clusters=count, threshold=threshold),
        min_duration_on=0.15, min_duration_off=0.12)
    if not config.validate():
        raise ValueError("Invalid diarization configuration")
    engine = so.OfflineSpeakerDiarization(config)
    return [(offset + s.start, offset + s.end, s.speaker)
            for s in engine.process(samples).sort_by_start_time()]


def match_voice(distances, maximum=0.60, margin=0.12):
    """Abstain if the nearest reference is distant or ambiguous."""
    ranked = sorted((d, k) for k, d in distances.items())
    if not ranked or not ranked[0][0] <= maximum:
        return None
    if len(ranked) > 1 and ranked[1][0] - ranked[0][0] < margin:
        return None
    return ranked[0][1]


def track_probe(job, stream, models, center=False, size=25, episode=False, *, adaptive=False):
    """Analyze a local job without reading its translations or writing voiceprints."""
    from app.batching import milliseconds, plan
    from scripts.probe_gender import turns
    lines = job["original_lines"]
    if not lines or size < 1:
        raise ValueError("Expected timed subtitles and a positive batch size")
    spans = [
        tuple(milliseconds(line[k]) / 1000 for k in ("start_time", "end_time"))
        if len(turns(line["text"])) == 1 else None for line in lines
    ]
    start = time.perf_counter()
    audio = decode(job["video_path"], stream, 0,
                   milliseconds(lines[-1]["end_time"]) / 1000 + 1, center)
    decoded = time.perf_counter()
    vectors = list(cue_vectors(audio, spans, models))
    embedded = time.perf_counter()
    if episode:
        groups = episode_groups(vectors, adaptive=adaptive)
        return dict(decode_seconds=decoded-start, embedding_seconds=embedded-decoded,
                    total_seconds=time.perf_counter()-start, **groups)
    batches = []
    first = 0
    for end in plan(lines, size, min(6, size-1), timing="guarded", hard_cap=True):
        ids = cluster_vectors(vectors[first:end])
        batches.append(dict(first_cue=first+1, last_cue=end, speakers=ids))
        first = end
    return dict(decode_seconds=decoded-start, embedding_seconds=embedded-decoded,
                total_seconds=time.perf_counter()-start, batches=batches)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("video", type=Path, nargs="?")
    source.add_argument("--job", help="Unique local job id prefix for a full English track")
    parser.add_argument("--batch-size", type=int, default=25)
    parser.add_argument("--episode", action="store_true", help="Cluster across the whole job")
    parser.add_argument("--adaptive", action="store_true", help="Expand beyond three recurring voices")
    parser.add_argument("--filter-short", action="store_true",
                        help="Reject additional groups dominated by very short cues")
    parser.add_argument("--filtered-limit", type=int, choices=(6, 9),
                        help="Maximum groups after --filter-short (default 9)")
    parser.add_argument("--grid", type=Path, help="New private JPEG for --job --episode")
    parser.add_argument("--grid-workers", type=int, choices=(1, 2, 3), default=1,
                        help="Concurrent FFmpeg frame extractions per grid")
    parser.add_argument("--models", required=True, type=Path)
    parser.add_argument("--stream", required=True, type=int)
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--duration", type=float, default=60)
    parser.add_argument("--center", action="store_true")
    parser.add_argument("--threshold", type=float, default=0.5)
    args = parser.parse_args()
    if args.grid and (not args.episode or args.grid.exists()):
        parser.error("--grid needs --episode and a new output path")
    if args.episode and not args.job:
        parser.error("--episode needs --job")
    if args.adaptive and not args.episode:
        parser.error("--adaptive needs --episode")
    if args.filter_short and not args.adaptive:
        parser.error("--filter-short needs --adaptive")
    if args.filtered_limit and not args.filter_short:
        parser.error("--filtered-limit needs --filter-short")
    if args.job is not None:
        jobs = json.loads(Path("data/jobs.json").read_text(encoding="utf-8-sig"))["jobs"]
        matches = [j for j in jobs if j["id"].startswith(args.job)]
        if len(matches) != 1:
            parser.error("Supply one unique local job id prefix")
        report = track_probe(matches[0], args.stream, args.models,
                             args.center, args.batch_size, args.episode, adaptive=args.adaptive)
        report["job_id"] = matches[0]["id"]
        if args.filter_short:
            report.update(filter_short_groups(report, matches[0]["original_lines"],
                                              limit=args.filtered_limit or 9))
        if args.grid:
            voices = list(report["examples"].items())
            paths = [args.grid.with_stem(f"{args.grid.stem}-{i // 3 + 1}") if i else args.grid
                     for i in range(0, len(voices), 3)]
            if any(path.exists() for path in paths):
                parser.error("Provide unused paths for all speaker grids")
            for i, path in zip(range(0, len(voices), 3), paths):
                render_grid(matches[0], dict(voices[i:i+3]), path, workers=args.grid_workers)
        print(json.dumps(report))
        raise SystemExit
    begin = time.perf_counter()
    audio = decode(args.video, args.stream, args.start, args.duration, args.center)
    segments = diarize(audio, args.start, args.models, args.threshold)
    print(json.dumps(dict(seconds=time.perf_counter()-begin, segments=segments)))
