"""Offline experiments with short speaker turns. No changes to translation jobs."""
import re

from app.batching import gap_ms, milliseconds
from app.dialogue import analyze, clean, person_hints, turns


def speaker_only(cues, speakers, agreement, revised):
    """Change first-person agreement without disturbing the original listener links."""
    links, _ = analyze(cues, speakers)
    return [
        person_hints(cue["text"], agreement.get(revised[i]),
                     agreement.get(links[i].listener) if i in links else None)
        for i, cue in enumerate(cues)
    ]


def refine(cues, speakers, vectors, threshold=0.30):
    """Use three unanimous longer examples as an alternative to a short-turn cluster."""
    import numpy as np

    durations = [milliseconds(c["end_time"]) - milliseconds(c["start_time"]) for c in cues]
    anchors, targets = [], []
    for i, (duration, voice, vector) in enumerate(zip(durations, speakers, vectors, strict=True)):
        if voice and vector is not None and len(turns(cues[i]["text"])) == 1:
            if duration >= 1500:
                anchors.append(i)
            elif 400 <= duration < 1500:
                targets.append(i)
    result = list(speakers)
    if len(anchors) < 3 or not targets:
        return result
    scores = np.stack([vectors[i] for i in targets]) @ np.stack([vectors[i] for i in anchors]).T
    for i, row in zip(targets, scores):
        best = np.argsort(-row, kind="stable")[:3]
        votes = {speakers[anchors[k]] for k in best}
        if len(votes) == 1 and row[best[-1]] >= threshold:
            result[i] = votes.pop()
    return result


def calls(cues, speakers, agreement):
    """Standalone call, immediate second-person follow-up, then a reply."""
    results = {}
    for i in range(1, len(cues) - 2):
        window = cues[i-1:i+3]
        phrase = clean(cues[i]["text"])
        if not re.fullmatch(r"(?:babe|buddy|honey|darling)[!?]+", phrase):
            continue
        if any(len(turns(c["text"])) != 1 for c in window):
            continue
        if not re.match(r"^you\b", clean(window[2]["text"])):
            continue
        if any(not cue.get("start_time") or not cue.get("end_time") for cue in window):
            continue
        gaps = [gap_ms(x, y) for x, y in zip(window, window[1:])]
        if not (0 <= gaps[0] <= 1500 and 0 <= gaps[1] <= 400 and 0 <= gaps[2] <= 3500):
            continue
        before, caller, follow, reply = speakers[i-1:i+3]
        gender = agreement.get(before)
        if gender not in ("masculine", "feminine") or agreement.get(reply) != gender:
            continue
        if {before, reply}.intersection((caller, follow)) or (caller and follow and caller != follow):
            continue
        results[i] = {phrase.rstrip("!?"): gender}
    return results


def compare(cues, speakers, agreement, vectors, thresholds=(0.30, 0.25)):
    """Compare hints only. Return one-based cue numbers without storing audio features."""
    baseline = speaker_only(cues, speakers, agreement, speakers)

    def changed(after):
        return [{"cue": i, "before": a, "after": b}
                for i, (a, b) in enumerate(zip(baseline, after, strict=True), 1) if a != b]

    report = {"calls": {i+1: hint for i, hint in calls(cues, speakers, agreement).items()},
              "variants": []}
    for threshold in thresholds:
        revised = refine(cues, speakers, vectors, threshold)
        report["variants"].append({
            "threshold": threshold,
            "changed_voices": sum(a != b for a, b in zip(speakers, revised)),
            "all_links": changed(speaker_only(cues, revised, agreement, revised)),
            "speaker_only": changed(speaker_only(cues, speakers, agreement, revised)),
        })
    return report
