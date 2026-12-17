"""Review candidates for English dialogue translated into supported languages. Never change a translation."""
import re

from app.dialogue import PERSON as ENGLISH_PERSON, PLURAL, clean, turns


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
    r"estamos|és|estás|estavas|eras|foste|pareces|sejas|é|está|tá|parece|pareço|seja|fique|foi|são|estão|ficou|me deixou|"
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


LANGUAGES = {
    "pt-br": "Portuguese (Brazil)", "pt-pt": "Portuguese (Portugal)",
    "es": "Spanish", "it": "Italian", "fr": "French", "ro": "Romanian",
    "ru": "Russian", "pl": "Polish", "uk": "Ukrainian", "cs": "Czech", "de": "German",
}
ALIASES = {label.lower(): code for code, label in LANGUAGES.items()}
ALIASES.update({"brazilian portuguese": "pt-br", "european portuguese": "pt-pt"})


def target_code(settings):
    source = settings.source_language.strip().lower().replace("_", "-")
    target = settings.target_language.strip().lower().replace("_", "-")
    if not re.fullmatch(r"english|en(?:-[a-z]{2})?", source):
        return None
    if target in LANGUAGES:
        return target
    base, _, region = target.partition("-")
    if base in LANGUAGES and re.fullmatch(r"[a-z]{2}|[0-9]{3}", region):
        return base
    return ALIASES.get(target)


# Only match a personal predicate and a known, singular, gender-changing form.
# Generic endings would misclassify nouns, gerunds and invariant adjectives.
def _pairs(regular, irregular=""):
    pairs = [(stem + "o", stem + "a") for stem in regular.split()]
    pairs.extend(pair.split("/") for pair in irregular.split())
    return {word: (gender, masculine, feminine)
            for masculine, feminine in pairs
            for gender, word in (("masculine", masculine), ("feminine", feminine))}


