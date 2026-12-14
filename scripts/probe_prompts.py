"""Controlled English to Brazilian Portuguese prompt variants for offline replays."""
import json
import re
from copy import deepcopy


def agreement_words(item):
    """Small experimental EN→pt-BR lexicon. Match only attributed source phrases."""
    hints = item.get("person_agreement", {})
    text = re.sub(r"\[\[SUB\w+\]\]", " ", item["text"]).lower().replace("’", "'")
    text = " ".join(text.split())
    words = {}
    for phrase, gender in hints.items():
        if gender not in ("masculine", "feminine"):
            continue
        ending = "a" if gender == "feminine" else "o"
        if phrase in ("thanks", "thank you") and not re.search(r"\bthanks to\b", text):
            words[phrase] = "obrigad" + ending
        if phrase not in ("you're", "you are", "you might be", "you've been", "i'm", "i am", "i was"):
            continue
        for pattern, form in (
            (r"right(?!\s+(?:here|there|now|away|behind|in front|next))", "cert" + ending),
            (r"(?:very,? )*helpful", "prestativ" + ending),
            (r"(?:some kind of |a )predator", "predador" + ("a" if ending == "a" else "")),
        ):
            match = re.search(r"\b" + re.escape(phrase) + " " + pattern + r"\b", text)
            if match:
                words[match[0]] = form
    return words


def selective_output(messages, schema, *, lexical=False, skip_thanks_only=False):
    """Test only mixed-person cues and phrases with an agreement-sensitive word."""
    data = json.loads(messages[1]["content"])
    selected = {}
    for item in data["lines"]:
        hints = item.get("person_agreement", {})
        words = agreement_words(item)
        if lexical:
            if words:
                item["agreement_forms"] = words
            continue
        if len(set(hints.values())) > 1 or words:
            selected[str(item["position"])] = {
                "type": "object", "additionalProperties": False,
                "properties": {phrase: {"type": "string", "maxLength": 80} for phrase in hints},
                "required": list(hints),
            }
    if lexical:
        if not any("agreement_forms" in item for item in data["lines"]):
            return messages, schema
        if skip_thanks_only and not any(
            set(item.get("agreement_forms", {})) - {"thanks", "thank you"}
            for item in data["lines"]
        ):
            return messages, schema
        instruction = (
            " Use each agreement_forms value in the translation of the corresponding phrase. "
            "Preserve the rest of its meaning, tense, negation and punctuation. "
            "Do not print metadata."
        )
        user = dict(messages[1], content=json.dumps(data, ensure_ascii=False))
        return [dict(messages[0], content=messages[0]["content"] + instruction), user], schema
    if not selected:
        return messages, schema
    result = deepcopy(schema)
    forms = {"type": "object", "additionalProperties": False,
             "properties": selected, "required": list(selected)}
    result["properties"] = {"forms": forms, **result["properties"]}
    result["required"] = ["forms", *result["required"]]
    instruction = (
        " First fill forms for only the requested positions. For each English phrase write "
        "the corresponding short Brazilian Portuguese wording including its predicate, "
        "using person_agreement for that person. Use natural neutral wording where appropriate. "
        "Reuse those forms in the translation for the same position. Keep metadata out of subtitles."
    )
    return [dict(messages[0], content=messages[0]["content"] + instruction), messages[1]], result


