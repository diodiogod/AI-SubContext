import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app import main
from app.config import TranslationSettings
from app.gender_review import candidate, personal_candidate, review
from app.models import JobStatus, SpeakerAnalysis, SubtitleLine, TranslationJob


class GenderReviewTests(unittest.TestCase):
    def setUp(self):
        source = SubtitleLine(position=0, text="Thank you.", start_time="00:00:01,000", end_time="00:00:03,000")
        self.job = TranslationJob(
            filename="test.srt", title="Test", original_srt="", original_lines=[source],
            translated_lines=[source.model_copy(update={"text": "Obrigado."})],
            settings=TranslationSettings(base_url="http://localhost:8081/v1", model="test",
                                         source_language="en", target_language="pt-BR"),
            speaker_analysis=SpeakerAnalysis(speakers=["V1"], agreement={"V1": "feminine"},
                                             hints={0: {"thank you": "feminine"}}),
            status=JobStatus.COMPLETED,
        )
        self.client = TestClient(main.app)
        self.addCleanup(self.client.close)
        jobs = patch.dict(main.job_manager.jobs, {self.job.id: self.job})
        jobs.start()
        self.addCleanup(jobs.stop)
        self.path = f"/api/jobs/{self.job.id}/lines/0"

    def test_conflict_and_fallback(self):
        self.assertEqual(review(self.job)["items"][0]["words"], ["obrigado"])
        self.job.translated_lines[0].text = "Obrigada."
        self.assertFalse(review(self.job)["items"])
        self.job.speaker_analysis = None
        self.assertEqual(review(self.job)["items"][0]["kind"], "check")
        self.assertEqual(candidate("Babe!", "Querida!", {}, True)["words"], ["querida"])
        self.assertEqual(candidate("You need to be honest.", "Você precisa ser honesta.",
                                   {"you need to be": "masculine"}, True)["expected"], "masculine")
        self.assertIsNone(candidate("The door is open.", "A porta está aberta.", {}, False))
        self.assertIsNone(candidate("Thank you.", "Obrigado.", {"I": "masculine", "you": "feminine"}, True))

    def test_language_scope(self):
        for language in ("pt", "nl", "ja"):
            self.job.settings.target_language = language
            self.assertIsNone(review(self.job))
            self.assertEqual(self.client.post(self.path + "/agreement?gender=feminine").status_code, 404)

    def test_preview_keeps_job_unchanged(self):
        before = self.job.model_dump()
        proposed = self.job.translated_lines[0].model_copy(update={"text": "Obrigada."})
        with patch.object(main.job_manager.translator, "retranslate_line", new_callable=AsyncMock,
                          return_value=(proposed, None)) as model:
            response = self.client.post(self.path + "/agreement?gender=feminine")
        self.assertEqual(response.json(), {"before": "Obrigado.", "after": "Obrigada."})
        self.assertIn("feminine", model.call_args.kwargs["extra_instruction"])
        self.assertEqual(before, self.job.model_dump())
        self.assertEqual(self.client.post(self.path + "/agreement?gender=invalid").status_code, 422)
        self.assertEqual(self.client.get(self.path + "/clip").status_code, 404)

    def test_stale_preview_cannot_overwrite_edit(self):
        with patch.object(main.job_manager, "update_translated_line") as save:
            response = self.client.patch(self.path, json={"text": "Obrigada.", "expected_text": "Old text"})
            self.assertEqual(response.status_code, 409)
            save.assert_not_called()

    def test_personal_forms_and_roles(self):
        for code, source, text, wrong, correct in [
            ("es", "I'm very tired.", "Estoy muy cansado.", "cansado", "cansada"),
            ("it", "I'm tired.", "Sono stanco.", "stanco", "stanca"),
            ("fr", "I'm very happy.", "Je suis très heureux.", "heureux", "heureuse"),
            ("fr", "I'm proud of you.", "Je suis <i>fier</i> de toi.", "fier", "fière"),
        ]:
            with self.subTest(code=code, text=text):
                hit = personal_candidate(source, text, {"i'm": "feminine"}, code)
                self.assertEqual(hit["kind"], "conflict")
                self.assertEqual(hit["words"], [wrong])
                self.assertEqual(hit["forms"]["feminine"], correct)
                self.assertIsNone(personal_candidate(source, text, {"i'm": "masculine"}, code))
                self.assertEqual(personal_candidate(source, text, {}, code)["kind"], "check")
        for code, text in [("es", "Estás lista."), ("it", "Sei pronta."), ("fr", "Tu es prête.")]:
            hit = personal_candidate("You're ready.", text, {"you're": "masculine"}, code)
            self.assertEqual(hit["expected"], "masculine")
            self.assertIsNone(personal_candidate("I'm ready.", text, {"i'm": "masculine"}, code))

    def test_vocatives_and_neutral_language(self):
        for code, address, thanks, neutral in [
            ("es", "¡Querida!", "Gracias.", "Estoy feliz."),
            ("it", "Cara!", "Grazie.", "Sono felice."),
            ("fr", "Ma chérie !", "Merci.", "Je suis honnête."),
        ]:
            hit = personal_candidate("Babe!", address, {}, code)
            self.assertTrue(hit["address"])
            self.assertEqual(hit["kind"], "check")
            self.assertIsNone(personal_candidate("Thank you.", thanks, {"thank you": "feminine"}, code))
            self.assertIsNone(personal_candidate("I'm happy.", neutral, {"i'm": "masculine"}, code))
        self.assertIsNone(personal_candidate("You're both ready.", "Vous êtes prêts.", {}, "fr"))
        self.assertIsNone(personal_candidate("I'm late and you're tired.", "Sono stanco.", {}, "it"))
        self.assertIsNone(personal_candidate("The door is ready.", "La puerta está lista.", {}, "es"))

    def test_language_variants_and_preview_prompt(self):
        self.job.original_lines[0].text = "I'm ready."
        self.job.speaker_analysis.hints = {0: {"i'm": "feminine"}}
        for code, label, original, word in [
            ("es-419", "Spanish", "Estoy listo.", "lista"),
            ("it_IT", "Italian", "Sono pronto.", "pronta"),
            ("fr-CA", "French", "Je suis prêt.", "prête"),
        ]:
            self.job.settings.target_language = code
            self.job.translated_lines[0].text = original
            self.assertEqual(review(self.job)["language"], label)
            with patch.object(main.job_manager.translator, "retranslate_line", new_callable=AsyncMock,
                              return_value=(self.job.translated_lines[0].model_copy(update={"text": word}), None)) as model:
                response = self.client.post(self.path + "/agreement?gender=feminine")
            self.assertEqual(response.status_code, 200)
            instruction = model.call_args.kwargs["extra_instruction"]
            self.assertIn(label, instruction)
            self.assertIn(word, instruction)
            self.assertNotIn("Portuguese", instruction)
        self.job.settings.source_language = "de"
        self.assertIsNone(review(self.job))

    def test_articles_and_invariant_nouns(self):
        hit = personal_candidate("I'm a friend.", "Sono un’amica.", {"i'm": "masculine"}, "it")
        self.assertEqual(hit["forms"]["masculine"], "amico")
        self.assertIsNone(personal_candidate("I'm a good person.", "Soy una buena persona.",
                                             {"i'm": "masculine"}, "es"))

    def test_preview_retries_model_commentary(self):
        line = self.job.translated_lines[0]
        commentary = line.model_copy(update={"text": "The correct translation for a woman is Obrigada."})
        fixed = line.model_copy(update={"text": "Obrigada."})
        with patch.object(main.job_manager.translator, "retranslate_line", new_callable=AsyncMock,
                          side_effect=[(commentary, None), (fixed, None)]) as model:
            response = self.client.post(self.path + "/agreement?gender=feminine")
            self.assertEqual(model.await_count, 2)
            self.assertEqual(response.json()["after"], "Obrigada.")
        with patch.object(main.job_manager.translator, "retranslate_line", new_callable=AsyncMock,
                          return_value=(commentary, None)) as model:
            response = self.client.post(self.path + "/agreement?gender=feminine")
            self.assertEqual(model.await_count, 2)
            self.assertEqual(response.status_code, 502)
        self.assertEqual(self.job.translated_lines[0].text, "Obrigado.")

    def test_additional_languages(self):
        cases = [
            ("pt-PT", "You're tired.", "Estás cansado.", "Estás cansada.", "you're"),
            ("ro-RO", "I'm ready.", "Sunt pregătit.", "Sunt pregătită.", "i'm"),
            ("ru", "I forgot.", "Я забыл.", "Я забыла.", ""),
            ("pl", "I said so.", "Tak powiedziałem.", "Tak powiedziałam.", ""),
            ("uk", "I knew.", "Я знав.", "Я знала.", ""),
            ("cs", "I saw it.", "Viděl jsem to.", "Viděla jsem to.", ""),
        ]
        for code, source, wrong, right, phrase in cases:
            with self.subTest(code=code):
                self.job.settings.target_language = code
                self.job.original_lines[0].text = source
                self.job.speaker_analysis.hints = {0: {phrase: "feminine"}} if phrase else {}
                self.job.translated_lines[0].text = wrong
                hit = review(self.job)["items"][0]
                self.assertEqual(hit["kind"], "conflict")
                self.assertEqual(hit["expected"], "feminine")
                self.job.translated_lines[0].text = right
                self.assertFalse(review(self.job)["items"])
                self.job.original_lines[0].text = "Thank you."
                self.job.translated_lines[0].text = {
                    "pt-PT": "Obrigada.", "ro-RO": "Mulțumesc.", "ru": "Спасибо.",
                    "pl": "Dziękuję.", "uk": "Дякую.", "cs": "Děkuji.",
                }[code]
                self.job.speaker_analysis.hints = {0: {"thank you": "feminine"}}
                self.assertFalse(review(self.job)["items"])

    def test_listener_agreement_does_not_inherit_speaker(self):
        for code, text in [("ro", "Ești pregătit?"), ("ru", "Ты готов?"), ("pl", "Jesteś gotowy?"),
                           ("uk", "Ти готовий?"), ("cs", "Jsi připravený?")]:
            with self.subTest(code=code):
                hit = personal_candidate("Are you ready?", text, {}, code, "feminine")
                self.assertEqual(hit["kind"], "check")
                self.assertIsNone(personal_candidate("Are you ready?", text,
                                                     {"are you": "masculine"}, code, "feminine"))
                self.assertIsNone(personal_candidate("Are you both ready?", text, {}, code))

    def test_german_personal_nouns(self):
        self.job.settings.target_language = "de-DE"
        self.job.original_lines[0].text = "I am a friend."
        self.job.translated_lines[0].text = "Ich bin ein Freund."
        self.job.speaker_analysis.hints = {0: {"i am": "feminine"}}
        hit = review(self.job)["items"][0]
        self.assertEqual(hit["forms"]["feminine"], "Freundin")
        proposed = self.job.translated_lines[0].model_copy(update={"text": "Ich bin eine Freundin."})
        with patch.object(main.job_manager.translator, "retranslate_line", new_callable=AsyncMock,
                          return_value=(proposed, None)) as model:
            response = self.client.post(self.path + "/agreement?gender=feminine")
            self.assertEqual(response.json()["after"], proposed.text)
            self.assertIn("German", model.call_args.kwargs["extra_instruction"])
            self.assertIn("Freundin", model.call_args.kwargs["extra_instruction"])
        for text in ("Bist du Arzt?", "Sind Sie ein Arzt?", "Du bist doch Arzt."):
            hit = personal_candidate("Are you a doctor?", text, {"are you": "feminine"}, "de")
            self.assertEqual(hit["forms"]["feminine"], "Ärztin")
        self.assertIsNone(personal_candidate("I'm a doctor.", "Ich bin Ärztin.", {}, "de", "feminine"))
        self.assertEqual(personal_candidate("I'm a teacher.", "Ich bin Lehrer.", {}, "de")["kind"], "check")

    def test_german_neutral_forms_and_indirect_references(self):
        for source, text in [("I'm tired.", "Ich bin müde."), ("I'm ready.", "Ich bin bereit."),
                             ("Thank you.", "Danke."), ("I'm at the doctor's.", "Ich bin beim Arzt."),
                             ("I'm a victim.", "Ich bin ein Opfer."), ("I'm a guest.", "Ich bin Gast.")]:
            self.assertIsNone(personal_candidate(source, text, {}, "de", "feminine"))