FORMS = {
    "de": _pairs("", """
        freund/freundin kollege/kollegin partner/partnerin nachbar/nachbarin
        schüler/schülerin student/studentin lehrer/lehrerin professor/professorin
        arzt/ärztin zahnarzt/zahnärztin anwalt/anwältin richter/richterin
        polizist/polizistin kommissar/kommissarin detektiv/detektivin ermittler/ermittlerin
        beamter/beamtin soldat/soldatin chef/chefin direktor/direktorin
        fahrer/fahrerin kellner/kellnerin koch/köchin verkäufer/verkäuferin
        journalist/journalistin reporter/reporterin schriftsteller/schriftstellerin
        schauspieler/schauspielerin sänger/sängerin musiker/musikerin künstler/künstlerin
        ingenieur/ingenieurin pilot/pilotin kunde/kundin patient/patientin
        zeuge/zeugin täter/täterin mörder/mörderin lügner/lügnerin held/heldin
        besitzer/besitzerin mitbewohner/mitbewohnerin assistent/assistentin
    """),
    "ro": _pairs("", """
        obosit/obosită pregătit/pregătită singur/singură sigur/sigură
        fericit/fericită sincer/sinceră cinstit/cinstită prieten/prietenă
        îngrijorat/îngrijorată supărat/supărată speriat/speriată surprins/surprinsă
        pierdut/pierdută căsătorit/căsătorită ocupat/ocupată vinovat/vinovată
        nervos/nervoasă frumos/frumoasă periculos/periculoasă mândru/mândră
        bun/bună nebun/nebună rănit/rănită mulțumit/mulțumită convins/convinsă
    """),
    "ru": _pairs("", """
        готов/готова уверен/уверена прав/права один/одна счастлив/счастлива
        рад/рада занят/занята виноват/виновата согласен/согласна болен/больна
        устал/устала был/была пришёл/пришла ушёл/ушла сказал/сказала
        хотел/хотела думал/думала знал/знала видел/видела забыл/забыла
        понял/поняла сделал/сделала смог/смогла вернулся/вернулась
        испугался/испугалась опоздал/опоздала ошибся/ошиблась
    """),
    "uk": _pairs("", """
        готовий/готова впевнений/впевнена правий/права сам/сама щасливий/щаслива
        радий/рада зайнятий/зайнята винен/винна згоден/згодна хворий/хвора
        втомився/втомилася був/була прийшов/прийшла пішов/пішла сказав/сказала
        хотів/хотіла думав/думала знав/знала бачив/бачила забув/забула
        зрозумів/зрозуміла зробив/зробила зміг/змогла повернувся/повернулася
        злякався/злякалася запізнився/запізнилася помилився/помилилася
    """),
    "pl": _pairs("", """
        gotowy/gotowa zmęczony/zmęczona pewny/pewna sam/sama szczęśliwy/szczęśliwa
        zajęty/zajęta winny/winna chory/chora dumny/dumna szczery/szczera
        zdenerwowany/zdenerwowana zły/zła zaskoczony/zaskoczona
        byłem/byłam byłeś/byłaś chciałem/chciałam chciałeś/chciałaś
        widziałem/widziałam widziałeś/widziałaś wiedziałem/wiedziałam wiedziałeś/wiedziałaś
        zrobiłem/zrobiłam zrobiłeś/zrobiłaś powiedziałem/powiedziałam powiedziałeś/powiedziałaś
        przyszedłem/przyszłam przyszedłeś/przyszłaś poszedłem/poszłam poszedłeś/poszłaś
        myślałem/myślałam myślałeś/myślałaś zapomniałem/zapomniałam zapomniałeś/zapomniałaś
    """),
    "cs": _pairs("", """
        připravený/připravená unavený/unavená jistý/jistá sám/sama šťastný/šťastná
        rád/ráda zaneprázdněný/zaneprázdněná nemocný/nemocná pyšný/pyšná
        upřímný/upřímná překvapený/překvapená
        byl/byla chtěl/chtěla viděl/viděla věděl/věděla udělal/udělala
        řekl/řekla přišel/přišla odešel/odešla myslel/myslela zapomněl/zapomněla
        mohl/mohla šel/šla vrátil/vrátila
    """),
    "es": _pairs(
        "amig honest sincer franc sol cansad list preparad perdid preocupad casad solter "
        "agotad asustad orgullos avergonzad guap hermos bonit enfadad enojad molest "
        "relajad nervios segur equivocad mentiros rápid simpátic peligros loc buen mal "
        "adoptad invitad detenid herid confundid decepcionad encantad "
        "vegetarian vegan ocupad acostumbrad content furios querid "
        "sorprendid agradecid convencid tranquil callad muert viv atrapad atractiv",
        "trabajador/trabajadora actor/actriz señor/señora doctor/doctora",
    ),
    "it": _pairs(
        "amic onest sincer franc sol stanc pront preparat pers preoccupat sposat "
        "esaust spaventat orgoglios imbarazzat bell arrabbiat rilassat nervos sicur "
        "bugiard rapid simpatic pericolos pazz brav buon adottat invitat arrestat "
        "ferit confus delus sorpres vegetarian vegan occupat abituat content furios "
        "car grat convint tranquill zitt mort viv bloccat fidanzat andat stat nat "
        "tornat arrivat rimast uscit venut partit scusat sbagliat",
        "attore/attrice signore/signora dottore/dottoressa",
    ),
    "fr": _pairs("", """
        ami/amie franc/franche seul/seule fatigué/fatiguée prêt/prête
        préparé/préparée perdu/perdue inquiet/inquiète marié/mariée épuisé/épuisée
        effrayé/effrayée fier/fière gêné/gênée beau/belle joli/jolie fâché/fâchée
        énervé/énervée détendu/détendue nerveux/nerveuse sûr/sûre trompé/trompée
        menteur/menteuse dangereux/dangereuse fou/folle bon/bonne mauvais/mauvaise
        adopté/adoptée invité/invitée arrêté/arrêtée blessé/blessée confus/confuse
        déçu/déçue ravi/ravie surpris/surprise végétarien/végétarienne occupé/occupée
        habitué/habituée content/contente furieux/furieuse cher/chère chéri/chérie
        reconnaissant/reconnaissante convaincu/convaincue mort/morte vivant/vivante
        coincé/coincée désolé/désolée heureux/heureuse gentil/gentille né/née
        arrivé/arrivée venu/venue parti/partie allé/allée resté/restée rentré/rentrée
        sorti/sortie tombé/tombée devenu/devenue acteur/actrice
    """),
}

