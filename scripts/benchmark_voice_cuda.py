"""Compare WeSpeaker on the app CPU backend and an isolated CUDA interpreter.

Run with python -m scripts.benchmark_voice_cuda --gpu-python PATH --uuid GPU-...
Each fixture folder must contain test.mp4 and test.srt. No voice features are saved.
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path
from time import perf_counter


def cuda_worker(model):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app.voice_cuda import create_embedder
    import numpy as np
    embed = create_embedder(model)
    stream = sys.stdin.buffer
    clips = []
    while header := stream.read(4):
        clips.append(np.frombuffer(stream.read(int.from_bytes(header, "little")), dtype="<f4"))
    for _ in range(3):
        start = perf_counter()
        output = np.stack([embed(x) for x in clips])
        print(f"CUDA {perf_counter()-start:.3f}s", file=sys.stderr)
    sys.stdout.buffer.write(output.astype("<f4").tobytes())


def compare():
    import numpy as np
    import sherpa_onnx as so
    from app import voice
    from app.dialogue import turns
    from app.srt_utils import parse_srt_text

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gpu-python", required=True)
    parser.add_argument("--uuid", required=True)
    parser.add_argument("--gpu-packages", type=Path)
    parser.add_argument("fixtures", nargs="+", type=Path)
    args = parser.parse_args()
    if not args.uuid.startswith("GPU-") or "," in args.uuid:
        parser.error("Supply one GPU UUID from nvidia-smi")
    model = str(voice.MODEL_DIR / voice.MODEL_NAME)
    extractor = so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(model=model, num_threads=3))
    for folder in args.fixtures:
        _, lines = parse_srt_text((folder / "test.srt").read_text(encoding="utf-8-sig"))
        spans = [(voice.milliseconds(x.start_time)/1000, voice.milliseconds(x.end_time)/1000)
                 for x in lines if len(turns(x.text)) == 1]
        video = str(folder / "test.mp4")
        track = voice.probe_stream(video, -1)
        audio = voice.decode(video, track["index"], 0, max(b for a, b in spans) + 1, False)
        spans = [(a, b) for a, b in spans if 0.4 <= b-a <= 30 and b <= len(audio)/16000]
        print(folder.name, len(spans), "single-turn clips", flush=True)
        for _ in range(3):
            start = perf_counter()
            vectors = list(voice.cue_vectors(audio, spans, voice.MODEL_DIR, extractor=extractor))
            print(f"CPU {perf_counter()-start:.3f}s", flush=True)
        payload = bytearray()
        for (a, b), vector in zip(spans, vectors):
            if vector is not None:
                samples = audio[round(a*16000):round(b*16000)]
                payload.extend(samples.nbytes.to_bytes(4, "little"))
                payload.extend(samples.tobytes())
        cpu = np.stack([v for v in vectors if v is not None])
        env = dict(os.environ, CUDA_VISIBLE_DEVICES=args.uuid, OMP_NUM_THREADS="2")
        if args.gpu_packages:
            env["PYTHONPATH"] = str(args.gpu_packages.resolve())
        output = subprocess.check_output([args.gpu_python, __file__, "--worker", model],
                                         input=payload, env=env, timeout=300)
        gpu = np.frombuffer(output, dtype="<f4").reshape(cpu.shape)
        labels = [np.asarray(voice.cluster_vectors(list(x))) for x in (cpu, gpu)]
        pairs = [x[:, None] == x for x in labels]
        print(f"Minimum cosine {np.min((cpu * gpu).sum(1)):.7f}, "
              f"changed cluster pairs {np.count_nonzero(pairs[0] != pairs[1])//2}", flush=True)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--worker"]:
        cuda_worker(sys.argv[2])
    else:
        compare()
