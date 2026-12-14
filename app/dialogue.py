"""Local English conversation analysis and timing-aware batch boundaries."""
import re
from collections import Counter
from dataclasses import dataclass

from app.batching import gap_ms, milliseconds, plan, score


def clean(text):
    text = re.sub(r"</font>\s*<font\b", " <font", text, flags=re.I)
    return " ".join(re.sub(r"<[^>]*>|\{[^}]*\}", "", text).lower().replace("’", "'").split())


COLOR_SPAN = re.compile(
    r"""<font\s+color=['"]?(#[a-f0-9]{6})['"]?\s*>(.*?)</font>""", re.I | re.S
)


def turns(text):
    """Split explicit turn markers only. Colors have no meaning across cues."""
    if COLOR_SPAN.search(text):
        if clean(COLOR_SPAN.sub("", text)):
            return []
        groups = []
        for color, span in COLOR_SPAN.findall(text):
            color = color.lower()
            if groups and groups[-1][0] == color:
                groups[-1] = (color, groups[-1][1] + " " + clean(span))
            else:
                groups.append((color, clean(span)))
        return groups
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if len(lines) > 1 and all(re.match(r"^[-–—]", line) for line in lines):
        return [("-", clean(line[1:])) for line in lines]
    return [("", clean(text))]


@dataclass(frozen=True)
class Link:
    listener: str
    evidence: tuple[int, ...]  # Zero-based indices, including across batch boundaries.


DIRECT = re.compile(r"\b(?:you|your|yours|yourself|yourselves|babe|buddy|honey|darling)\b")
PLURAL = re.compile(r"\b(?:you (?:all|two|both|guys)|yourselves|everybody|everyone)\b")


def analyze(cues, speakers):
    """Infer before cutting. Never propagate a link across an ambiguous turn."""
    if len(cues) != len(speakers):
        raise ValueError("One speaker entry per cue is required")
    gaps = [gap_ms(left, right) for left, right in zip(cues, cues[1:])]
    mixed = [len(turns(c["text"])) != 1 for c in cues]
    text = [clean(c["text"]) for c in cues]
    times = [milliseconds(c["start_time"]) for c in cues]
    links, costs = {}, {}

    def neighbor(i, step):
        for distance in range(1, 5):
            j = i + distance * step
            if not 0 <= j < len(cues) or mixed[j]:
                break
            gap = gaps[min(j, j-step)]
            if gap > 3500 or gap < -250 or abs(times[i] - times[j]) > 10000:
                break
            if speakers[j] != speakers[i]:
                return j if speakers[j] else None
        return None

    for i, voice in enumerate(speakers):
        if not voice or mixed[i]:
            continue
        if i and voice == speakers[i-1] and not mixed[i-1] and gaps[i-1] <= 900:
            costs[i] = 2
        if not DIRECT.search(text[i]) or PLURAL.search(text[i]):
            continue
        evidence = tuple(j for j in (neighbor(i, -1), neighbor(i, 1)) if j is not None)
        if len({speakers[j] for j in evidence}) != 1:
            continue
        links[i] = Link(speakers[evidence[0]], evidence)
    for i, link in links.items():
        for j in link.evidence:
            for cut in range(min(i, j)+1, max(i, j)+1):
                costs[cut] = max(costs.get(cut, 0), 4 if j > i else 2)
    return links, costs


def partitions(cues, speakers, size=25):
    _, costs = analyze(cues, speakers)
    return plan(cues, size, min(6, size-1), timing="guarded", hard_cap=True, cut_costs=costs)


def guarded_partitions(cues, speakers, size=25):
    """Reject a new partition if it worsens any protected dialogue signal."""
    links, costs = analyze(cues, speakers)
    args = dict(target=size, radius=min(6, size-1), timing="guarded", hard_cap=True)
    base = plan(cues, **args)
    if not costs:
        return base
    risks = [Counter() for _ in cues]
    for cut in range(1, len(cues)):
        flags = score(cues[cut-1], cues[cut])
        for key in ("question", "continuation", "overlap", "possible reply"):
            risks[cut][key] = int(key in flags)
        risks[cut]["turn"] = int(bool(speakers[cut]) and speakers[cut] == speakers[cut-1]
                                 and gap_ms(cues[cut-1], cues[cut]) <= 900)
    for i, link in links.items():
        for j in link.evidence:
            for cut in range(min(i, j)+1, max(i, j)+1):
                risks[cut]["exchange"] += 1

    def totals(cuts):
        return sum((risks[cut] for cut in cuts[:-1]), Counter())

    limit = totals(base)
    best, best_cost = base, sum(limit.values())
    for weighting in (costs, {k: sum(v.values()) * 3 for k, v in enumerate(risks)}):
        candidate = plan(cues, **args, cut_costs=weighting)
        counts = totals(candidate)
        if sum(counts.values()) < best_cost and all(value <= limit[key] for key, value in counts.items()):
            best, best_cost = candidate, sum(counts.values())
    return best


PERSON = re.compile(
    r"\b(?P<thanks>thanks|thank you)\b|"
    r"\b(?P<self>i(?:'m| am| was| look(?:ed)?| feel| seem))\b|"
    r"\b(?P<other>you(?:'re|'ve been| (?:are|were|look(?:ed)?|seem|feel|"
    r"(?:might|must|should|could|need to|have to) be))|are you|were you)\b"
)


def person_hints(text, speaker, listener):
    """Bind grammatical agreement to English phrases, including mixed roles."""
    if len(turns(text)) != 1:
        return {}
    cleaned = clean(text).replace("’", "'")
    hints = {}
    for match in PERSON.finditer(cleaned):
        if match.lastgroup == "other":
            if PLURAL.search(cleaned):
                continue
            agreement = listener
        else:
            agreement = speaker
        if agreement in ("masculine", "feminine"):
            hints[match[0]] = agreement
    return hints
