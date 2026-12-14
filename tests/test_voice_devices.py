import sys
import unittest
from contextlib import nullcontext
from unittest.mock import Mock, patch

from app import voice, voice_cuda
from app.config import TranslationSettings


GPU = "GPU-11111111-2222-3333-4444-555555555555"


class VoiceDevices(unittest.TestCase):
    def test_cpu_default_and_single_uuid_only(self):
        settings = dict(base_url="local", model="test", source_language="en", target_language="pt")
        self.assertEqual(TranslationSettings(**settings).speaker_device, "cpu")
        self.assertEqual(TranslationSettings(**settings, speaker_device=GPU).speaker_device, GPU)
        for bad in ["0", "cuda", GPU + ",1"]:
            with self.assertRaises(ValueError):
                TranslationSettings(**settings, speaker_device=bad)

    def test_optional_discovery(self):
        with patch.object(voice_cuda, "interpreter", return_value=__file__), \
                patch.object(voice_cuda.subprocess, "check_output") as run:
            run.return_value = GPU + ", NVIDIA Test\n"
            self.assertEqual(voice_cuda.devices(), [{"id": GPU, "name": "NVIDIA Test"}])
            run.side_effect = FileNotFoundError()
            self.assertEqual(voice_cuda.devices(), [])

    def test_gap_preserves_overlaps_and_positions(self):
        groups = {0: [(2, 39, 40), (1, 5, 6), (0, 0, 28), (3, 100, 102)],
                  2: [(4, 395, 400)]}
        sections = list(voice.speech_sections(groups))
        self.assertEqual([offset for offset, _ in sections], [0, 98, 393])
        self.assertEqual([i for _, entries in sections for i, a, b in entries], list(range(5)))

    def analyze(self, device, available, broken=False):
        cue = dict(text="Test", start_time="00:00:01,000", end_time="00:00:02,000")
        changed = Mock()
        with patch.dict(sys.modules, sherpa_onnx=Mock()), \
                patch.object(voice_cuda, "devices", return_value=available) as discover, \
                patch.object(voice_cuda, "worker", return_value=nullcontext(Mock())) as worker, \
                patch.object(voice, "decode") as decode, \
                patch.object(voice, "cuda_vectors", return_value=["gpu"],
                             side_effect=RuntimeError("failed") if broken else None), \
                patch.object(voice, "cue_vectors", return_value=["cpu"]), \
                patch.object(voice, "episode_groups", return_value={"speakers":[None], "examples":{}}) as group:
            voice.analyze_audio("test", {"index": 1}, [cue], lambda: False,
                                device=device, on_device=changed)
            decode.assert_called_once()
            if device == "cpu":
                discover.assert_not_called()
            if not available:
                worker.assert_not_called()
            else:
                self.assertEqual(worker.call_args.args[0], device)
            return group.call_args.args[0], changed

    def test_cpu_does_not_probe_or_start_cuda(self):
        self.assertEqual(self.analyze("cpu", [])[0], ["cpu"])

    def test_gpu_success_and_fallback_without_second_decode(self):
        devices = [{"name": "NVIDIA Test", "id": GPU}]
        result, changed = self.analyze(GPU, devices)
        self.assertEqual(result, ["gpu"])
        changed.assert_called_with("NVIDIA Test", "")
        for available in ([], devices):
            result, changed = self.analyze(GPU, available, broken=True)
            self.assertEqual(result, ["cpu"])
            self.assertEqual(changed.call_args.args[0], "CPU")
            self.assertTrue(changed.call_args.args[1])
