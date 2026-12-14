"""Derive optional target-language agreement forms from contrasting translations."""
import json
import re
from collections import Counter
from difflib import SequenceMatcher
from os.path import commonprefix


def candidates(lines):
    """Keep the selected gender out of the vocabulary generation request."""
    result = []
    for line in lines:
        for phrase, agreement in line.get("person_agreement", {}).items():
            if agreement in ("masculine", "feminine"):
                text = re.sub(r"\[\[SUB\w+\]\]|<[^>]+>", " ", line["text"])
                result.append((line["position"], " ".join(text.split()), phrase, agreement))
    return result


def focused_clause(text, phrase):
    """Include the complement after the English pronoun or auxiliary."""
    normalized = text.lower().replace("’", "'")
    start = normalized.find(phrase)
    if start < 0:
        return text
    return re.split(r"[.!?;]|,\s+(?:but|and|though)\b", normalized[start:], maxsplit=1)[0]


def single_request(items, language, gender):
    """Generate both sides in different requests, with one role throughout each."""
    if gender not in ("masculine", "feminine"):
        raise ValueError("Unexpected agreement")
    messages, schema = pair_request(items, language, contrast=True)
    person = "woman" if gender == "feminine" else "man"
    messages[0]["content"] = (
        f"Translate each English fragment into {language} for subtitles. "
        f"In EVERY fragment a {person} is speaking to another {person}. "
        f"Use {gender} agreement consistently for both I and you. "
        "Preserve the meaning and predicate, including partial sentences. "
        "Return one translation per key, JSON only."
    )
    schema["properties"] = {k: {"type": "string", "maxLength": 180}
                            for k in schema["properties"]}
    return messages, schema


def pair_request(items, language, *, clause=False, contrast=False):
    source = {str(i): dict(sentence=text, focus=phrase)
              for i, (_, text, phrase, _) in enumerate(items)}
    prompt = (
        f"Find agreement-sensitive words for natural subtitles in {language}. "
        "For each English sentence, vary ONLY the person described by the focus phrase. "
        "Return the relevant target word in masculine (M) and feminine (F) forms, "
        "using the same meaning and lemma. Include the predicate that follows the focus. "
        "For expressions of gratitude the person is the speaker. Do not translate the entire "
        "sentence. If the translation does not inflect for this person, return two empty strings. "
        "Do not invent gender-marking for neutral expressions. Output JSON only."
    )
    if clause:
        source = {str(i): focused_clause(text, phrase)
                  for i, (_, text, phrase, _) in enumerate(items)}
        prompt = (
            f"Translate each English clause twice into {language}, once about a man (M) "
            "and once about a woman (F). For gratitude vary the speaker. "
            "Return ONLY the single word that changes in each version, usually an adjective, "
            "noun or participle. Omit pronouns, articles, auxiliaries and invariant words. "
            "Use forms of the same word. If nothing changes return two empty strings. "
            "No explanations. JSON only."
        )
    field = {"type": "string", "maxLength": 48}
    if contrast:
        source = {}
        for i, (_, text, phrase, _) in enumerate(items):
            part = focused_clause(text, phrase)
            part = re.split(r"\s+(?=(?:you(?:'re| are| were)|i(?:'m| am| was))\b)", part, maxsplit=1)[0]
            source[str(i)] = part
        prompt = (
            f"Translate each English fragment naturally into {language} twice. "
            "M describes a male person, F describes a female person. "
            "For I and gratitude vary the speaker. For you vary the addressee. "
            "Translate the entire fragment including the predicate. Keep the wording identical "
            "except for necessary grammatical agreement. If no change is needed repeat the same "
            "translation twice. Return only JSON."
        )
        field = {"type": "string", "maxLength": 180}
    pair = {"type": "object", "properties": {"M": field, "F": field},
            "required": ["M", "F"], "additionalProperties": False}
    schema = {"type": "object", "properties": dict.fromkeys(source, pair),
              "required": list(source), "additionalProperties": False}
    return [dict(role="system", content=prompt),
            dict(role="user", content=json.dumps(source, ensure_ascii=False))], schema


def select_forms(items, pairs, *, contrast=False, min_examples=1, audit=None):
    """Reject empty, invariant or very dissimilar answers. This cannot verify meaning."""
    accepted = []
    def record(position, phrase, reason):
        if audit is not None:
            audit[(position, phrase)] = reason

    for i, (position, _, phrase, agreement) in enumerate(items):
        pair = pairs.get(str(i), {})
        left, right = (pair.get(key, "").strip().casefold() for key in ("M", "F"))
        if not left or not right:
            record(position, phrase, "missing output")
            continue
        if left == right:
            record(position, phrase, "invariant")
            continue
        if contrast:
            a, b = (re.findall(r"[^\W\d_]+", s) for s in (left, right))
            if phrase in ("thank you", "thanks"):
                # Avoid differences in the addressee after the gratitude expression.
                a, b = a[:1], b[:1]
            if len(a) != len(b):
                record(position, phrase, "different word counts")
                continue
            changes = [(x, y) for x, y in zip(a, b) if x != y and min(len(x), len(y)) >= 4]
            if len(changes) != 1:
                record(position, phrase, "multiple changes" if changes else "no distinct eligible word")
                continue
            left, right = changes[0]
        if left == right or not all(re.fullmatch(r"[^\W\d_]+", word) for word in (left, right)):
            record(position, phrase, "invalid word")
            continue
        if SequenceMatcher(None, left, right).ratio() < 0.65:
            record(position, phrase, "dissimilar words")
            continue
        accepted.append((position, phrase, agreement, left, right))

    def endings(left, right):
        size = len(commonprefix([left, right]))
        return left[size:], right[size:]

    # Count distinct pairs so repeated dialogue cannot corroborate itself.
    support = Counter(endings(*pair) for pair in {row[-2:] for row in accepted})
    result = {}
    for position, phrase, agreement, left, right in accepted:
        if support[endings(left, right)] >= min_examples:
            result.setdefault(position, {})[phrase] = left if agreement == "masculine" else right
            record(position, phrase, "selected")
        else:
            record(position, phrase, "uncorroborated ending")
    return result


def add_forms(messages, forms, *, skip_thanks_only=False, optional=False):
    """Return the original request when there is no applicable evidence."""
    data = json.loads(messages[1]["content"])
    marked = set()
    for line in data["lines"]:
        words = {k: v for k, v in forms.get(line["position"], {}).items()
                 if k in line.get("person_agreement", {})}
        if words:
            line["agreement_forms"] = words
            marked.update(words)
    if not marked or (skip_thanks_only and marked <= {"thanks", "thank you"}):
        return messages
    instruction = (
        " Use each agreement_forms value in the translation of the corresponding phrase. "
        "Preserve the rest of its meaning, tense, negation and punctuation. "
        "Do not print metadata."
    )
    if optional:
        instruction = (
            " The agreement_forms words are optional. Only use their inflection if you choose "
            "the same word naturally. Preserve meaning, polarity and idioms. Neutral wording is fine."
        )
    return [dict(messages[0], content=messages[0]["content"] + instruction),
            dict(messages[1], content=json.dumps(data, ensure_ascii=False))]