PREDICATES = {
    # Restrict German to predicate nouns. Adjectives like "müde" do not change.
    "de": re.compile(
        r"\b(?:(?P<self>ich (?:bin|war)|(?:bin|war) ich)|du (?:bist|warst)|"
        r"(?:bist|warst) du|sie (?:sind|waren)|(?:sind|waren) sie)"
        r"(?: (?:doch|auch|nur|wirklich|nicht|jetzt|noch|schon|von beruf)){0,3}"
        r"(?: (?:der|die|(?:k?ein|mein|dein|sein|ihr|unser)e?))? (\w+)\b"
    ),
    "ro": re.compile(
        r"\b(?:(?P<self>sunt|eram|am fost|mă simt)|ești|erai|ai fost|te simți|trebuie să fii)"
        r"(?: (?:un|o|foarte|atât de|mai|prea|chiar)){0,3} (\w+)\b"
    ),
    "ru": re.compile(r"\b(?:(?P<self>я)|ты)(?: (?:не|очень|уже|так|совсем|тоже)){0,3} (\w+)\b"),
    "uk": re.compile(r"\b(?:(?P<self>я)|ти)(?: (?:не|дуже|вже|уже|так|теж)){0,3} (\w+)\b"),
    "pl": re.compile(r"\b(?:(?P<self>jestem)|jesteś)(?: (?:bardzo|tak|już|naprawdę)){0,2} (\w+)\b"),
    "cs": re.compile(r"\b(?:(?P<self>jsem|nejsem)|jsi|nejsi)(?: (?:moc|velmi|tak|už)){0,2} (\w+)\b"),
    "es": re.compile(
        r"\b(?:(?P<self>soy|estoy|estaba|era|fui|me siento|parezco|he sido)|"
        r"eres|estás|estabas|eras|fuiste|pareces|te sientes|sos|debes ser|"
        r"tienes que ser|necesitas ser|sé|usted (?:es|está))"
        r"(?: (?:un|una|el|la|muy|tan|más|menos|siempre|poco|realmente|bastante)){0,3} (\w+)\b"
    ),
    "it": re.compile(
        r"\b(?:(?P<self>sono|ero|mi sento|sembro|sarò)|sei|eri|ti senti|sembri|devi essere|sii|sarai)"
        r"(?: (?:un|una|il|la|molto|così|più|meno|sempre|davvero|proprio)){0,3} (?:un')?(\w+)\b"
    ),
    "fr": re.compile(
        r"\b(?:(?P<self>je suis|j'étais|je me sens|je serai|je ne suis)|"
        r"tu es|t'es|tu étais|tu n'es|tu te sens|tu dois être|vous êtes|vous devez être|sois|soyez)"
        r"(?: (?:un|une|le|la|très|si|plus|moins|toujours|vraiment|pas|jamais|trop|bien)){0,3} (\w+)\b"
    ),
}
ADDRESS = re.compile(r"\b(?:babe|baby|darling|honey|sweetheart|sweetie|dear|buddy|pal)\b")
VOCATIVES = {
    "de": r"lieber|liebe|süßer|süße|mein lieber|meine liebe",
    "ro": r"dragul meu|draga mea|iubitule|iubito",
    "ru": r"дорогой|дорогая|милый|милая",
    "uk": r"дорогий|дорога|милий|мила|коханий|кохана",
    "pl": r"kochany|kochana|drogi|droga",
    "cs": r"milý|milá|drahý|drahá",
    "es": r"(?:querid|guap|bonit|amig)[oa]",
    "it": r"(?:car|bell|amic|tesorin)[oa]",
    "fr": r"(?:mon |ma )?(?:chéri|chérie|cher|chère|ami|amie)",
}


def personal_words(code, text):
    for match in PREDICATES[code].finditer(text):
        if re.match(r" (?:persona|personne|persoană)\b", text[match.end():]):
            continue
        yield "self" if match["self"] else "other", match[2]
    # Czech auxiliaries can follow the participle. Polish marks person on the verb.
    if code == "cs":
        for word, auxiliary in re.findall(r"\b(\w+) (jsem|jsi)\b", text):
            yield "self" if auxiliary == "jsem" else "other", word
    if code == "pl":
        for word in re.findall(r"\b\w+ł[ae][mś]\b", text):
            yield "self" if word.endswith("m") else "other", word


