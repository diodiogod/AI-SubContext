"""Offline English to pt-BR candidate screening. No model calls or edits to jobs."""
import argparse
from collections import Counter
import json
from math import ceil
from pathlib import Path
import re
from time import perf_counter

from app.dialogue import clean, turns


def turn_evidence(source, translation):
    left, right = turns(source), turns(translation)
    if not left or [k for k, _ in left] != [k for k, _ in right]:
        return {"alignment": "check"}
    if len(left) < 2:
        return {}
    return {"alignment": "multiple", "turns": [
        i for i, ((_, en), (_, pt)) in enumerate(zip(left, right), 1)
        if detect(en, pt, personal=True)
    ]}


# Only flag observable agreement. A final -a or -o alone says very little.
PERSON = re.compile(
    r"\b(?:\w{2,}(?:ad|id|ud|os|eir|ári)|amig|sozinh|pront|cert|"
    r"louc|doid|maluc|honest|sincer|franc|quiet|viv|mort|bonit|lind|fei|"
    r"velh|nov|ric|burr|espert|estúpid|tol|chei|vazi|segur|confus|estranh|"
    r"bêbad|nu|frac|perfeit|ótim|péssim|mesm|únic|primeir|últim|put|brav|"
    r"séri|satisfeit|solteir|complet|frit|médic|alun|garot|menin|filh|irmã|"
    r"maravilhos|incrédul|bem-vind|grat|just|cobert|abert|pres|escrit|feit|"
    r"aceit|teimos|esquisit|sant|human)[oa]s?\b"
)
PREDICATE = re.compile(
    r"\b(?:sou|estou|tô|fui|ando|fico|sinto|estava|era|ser|estar|ficar|somos|"
    r"estamos|é|está|tá|parece|pareço|seja|fique|foi|são|estão|ficou|me deixou|"
    r"será|serei|seremos|serão|seria|seríamos|sendo|ficaria|ficarei|estaria|estarei)"
    r"(?:\s+(?:um|uma|o|a|muito|tão|bem|meio|mais|menos|mesmo|realmente|seu|sua|"
    r"meu|minha|completamente|sempre|um pouco|todo|toda|super)){0,3}\s+$"
)
SELF = re.compile(r"\b(?:i|i'm|i've|i'll|i'd|me|myself|we|we're|we've|we'll|us)\b")
OTHER = re.compile(r"\b(?:you|yourself|yourselves|you're|you've|you'll|you'd)\b")
DIRECT = re.compile(
    r"\b(?:(?:i|you|we)(?:'m|'re|'ve been|'ll be|'d be| (?:am|are|was|were|"
    r"look|seem|feel|felt|got|keep|have been|will be|(?:can|should|might|would) be|"
    r"(?:need|have|want) to be))|(?:are|were|am) (?:you|we|i))\b"
)
SUBJECT = re.compile(
    r"(?:^|\b)(?:(?:eu|você|tu|vocês|nós|a gente)\s+(?:\w+\s+){0,3}|"
    r"(?:não\s+)?(?:sou|estou|tô|fui|ando|fico|sinto|somos|estamos|pareço|"
    r"serei|seremos|ficarei|estarei|seja|fique|me deixou)\s+)$"
)


# Restrict extra forms to explicit personal subjects and occupational nouns.
PERSONAL_STATE = re.compile(
    r"\b(?:eu|você|a gente) (?:(?:não|nunca|sempre|já) )?"
    r"(?:fica|fico|estiver|estivesse|está|estou|ficar|ficasse|ficaria) "
    r"(?:(?:claramente|realmente|muito|tão|bem|mais|menos) ){0,2}"
)
PERSONAL_ROLE = re.compile(
    r"\b(?:sou|você é|eu era|você era|eu fui|você foi) uma? "
    r"(?:(?:bom|boa|ótim[oa]|excelente|grande|péssim[oa]) )?"
    r"(?:detetive|policial|atiradora?|médic[oa]|professora?|advogad[oa]|"
    r"agente|jornalista|artista|diretora?|enfermeir[oa]|investigadora?|"
    r"motorista|soldad[oa]|escritora?|atriz|ator|cantora?|engenheir[oa])\b"
)


def detect(source, translation, *, expanded=False, personal=False):
    """Return review reasons, never a proposed replacement or inferred gender."""
    en, pt = clean(source), clean(translation)
    reasons = set()
    if re.search(r"\b(?:thanks|thank you|thank ya|thank u|appreciate it)\b", en) and re.search(r"\bobrigad[oa]s?\b", pt):
        reasons.add("thanks")
    if re.search(r"\b(?:babe|baby|honey|darling|sweetheart|sweetie|dear|buddy|pal|mate)\b", en) and re.search(
        r"\b(?:querid|lind|gat|amig|fof|benzinh)[oa]\b", pt
    ):
        reasons.add("address")
    if re.search(r"\b(?:my|your|our|a|the) (?:best |old )?friend\b", en) and re.search(r"\bamig[oa]\b", pt):
        reasons.add("friend")
    for mark in PERSON.finditer(pt):
        prefix = pt[:mark.start()]
        match = PREDICATE.search(prefix)
        if not match:
            continue
        # Keep the potential subject local to its own predicate.
        clause = re.split(r"[.!?,;:]", prefix)[-1].strip() + " "
        if re.search(r"\b(?:ele|ela|eles|elas|isso|isto|aquilo)\b", clause):
            continue
        if not (SELF.search(en) or OTHER.search(en)):
            continue
        verb = match.group().split()[0]
        head = clause[:clause.rfind(verb + " ") + len(verb) + 1]
        local_en = re.split(r"[.!?,;:]", en)
        parts = [part for part in local_en if part.strip()]
        # Only carry an English subject across punctuation for an explicit PT subject.
        if SUBJECT.search(head) or (len(parts) == 1 and DIRECT.search(en) and clause.startswith(
                (verb + " ", "não " + verb + " "))):
            reasons.add("predicate")
    if (expanded or personal) and not reasons:
        # Broader fallback for personal descriptions outside the seed lexicon.
        # Keep agreement adjacent to a first/second-person predicate. Avoid
        # treating arbitrary nouns after a possessive as personal descriptors.
        if (SELF.search(en) or OTHER.search(en)) and re.search(
            r"\b(?:sou|estou|tô|somos|estamos|me deixa ser|me deixa ficar|"
            r"vocês? (?:é|são|está|estão|parece|parecem)) "
            r"(?:(?:muito|tão|mais|menos|bem|realmente|um pouco|meio) ){0,2}"
            r"(?!(?:para|como|contra|quando|agora|ainda|cedo|numa|perto|apenas|indo|"
            r"meio|muito|todos|todas|nada|tudo|fora|sempre|mesmo)\b)"
            r"(?!\w+(?:ando|endo|indo|ista)\b)\w{3,}(?:[oa]s?|ão|ã)\b", pt
        ):
            reasons.add("expanded")
    if personal and not reasons and (SELF.search(en) or OTHER.search(en)):
        if PERSONAL_ROLE.search(pt):
            reasons.add("role")
        if any(PERSON.match(pt, m.end()) for m in PERSONAL_STATE.finditer(pt)):
            reasons.add("state")
    return sorted(reasons)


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
