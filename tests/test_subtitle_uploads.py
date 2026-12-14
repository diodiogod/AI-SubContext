"""Upload failures name the invalid file and leave the job store untouched."""

from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.job_manager import JobManager
from app.main import app
from app.srt_utils import AI_DISCLOSURE_TEXT, parse_srt_text


VALID_SRT = "1\n00:00:01,000 --> 00:00:02,000\nAmanhã.\n"
INVALID_SRT = "This is not a SubRip file."


class SubtitleUploadTests(unittest.TestCase):
    def setUp(self):
        contexts = ExitStack()
        self.addCleanup(contexts.close)
        temp_dir = Path(contexts.enter_context(TemporaryDirectory()))
        with patch.object(JobManager, "_default_state_file", return_value=temp_dir / "jobs.json"):
            self.manager = JobManager()
        contexts.enter_context(patch("app.main.job_manager", self.manager))
        self.client = contexts.enter_context(TestClient(app, raise_server_exceptions=False))
        self.settings = {
            "base_url": "http://127.0.0.1:1234/v1",
            "model": "test-model",
            "source_language": "en",
            "target_language": "pt-BR",
            "structured_context": "false",
        }

    def test_track_picker_lists_languages_and_discards_scan_copy(self):
        streams = [
            {"index": 1, "tags": {"language": "rus", "title": "Dub"}, "disposition": {"default": 1}},
            {"index": 4, "tags": {"language": "eng"}, "channels": 6, "channel_layout": "5.1"},
        ]
        with patch("app.voice.audio_tracks", return_value=streams):
            response = self.client.post("/api/video/audio-tracks",
                                        files={"video_file": ("sample.mkv", b"test")})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["automatic"], 4)
        self.assertEqual(data["tracks"][0]["title"], "Dub")
        self.assertTrue(data["tracks"][0]["default"])
        self.assertEqual(data["tracks"][1]["layout"], "5.1")
        self.assertEqual(list(self.manager.video_dir.iterdir()), [])

    def test_speaker_mode_validates_track_and_persists_override(self):
        options = dict(self.settings, speaker_mode="hints", speaker_audio_stream="4", thinking_mode="on",
                       speaker_device="GPU-11111111-2222-3333-4444-555555555555")
        files = {"file": ("test.srt", VALID_SRT)}
        response = self.client.post("/api/jobs", data=options, files=files)
        self.assertEqual(response.status_code, 400)
        files["video_file"] = ("test.mkv", b"test")
        with patch("app.voice.setup_error", return_value=""), patch.object(self.manager, "_start_task"), \
                patch("app.voice.audio_tracks", return_value=[{"index": 4, "tags": {"language": "eng"}}]):
            invalid = self.client.post("/api/jobs", data=dict(options, speaker_audio_stream=3), files=files)
            self.assertEqual(invalid.status_code, 400)
            self.assertEqual(list(self.manager.video_dir.iterdir()), [])
            result = self.client.post("/api/jobs", data=options, files=files)
            self.assertEqual(result.status_code, 200, result.text)
            key = result.json()["job_id"]
            job = self.manager.jobs[key]
            self.assertEqual(job.settings.speaker_audio_stream, 4)
            self.assertEqual(job.settings.speaker_device, options["speaker_device"])
            self.assertEqual(job.settings.thinking_mode, "on")
            self.assertTrue(Path(job.video_path).exists())
            tracks = self.client.post("/api/video/audio-tracks", data={"reuse_video_job_id": key})
            self.assertEqual(tracks.json()["automatic"], 4)
            self.assertTrue(Path(job.video_path).exists())

    def test_prompt_lab_and_new_jobs_use_the_shipped_output_token_limit(self):
        defaults = self.client.get("/api/runtime/defaults")
        self.assertEqual(defaults.status_code, 200)
        self.assertEqual(defaults.json()["max_completion_tokens"], 3600)

        uploads = (
            ("/api/jobs", {"file": ("source.srt", VALID_SRT)}, {}, 3600),
            ("/api/jobs/review", {
                "source_file": ("source.srt", VALID_SRT),
                "translated_file": ("translation.srt", VALID_SRT),
            }, {}, 3600),
            ("/api/jobs", {"file": ("custom.srt", VALID_SRT.replace("Amanhã", "Ontem"))},
             {"max_completion_tokens": "1800"}, 1800),
        )
        with patch.object(self.manager, "_start_task"):
            for path, files, overrides, expected in uploads:
                with self.subTest(path=path, expected=expected):
                    response = self.client.post(path, files=files, data=self.settings | overrides)
                    self.assertEqual(response.status_code, 200, response.text)
                    job = self.manager.get_job(response.json()["job_id"])
                    self.assertEqual(job.settings.max_completion_tokens, expected)

    def test_source_language_warning_requires_a_consistent_sample(self):
        french = "Le travail des prochaines semaines nous demande un peu de patience."
        english = "We should be able to finish all of the work before the end of next week."

        def source_srt(texts):
            return "\n".join(f"{i}\n00:00:01,000 --> 00:00:02,000\n{text}\n" for i, text in enumerate(texts, 1))

        cases = (
            ([french] * 30, "en", "fr"),
            ([french] * 30, "fr-CA", None),
            ([french] * 15 + [english] * 15, "en", None),
            ([french] * 3, "en", None),
        )
        with patch("app.translator._detect_language_code", side_effect=lambda text, **_: "fr" if french in text else "en"):
            for texts, selected, mismatch in cases:
                with self.subTest(cues=len(texts), selected=selected, mismatch=mismatch):
                    response = self.client.post(
                        "/api/subtitles/source-language", files={"file": ("source.srt", source_srt(texts))},
                        data={"source_language": selected},
                    )
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json(), {"language_mismatch": mismatch})
        self.assertEqual(self.manager.jobs, {})

    def test_malformed_source_reports_filename_and_removes_managed_upload(self):
        response = self.client.post(
            "/api/jobs",
            files={"file": ("broken.srt", INVALID_SRT), "video_file": ("test.mp4", b"video")},
            data={**self.settings, "visual_scene_context": "true"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("broken.srt", response.json()["detail"])
        self.assertEqual(self.manager.jobs, {})
        self.assertEqual(list(self.manager.video_dir.iterdir()), [])

    def test_empty_subtitle_fails_before_creating_a_job(self):
        response = self.client.post(
            "/api/jobs", files={"file": ("empty.srt", " \r\n")}, data=self.settings,
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("empty.srt", response.json()["detail"])
        self.assertEqual(self.manager.jobs, {})

    def test_bad_review_or_reference_upload_names_the_file(self):
        cases = (
            {"source_file": ("source.srt", VALID_SRT), "translated_file": ("bad-translation.srt", INVALID_SRT)},
            {
                "source_file": ("source.srt", VALID_SRT),
                "translated_file": ("translated.srt", VALID_SRT),
                "reference_files": ("bad-reference.srt", INVALID_SRT),
            },
        )
        for files, bad_name in zip(cases, ("bad-translation.srt", "bad-reference.srt"), strict=True):
            with self.subTest(filename=bad_name):
                response = self.client.post(
                    "/api/jobs/review", files=files, data={**self.settings, "reference_languages": "fr"},
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn(bad_name, response.json()["detail"])
        self.assertEqual(self.manager.jobs, {})

    def test_utf16_bom_preserves_subtitle_text(self):
        response = self.client.post(
            "/api/jobs/review",
            files={
                "source_file": ("source.srt", VALID_SRT.encode("utf-8-sig")),
                "translated_file": ("translation.srt", VALID_SRT.encode("utf-16")),
            },
            data=self.settings,
        )
        self.assertEqual(response.status_code, 200)
        job = self.manager.get_job(response.json()["job_id"])
        self.assertEqual(job.translated_lines[0].text, "Amanhã.")

    def test_review_of_an_export_with_an_omitted_cue_keeps_later_positions(self):
        source = (
            "1\n00:00:01,000 --> 00:00:02,000\nThe first cue.\n\n"
            "2\n00:00:03,000 --> 00:00:04,000\nThe omitted cue.\n\n"
            "3\n00:00:05,000 --> 00:00:06,000\nThe final cue.\n"
        )
        uploaded = (
            "1\n00:00:01,000 --> 00:00:02,000\nA primeira legenda.\n\n"
            "2\n00:00:05,000 --> 00:00:06,000\nA última legenda.\n\n"
            f"3\n00:01:06,000 --> 00:01:08,000\n{AI_DISCLOSURE_TEXT}\n"
        )
        job = self.create_review(source, uploaded)

        self.assertEqual([line.position for line in job.translated_lines], [0, 2])
        self.assertEqual(
            [issue.position for issue in job.validation_issues if "missing_output" in issue.reason_codes], [1],
        )
        export = self.edit_and_download(job.id, 0, "Primeira legenda editada.")
        _, lines = parse_srt_text(export)
        self.assertEqual([line.text for line in lines], ["Primeira legenda editada.", "A última legenda.", AI_DISCLOSURE_TEXT])
        self.assertEqual(lines[1].start_time, "00:00:05,000")

    def test_editing_a_review_preserves_retimed_and_extra_cues(self):
        source = "1\n00:00:01,000 --> 00:00:02,000\nSee you tomorrow.\n"
        translated = (
            "1\n00:00:01,250 --> 00:00:02,250 X1:10 X2:20\nAté amanhã.\n\n"
            "2\n00:00:02,700 --> 00:00:04,000\n[Toque de telefone]\n"
        )
        job = self.create_review(source, translated)

        self.assertEqual([issue.position for issue in job.validation_issues if "extra_output" in issue.reason_codes], [1])
        export = self.edit_and_download(job.id, 0, "A gente se vê amanhã.")
        subtitles, lines = parse_srt_text(export)
        self.assertEqual([line.text for line in lines], ["A gente se vê amanhã.", "[Toque de telefone]", AI_DISCLOSURE_TEXT])
        self.assertEqual([line.start_time for line in lines[:2]], ["00:00:01,250", "00:00:02,700"])
        self.assertEqual(subtitles[0].proprietary, "X1:10 X2:20")

    def test_older_review_recovers_cue_properties_from_its_saved_export(self):
        translated = VALID_SRT.replace("00:00:02,000", "00:00:02,000 X1:50 X2:100")
        job = self.create_review(VALID_SRT, translated)
        legacy_data = job.model_dump(exclude={"review_cue_properties"})
        self.manager.jobs[job.id] = type(job).model_validate(legacy_data)
        export = self.edit_and_download(job.id, 0, "Até amanhã.")
        subtitles, _ = parse_srt_text(export)
        self.assertEqual(subtitles[0].proprietary, "X1:50 X2:100")

    def create_review(self, source, translated):
        response = self.client.post(
            "/api/jobs/review",
            files={"source_file": ("source.srt", source), "translated_file": ("translated.srt", translated)},
            data=self.settings,
        )
        self.assertEqual(response.status_code, 200, response.text)
        job_id = response.json()["job_id"]

        async def wait_for_validation():
            task = self.manager.tasks.get(job_id)
            if task:
                await task

        self.client.portal.call(wait_for_validation)
        return self.manager.get_job(job_id)

    def edit_and_download(self, job_id, position, text):
        edited = self.client.patch(f"/api/jobs/{job_id}/lines/{position}", json={"text": text})
        self.assertEqual(edited.status_code, 200, edited.text)
        downloaded = self.client.get(f"/api/jobs/{job_id}/download")
        self.assertEqual(downloaded.status_code, 200, downloaded.text)
        return downloaded.json()["content"]