def personal_candidate(source, translation, hints, code, speaker=None):
    en, text = clean(source), clean(translation)
    if len(turns(source)) != 1 or len(turns(translation)) != 1 or PLURAL.search(en):
        return None
    if ADDRESS.search(en):
        match = re.search(r"(?:^|[,!?:] )[¡¿]?(" + VOCATIVES[code] + r")(?= ?[,.!?:]|$)", text)
        if match:
            return dict(kind="check", words=match[1].split(), address=True)
    matches = [m for m in ENGLISH_PERSON.finditer(en) if m.lastgroup != "thanks"]
    roles = {m.lastgroup for m in matches}
    # Voice analysis normally tags only copulas. For simple past-tense dialogue
    # the speaker is also evidence for first person, never for the listener.
    if not roles and code in {"ru", "uk", "pl", "cs"}:
        subject = re.match(r"(?:did )?(i|you)\b", en)
        if subject:
            roles.add("self" if subject[1] == "i" else "other")
    if len(roles) != 1:
        return None
    role = roles.pop()
    for person, word in personal_words(code, text):
        if person != role:
            continue
        forms = FORMS[code].get(word)
        if not forms:
            continue
        actual, masculine, feminine = forms
        phrases = [m[0] for m in matches if m[0] in hints]
        expected = {hints[phrase] for phrase in phrases}
        if not expected and role == "self" and speaker in ("masculine", "feminine"):
            phrases = [matches[0][0] if matches else "I"]
            expected = {speaker}
        if expected == {actual}:
            continue
        if code == "de":
            masculine, feminine = masculine.capitalize(), feminine.capitalize()
        result = dict(kind="check", words=[word], forms={"masculine": masculine, "feminine": feminine})
        if len(expected) == 1 and expected <= {"masculine", "feminine"}:
            result.update(kind="conflict", expected=expected.pop(), phrases=phrases)
        return result
    return None


def candidate(source, translation, hints, known_voice):
    en, pt = clean(source), clean(translation)
    expected = set(hints.values())
    if len(expected) == 1 and expected <= {"masculine", "feminine"}:
        gender = next(iter(expected))
        words = [m.group() for m in PERSON.finditer(pt)
                 if m.group().endswith("o" if gender == "feminine" else "a")
                 and (PREDICATE.search(pt[:m.start()])
                      or ("thank" in en and m.group().startswith("obrigad")))]
        if words:
            return dict(kind="conflict", words=words, expected=gender, phrases=list(hints))
    reasons = detect(source, translation, personal=True)
    if not reasons or (known_voice and "address" not in reasons):
        return None
    words = [m.group() for m in PERSON.finditer(pt)]
    if "expanded" in reasons:
        words = [m.group() for m in re.finditer(r"\b\w{3,}(?:[oa]s?|ão|ã)\b", pt)
                 if PREDICATE.search(pt[:m.start()])]
    if "address" in reasons:
        words = re.findall(r"\b(?:querid|lind|gat|amig|fof|benzinh)[oa]\b", pt)
    return dict(kind="check", words=words, address="address" in reasons)


def plausible_revision(before, after, hit, gender):
    """A small inflection change should not become a model explanation."""
    if not after.strip() or abs(len(after) - len(before)) > max(14, len(before) // 3):
        return False
    if after.count("\n") != before.count("\n"):
        return False
    form = hit.get("forms", {}).get(gender)
    return not form or form.lower() in re.findall(r"\w+", clean(after))


def review(job):
    code = target_code(job.settings)
    if not code:
        return None
    state = job.speaker_analysis
    speakers = state.speakers if state else []
    originals = {line.position: line.text for line in job.original_lines}
    items = {}
    for line in job.translated_lines:
        i = line.position
        if not originals.get(i) or not line.text:
            continue
        voice = speakers[i] if 0 <= i < len(speakers) else None
        speaker = state.agreement.get(voice) if voice else None
        hints = state.hints.get(i, {}) if state else {}
        if code in ("pt-br", "pt-pt"):
            hit = candidate(originals[i], line.text, hints, speaker in ("masculine", "feminine"))
        else:
            hit = personal_candidate(originals[i], line.text, hints, code, speaker)
        if hit:
            items[i] = hit
    return dict(items=items, language=LANGUAGES[code], has_voice=bool(state and state.agreement and speakers),
                video=bool(job.video_path))
