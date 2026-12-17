"""Offline translation experiments with anonymous voice labels.

These grades are test stimuli, not probabilities. The app never imports this probe.
"""
import json
from collections import Counter
from copy import deepcopy


MODES = ("control", "ids", "gender", "category", "numeric", "prefix", "prose", "map", "compact")


def voice_band(similarity, margin, duration):
    """Map three acoustic indicators to experimental bands, independent of role truth."""
    if similarity >= 0.55 and margin >= 0.30 and duration >= 1.5:
        return 95
    if similarity >= 0.40 and margin >= 0.15 and duration >= 0.8:
        return 75
    return 55


def vote_agreement(labels):
    """Require two matching observations out of three. Unknown includes missing panels."""
    if len(labels) != 3:
        raise ValueError("Use exactly three panels")
    counts = Counter(labels)
    for agreement in ("masculine", "feminine"):
        if counts[agreement] >= 2:
            return agreement
    return "unknown"


def with_voice(messages, evidence, mode):
    """Map global cue positions to (anonymous ID, M/F/U, illustrative band)."""
    if mode not in MODES:
        raise ValueError(mode)
    result = deepcopy(messages)
    if mode == "control":
        return result
    payload = json.loads(result[1]["content"])
    legend = " Voice IDs indicate the likely speaker, not the addressee. Never print metadata."
    if mode != "ids":
        legend += (
            " M and F mean masculine and feminine grammatical agreement for the speaker, U means unknown."
            " Use for first person and thanks, not for the person addressed."
            " Trust explicit dialogue over conflicting estimates."
        )
    if mode not in ("ids", "gender"):
        legend += " Confidence estimates may be wrong. Disregard weak evidence when uncertain."
    if mode == "prefix":
        legend += " A prefix like [V4 M85%] is speaker metadata only."
    if mode == "map":
        payload["voice_by_position"] = {}
    if mode == "prose":
        payload["voice_notes"] = []
    for row in payload["lines"]:
        i = row["position"]
        if i not in evidence:
            continue
        voice, gender, score = evidence[i]
        label = f"{voice} {gender}{score}%"
        if mode == "prefix":
            row["text"] = f"[{label}] " + row["text"]
        elif mode == "compact":
            row["speaker"] = label
        elif mode == "prose":
            word = {"M": "masculine", "F": "feminine", "U": "unknown"}[gender]
            payload["voice_notes"].append(
                f"At position {i}, likely speaker {voice} uses {word} agreement ({score}% confidence)."
            )
        elif mode == "map":
            payload["voice_by_position"][str(i)] = label
        else:
            row["speaker"] = voice
            if mode != "ids":
                row["agreement"] = gender
            if mode == "category":
                row["confidence"] = "high" if score >= 85 else "medium" if score >= 70 else "low"
            if mode == "numeric":
                row["confidence"] = f"{score}%"
    result[0]["content"] += legend
    result[1]["content"] = json.dumps(payload, ensure_ascii=False)
    return result
