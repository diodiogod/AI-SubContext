"""Offline English to pt-BR candidate screening. No model calls or edits to jobs."""
import argparse
from collections import Counter
import json
from math import ceil
from pathlib import Path
import re
from time import perf_counter

from app.gender_review import detect, turn_evidence, PERSON, PREDICATE, clean, turns


def eligible(jobs):
    unique = {}
    for job in sorted(jobs, key=lambda j: j["created_at"]):
        settings = job["settings"]
        if (job["status"] == "completed" and len(job["original_lines"]) > 200
                and settings["source_language"].lower() == "en"
                and settings["target_language"].lower() == "pt-br"):
            unique[job["original_srt"]] = job
    return list(unique.values())


def scan(job, *, expanded=False, personal=False):
    translations = {line["position"]: line["text"] for line in job["translated_lines"]}
    for line in job["original_lines"]:
        pos = line["position"]
        pt = translations[pos]
        reasons = detect(line["text"], pt, expanded=expanded, personal=personal)
        evidence = turn_evidence(line["text"], pt) if personal and reasons else {}
        yield dict(position=pos, source=line["text"], translation=pt,
                   reasons=reasons, **evidence)


def windows(positions, count, margin=1, capacity=9):
    """Pack neighboring evidence per title. Never join unrelated scenes."""
    groups = []
    for pos in sorted(set(positions)):
        start, end = max(0, pos-margin), min(count, pos+margin+1)
        if groups and start <= groups[-1][1] and end-groups[-1][0] <= capacity:
            groups[-1] = (groups[-1][0], end)
        else:
            groups.append((start, end))
    return groups


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=Path, default=Path("data/jobs.json"))
    parser.add_argument("--output", type=Path, help="Local JSON containing private subtitle text")
    parser.add_argument("--expanded", action="store_true", help="Include broader personal descriptions")
    parser.add_argument("--personal", action="store_true", help="Expanded plus personal states and roles")
    args = parser.parse_args()
    jobs = eligible(json.loads(args.jobs.read_text(encoding="utf-8-sig"))["jobs"])
    counts = Counter()
    reasons = Counter()
    results = {}
    start = perf_counter()
    for job in jobs:
        lines = list(scan(job, expanded=args.expanded, personal=args.personal))
        hits = [l for l in lines if l["reasons"]]
        for line in hits:
            reasons.update(line["reasons"])
        groups = windows([l["position"] for l in hits], len(lines))
        stats = dict(cues=len(lines), hits=len(hits), nearby=len(groups),
                     frames=sum(b-a for a, b in groups), triples=ceil(len(hits)/3),
                     singles=ceil(len(hits)/9), full=ceil(len(lines)/9))
        counts.update(stats)
        results[job["id"]] = dict(stats=stats, hits=hits, windows=groups)
        print(job["id"][:8], stats)
    print(len(jobs), dict(counts), dict(reasons), round(perf_counter()-start, 3), "seconds")
    if args.output:
        args.output.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf8")


if __name__ == "__main__":
    main()
