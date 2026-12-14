"""Offline listener and cut hypotheses for timed English subtitles."""
import argparse
import json
import re
from collections import defaultdict
from pathlib import Path

from app.batching import gap_ms, plan
from app.dialogue import (
    Link, PLURAL, analyze, clean, guarded_partitions, partitions, person_hints, turns,
)


TITLE = re.compile(r"\b(Mr|Mrs|Ms|Miss)\.?\s+([A-Z][a-z]+)\b")


def title_memory(previous_tracks):
    """Caller supplies earlier English tracks from the same series only."""
    evidence = defaultdict(lambda: defaultdict(set))
    for episode, cues in enumerate(previous_tracks):
        for n, cue in enumerate(cues):
            for title, surname in TITLE.findall(cue["text"]):
                gender = "masculine" if title == "Mr" else "feminine"
                evidence[surname][gender].add((episode, n))
    return {name: gender for name, groups in evidence.items() if len(groups) == 1
            for gender, hits in groups.items() if len(hits) >= 2}


def named_listeners(cues, memory):
    """Short-lived name calls. Stop on an intervening turn or a pause."""
    result = {}
    for i, cue in enumerate(cues):
        match = re.fullmatch(r"([A-Z][a-z]+)[!?]", cue["text"].strip())
        if not match or match[1] not in memory:
            continue
        for j in range(i+1, min(i+3, len(cues))):
            if not 0 <= gap_ms(cues[j-1], cues[j]) <= 3500:
                break
            text = clean(cues[j]["text"])
            if (not re.match(r"^you\b", text) or PLURAL.search(text)
                    or len(turns(cues[j]["text"])) != 1):
                break
            result[j] = (match[1], memory[match[1]])
    return result


def dialogue_context(cues, speakers, cast, start, end, *, memory=None, margin=5):
    """Compact English source evidence. Bounds are zero-based, end exclusive."""
    if not 0 <= start < end <= len(cues) or margin < 0:
        raise ValueError("Invalid dialogue bounds")
    links, _ = analyze(cues, speakers)
    named = named_listeners(cues, memory or {})
    before = max(0, start-margin)
    after = min(len(cues), end+margin)
    voices = set(speakers[before:after]) - {None}

    def context_line(i):
        return [speakers[i], cues[i]["text"]]

    metadata = []
    for i in range(start, end):
        item = {}
        if speakers[i]:
            item["from"] = speakers[i]
        if i in named:
            name, agreement = named[i]
            item.update(to=name, to_agreement=agreement)
        elif i in links:
            item["to"] = links[i].listener
            voices.add(links[i].listener)
        metadata.append(item)
    return dict(
        before=[context_line(i) for i in range(before, start)],
        after=[context_line(i) for i in range(end, after)],
        agreement={v: cast[v] for v in sorted(voices) if cast.get(v) in {"feminine", "masculine"}},
        metadata=metadata,
    )


def dialogue_payload(cues, speakers, cast, start, end, mode="compact", *, memory=None):
    """Preview source-only evidence for the compact, phrases and sparse trials."""
    if mode not in ("compact", "phrases", "sparse"):
        raise ValueError("Unknown prompt mode")
    payload = dialogue_context(cues, speakers, cast, start, end, memory=memory)
    lines = []
    for i, meta in enumerate(payload.pop("metadata"), start):
        item = dict(position=i, text=cues[i]["text"])
        if mode != "sparse":
            item.update(meta)
        if mode != "compact":
            speaker = cast.get(meta.get("from"))
            listener = meta.get("to_agreement", cast.get(meta.get("to")))
            hints = person_hints(item["text"], speaker, listener)
            if hints:
                item["person_agreement"] = hints
        lines.append(item)
    if mode == "sparse":
        payload = {key: [text for _, text in payload[key]] for key in ("before", "after")}
    return dict(lines=lines, **payload)


def diagnostics(cues, speakers, size=25):
    """Compute structural checks only. Do not interpret these as translation accuracy."""
    links, _ = analyze(cues, speakers)
    baseline = plan(cues, size, min(6, size-1), timing="guarded", hard_cap=True)
    result = dict(cues=len(cues), voices=sum(bool(x) for x in speakers),
                  inferred=len(links), two_sided=sum(len(x.evidence) == 2 for x in links.values()))
    for key, cuts in (("text", baseline), ("speaker", partitions(cues, speakers, size)),
                      ("guarded", guarded_partitions(cues, speakers, size))):
        interior = set(cuts[:-1])
        split = sum(any(k in interior for j in link.evidence
                        for k in range(min(i, j)+1, max(i, j)+1))
                    for i, link in links.items())
        result[key] = dict(
            ends=cuts,
            moved=sum(x != y for x, y in zip(cuts, baseline, strict=True)),
            linked_cues_split=split,
            quick_same_voice=sum(bool(speakers[k]) and speakers[k] == speakers[k-1]
                                 and gap_ms(cues[k-1], cues[k]) <= 900 for k in interior),
            after_question=sum(cues[k-1]["text"].rstrip().endswith("?") for k in interior),
        )
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--job", required=True, help="Unique English job ID or prefix")
    parser.add_argument("--jobs", type=Path, default=Path("data/jobs.json"))
    parser.add_argument("--voices", type=Path, required=True,
                        help="JSON from probe_diarization --episode for this job")
    parser.add_argument("--size", type=int, default=25)
    parser.add_argument("--preview", type=int, help="Show the batch containing this one-based cue")
    parser.add_argument("--cast", type=Path, help="JSON mapping voice IDs to agreement")
    parser.add_argument("--planner", choices=("text", "speaker", "guarded"), default="text")
    parser.add_argument("--mode", choices=("compact", "phrases", "sparse"), default="compact")
    args = parser.parse_args()
    jobs = json.loads(args.jobs.read_text(encoding="utf-8-sig"))["jobs"]
    matches = [j for j in jobs if j["id"].startswith(args.job)]
    if not args.job or len(matches) != 1 or args.size < 1:
        parser.error("Provide one unique job prefix and a positive batch size")
    data = json.loads(args.voices.read_text(encoding="utf-8-sig"))
    speakers = data.get("speakers")
    if not isinstance(speakers, list) or any(s is not None and not isinstance(s, str)
                                             for s in speakers):
        parser.error("Expected an episode speakers array with strings or nulls")
    if data.get("job_id", matches[0]["id"]) != matches[0]["id"]:
        parser.error("The voice report belongs to another job")
    cues = matches[0]["original_lines"]
    if len(speakers) != len(cues):
        parser.error("The voice report must contain exactly one entry per source cue")
    report = diagnostics(cues, speakers, args.size)
    if args.preview is not None:
        if not 1 <= args.preview <= len(cues):
            parser.error("Preview cue is outside the source track")
        cast = json.loads(args.cast.read_text(encoding="utf-8-sig")) if args.cast else {}
        if not isinstance(cast, dict) or any(v not in ("masculine", "feminine", "unknown")
                                             for v in cast.values()):
            parser.error("Expected voice IDs mapped to masculine, feminine or unknown")
        start = 0
        for end in report[args.planner]["ends"]:
            if args.preview <= end:
                report = dialogue_payload(cues, speakers, cast, start, end, args.mode)
                break
            start = end
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
