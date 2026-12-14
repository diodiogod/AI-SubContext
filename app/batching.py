"""Deterministic subtitle partitioning. End offsets are exclusive."""
import re


def milliseconds(timestamp):
    h, m, s, ms = map(int, re.split("[:,.]", timestamp))
    return ((h * 60 + m) * 60 + s) * 1000 + ms


def score(left, right, english=True):
    """Positive weights favor a cut. Weights are provisional."""
    a, b = (re.sub(r"<[^>]*>", "", cue["text"]).strip() for cue in (left, right))
    a = a.rstrip('"”’)]')
    b = b.lstrip(' -"–—“')
    gap = gap_ms(left, right)
    reasons = {}
    if gap < 0:
        reasons["overlap"] = -8
    elif gap >= 500:
        reasons["pause"] = min(8, gap // 500)
    if a.endswith(("...", "…", "-", "—", ",", ":")) or b[:1].islower():
        reasons["continuation"] = -8
    elif a.endswith("?"):
        reasons["question"] = -5
    elif a.endswith((".", "!")):
        reasons["sentence end"] = 2
    if english and re.match(r"(?i)(?:thank you|thanks|yes|no|yeah|okay|ok|sorry|sure|right|what)\b", b):
        reasons["possible reply"] = -5
    return reasons


def gap_ms(left, right):
    return milliseconds(right["start_time"]) - milliseconds(left["end_time"])


def signals(cues, end, timing, gaps, english=True):
    reasons = score(cues[end-1], cues[end], english)
    if timing == "text":
        reasons.pop("pause", None)
        reasons.pop("overlap", None)
    elif timing in {"local", "guarded"} and "pause" in reasons:
        # Exclude the gap under consideration. A minimum scale keeps millisecond
        # subtitle padding from turning every tiny gap into a scene change.
        near = sorted(gaps[max(0, end-13):end-1] + gaps[end:end+12])
        scale = max(500, near[3 * len(near) // 4]) if near else 500
        reasons["pause"] = min(8, gaps[end-1] // scale)
    if timing == "guarded":
        # Timing breaks ties. A long pause alone cannot overwhelm a continuation.
        if "pause" in reasons:
            reasons["pause"] = min(2, reasons["pause"])
        left = cues[end-1]["text"].strip()
        if english and re.fullmatch(r"(?i)(ok|okay|yes|no|yeah|wait)[, ]+\1[.!]*", left):
            reasons["repeated lead-in"] = -5
    return reasons


def plan(cues, target=25, radius=6, *, timing="absolute", move_cost=0, hard_cap=False,
         english=True, cut_costs=None):
    """Minimize penalties over bounded candidate positions at fixed call count."""
    if not 0 <= radius < target:
        raise ValueError("Require 0 <= radius < target")
    if timing not in {"absolute", "text", "local", "guarded"} or move_cost < 0:
        raise ValueError("Invalid timing mode or move cost")
    n = len(cues)
    if not n:
        return []
    if not radius:
        return [*range(target, n, target), n]
    gaps = [gap_ms(a, b) for a, b in zip(cues, cues[1:])] if timing in {"local", "guarded"} else []
    costs = {0: 0}
    parents = []
    count = (n + target - 1) // target
    ideal = n / count if hard_cap else target
    maximum = target if hard_cap else target + radius
    for i in range(1, count + 1):
        # Spread the spare capacity of the final batch over the track. With no
        # spare capacity the only feasible plan is the original fixed split.
        anchor = round(i * ideal)
        final = i == count
        low = max(i, anchor - radius, n - (count-i)*maximum)
        high = min(n - (count-i), anchor + radius, i*maximum)
        candidates = [n] if final else range(low, high + 1)
        layer = {}
        for end in candidates:
            penalty = 0 if final else -sum(signals(cues, end, timing, gaps, english).values())
            if cut_costs and not final:
                penalty += cut_costs.get(end, 0)
            if not final and end != anchor:
                penalty += move_cost
            # Allow a short remainder when the nominal last batch is small.
            minimum = max(1, int(ideal) - radius)
            if final and not hard_cap:
                minimum = min(minimum, n - anchor + target)
            options = [(cost + penalty + ((end-start-ideal) / 4)**2, start)
                       for start, cost in costs.items() if minimum <= end-start <= maximum]
            if options:
                layer[end] = min(options)
        parents.append(layer)
        costs = {end: pair[0] for end, pair in layer.items()}
    ends = []
    end = n
    for layer in reversed(parents):
        ends.append(end)
        end = layer[end][1]
    return ends[::-1]


def dialogue_ends(lines, size: int, language: str) -> list[int]:
    """Keep the minimum request count with a hard per-request cue limit."""
    cues = [dict(text=line.text, start_time=line.start_time, end_time=line.end_time)
            for line in lines]
    return plan(cues, size, min(6, size - 1), timing="guarded", hard_cap=True,
                english=language.lower().split("-")[0] in {"en", "english", "eng"})
