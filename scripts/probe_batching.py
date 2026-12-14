"""Offline English subtitle boundary experiment. Uses only cue text and timestamps."""
import argparse
import json
import sys
from pathlib import Path
from time import perf_counter


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.batching import gap_ms, plan, score, signals


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("srt", type=Path)
    parser.add_argument("--target", type=int, default=25)
    parser.add_argument("--radius", type=int, default=6)
    parser.add_argument("--timing", choices=["absolute", "text", "local", "guarded"], default="absolute")
    parser.add_argument("--move-cost", type=float, default=0)
    parser.add_argument("--hard-cap", action="store_true",
                        help="Balance batch sizes without exceeding target or increasing call count")
    args = parser.parse_args()
    import srt

    cues = [dict(text=c.content, start_time=srt.timedelta_to_srt_timestamp(c.start),
                 end_time=srt.timedelta_to_srt_timestamp(c.end))
            for c in srt.parse(args.srt.read_text(encoding="utf-8-sig"))]
    start = perf_counter()
    ends = plan(cues, args.target, args.radius, timing=args.timing, move_cost=args.move_cost,
                hard_cap=args.hard_cap)
    print(f"{len(cues)} cues, {len(ends)} batches, {(perf_counter()-start)*1000:.2f} ms")
    gaps = [gap_ms(a, b) for a, b in zip(cues, cues[1:])]
    for fixed, chosen in zip(range(args.target, len(cues), args.target), ends[:-1]):
        print(json.dumps({"fixed": fixed, "fixed_signals": signals(cues, fixed, args.timing, gaps),
                          "chosen": chosen, "chosen_signals": signals(cues, chosen, args.timing, gaps)}))
