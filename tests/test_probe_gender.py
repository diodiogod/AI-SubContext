import unittest

from scripts.probe_gender import detect, turn_evidence, windows


class GenderScreenTests(unittest.TestCase):
    def test_speaker_and_addressee_candidates(self):
        for en, pt, reason in [
            ("You need to be honest with me!", "Você precisa ser honesta comigo!", "predicate"),
            ("I am friends with Henry.", "Eu sou amiga do Henry.", "predicate"),
            ("Thank you!", "Obrigada!", "thanks"),
            ("Thank you!", "Obrigado!", "thanks"),
            ("Babe!", "Querida!", "address"),
            ("I’m so tired.", "<i>Estou tão cansado.</i>", "predicate"),
            ("You will be punished!", "Você será punida!", "predicate"),
            ("He's my friend.", "Ele é meu amigo.", "friend"),
        ]:
            with self.subTest(en=en, pt=pt):
                self.assertIn(reason, detect(en, pt))

    def test_skip_objects_and_neutral_wording(self):
        for en, pt in [
            ("The door is open.", "A porta está aberta."),
            ("You see the door is open.", "Você vê que a porta está aberta."),
            ("I think she is tired.", "Acho que ela está cansada."),
            ("Henry was obsessed with you.", "Henry estava obcecado por você."),
            ("Thank you!", "Valeu!"),
            ("Babe!", "Amor!"),
        ]:
            with self.subTest(en=en):
                self.assertFalse(detect(en, pt))

    def test_optional_broader_descriptions(self):
        for en, pt in [
            ("I'm vegetarian!", "Sou vegetariano!"),
            ("My mom won't let me go vegan.", "Minha mãe não me deixa ser vegano."),
            ("You're affable.", "Você é simpático."),
        ]:
            self.assertFalse(detect(en, pt))
            self.assertEqual(detect(en, pt, expanded=True), ["expanded"])
        for pt in ["Você está cedo!", "Você está trabalhando.", "Você está numa sala."]:
            self.assertFalse(detect("You're early.", pt, expanded=True))

    def test_personal_forms(self):
        for en, pt, reason in [
            ("Do you get bored?", "Você nunca fica entediada?", "state"),
            ("If I'm right", "Se eu estiver certo", "state"),
            ("You're a great detective.", "Você é um detetive tão bom.", "role"),
            ("I'm a good shot.", "Sou uma boa atiradora.", "role"),
            ("I'm a teacher.", "Sou um professor.", "role"),
        ]:
            with self.subTest(pt=pt):
                self.assertFalse(detect(en, pt, expanded=True))
                self.assertEqual(detect(en, pt, personal=True), [reason])
        for pt in ["Se a porta estiver aberta", "Você sabe que ela fica brava.",
                   "Sou uma pessoa.", "Se eu estiver em casa."]:
            self.assertFalse(detect("If I'm home", pt, personal=True))

    def test_turn_evidence(self):
        def colored(a, b, c):
            return (f'<font color="#ffffff">{a}</font><font color="#ffffff">{b}</font>'
                    f'<font color="#00FFFF">{c}</font>')
        en = colored("Here", "you go.", "Thanks.")
        pt = colored("Aqui", "está.", "Obrigada.")
        self.assertEqual(turn_evidence(en, pt), {"alignment": "multiple", "turns": [2]})
        self.assertEqual(turn_evidence(en, "Obrigada."), {"alignment": "check"})
        self.assertEqual(turn_evidence("-Here.\n-Thanks.", "-Aqui.\n-Obrigado.")["turns"], [2])
        self.assertEqual(turn_evidence("Here.\nThanks.", "Aqui.\nObrigado."), {})
        self.assertEqual(turn_evidence("Thanks.", "Obrigado."), {})

    def test_grouping(self):
        self.assertEqual(windows([0, 1, 1, 8], 9), [(0, 3), (7, 9)])
        self.assertEqual(windows([], 9), [])
        groups = windows(range(18), 18)
        self.assertTrue(all(0 < b-a <= 9 for a, b in groups))
        self.assertEqual({i for a, b in groups for i in range(a, b)}, set(range(18)))
