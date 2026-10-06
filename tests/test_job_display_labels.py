import unittest

from app.config import TranslationSettings
from app.main import _display_job_label, _job_payload, _job_review_payload, _job_summary_payload
from app.models import TranslationJob


class JobDisplayLabelTests(unittest.TestCase):
    def test_historical_windows_labels_have_readable_display_values(self):
        for original in ("La nuit où Laurier s'est réveillé", "人間標本.S01E01.srt"):
            damaged = original.encode("utf-8").decode("cp850")
            with self.subTest(original=original):
                self.assertEqual(_display_job_label(damaged), original)

    def test_normal_labels_and_legitimate_box_symbols_are_preserved(self):
        for label in ("Film.srt", "Déjà vu", "人間標本", "Chapter ─ notes", ""):
            self.assertEqual(_display_job_label(label), label)

    def test_every_payload_preserves_original_metadata_and_storage(self):
        original = "La nuit où Laurier s'est réveillé"
        damaged = original.encode("utf-8").decode("cp850")
        settings = TranslationSettings(base_url="http://127.0.0.1:1/v1", model="fixture", source_language="fr", target_language="pt-BR")
        job = TranslationJob(filename=f"{damaged}.srt", title=damaged, settings=settings, original_srt="", original_lines=[])
        for serializer in (_job_payload, _job_summary_payload, _job_review_payload):
            with self.subTest(serializer=serializer.__name__):
                payload = serializer(job)
                self.assertEqual(payload["title"], damaged)
                self.assertEqual(payload["filename"], f"{damaged}.srt")
                self.assertEqual(payload["display_title"], original)
                self.assertEqual(payload["display_filename"], f"{original}.srt")
        self.assertEqual(job.title, damaged)
        self.assertEqual(job.filename, f"{damaged}.srt")


if __name__ == "__main__":
    unittest.main()