def role_output(messages, schema, *, paired=False, explicit_choice=False):
    """Request agreement predictions within each translation item for offline evaluation."""
    result = deepcopy(schema)
    item = result["properties"]["translations"]["items"]
    props = item["properties"]
    fields = {key: {"type": "string", "enum": ["M", "F", "U"]}
              for key in ("speaker", "listener")}
    item["properties"] = {"position": props["position"], **fields, "text": props["text"]}
    item["required"] = list(item["properties"])
    instruction = (
        " For each position first output speaker and listener, then text. Predict Portuguese "
        "agreement for the person speaking and the person directly addressed. Use M for "
        "masculine, F for feminine, U for unknown, absent or mixed. Use the dialogue and "
        "available evidence. First-person descriptions and thanks agree with the speaker. "
        "Second-person descriptions and terms of address agree with the listener. "
        "Keep the labels out of the translated text."
    )
    if paired:
        # NInfer may alphabetize keys. "roles" sorts between position and text.
        codes = [a + b for a in "MFU" for b in "MFU"]
        item["properties"] = {"position": props["position"],
                              "roles": {"type": "string", "enum": codes},
                              "text": props["text"]}
        item["required"] = list(item["properties"])
        instruction = instruction.replace(
            "first output speaker and listener, then text.",
            "first output roles as two letters (speaker first, listener second), then text.",
        )
    system = messages[0]["content"]
    if explicit_choice:
        system = system.replace("Use character gender only as a grammar hint and prefer unknown over guessing. ", "")
        instruction = instruction.replace("U for unknown, absent or mixed", "U for unspecified")
        instruction += (
            " Whenever the translation requires gender agreement for a speaker or listener, "
            "report your best estimate for that role from the context and use it consistently. "
            "Use U for a role if absent, mixed or unresolved with neutral wording."
        )
    return [dict(messages[0], content=system + instruction), messages[1]], result


ROLES = (
    "For each clause identify who speaks, who is addressed and who is described. "
    "Use the speaker for first-person descriptions and thanks, the listener for second-person "
    "descriptions and direct address, and the referent for third-person descriptions. "
    "Recheck these roles at every dialogue dash. Use nearby replies to resolve ambiguity."
)
EXAMPLES = (
    " Examples only. A woman to a man, 'Are you hurt?' becomes 'Você está machucado?' "
    "A man to a woman, 'You're safe. Thanks!' becomes 'Você está segura. Obrigado!' "
    "A woman saying 'I was lost' says 'Eu estava perdida'."
)
PT = (
    "Em cada oração identifique quem fala, com quem fala e de quem se fala. "
    "Faça a concordância da primeira pessoa e dos agradecimentos com quem fala, da segunda "
    "pessoa e dos vocativos com o interlocutor e da terceira pessoa com o referente. "
    "Reavalie esses papéis a cada travessão. Use as respostas próximas para resolver ambiguidades."
)
SHORT = (
    "Translate English subtitles naturally into Brazilian Portuguese using você. "
    "Return JSON only. Keep each position separate and preserve meaning, dialogue dashes, "
    "punctuation and every formatting marker exactly once in order. "
    "Use session_context as read-only evidence."
)
SHORT_PT = (
    "Traduza as legendas do inglês para o português brasileiro natural usando você. "
    "Retorne apenas JSON. Mantenha cada posição separada e preserve o sentido, os travessões, "
    "a pontuação e cada marcador de formatação exatamente uma vez e na ordem original. "
    "Use session_context apenas como referência. Before e after são apenas para consulta. "
    "Traduza somente lines."
)


def variant(messages, mode):
    """Apply one prompt treatment after adding the shared context and evidence."""
    system, user = (m["content"] for m in messages)
    if mode == "compact_json":
        system += " Return minified JSON on one line with no whitespace outside string values."
    elif mode == "user":
        user = json.dumps(dict(instruction=ROLES, **json.loads(user)), ensure_ascii=False)
    elif mode == "short_pt":
        if "person_agreement" in system or "visual_scene_context" in json.loads(user):
            raise ValueError("The short Portuguese instruction is for text-only trials")
        system = SHORT_PT + " " + PT
    elif mode == "short":
        # Keep the experiment's evidence instructions after the shared delimiter.
        _, suffix = system.split(" Before and after are read-only.", 1)
        system = SHORT + " Before and after are read-only." + suffix + " " + ROLES
    elif mode != "base":
        system += " " + {
            "roles": ROLES,
            "examples": ROLES + EXAMPLES,
            "pt": PT,
            "think": ROLES + " During internal reasoning, check the agreement of each person "
                     "before emitting JSON. Never include the checks in the output.",
        }[mode]
    return [dict(messages[0], content=system), dict(messages[1], content=user)]
