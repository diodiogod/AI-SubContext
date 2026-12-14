"""Optional local CUDA worker. Only the child process imports CUDA libraries."""
import os
import subprocess
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager


def interpreter():
    path = Path(__file__).resolve().parents[1] / "data" / "speaker_models" / "cuda-env"
    return os.getenv("SUBTITLE_VOICE_PYTHON") or str(path / ("Scripts/python.exe" if os.name == "nt" else "bin/python"))


def devices():
    if not Path(interpreter()).is_file():
        return []
    try:
        output = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=uuid,name", "--format=csv,noheader"],
            stderr=subprocess.DEVNULL, text=True, timeout=5)
    except (OSError, subprocess.SubprocessError):
        return []
    return [{"id": key.strip(), "name": name.strip()} for row in output.splitlines()
            if row.startswith("GPU-") and "," in row for key, name in [row.split(",", 1)]]


@contextmanager
def worker(device, model):
    """Reuse one isolated worker per job. Bound each exchange and release VRAM on exit."""
    import numpy as np
    env = dict(os.environ, CUDA_VISIBLE_DEVICES=device, OMP_NUM_THREADS="2")
    with ThreadPoolExecutor(max_workers=1) as pool, subprocess.Popen(
            [interpreter(), "-I", __file__, str(model)], stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, env=env) as child:
        def exchange(clips):
            child.stdin.write(len(clips).to_bytes(4, "little"))
            for samples in clips:
                raw = samples.astype("<f4", copy=False).tobytes()
                child.stdin.write(len(raw).to_bytes(4, "little"))
                child.stdin.write(raw)
            child.stdin.flush()
            size = int.from_bytes(child.stdout.read(4), "little")
            if not 0 < size <= len(clips) * 4096 * 4:
                raise RuntimeError("CUDA worker stopped or returned invalid output")
            raw = child.stdout.read(size)
            vectors = np.frombuffer(raw, dtype="<f4").reshape(len(clips), -1)
            if len(raw) != size or not np.isfinite(vectors).all():
                raise ValueError("Invalid CUDA embeddings")
            return vectors

        try:
            yield lambda clips: pool.submit(exchange, clips).result(timeout=120)
        finally:
            if child.poll() is None:
                child.kill()
            child.wait()


def create_embedder(model):
    import numpy as np
    import torch
    import onnxruntime as ort
    import kaldi_native_fbank as knf

    if torch.cuda.device_count() != 1:
        raise RuntimeError("Expected exactly one visible GPU")
    print(torch.cuda.get_device_name(0), file=sys.stderr)
    options = ort.SessionOptions()
    options.log_severity_level = 3
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(model, sess_options=options, providers=[
        ("CUDAExecutionProvider", {"cudnn_conv_algo_search": "HEURISTIC", "gpu_mem_limit": 800 * 1024**2})
    ])
    if session.get_providers()[0] != "CUDAExecutionProvider":
        raise RuntimeError("CUDA unavailable")
    session.disable_fallback()
    # Match the app's 16 kHz WeSpeaker frontend, including edge padding.
    opts = knf.FbankOptions()
    opts.mel_opts.num_bins = 80
    opts.mel_opts.high_freq = -400
    opts.frame_opts.dither = 0
    opts.frame_opts.snip_edges = False

    def embed(samples):
        fbank = knf.OnlineFbank(opts)
        fbank.accept_waveform(16000, (samples * 32768).tolist())
        fbank.input_finished()
        features = np.stack([fbank.get_frame(i) for i in range(fbank.num_frames_ready)])
        features -= features.mean(axis=0)
        vector = session.run(None, {"feats": features[None]})[0][0]
        return vector / np.linalg.norm(vector)


    return embed


if __name__ == "__main__":
    import numpy as np
    embed = create_embedder(sys.argv[1])
    stream = sys.stdin.buffer
    while header := stream.read(4):
        vectors = []
        for _ in range(int.from_bytes(header, "little")):
            size = int.from_bytes(stream.read(4), "little")
            vectors.append(embed(np.frombuffer(stream.read(size), dtype="<f4")))
        raw = np.stack(vectors).astype("<f4").tobytes()
        sys.stdout.buffer.write(len(raw).to_bytes(4, "little"))
        sys.stdout.buffer.write(raw)
        sys.stdout.buffer.flush()
