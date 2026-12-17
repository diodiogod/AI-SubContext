# Translation experiment results

[Research backlog](translation-research.md) · [Vision protocol](visual-translation-benchmark.md)

## Starting observations

These observations come from saved jobs. See the December 12 experiments below for controlled replays.

| Record | Observation | Next decision |
|---|---|---|
| Yaga S01E02, 03:58–04:20 | Four errors among five deliberately selected agreement decisions. Two errors precede the batch break and two follow it. | B0, T1–T3, S1–S2, V0–V1 |
| Five completed local 8081 jobs with available video | 3,781 cues, 148 internal cuts at 25 cues. After stripping tags and trimming whitespace, 28 cuts followed a question mark, 9 followed a comma and 17 preceded a lowercase character. 47 distinct cuts matched at least one signal. | H1–H4. Inspect both flagged and unflagged examples. This is a screening count, not a translation error rate. |
| Older Qwen3.6 adaptive job | 55 approved doubts, 26 follow-up requests across 28 batches, one changed line. Correctness of that change unknown. | D1 on Qwen3.8 with matched controls |

## H6 pilot, December 12, 2026

The offline prototype averaged about 19 ms for all five saved English tracks combined over ten passes on parsed inputs. This excludes file loading, parsing and translation. It moved 132 of 148 internal breaks with the same number of planned batches. That is a high movement rate and says nothing yet about quality.

On the 50-cue Yaga excerpt, the break moved from after 25 to after 26, keeping the acknowledgment with the disclosure. On the full episode the nearby cut moved from after episode cue 75 to after 74, splitting the response between “Okay, okay” and the disclosure. Other boundaries affect the optimum. Compare full episodes against fixed cuts in blind review and test a penalty for unnecessary changes. Neither run measured translation quality.

## Timing and dialogue tests, December 12, 2026

Used 20 distinct completed tracks over 200 cues marked English with complete timestamps. One older job lacked timestamps and duplicate source content was counted once. Some text is French despite the language setting. The 18,673 cues yield 738 internal boundaries and 758 batches at target 25. Median gaps by track range from 0 to 1,210 ms. Yaga S01E02 has a median and upper quartile of only 4 ms. Subtitle gaps measure display timing, which can differ substantially from silence in the audio.

| Method | Search radius | Cuts moved | Median gap at cuts (ms) | Cuts after questions | Time across all tracks (ms) |
|---|---:|---:|---:|---:|---:|
| Fixed | 0 | 0 | 87 | 99 | <1 |
| Original prototype | 6 | 661 | 3,600 | 7 | 97 |
| Text only | 6 | 307 | 104 | 0 | 99 |
| Absolute pause | 6 | 517 | 3,343 | 2 | 96 |
| Local pause | 6 | 463 | 2,653 | 1 | 159 |
| Local pause | 3 | 394 | 1,360 | 6 | 110 |
| Guarded local pause | 3 | 309 | 759 | 0 | 111–119 |

Times average three passes on parsed inputs. All variants except fixed and original apply a three-point cost per moved cut. Absolute scoring adds one point per 500 ms, up to eight. Local scoring uses the larger of 500 ms and the upper quartile of up to 12 neighboring gaps on either side, excluding the candidate gap. Guarded scoring limits the bonus to two and discourages cuts after repeated lead-ins such as “Okay, okay.” The weights and radius remain exploratory. Counts of punctuation and pauses describe selection behavior, not independently verified quality.

### Shuffled review

I judged pairs of adjacent source cues with method labels and timings hidden. A strong link meant a sentence continuation, direct reply or other clear dependence. Uncertain cases stayed separate. This is one subjective review with only two cues of context.

- At 32 random anchors I marked 11 strong links split by fixed batching, 5 by text alone, 3 each by absolute and local timing at radius six. At 20 additional anchors where those timing rules disagreed, the totals were 5 and 6 respectively. There is no clear winner between these timing scales.
- After adding the guard, I sampled 40 changed anchors excluding the original 32. Fixed split 34 strong links, with 4 uncertain. Guarded split 9, with 16 uncertain. Of 25 cases moving out of the strong category some remained ambiguous. Sampling only moved cuts emphasizes the benefit. Do not extrapolate these rates to all cuts.
- The guard leaves 429 of 738 cuts in place. It preserves the planned batch count but 201 of 758 batches exceed 25 cues, up to 28. Using 22 ±3 to enforce a hard cap of 25 increases planned calls from 758 to 858. Do not silently reinterpret a user-specified hard limit.

### Reproduction

Run the following from the project root with the repo Python environment. The experiment is independent of any inference server.

```powershell
.\venv-win\Scripts\python.exe scripts/probe_batching.py ignored/vision-benchmark/yaga-s01e02/test.srt --radius 3 --timing guarded --move-cost 3
.\venv-win\Scripts\python.exe -m unittest discover -s tests -p test_probe_batching.py
```

Local scripts, shuffled samples, keys, label sets, server log and model outputs are under `ignored/vision-benchmark/runs/boundaries/`. The research scripts use the saved jobs as they existed on the test date. Keep outputs private and use fresh run directories for future comparisons.

## Yaga replay protocol, December 12, 2026

Local NInfer Qwen3.8 27B, temperature 0.3, thinking enabled, varying server seeds. Used the app's single-attempt translation method on episode cues 51–100, with the saved batch-three input context, scene cards and newly generated rolling state for the second request. No visual follow-up, production validation retries or job writes. The displayed split is the last one-based episode cue in the first request. Each comparison fixes the outer edges, so a moved split isolates one change rather than replaying the whole episode.

With the job's 1,800 output-token limit, 11 of 16 requests hit the limit. Seven of eight two-request runs had blank lines before recovery. This included fixed-size batching. The first complete fixed run reproduced all four archived errors. Do not infer a production failure rate from single attempts.

At 3,600 output tokens the following tests each use one run. A natural neutral endearment counts separately. The two thanks are by different speakers, so repeating the same form gets one wrong. Reference answers were never shown to the model.

| Trial | Split | Honest | Friend | First thanks | Babe | Second thanks |
|---|---:|---|---|---|---|---|
| Expected | | honesto | amigo | Obrigada | Querido or Amor | Obrigado |
| Fixed | 75 | honesta | amiga | Obrigado | Querida | Obrigado |
| Initial heuristic | 74 | honesta | amiga | Obrigada | Querida | Obrigada |
| Guarded local pause | 76 | honesta | amiga | Obrigada | Querida | Obrigada |
| Whole exchange | 81 | honesta | amiga | Obrigada | Amor | Obrigada |
| Five read-only cues on each side | 75 | honesta | amiga | Obrigado | Amor | Obrigado |
| Manual speaker IDs and cast | 75 | honesta | amiga | Obrigada | Querida | Obrigado |
| Explicit instructions, cast, speakers and addressees | 75 | honesto | amigo | Obrigada | Amor | Obrigado |
| Same instructions alone | 75 | honesta | amiga | Obrigada | Querida | Obrigada |
| Instructions with cast and speakers | 75 | honesta | amigo | Obrigada | Babe | Obrigado |
| Repeat with instructions, cast, speakers and addressees | 75 | honesta | amiga | Obrigada | Amor | Obrigado |

All ten runs at 3,600 had 50 nonblank outputs. The repeated full annotation corrected both thanks and used a natural neutral endearment again, but missed both adjectives. The speaker-only control left “Babe” in English. Review completeness and source-language leakage separately. The initial success did not fully replicate. The two queued runs include waiting time, so no inference speed ranking is warranted. Full local comparison in `ignored/vision-benchmark/runs/boundaries/comparison.md`.

The manual speaker pilot included a tentative attribution on cue 71. The explicit turns trial starts at 72 and also changes instructions. It used manual A/B/C speaker labels, a short cast description and a separate addressed_to ID for each turn through cue 81. The model received guidance on first-person agreement, thanks and direct address. These are diagnostics on one known failure, with no general accuracy claim.

The original and guarded planners both moved the error on the two thanks from one speaker to the other. A manually chosen split after 81 kept the full exchange together and still missed both adjectives. Treat automatic batching as a continuity feature. For agreement, investigate how to obtain the roles reliably, including anonymous speaker tracking, visual attribution and explicit uncertainty on offscreen voices. Manual labels measure potential and do not demonstrate automatic diarization.

## Hard maximum experiment

The offline planner now supports `--hard-cap`. It distributes unused space from the final batch across the episode, then searches around the balanced boundaries. An exact multiple of the cap has only one possible partition at minimum call count. For example, 50 cues in two calls capped at 25 always split at 25. A full episode usually offers more flexibility.

Across the same 20 tracks every variant below planned 758 requests. A flagged cut has at least one overlap, continuation, question or likely reply signal. These signals are built into the optimizer and serve only as diagnostics.

| Method | Batch sizes | Flagged cuts out of 738 |
|---|---|---:|
| Fixed 25 | 1–25 | 299 |
| Guarded soft target, radius 3, movement cost 3 | 4–28 | 3 |
| Hard cap 25, radius 3, movement cost 3 | 22–25 | 121 |
| Hard cap 25, radius 3, no movement cost | 21–25 | 82 |
| Hard cap 25, radius 6, no movement cost | 20–25 | 77 |
| Hard cap 25, radius 12, no movement cost | 20–25 | 76 |

With a hard cap, the movement penalty is relative to the balanced anchor. The radius-six variant changed 704 original cuts. In a second shuffled two-cue review of 30 changed cuts, fixed split 17 strong links (7 unclear), hard cap split 9 (13 unclear). Twelve strong splits disappeared and four new ones appeared. On Yaga the balanced plan split after episode cue 73, between a demand and the response. Use radius six as the candidate for future full-track hard-limit tests, with adjacent read-only dialogue for unavoidable splits. The measured 133 ms across the tracks includes local diagnostics.

```powershell
.\venv-win\Scripts\python.exe scripts/probe_batching.py ignored/visual-test/test.srt --target 25 --radius 6 --timing guarded --hard-cap
```

## Synchronized vision pilot, December 12, 2026

Five runs per mode on the same nine Yaga cues (73–81), five decisions per run. These are repeated observations of one exchange. All modes used the saved input state from cue 51, five read-only source cues on each side, common agreement guidance, 3,600 output tokens and Qwen3.8 27B at 0.3. This isolates short-window alternatives. Earlier 50-cue results used a different prompt and window. The grid used 448×252 tiles labeled 23–31. The separate images were crops of that same sheet.

| Input | Acceptable decisions / 25 | Median seconds | Prompt tokens |
|---|---:|---:|---:|
| Text with neighboring dialogue | 19 | 7.54 | 1,665 |
| Saved scene card | 9 | 11.22 | 2,232 |
| Grid | 12 | 6.85 | 2,717 |
| Card and grid | 15 | 6.00 | 3,284 |
| Separate frames | 15 | 11.87 | 2,733 |
| Grid to speaker and addressee labels, then translation | 18 | 11.18 | 3,248–3,293 |

Natural “Amor!” counts as acceptable. One separate-frame run copied all nine English lines and scored zero. Timings include requests and decoding, exclude model loading, precomputed scene analysis, frame preparation and repairs. Generation lengths varied substantially. The two-pass totals include both requests. Raw comparisons, role maps, logs and scripts are in `ignored/vision-benchmark/runs/storyboard/`.

The first pass assigned the correct gender to all five relevant agreement targets in every run. This does not prove correct identity tracking. The translator still generated “honesta” in all five two-pass runs despite a male addressee. Text alone got both adjectives right every time but always missed the first thanks. Next test explicit agreement targets per phrase and a narrow review of contradictions. Check the broad scene card against a dialogue-specific card. Do not select a default on this sample.

## Agreement hints and proofreading, December 12, 2026

Reused five cached speaker and addressee maps from the storyboard pilot. No manual corrections or reference answers entered model inputs. The English rules identify likely agreement targets from second-person predicates, first-person statements, thanks and vocatives. The hints condition adds the target, grammatical gender and a short instruction to apply them. The separate proofreader receives the original nine cues, their draft translations and cached roles. It may revise only agreement. The controls and hints were interleaved with five runs each. Identical local model, 3,600 token cap and temperature 0.3.

| Condition | Acceptable decisions | Median request seconds |
|---|---:|---:|
| Cached roles during translation | 19/25 | 6.97 |
| Roles plus explicit grammatical hints | 17/25 | 7.47 |
| Proofreading the five control drafts | 24/25 | 1.28 additional |
| Proofreading ten selected earlier drafts | 33/50 before, 49/50 after | 1.36 additional |

The first five reviews corrected five errors. The other ten reviews corrected 17 and introduced one error, changing the woman's thanks to masculine. Across all 135 output lines the only changes were the 23 listed decisions. Costs exclude generating the role maps. An initial five-review trial with incorrectly decoded UTF-8 was discarded and rerun with explicit UTF-8 input. See `ignored/vision-benchmark/runs/agreement/comparison.md` for the corrected results.

These are repeated drafts of one selected exchange with unusually accurate role evidence. Test more scenes and imperfect attributions before generalizing. Prioritize review suggestions with visible source evidence and per-line acceptance. Leave automatic rewriting off.

## Selective review cost and errors, December 12, 2026

[Offline screening script](../scripts/probe_gender.py) · [Tests](../tests/test_probe_gender.py)

Run from the repository root. Both commands are read-only by default. Use --output only with a private destination since it includes dialogue.

```powershell
python scripts/probe_gender.py
python scripts/probe_gender.py --expanded
```

This sample uses the most recent completed English to pt-BR job per distinct source SRT over 200 cues, aligned by original position. Unlike the timing study it includes a track without timestamps and excludes an English-labeled French translation. Counts describe review workload only. They do not measure recall or the number of wrong translations.

| Screen | Candidates / 19,833 | Nine targets per grid | Three targets with neighbor frames per grid |
|---|---:|---:|---:|
| All cues | 19,833 | 2,210 | — |
| Base | 608 (3.07%) | 75 | 207 |
| Expanded | 672 (3.39%) | 83 | 232 |

Each grid calls vision once and proofreading once. Counts round up by title. The base detected 304 predicates, 202 thanks, 81 addresses and 27 friend references, with overlapping reasons. The expanded screen adds personal descriptions outside the original vocabulary. Screening all 20 tracks took about 0.27 seconds excluding reading the job archive. Do not infer applicability to other language pairs.

### Episode test

Yaga S01E02 yielded 30 base candidates among 612 cues. Frame extraction used the local episode, FFmpeg seeking to cue midpoints, 448×252 tiles and labeled 3×3 grids. Vision received source dialogue with one neighboring cue on each side. The second request received role estimates and the English and Portuguese lines. No reference answers entered either call.

| Layout | Frames extracted | Grid count | Extraction and assembly | Vision + proofreading | Serial total |
|---|---:|---:|---:|---:|---:|
| Previous, target and next | 75 unique | 10 | 64.05 s | 30.09 s | 94.14 s |
| Target only | 30 | 4 | 21.08 s | 16.70–17.86 s | 37.78–38.94 s |

Stage sums exclude model startup and human review. The repeated compact grids were byte-identical to those used for inference. Frame preparation was measured separately with prior file access. The archived translation took 729 seconds, so the compact estimate is about 5% of that job's elapsed time. Hardware, media, caching and model settings can change this comparison.

Checked seven additional changed cues and other candidates against the audio and frames. Scored 27 candidates, excluding 337, 430 and 574 where attribution or wording was less certain. A cue with two agreement errors must have both corrected to count as fixed. One episode, one reviewer, no estimate of population accuracy.

| Trial | Fully correct / 27 | Fixes | Newly wrong |
|---|---:|---:|---:|
| Saved translation | 9 | — | — |
| With neighbor frames | 13 | 7 | 3 |
| Compact 1 | 14 | 8 | 3 |
| Compact 2 | 18 | 11 | 2 |
| Compact 3 | 19 | 12 | 2 |
| Require identical output across all three compact runs | 16 | 8 | 1 |

All three compact trials incorrectly switched the adjective at cue 407 (14:33) to masculine. The man is describing the woman he is addressing. Repetition alone cannot resolve a systematic role error. At cue 280 the neighbor-frame pass changed feminine thanks to masculine despite a female speaker label. In a separate check of missed cases, a woman says she is vegetarian and describes going vegan at 05:45 and 05:48 (123 and 125). Both masculine translations are wrong. The expanded rule, tuned after this check, finds both and raises the episode count to 36, still four grids. Only the base layout was run through inference.

**Decision** Prefer one compact suggestion pass with a short audio/video preview. Preserve original lines until the user accepts individual edits. Prioritize testing the expanded screen on a different title with independently labeled misses. Local outputs, reference, timings and scripts are under `ignored/vision-benchmark/runs/selective/`.

## Three-episode review, December 12, 2026

The expanded screen returned 21, 36 and 12 candidates in Yaga episodes 1–3. I checked the English audio and short clips against the saved pt-BR subtitles, set aside eight uncertain cases and used the remaining 61 as a provisional reference. These are selected examples from one series. The 27 original errors are a count within this set, with no estimate of series-wide accuracy. The reference reflects one reviewer's judgment and needs independent confirmation.

Nine grids contain up to nine labeled midpoint images each, with one English cue on either side of each target. NInfer served Qwen3.8 27B at temperature 0.3. Time includes requests for all 69 targets and excludes loading, media extraction and manual work. The role pass uses English and images, then a separate text call sees Portuguese. The two one-pass word tests use a hand-picked vocabulary from these episodes. Each made decisions for 59 scored cues and kept the other two unchanged. A correct fix must match the complete proposed line after whitespace and case normalization.

| Review | Fully fixed / 27 | Newly wrong / 34 | Partial | Model seconds |
|---|---:|---:|---:|---:|
| Role labels then proofreading | 10 | 9 | 1 | 42.5 |
| Choose endings, current words visible | 0 | 0 | 0 | 24.3 |
| Choose endings, current endings hidden | 12 | 9 | 1 | 25.4 |
| Require identical edits from roles and hidden endings | 5 | 4 | 1 | 67.9 |

Free-form direct rewriting failed separately. Some answers put English explanations into subtitle fields and one batch ran out of output tokens. Exclude these responses entirely. A valid JSON structure alone cannot protect the SRT. Both agreeing methods fixed 73, 75 and 79 in the reported exchange, but missed 76. In episode 3 cue 204 both fixed the man's thanks and incorrectly changed the adjective describing the woman. Applying a single gender throughout the cue would still fail.

The original role pass matched the intended person’s agreement in 16 of the 27 errors. Six of those 16 still lacked a complete fix after proofreading. Of the 31 total proposed corrections including four additional finds, 20 depend on the speaker, ten on the addressee and one on both. Speaker clustering could help with continuity. It would still require independent evidence about a character and a way to identify the listener.

### Additional text screening

Run `python scripts/probe_gender.py --personal` to add explicit personal states and occupation phrases to the expanded screen. This found 681 of 19,833 cues in 0.32 seconds across 20 jobs, nine more candidates and two more nine-tile requests than expanded. It recovered four observed misses in episode 1, including a conditional and a modified occupation. The rules were developed on these misses. Validate on another title before promoting them. This is a workload measurement.

The private folder `ignored/vision-benchmark/runs/episodes/` contains the saved comparisons, `score.py`, `layout.py`, and `review.html`. The page includes 69 initial clips, six hand-selected follow-ups and one additional occupation hit. The latter seven are excluded from the model comparison. Each proposed change is manually selected. Nothing is accepted on load in a fresh browser. Edits revert to drafts when typed over. Export writes a new full episode SRT using only accepted changes. The original jobs stay untouched. Keep this folder local because it includes video excerpts and complete translations.

### Grid stability and isolated thanks

Replayed only role extraction with the same English text in the same order. The reverse condition sends tile i to 8−i, and shift adds four positions modulo nine. Labels travel with tiles. Moving tiles required JPEG recompression. Exact string differences count changes to unknown and multi-speaker strings. They measure output stability and can include changes of formatting. The unchanged repeat uses the original JPEG bytes. The greedy condition used temperature zero, confirmed in the server log.

| Input | Temperature | Speaker fields changed / 69 vs same-temperature original | Correct target role on 27 errors | Correct / incorrect thanks edits |
|---|---:|---:|---:|---:|
| Original | 0.3 | — | 16 | 7 / 1 |
| Same bytes again | 0.3 | 19 | 19 | 9 / 1 |
| Reverse | 0.3 | 30 | 16 | 6 / 3 |
| Shift | 0.3 | 31 | 17 | 7 / 1 |
| Text only | 0.3 | 55 | 8 | 2 / 3 |
| Original | 0 | — | 18 | 8 / 2 |
| Reverse | 0 | 23 | 17 | 7 / 3 |
| Shift | 0 | 18 | 14 | 5 / 2 |

The narrow rule considers 23 scored cues with English thanks and Portuguese obrigado or obrigada. Eleven needed a change. Skip dashed multi-turn lines and require an exact male or female speaker label. Match only the thanks word to the proposed reference, so a correct change can leave other issues in the same cue. The initial seven good edits included six complete fixes and one partial. Three of four visual runs at 0.3 agreed on at least one bad change. Even all three greedy layouts agreed on one bad change. The text-only call omitted the image and removed image instructions. Concurrent calls during part of the text and greedy runs make latency comparisons unreliable. The same examples informed this rule and its evaluation.

Use the grid to help a person review a few lines. Avoid auto-applying edits based on tile order, repeated agreement or low temperature. Test explicit turn evidence before spending more compute on repeated calls.

### Turn markers across titles

The personal screen also examines matching dash prefixes and adjacent font colors in the original and translation. Repeated spans with the same color stay together. Colors carry no identity across cues. Across the 681 candidates, 98 had matching multi-turn markers and one needed a formatting check. Of those 98, the screen located the target only in turn two or three in 55, only in the first in 37, in both in five and in neither individually in one. The final scan took 0.37 seconds.

In Two Weeks in August episode 1, 13 of 32 candidates had multiple aligned color runs. Among 21 thanks candidates, eight had the target exclusively in the second or third turn. This is a formatting check on a second series. Its character agreement has yet to be independently graded. An audio test should locate each turn before assigning a speaker to the words. Retain the original cue and timestamps for export.

## Speaker-aware translation, December 12, 2026

Goal: improve the initial automatic translation with the same local Qwen3.8 27B. The experiments used English audio from Yaga episode 2 and freshly translated English lines. Only grading uses Portuguese references. No saved jobs were edited. Source clips, voice features, logs, scripts and per-request results stay under `ignored/vision-benchmark/runs/audio/`. Voice features are sensitive and should remain local.

### Models and replication

The [CPU probe](../scripts/probe_diarization.py) uses optional dependencies in the ignored benchmark folder. It uses [sherpa-onnx offline diarization](https://k2-fsa.github.io/sherpa/onnx/speaker-diarization/index.html) 2.0.4. Extract `model.int8.onnx` as `seg.onnx` from the [pyannote segmentation 3.0 release](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-segmentation-models) and use [wespeaker_en_voxceleb_resnet34_LM.onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models). The two unpacked files total 28.1 MB. The subtitle-timed approach only needs the 26.5 MB WeSpeaker model. The [audio.cpp project](https://github.com/0xShug0/audio.cpp/blob/main/docs/speech_analysis.md) also documents Sortformer. That backend was not benchmarked here. Check model licenses before distributing weights.

Run in PowerShell from the repository root with Python, NumPy, SciPy, FFmpeg and the isolated sherpa installation. Stream 2 is the absolute English stream index for this specific file. Check each track with ffprobe. Use --center only where the source has a center channel. The full job command returns anonymous within-batch labels only. It reads the track into memory.

```powershell
$d = 'ignored/vision-benchmark/runs/audio'
$env:PYTHONPATH = "$d/lib"
python -m scripts.probe_diarization --job 3f45 --stream 2 --center --models $d --batch-size 25
python -m scripts.probe_diarization $video --stream 2 --center --models $d --start 215 --duration 60 --threshold 0.65
```

### Audio and speaker scoring

Full segmentation on 60 s of audio took 6.4–6.8 s CPU per run excluding decode, including model setup. At threshold 0.65 it merged the two women at cues 76 and 79 and abstained on 74. Six combinations of mono/center and thresholds 0.50, 0.65, 0.80 were tried. Separately, each cue was embedded directly from its timed samples. Average-linkage cosine clustering at distance 0.85 on the English center channel took 0.42 s to embed the 18 cues at 67–84, excluding decode and model load. This choice was tuned on that exchange. Pair F1 there was 0.87. Shifting all timestamps by −150 or +150 ms reduced it to 0.81 and 0.76.

Four additional manually selected exchanges were scored from the English audio, cues 117–127, 338–347, 465–471 and 536–540. Cue 124 has two speakers and was excluded from scoring. Its vector remained in this early clustering experiment and its label was withheld from the translator. The full-track version removes marked multi-speaker cues before clustering. Center-channel clustering got all 50 same-speaker pairs with zero false joins on the four windows, versus pair F1 of 0.95 with a mono downmix. These pairs share speakers and are not independent trials. Distances of 0.75 and 0.90 gave 0.94 and 0.77 on center audio. A single threshold may fail on another cast.

### Automatic translation

Three stochastic repeats of the original nine-line window included text, simulated perfect IDs, real full diarization IDs, simulated character labels and an addressee control. Even correct labels presented in parallel arrays left errors. The next experiment placed metadata inside each line. Five manually selected windows used the most recent saved context from before each window, five adjacent source cues on each side, greedy decoding and 3,600 output tokens. The 15 grading targets were 73, 75, 76, 79, 81, 117, 123, 125, 341, 342, 346, 465, 466, 537 and 538. Cue 341 requires both words. Natural neutral terms of address count. This measures specific agreement decisions, not overall quality.

Grouping up to three midpoint images from the longest cues for each voice into one row allowed the same model to estimate speaker agreement. A bare label prompt abstained on every group outside the first scene. Describing each speaker first gave more answers, with errors in the vegan and party scenes. The voice memory test matched the centroid of normalized vectors against the three initial voice groups labeled by Qwen, rejecting cosine distance over 0.60 or a nearest-neighbor margin below 0.12. This cutoff was chosen after inspecting the distances. The combined test preferred confident memory matches, fell back to visual descriptions and included the other group's agreement as a likely listener only for two-group windows. This is a prototype. It assumes the first scene can supply reliable examples. It does not resolve an unseen cast or guarantee that the listener is present.

| Source of metadata | Thinking enabled | Thinking disabled |
|---|---:|---:|
| Text control | 6/15 | 7/15 |
| Anonymous per-line voice IDs | 11/15 | 8/15 |
| Local IDs plus three earlier voice references | 12/15 | — |
| Local IDs and direct visual labels | 12/15 | — |
| Combined with likely listener | 10/12 and one failed request | 15/15 |

The failed request reached 3,600 output tokens. No retry was used. The 15/15 result used short selected exchanges, reference cutoffs tuned within this material and a single run. Do not treat it as an estimate of episode accuracy. In the combined condition only the translation call disabled thinking. Visual analysis remained unchanged.

### Episode-wide voices

The following adds episode-level clustering to the CPU test and writes one private grid. Use a fresh destination each time.

```powershell
python -m scripts.probe_diarization --job 3f45 --stream 2 --center --models $d --episode --grid "$d/voices.jpg"
```

The CPU probe selected 595 of 612 cues for embedding. It skipped marked multi-speaker cues and unsupported spans. Three largest groups covered 198, 136 and 117 cues. Select the three closest examples to each centroid at least 20 cue numbers apart, then order each row by time. Qwen saw nine images and the matching English lines. It returned masculine, feminine and feminine along with unreliable names, which were discarded. Use anonymous IDs only. Coverage is not identity accuracy. For instance cue 390 would conflict with the reference if a group label were blindly applied.

Two full-track runs gave identical largest-group assignments and identical grid JPEG bytes. First audio decode took 293.8 seconds, repeat decodes took 3.0 and 2.3 seconds. Embedding took 17.7–18.5 seconds on CPU with three threads. Warm probe time was 21.4 seconds before extracting the nine frames or calling Qwen. The one grid analysis took 13 seconds including any queue time. Cost depends heavily on media access. Cache audio features locally only with an explicit retention policy. The research CLI returns labels and cue numbers without storing embeddings.

In a retrospective narrow test, ten previously graded single-speaker thanks cues had one explicit obrigado or obrigada and a top-three group. Agreement with the group would fix seven of those words and preserve three. Cue 341 would still need a separate adjective correction. This is a targeted word-level diagnostic on the same cast.

### Regular batches and recovery

The guarded planner capped batches at 25. Seven selected batches covered 171 lines, starting at 98, 123, 194, 219, 340, 465 and 514. The 15 targets were 100, 117, 123, 125, 131, 214, 218, 227, 341, 342, 346, 465, 466, 537 and 538. The extra two batches starting at 50 and 74 included the original five targets. Together these nine batches cover 219 lines and 20 graded decisions. The saved context snapshots, source neighbors and output cap were shared within comparisons. Each request was an independent replay with the production translator's single-attempt method. A sequential episode would have different accumulated context.

| Translation input | Thinking | Seven batches / 15 | Original exchange / 5 |
|---|---|---:|---:|
| Text | On | 7 | — |
| Batch groups plus first-scene voice memory | On | 12 | — |
| Text | Off | 5 | 1 |
| Per-batch grids plus first-scene voice memory | Off | 10 | — |
| One episode grid and recurring speaker hints | Off | 11 | 5 |

The one-grid experiment used the episode-level IDs and agreement fields only for the three largest groups. No manually supplied character information, target corrections or listener labels entered translation. With thinking off the first-attempt score increased from 6/20 to 16/20, ten fixes and no newly wrong decisions among those 20. On 73, 75, 76, 79 and 81 the one-grid outputs were honesto, amigo, Obrigada, Amor and Obrigado. The first two requests were separated by the planner at 73. Remaining misses were 131, 227, 537 and 538. The party lines still used masculine agreement even though the two speaker groups were distinguished.

There was a serious regression outside the agreement score. On 219–242 the one-grid version copied English, including 22 exact multiword matches. The matched text control translated this batch. The app's strict retry instruction also yielded English in the one-grid replay. Replaying 219–230 and 231–242 separately with that instruction and the same incoming context took 12.4 and 12.8 seconds. Both returned Portuguese and cue 227 became “Sim. Obrigada.” This yields 17/20 after asymmetric recovery, with other errors including masculine agreement with balsa in 228 and 235. Do not report the recovered score as the paired first-attempt result. The experiment bypassed normal app recovery. Some requests queued behind other trials, so elapsed request times cannot establish relative translation speed.

Next compare episode IDs alone against episode IDs plus one grid on a different title. Use end-to-end translation with normal validation, track copied lines and retry cost, and grade ordinary lines alongside selected agreement cases. Test splitting an almost entirely copied batch before repeating the same request. Keep the app defaults unchanged until the effect survives that test.

Private replay files include `matrix.py` (short scenes), `normal.py` and `big.py` (regular batches), `castauto.py` and `top.py` (episode grid), `once.py` and `original.py` (episode hints), `retry.py`, `split.py`, `measure.py` and `qa.py`. The checked-in probe reproduces CPU clustering and frame selection without contacting a server.

### Matched thinking test with episode voice hints

Replayed the nine batches above with the same one-grid hints and Qwen3.8 27B. Within each pair, the request hash before adding `enable_thinking` matched. NInfer confirmed the requested setting. The run alternated which mode went first, used greedy decoding and kept the 3,600 output cap. These are single attempts without normal recovery.

| Translation thinking | Graded decisions correct | Exact multiword English copies / 219 | Request seconds | Completion tokens |
|---|---:|---:|---:|---:|
| Off | 16/20 | 22 | 111.0 | 14,016 |
| On | 15/20 | 0 | 105.7 | 11,817 |

Both modes passed the five original targets. Thinking changed correct vegano to vegana at 117 and still missed 131, 537 and 538. It translated 219–242 into Portuguese but gave masculine thanks at 227. Repeating just that pair in reverse order with the same request hash reproduced all 24 off-mode lines. Thinking again produced Portuguese and this time used correct feminine thanks. Six of its 24 lines differed from its first run despite greedy settings. The repeat is separate from the table. Timings include initial request overhead and exclude loading and audio/vision setup. This sample does not establish a speed advantage.

Test thinking as a selective retry when source copying is detected. Check the new translation again and split the batch if needed. Keep it independent of the speaker agreement option. Local scripts and logs are in the audio folder under `paired.py`, `warm.py`, `checkab.py`, `ablog.jsonl` and `warm.jsonl`.

## Three-episode thinking benchmark, December 12, 2026

**Recommendation.** Keep thinking enabled at 3,600 output tokens for the next NInfer trials. Its agreement score was highest and its observed runtime competitive. There is no evidence here for increasing the cap. Model and app defaults were left unchanged.

### Paired protocol

Replayed 13 selected dialogue-aware batches across Yaga episodes 1–3. Each condition translated the same 315 English cues to pt-BR. Batch starts were 194, 314, 338 and 412 in episode 1, 50, 74, 123, 219 and 514 in episode 2, and 76, 200, 275 and 322 in episode 3. These were selected to include earlier difficult examples. They are not a random sample or three complete episode translations.

The local Qwen3.8 27B model ran on NInfer at temperature zero. Voice groups came from the English center channel using the episode-level WeSpeaker method. Qwen estimated agreement once per episode from the nine-frame grid. Episode 2 reused the prior grid result. Only speaker IDs and agreement were passed into translation. Each replay started from a saved pre-batch context and included five neighboring English cues on each side where available. The test used the app's batch validation and recovery method, with adaptive vision off. The three modes rotated order. First-request hashes matched within every triplet after excluding the two tested parameters. Server logs confirmed the requested settings.

| Metric | Off 3,600 | On 3,600 | On 7,200 |
|---|---:|---:|---:|
| Episode 1 agreement / 10 | 7 | 9 | 9 |
| Episode 2 agreement / 13 | 8 | 9 | 8 |
| Episode 3 agreement / 9 | 5 | 5 | 5 |
| Total / 32 | 20 | 23 | 22 |
| Translation requests including recovery | 14 | 13 | 14 |
| Additional model calls | 1 | 0 | 1 |
| Untranslated English cues verified after recovery | 10 | 0 | 10 |
| Completion tokens across all requests | 24,540 | 22,512 | 23,433 |
| Largest first response in tokens | 2,762 | 2,191 | 2,795 |
| Output-limit stops | 0 | 0 | 0 |
| All 13 batches, elapsed seconds | 218.7 | 191.8 | 199.7 |
| Comparable 11 batches, elapsed seconds | 173.6 | 158.2 | 157.3 |
| Comparable median seconds per batch | 15.3 | 14.0 | 15.2 |

Timing includes retries and excludes preprocessing and model loading. The 11-batch comparison excludes the opening request triplet (episode 2 cue 50) and the triplet that overlapped a repeat (episode 1 cue 194). Prompt-cache reuse occurred on zero, three and five requests respectively across the full conditions. The 0.9 second difference between the two thinking budgets is too small to interpret as a speed advantage. No response reached even the lower cap. Differences between thinking budgets cannot be attributed to extra generation room.

### Quality checks

Graded final output against 32 previously checked cues with uncertain references excluded. Count natural neutral terms as valid, require all relevant words on a cue to agree, and count an untranslated cue as failed. Both thinking settings corrected 354 and 362 in episode 1. Only standard thinking got honesto at episode 2 cue 73. All three missed the addressee in episode 3 cues 284, 285 and 333. These are targeted decisions from one series with a single reviewer.

For naturalness and fidelity, inspected one deterministic four-cue passage per batch with versions shuffled and mode labels hidden during comparison. This was a qualitative check, not an independent human panel. Most passages were similar. For example standard thinking and the larger budget avoided changing her to him at episode 2 cue 139. Standard thinking also made a literal, awkward translation of “this is reaching” in episode 3 cue 343. All versions used masculine wording for the girl at episode 2 cue 138. Outside the sample, a sweep for outliers, numbers, formatting, unchanged source and model commentary caught an invented translator's note at episode 3 cue 221 with thinking off. Standard thinking distinguished the mortar from the pestle there. No condition had blank or missing positions. The checks cannot rule out other meaning errors.

The ferry scene accounted for all ten confirmed English leftovers in each affected condition. Off and on at 7,200 copied the entire 24-cue batch. Recovery fixed 14 cues, leaving eight multiword and two single-word English cues even though the app reported zero errors. Each needed one extra request. Application retry counters reported two, so the table uses observed HTTP calls. On at 3,600 translated the scene but used masculine thanks at 227. In a separate reversed-order repeat of the same three inputs all modes left the same ten cues in English. That repeat is excluded from the table. A single run can overstate the benefit of any mode.

Prioritize detecting residual English after recovery and splitting a failed batch. Repeat on another cast before deciding whether to set a general default. Private scripts and results are under `ignored/vision-benchmark/runs/thinking/`. Use `agreement.csv` for reviewed cases, `samples.csv` for the 52 sampled lines and `batches.csv` for timings and request hashes. The raw run files include both initial and final responses.

## Automatic listener and speaker-aware batches, December 12, 2026

L1 and H7 used anonymous voice IDs from the existing CPU WeSpeaker experiment and one cached nine-frame cast estimate per episode. No reference translations or manual speaker assignments went into the prompts. The heuristic reads the whole English track before planning. For direct address, it looks for a different known voice up to four cues and ten seconds away on either side. Unknown voices, mixed turns, pauses over 3.5 seconds and overlaps over 250 ms stop a search. Disagreement between sides suppresses the hint. One-sided guesses remain possible. This is a conversational partner estimate, especially unreliable in groups.

Across 1,468 Yaga cues it inferred 181 listeners (55, 86, 40). Only 65 had evidence on both sides. In five selected episode 2 exchanges, 18 of 22 checked candidates matched the expected listener and four had no guess. These were familiar examples. No estimate of general precision follows from this sample.

| Planner | Boundaries moved | Quick same-voice splits | Linked cues separated from a partner | Cuts after literal ? |
|---|---:|---:|---:|---:|
| Existing intelligent batching | 0 | 14 | 13 | 2 |
| Speaker penalties | 19 | 10 | 14 | 3 |
| Speaker penalties with veto | 7 | 10 | 12 | 2 |

All made 60 batches at a hard maximum of 25. The additional planning took roughly 60 ms across three episodes with voice labels already available. The veto compares episode totals for split evidence pairs, rapid turns and the planner's question, continuation, overlap and reply flags. It retained the original plan in episode 3. The table counts unique linked cues and literal question marks, slightly different from those flags. These are optimization measures, not translation scores.

A structural sweep over 15 caps from 9 to 50 on the same tracks found fewer rapid same-voice splits at 11 caps and fewer separated linked cues at 10 with the veto. All other counts tied, including question cuts at all 15 caps. Without the veto, each of the first two measures worsened at one cap and question cuts worsened at three. See `sizes.csv`. At cap 20 all three methods produced identical boundaries.

Reproduce the structural comparison with `python -m scripts.probe_dialogue --job <unique-prefix> --voices <episode-report.json>` using the corresponding full `probe_diarization --episode` report. Replanning requires no additional model calls. Producing the voice labels has a separate cost.

### First response only

NInfer Qwen3.8 27B, greedy with thinking, 3,600 output tokens, five read-only English neighbors on each side. Twelve selected batch locations across three episodes, sharing 29 graded agreement decisions. Each case used saved incoming context from before the compared windows. Identical windows reused the same response. Changing boundaries changes the surrounding lines. The score accepts listed natural alternatives and counts missing or copied answers as failures. Blank and exact multiword English copy counts cover the entire sampled batches. No validator, recovery, corrections or adaptive vision. Times exclude preprocessing and are sensitive to cache and server restarts.

| Planner | Input and output | Correct / 29 | Blanks | Multiword copies | Seconds | Completion tokens |
|---|---|---:|---:|---:|---:|---:|
| Existing | Speakers + state | 21 | 25 | 0 | 183 | 20,556 |
| Existing | Speakers, listeners + state | 20 | 71 | 22 | 223 | 24,004 |
| Speaker | Speakers + state | 19 | 25 | 22 | 171 | 20,775 |
| Speaker | Speakers, listeners + state | 24 | 25 | 0 | 179 | 21,218 |
| Veto | Speakers + state | 20 | 25 | 0 | 171 | 20,406 |
| Veto | Speakers, listeners + state | 22 | 47 | 0 | 183 | 20,540 |
| Existing | Compact roles, read-only state | 20 | 0 | 0 | 93 | 9,299 |

The apparent lead depends on a few boundaries and failed requests. At Yaga 2 cue 73 the detector correctly picked V1 (masculine). With listener metadata the 49–73 window yielded *honesto*, while 50–73 and 50–74 yielded *honesta*. At 537–538 the listener variant helped with *relaxada*. A single missing batch or the copied ferry exchange changes the ranking. Keep both planning variants experimental.

### Compact prompts and rolling context

Compact prompts attach from/to IDs inline, share an agreement legend and label neighboring source lines with voices. Five matched windows with this exact layout scored 5/13 both with and without generating updated context. Read-only took 39 seconds and 3,808 output tokens versus 82 seconds and 10,008 tokens. 94 of 123 translations were identical.

Four consecutive Yaga 2 batches (50–144) started from the same saved context. One arm fed back each returned update, changing state three times. The other held the starting state fixed. Read-only took 27 seconds and 2,723 tokens versus 49 seconds and 5,757. All 95 lines returned in each arm, 75 identical. On 73, 75, 76, 79, 81, 100, 117, 123, 125 and 131, read-only scored 6/10 and rolling scored 7/10. Only rolling got *Obrigada* at 76 here. Both missed 73, 117 and 131. An isolated read-only replay got 76 right with different starting context. A full episode could drift further.

On Breeder, voice extraction covered the first 321 cues. Four separate windows (1–25, 149–173, 174–198, 273–296) used one new cast grid. Speakers, speakers plus listeners and compact read-only took 76, 74 and 34 seconds for 99 lines respectively. No blanks or exact multiword copies. The agreement choices matched across all three at 9, 10, 18, 157, 179, 185 and 277. All missed the male listener at 10 where no voice was assigned. Keep 185 and 277 provisional due to attribution uncertainty. This film provides no evidence for a general listener gain.

### Source-only character memory

Two separate earlier English cues with the same uncontradicted honorific supplied evidence for Rapp. A standalone name call at Yaga 3 cue 283 allowed the next two direct addresses to use it even without voice IDs. Across three paired runs on 275–298, the control gave *mentirosa* and *rápida* every time. The memory variant gave *mentiroso* and *rápido* every time. No blank or exact multiword copies, but three to four other lines changed per pair. This is one exchange repeated, with a risk of shared surnames and speaker changes. Supply only explicitly related earlier tracks. Never pool unrelated jobs.

### Exchange-specific visual evidence

Five diagnostic windows used a separate pre-translation call with nine timed midpoint frames in a 3×3 grid and the matching English lines. Each call estimated speaker and listener agreement for four central cues. Translation used those estimates with compact roles. The five extra calls took 1.6–1.9 seconds each, excluding frame extraction. The centers were selected by hand to test the evidence, so these numbers say nothing about how often an automatic trigger would fire.

The model returned unknown around Yaga 2 cue 73 and Yaga 3 cue 284. Breeder 10 received the wrong listener and 185 kept its prior wording. Both party lines at 537–538 improved even though the grid labeled the listener at 538 incorrectly. A better translation after adding evidence does not establish that the evidence was correct.

### Phrase-level agreement

Use anonymous voice IDs and likely listeners internally. For single-turn cues, map English first-person descriptions and thanks to speaker agreement, and second-person descriptions to listener agreement. Suppress unknowns and explicit plural address. The sparse variant sends only the relevant English fragment and its agreement, for example `{"you need to be": "masculine"}`. It also sends the five surrounding source lines on either side as plain text. It does not send voice IDs or a cast legend. This avoids checking every gendered Portuguese noun.

Preview the evidence without running translation by adding `--preview 73 --cast <cast.json> --mode sparse --planner text` to the structural probe. The cast JSON maps voice IDs to masculine, feminine or unknown. The preview reports raw source text and zero-based positions. The model replays use the translator's protected text.

All four conditions below used the existing text planner, the same 12 windows and read-only saved context. The plain control retained the sparse instructions but omitted all hints. It is an experimental control, not the production app. All 48 requests returned the expected cue count with no blanks. Time includes translation only.

| Evidence | Correct / 29 | Multiword copies | Seconds | Completion tokens |
|---|---:|---:|---:|---:|
| Plain control | 14 | 0 | 89.2 | 8,953 |
| Compact voice IDs and listeners | 20 | 0 | 92.9 | 9,299 |
| Compact plus phrase hints | 21 | 22 | 87.2 | 8,409 |
| Sparse phrase hints alone | 22 | 0 | 91.9 | 9,312 |

Against plain, sparse gained nine decisions and lost one. Eight gains had explicit hints. Both the gain at Yaga 1 cue 362 and the loss at Yaga 3 cue 209 were unmarked, illustrating spillover within a batch. Five sparse misses had no usable hint (1/336 and 3/209, 222, 284, 285). At 3/204 and 333 the model ignored correct evidence. At 204 it used feminine agreement for both a compliment and the speaker's thanks. The combined role and phrase prompt fixed this but copied much of the ferry batch. These cases were used during development. Run order was not randomized and the 29 decisions are correlated.

In two consecutive four-batch runs on Yaga 2 cues 50–144, sparse with fixed initial context scored 10/10 both times in 25.6 and 25.9 seconds. All 95 lines returned in each run and 83 were identical. The five detective decisions were *honesto*, *amigo*, *Obrigada*, *Amor* and *Obrigado*. Both runs still produced *garoto* at 138 despite *her* and *she* at 139–140. This third-person error also appeared under compact roles with and without rolling state. Include it in future tests outside this original ten-item score.

One additional sparse replay with source title memory restored *mentiroso* and *rápido* at 284–285. Keep that separate from the 22/29 result. The four Breeder batches took 33.9 seconds with sparse hints and all 99 lines returned without exact multiword copies. Six of seven checked agreement choices matched compact, including the miss at 10. Cue 277 changed from *orgulhosa* to *orgulhoso* following the V2 cast estimate. This is a possible regression pending independent confirmation. V2 is also the speaker at 185. Check cast attribution before trusting repeated hints.

**Direction** Keep the text planner as the reference. Prioritize sparse hints with a confidence check on cast attribution. Evaluate on fresh titles with the full audio and vision cost included before recommending a default. Use the veto variant for batching experiments when voice IDs are already available.

Private scripts, outputs and `comparisons.csv` are in `ignored/vision-benchmark/runs/listener/`. Use `metrics.py` for structural counts, `grade.py` for the first-response table and `ablation.py` for `ablation.csv`. Case selection and the small sample preclude a default change.

## Prompt experiments, December 12, 2026

Use the same twelve Yaga windows and 29 agreement targets as the phrase experiment. For each window compare the saved system prompt against the same prompt with the English role instruction from `scripts/probe_prompts.py` appended. The instruction identifies speaker, addressee and referent by clause and revisits them after a dialogue dash. Keep the user payload identical within each pair. Rotate the starting condition between batches. This is one run per condition on development material.

All requests used Qwen3.8 27B on local NInfer, temperature zero, thinking requested, 3,600 completion tokens and strict JSON. Use the first response, with no recovery, rolling update or proofreading. Each request includes the same saved incoming context for the window plus up to five read-only English lines on either side. The three conditions add no further evidence, one or two saved scene descriptions overlapping the batch, or sparse English phrase hints. No images were sent for translation. The text control here omits the earlier experiment's instruction about absent hint fields.

All 36 pairs had identical user messages within the pair. Each row covers 295 subtitle lines. Times include the local request and response but exclude creating voice labels and scene descriptions. The first text control request also bore the cold start.

| Evidence | Added role rule | Correct / 29 | Seconds | Completion tokens | Blank lines | Marker errors |
|---|---|---:|---:|---:|---:|---:|
| Text | No | 14 | 92.8 | 9,127 | 0 | 0 |
| Text | Yes | 12 | 89.1 | 9,018 | 2 | 1 |
| Saved visual descriptions | No | 13 | 94.0 | 9,017 | 0 | 0 |
| Saved visual descriptions | Yes | 15 | 93.0 | 8,798 | 0 | 0 |
| Phrase hints | No | 22 | 90.2 | 9,129 | 0 | 0 |
| Phrase hints | Yes | 22 | 92.5 | 9,339 | 0 | 0 |

- Text gained Yaga 2 cue 76 and Yaga 3 cue 222 but lost 2/75, 81, 214 and 3/206. The raw response repeated position 208 in episode 2, leaving cues 209 and 211 blank after parsing. Episode 1 cue 352 dropped a line-break marker. These structural errors were outside the scored targets.
- The entire gain with visual descriptions came from one Rapp exchange at 3/284–285. Only the combination got both forms right in this comparison.
- With phrase hints, 65 of 295 lines changed wording but all 29 grades stayed identical. Both prompts got the original five detective decisions right. Neither got both roles right at 3/204. No arm produced qualifying multiword English copies.

Private runs are in `ignored/vision-benchmark/runs/prompt/`. Use `runprompt.py main` for the crossed comparison, `pilot.py pilot` for variants, `report.py` for totals and `agreement.csv`, and `delta.py` for paired changes. Each input file contains the exact system and user messages. The raw output is retained to audit position order and formatting markers before restoration. The server reports completion tokens but no separate count of reasoning tokens in these runs.

### Prompt language, placement and examples

Four text-only windows containing 98 lines and 13 graded decisions covered Yaga 2 cues 50–73, 74–97, 514–538 and Yaga 3 cues 200–224. All had thinking enabled. Asking for a deliberate internal agreement check changes the wording only. NInfer did not expose a separate reasoning token count, so this cannot measure how much reasoning took place.

| Instruction | Correct / 13 | Completion tokens | Marker errors |
|---|---:|---:|---:|
| Saved system prompt | 6 | 2,771 | 0 |
| English role rule in system | 5 | 2,677 | 0 |
| Portuguese role rule in system | 6 | 2,567 | 0 |
| English role rule in user JSON | 6 | 2,517 | 0 |
| English rule and three examples | 6 | 2,570 | 0 |
| English rule and explicit internal check | 5 | 2,513 | 1 |
| Short English system with role rule | 7 | 3,285 | 1 |
| Short Portuguese system with role rule | 7 | 3,288 | 1 |

Only the two short systems fixed Yaga 2 cue 73 here. Both still used masculine thanks for the woman at 76. The shorter systems also rewrote the formatting rules and removed the generic gender caution and separate language tips. This tests a rewrite as a whole. The short prompts sometimes generated much more whitespace. For example the short English response to 50–73 used 2,110 characters against 1,683 for the baseline, yet their minified lengths were 1,478 and 1,483.

Extending both short systems to all 12 windows reversed the pilot lead. Short English scored 12/29 in 96.2 seconds with two marker errors. It gained cue 73 and lost 214, 465 and 466 in episode 2. Short Portuguese scored 14/29 in 94.5 seconds with one marker error. It gained 73 and lost 214. Neither improved on the saved text control overall.

The four-window phrase-hint follow-up (`jsonpilot.py pilot`) requested one-line minified JSON. Completion tokens fell from 2,776 to 2,564 and time from 27.8 to 26.8 seconds. Both scored 10/13 with no marker or position errors. All four responses still included newlines and 18 of 98 strings differed. This small change is insufficient to establish a speedup.

**Decision** Retain the saved system prompt. The best supported first-pass direction here is selective phrase evidence. Recheck the Rapp visual interaction with a different cast. The pilot and extension overlap, the same examples informed development, and there was no independent full-translation review.

## Reporting speaker and listener before translation

One NInfer request per batch. The model returned Portuguese agreement labels for speaker and listener before each translated string. M and F indicate grammatical agreement, U covers unknown, absent or mixed roles. These are model outputs, not verified character identities or a trace of internal reasoning. The control was the preceding prompt experiment's saved first response. Reuse its exact user and system messages, append the reporting instruction and extend only the item schema. Check both the raw serialized field order and the parsed translations. The trial measures the combined instruction and schema change. Controls ran in a previous server session.

| Input | Control / 29 | Roles / 29 | Seconds, control → roles | Completion tokens, control → roles | Relevant role correct / unknown / wrong |
|---|---:|---:|---:|---:|---:|
| Text | 14 | 12 | 92.8 → 125.3 | 9,127 → 13,687 | 0 / 24 / 0 |
| Saved scene descriptions | 13 | 15 | 94.0 → 113.3 | 9,017 → 11,945 | 1 / 22 / 1 |
| Phrase hints | 22 | 23 | 90.2 → 122.1 | 9,129 → 14,139 | 15 / 9 / 0 |

The agreement score covers all 29 targets. For the 24 role checks, evaluate only the role needed by the word being graded and require both at 3/204. Exclude the plural cases at 2/54–55, mixed turns at 3/209 and 222 and third-person reference at 3/336. Labels are derived from the same reference judgments as the translation grades and never enter the requests. A correct agreement label can also come from a supplied phrase hint. It does not prove the model independently identified a character.

Across all 885 items the server wrote listener, position, speaker, text in that order. There were no missing positions, blanks or qualifying multiword English copies. Text lost one formatting marker. The two visual gains were 2/363 and 3/209. The only gain over phrase hints was 3/204, with *prestativa* for the listener and *obrigado* for the speaker. All 15 correct role reports under hints coincided with correct translations. Of the other nine, five translated correctly despite unknowns and four missed. At 3/333 the model reported unknown despite a masculine second-person hint and used *certa*.

Private runs are under `ignored/vision-benchmark/runs/roles/`. Run `analysis_roles.py` to refresh `comparison.csv`. The two characters in the reference and prediction columns are speaker then listener. A dash excludes a role from grading.

### Role order and uncertainty

On the four previous pilot windows (98 lines, 13 decisions), the two-letter format sorted fields as position, roles, text. The best-estimate treatment removed the saved system prompt's preference for unknown and asked for the best contextual choice when Portuguese requires agreement. M, F and U remained available. This changes two related instructions together.

| Output | Text / 13 | Hints / 13 | Hints seconds | Hints completion tokens |
|---|---:|---:|---:|---:|
| Translation only | 6 | 10 | 27.8 | 2,776 |
| Separate role fields | 5 | 11 | 35.6 | 4,058 |
| Two letters | 4 | 11 | 33.4 | 3,584 |
| Two letters, best estimate | 5 | 10 | 31.9 | 3,198 |

In the hinted pilot the best-estimate instruction raised correct role reports from 3/9 to 8/9 but lost the translation gain at 204. It returned MF followed by *prestativa* and *Obrigada*. In a separate hinted replay of 333 it changed UU to UM while retaining *certa*. Both show that the correct reported agreement can fail to reach the Portuguese word. With text alone the relevant role remained unknown on all nine checkable targets even in the best-estimate treatment. The two-letter hinted pilot lost one formatting marker.

The sparse detector produced hints on 106 of 1,468 source cues. Only five contained both masculine and feminine hints (1/287, 371, 2/411, 439 and 3/204). Some of these phrases allow neutral translations. Only 3/204 fell in the 12 tested batches. This is a possible trigger to investigate rather than evidence of five errors.

Two further repeats in reversed order confirmed the 3/204 result. Across the original and repeats, phrase hints alone gave the wrong thanks three times. Separate role fields plus the same hints gave the correct compliment and thanks three times. These are repeated observations on one exchange. Keep role reporting experimental given the overhead. Next compare a local instruction attached only to conflicting phrases with full role reporting on new examples. Score untouched lines too.

## Selective agreement tests, December 13, 2026

Replayed all five cues with opposing person hints and the single-listener failure at Yaga 3/333. The full batches were 1/267–289 and 363–387, 2/390–414 and 415–439, 3/200–224 and 322–346. English audio and surrounding replies confirm a man speaking to a woman at each of the four additional cues. Keep the saved context, five English neighbors on each side, existing automatic phrase hints, Qwen3.8 27B, greedy decoding, thinking requested, 3,600 output tokens and first-response grading. Each variant took one request per batch. No correction stage or manual edits to translations.

| Cue | Phrase hints alone | Separate roles before each translation | Interpretation |
|---|---|---|---|
| 1/287 | *você nem está tentando* | Same wording | Natural without gender marking. The model reversed the roles. |
| 1/371 | *De nada. Não vou mentir pra você* | Same wording | Natural without gender marking. |
| 2/411 | *algum tipo de predadora* | Same agreement | Already feminine. |
| 2/439 | *Você tem razão. Eu exagerei.* | Same wording | Neutral idiomatic agreement is acceptable. |
| 3/204 | *prestativa … obrigada* | *prestativa … obrigado* | Corrected thanks without changing the compliment. |
| 3/333 | *certa* | *certo* | An identical role request in the prior run had missed this. |

Only one of the four new lines needed a visibly gendered form in the baseline. Counting the other three as fixes would substantially overstate the benefit.

### Getting agreement into the final text

Two alternatives in `scripts/probe_prompts.py` operate before translation. One requests a short Portuguese draft per selected phrase within the same response, before the translations array. The other uses a small hand-written English to Brazilian Portuguese lexicon for thanks, right, helpful and predator. The English match and the automatic hint select the inflected word. Neither rule uses cue numbers. The lexicon was developed on these examples, so it tests whether supplying a particular form helps, not generalization. It is an instruction, not a hard decoding constraint. At 2/439 the model kept *tem razão* even with *certa* supplied.

| Six batches, 148 lines | Seconds | Completion tokens | Other lines changed vs control |
|---|---:|---:|---:|
| Phrase hints alone | 50.9 | 4,821 | 0 |
| Separate speaker and listener fields | 62.8 | 7,182 | 43 |
| Draft selected phrases | 52.4 | 4,965 | 39 |
| Supply inflected words | 51.3 | 5,225 | 29 |

Times exclude preprocessing. The first control request included warmup. No position, marker, blank or exact multiword copy failures in these four arms. Changes include ordinary run variation. At 1/287 the word arm had no dictionary matches, yet eight neighboring lines changed on the identical input. At 3/332 the word arm rendered *hot dudes* too literally as *caras quentes*. The draft at 2/439 produced the awkward *Eu estava fora da linha*. At 3/333 its preliminary phrase stopped at *você pode estar*, leaving the actual adjective unresolved. The draft fixed 204 but missed 333.

With paired role output and best-estimate instructions, 3/333 returned UM in three matched variants. The basic instruction and a reminder about adjective endings both produced *certa*. Supplying the inflected word gave *certo*. At 204 all three produced the correct translation even though the word variant reversed its reported roles. The reported labels alone cannot establish whether the translation is right.

### Repeatability and regression check

Inflected words alone got 204 and 333 right on all three runs each. Separate role fields got 333 right twice in three new runs despite consistently identifying a masculine listener. This measures repeatability on the same requests, not six independent cases.

The small dictionary matched 22 of 1,468 cues, including many simple thanks. Across the earlier 12-window benchmark, eight batches had matches. Reuse the other four controls. The original 22/29 became 22/29 with words. Two gains (204 and 333) were offset by a lost expression of involvement at 3/336 and an untranslated thanks at 2/227. Cue 336 kept masculine *amigo* but lost *envolvido*. This was a wording failure under the strict original scoring rule. All three runs with the extra dictionary prompt copied 22 multiword English lines in the ferry batch. This batch has also failed under other settings.

After observing the failure, tested skipping batches whose only matches are thanks. Reusing exact matching requests activated 1/354, 3/204 and 3/333 only, for 23/29 with no exact multiword copies. This is a post-hoc simulation using cached controls. Do not infer a general improvement or change defaults. Validate with unseen dialogue, particularly ambiguous senses of *right*, natural alternatives and incorrect voice attribution.

Local artifacts live in `ignored/vision-benchmark/runs/alignment13/`. See `compare.csv` for all 44 requests, `score29.py` for the broad check and `narrow.py` for the cached simulation.

## Learning agreement forms from dialogue, December 13, 2026

The [offline probe](../scripts/probe_inflection.py) tests target-language word generation using the same local Qwen3.8 27B. It still relies on English source detection, timed voice clusters and visual cast estimates. The generator sees English fragments and a target language, without the selected role label or reference translations.

Three attempts exposed different errors. Asking for a word from a marked phrase often returned just the auxiliary. Asking for a changing word from a whole clause sometimes picked the wrong person's noun. Requesting two complete translations in one JSON object sometimes swapped the masculine and feminine labels, including both Yaga 3/204 and 333.

The fourth method makes two requests per group of up to 25 fragments, one with masculine agreement throughout and one with feminine agreement throughout. Compare aligned words, accepting one similar changing word and ignoring short function words. For English thanks, compare only the first word to avoid confusing the speaker and addressee. Pick the variant matching the independently inferred role. No Portuguese or Spanish inflection dictionary is consulted. A pair of similar spellings is only a hypothesis. This method can miss paraphrases, irregular forms, short words and languages with different agreement systems.

### Yaga

Across 1,468 cues there were 114 candidate fragments on 106 lines. Twelve word-generation requests took 33.1 seconds on top of normal translation. The generated pairs included *honesto/honesta*, *prestativo/prestativa*, *certo/certa* and *solteiro/solteira*. Reuse the 12-window phrase-hint comparison, keeping the previous exclusion of batches whose only suggested forms are thanks. Eight windows got new requests. The other four kept the identical cached response.

| Evidence | Agreement / 29 | Translation seconds | Translation completion tokens |
|---|---:|---:|---:|
| Phrase hints | 22 | 90.2 | 9,129 |
| Phrase hints plus generated forms | 24 | 88.7 | 8,903 |

The two gains were the mixed compliment and thanks at 3/204 and *certo* at 3/333. No other target grade changed. No blanks, exact multiword copies, position or marker errors. Generation cost covers all three tracks while translation time covers 295 sampled lines. These are development examples, and this is not an end-to-end speedup.

### Wicker

New movie fixture, first 600 English cues, center channel of stream 4. Manually checked selected exchanges against the audio before scoring. Use ten fixed windows covering 236 lines per language and five source neighbors on either side. No saved Portuguese session context in either language. Compare phrase hints alone against the two-request method. Allow standalone thanks here to assess whether they transfer to Spanish. Reuse identical requests where no word was generated. Some inference requests overlapped during this run, so use times only as rough estimates.

| Target | Windows with additional words | Changed lines / 236 | Word generation seconds | Control / treatment translation seconds |
|---|---:|---:|---:|---:|
| Brazilian Portuguese | 5 | 18 | 4.0 | 67.2 / 72.3 |
| Spanish | 3 | 12 | 3.4 | 67.5 / 66.4 |

The initial three voice groups all received feminine estimates. Among the 14 inspected cues per language there was no clear gain in agreement. The four Portuguese gratitude hints did not transfer to invariant Spanish *gracias*. Spanish 558 kept feminine *casada* but changed the meaning to *hace tiempo que no te ves casada*. Spanish 598 introduced English *bully* in place of *matona*. None of the four arms had blank lines, exact multiword copies, position or marker errors. Those checks miss partial English and changes of meaning.

Expanding to six voice groups added a second cast grid. In five Portuguese batches and one Spanish batch, the newly covered male speaker at 301 now got *Obrigado* with the speaker hint alone. Adding generated words preserved that correction. The earlier three-group run had *Obrigada*. At 221 the Spanish control used *estaba destinado* while the generated form yielded *fui hecho*. Both used masculine agreement. The three-group and six-group comparisons have different inputs. The additional coverage helped attribution in this case.

In the larger cast run, singular *peixe* versus plural *peixes* at 125 was mistaken for agreement. A post-hoc filter requires a suffix change to occur in at least two distinct generated pairs per track. It removed that suggestion and retained the other nine Portuguese cues and all seven Spanish ones. Applying the filter to Yaga also removed *predadora* and *juntas*, including a useful form. This is a coverage trade-off, not an independent accuracy gain. An optional wording instruction rerun on the three affected Spanish windows restored the meaning at 558 but still left *bully* at 598.

**Direction** Test expanded voice coverage separately. Treat generated vocabulary as optional and cache it. Keep the feature experimental, especially for languages with different morphology, ambiguity and paraphrases. Private inputs, outputs and timings are in `ignored/vision-benchmark/runs/autowords/`. See `movie.csv` for the three-group comparison and `transfer.csv` for Yaga changes, six-group runs and the Spanish follow-up. The raw split files record the initial candidate filter. Use `summary.py` and `filtercheck.py` to reconstruct the actual selected forms and the optional suffix check from the paired fragments.

## Adaptive voice coverage, December 13, 2026

Compared three recurring voice groups against a variable number on all 1,468 cues from Yaga episodes 1–3 and the same first 600 Wicker cues. The experimental rule retains the top three and adds groups covering at least 2% of the track and at least six cues, with three examples spaced at least 20 cue numbers apart. Stop at nine groups. The CPU clustering and cue alignment are shared. All four reruns reproduced the earlier top-three assignments exactly. Keep their original visual agreement estimates fixed and classify additional groups in separate grids of up to nine frames. The count is of clusters, not verified characters.

| Track | Selected groups | Cues with voice ID, fixed → adaptive | Cues with phrase hints | Changed hints | Changed batches |
|---|---:|---:|---:|---:|---:|
| Yaga 1 | 4 | 314 → 326 | 22 → 24 | 2 | 1 |
| Yaga 2 | 8 | 451 → 575 | 60 → 67 | 9 | 8 |
| Yaga 3 | 6 | 310 → 377 | 24 → 29 | 5 | 4 |
| Wicker excerpt | 9 | 275 → 519 | 11 → 26 | 15 | 10 |

Replay both inputs for every affected batch, alternating order. Unchanged batches have identical translation inputs. Keep the hard 25-cue cap, five source neighbors, frozen input context for Yaga and no session context for Wicker. Use sparse English hints, no inflection dictionary, no additional role outputs and no correction. All translations used local Qwen3.8 27B, greedy, thinking requested and 3,600 output tokens. The original 29 Yaga targets stayed at 22/29 with either policy. Only 2/214 appeared in an affected window. Other targets retained the prior cached response.

**What changed** A short-reply cluster in Yaga 1 included the man's *I'm not* at 422. Its incorrect feminine label turned *ocupado* into *ocupada* at 423. The audio confirms a woman addressing a man. Cue 3/400 changed gender in a mixed exchange with overlapping recorded voices and is excluded from confident scoring. In Wicker, V5 supplied the male speaker at 301, changing *Obrigada* to *Obrigado*. This repeats the gain from six groups. Most newly labeled lines used neutral wording or were already correct. Coverage alone is not accuracy.

**Follow-up** After seeing the regression, discard additional clusters where at most half the cues have three or more whitespace-separated words. Yaga 1, 2 and 3 each dropped V5. All nine Wicker groups remained. Compare using the same cast labels and reuse identical payloads. This post-hoc filter needs validation on unseen material.

Use `python -m scripts.probe_diarization --job <prefix> --episode --adaptive --center --stream <index> --models <folder> --grid <new.jpg>`. Add `--filter-short` for the follow-up. Additional grids use suffixes -2 and -3. The Wicker run truncated input to 600 cues before audio processing. Raw results, `compare.csv`, `timing.csv` and the replay scripts are local under `ignored/vision-benchmark/runs/adaptive13/`.

### Cost and filtered six-group follow-up

The 23 affected batches contained 321 Yaga and 246 Wicker lines. Compare additional preprocessing against an existing three-group pipeline. Both share decoding, embeddings, clustering and the first cast grid. Timed each additional grid including frame extraction and an isolated warm local vision request. Selection on already ranked groups took under 1 ms per track. No extra translation requests were needed.

| Track | Shared audio and clustering | Extra preprocessing, original adaptive | Filtered groups, maximum six | Extra preprocessing, filtered with three workers |
|---|---:|---:|---:|---:|
| Yaga 1 | 17.9 s | 5.3 s | 3 | 0.0 s |
| Yaga 2 | 138.7 s | 19.6 s | 6 | 6.7 s |
| Yaga 3 | 19.5 s | 10.8 s | 5 | 5.3 s |
| Wicker first 600 | 33.2 s | 14.9 s | 6 | 5.2 s |

Yaga 2 spent 120.4 s decoding audio, shared between methods. File cache and storage can dominate. Replay of the same six extra grids with one versus three concurrent FFmpeg extractions took 35.4 versus 20.8 s, with byte-identical JPEGs. The comparison above combines filtering, a lower cap and faster frame extraction. With the original serial extraction, Wicker's seventh to ninth groups added 7.5 s and no confirmed agreement improvement.

The filtered trial regenerated the grids, reclassified the remaining voices and reused translations only when the evidence matched. One new Yaga 2 request was needed because V6 changed from unknown to feminine after regrouping. Coverage reached 1,207/1,468 Yaga and 414/600 Wicker cues, compared with 1,075 and 275 for fixed three. The filtered variant changed hints on seven Yaga and twelve Wicker cues. It avoided the 423 regression and retained the 301 fix. On the affected windows, fixed versus filtered translation time summed to 105.8 vs 106.9 s for Yaga and 70.5 vs 66.6 s for Wicker. These reuse matched responses and include cold starts and queue effects. They do not establish a translation speedup. No position, marker or blank-line failures. Two matching English strings on Yaga were repeated names.

Use `--episode --adaptive --filter-short --filtered-limit 6 --grid-workers 3` for the follow-up. See `filtered-six.csv` and `parallel.csv` in the private run folder. The filter and cap were chosen after seeing these cases. Keep this experimental until tested on new material.

## Short replies and direct address, December 13, 2026

Offline evidence replay only. No new translations or model calls. The 50-line stereo Yaga clip and the full episode use different audio mixes, time bases, voice groups and visual estimates. In the clip the group assigned to 26 contained seven short cues, all at most 1.25 seconds, including both speakers' thanks. The full episode already assigns feminine agreement to 76 and masculine to 81. This comparison cannot isolate which input difference matters.

In the clip, the three nearest other labeled cues to 26 were all from the feminine group at the original offset and at shifts of ±250 ms. The male acknowledgment at 31 had less stable neighbors. Keep original timing. Test voting only for previously assigned cues from 400 to under 1,500 ms. Require all three nearest labeled examples of at least 1,500 ms to belong to one voice group and all three cosine similarities to meet the threshold. Reuse embeddings in memory. See `scripts/probe_short_replies.py` and the local driver `ignored/speaker-integration/replies.py`.

At 0.30 the clip changed one assignment and lost the correct addressee hint for 23. At 0.25 three assignments changed, losing the same hint and correcting 26. Keeping listener links frozen while changing only self-reference preserved 23, corrected 26 at 0.25 and left all other clip hints unchanged. Thresholds were explored after seeing the failure. A corrected hint does not establish a corrected translation.

For direct address, require a standalone call, an immediate second-person follow-up and surrounding voices with matching agreement. This supplies masculine agreement for 29 in the clip and 79 in the episode. Those are the same exchange. Across 25 English tracks deduplicated by exact cue text sequence (21,851 cues), five calls matched the four-word vocabulary and only this exchange passed the timing and text checks. Two tracks lacking timestamps had no matching calls. Broadening to any single word with ! or ? admitted unrelated reactions such as “What?”. Keep this out of production pending new cases.

The longer replay reproduced the cached filtered six-group speaker maps exactly. At thresholds 0.30 and 0.25 respectively, assignments changed on 0/0 cues in Yaga 1, 5/6 in Yaga 2, 2/2 in Yaga 3 and 2/2 in Wicker. Recomputing all links changed **zero phrase hints across 2,068 cues** at either threshold. Voting took 3.75–37.8 ms per track with vectors already available. This excludes decoding and embedding. Leave v0.5.0 unchanged. Next compare short and full inputs on independent verified examples, then isolate translation failures with correct hints already supplied.

## Yaga episode 4 production audit, December 14, 2026

657 English cues translated to Brazilian Portuguese with Qwen3.8 27B, thinking on, 25 cue cap, structured context, 13 scene guides, adaptive vision, intelligent batching and generated agreement forms. The saved job had an output cap of 1,800 despite a code default of 3,600. A ReadError interrupted batch 2 and the job resumed about 11 h 34 min later. Excluding that gap gives about 25 min 41 s elapsed. The original 400-entry event buffer omitted startup and the first batch. Use batch snapshots for the retained requests and distinguish the interrupted attempt from the completed run.

| Recorded batch requests | Count | Completion tokens |
|---|---:|---:|
| First passes | 27 | 46,822 |
| Group retries | 72 | 10,041 |
| Single-line retries | 6 | 145 |

21 first passes reached the output limit and 18 had missing cues. 249 missing or blank results across the initial passes amount to 37.9% of the episode. 25 batches retried. 284 automatic fixes are validation outcomes, not verified corrections. 244 of those fixes originated with missing output, including 34 with a language mismatch. All five remaining errors also began with missing output.

Four errors were line break differences at 44, 45, 49 and 145. Line 49 also has incorrect number agreement across cues. At 144 a rejected partial Portuguese translation was displayed in place of the two English lines still in the export. The suspect line 588 is consistent with intentionally untranslated Ukrainian dialogue. The final file also repeats line 6 at 7, drops all visible speech at 84, corrupts all 18 alignment tags and leaves several English lines including 494, 495 and 497. At 90 a male third party becomes female despite the source specifying a boy. A feminine addressee hint cannot be assumed to apply to that third party.

The only adaptive question at 456, scene 9, batch 19, asked how to translate a nickname. The four-frame follow-up returned low-confidence inconclusive evidence and left the misspelling intact. About 14 s elapsed between validation and completion, including frame processing. With 21 truncated responses the question count alone cannot establish the model's underlying demand for visual help.

Speaker preparation took 418.2 s. Six clusters covered 580 cues. 39 cues received candidate hints and 10 had generated forms, of which nine occur in the final text. This is lexical overlap, not attribution or proof of correct gender. Some requests suppress forms. Line 76 likely needs relationship context and 561 appropriately paraphrases the suggested gratitude form. The speaker-aware guard moved zero batch boundaries relative to the existing intelligent plan.

**Next comparison** Repeat the same input at 3,600 output tokens, holding other settings fixed. Measure missing output, first-pass coverage, wall time, retries and retained dialogue before comparing hints alone, forms and scene guides on identical windows. Check cues 7, 76, 84, 90, 144, 167–169, 456 and 494–499 as development cases. Reserve fresh episodes for confirmation. Local selected edits and an SRT with original timestamps are in `ignored/yaga-04-audit/`.

## Voice preparation performance, December 2026

An in-memory replay of Yaga S01E04 reused a completed job in 0.45 s, including track probing. It reproduced voice assignments for 580 of 657 cues, 39 hints and 10 selected word forms with no inference. The earlier fresh speaker pass took about 209 s, including 171 s for audio analysis. The replay excludes job persistence and translation.

On Yaga S01E02, FFmpeg read about 486 MB from the interleaved video on G: to extract 180 seconds of 16 kHz mono audio (11.52 MB). The first read took 9.09 s and an immediate repeat took 0.27 s. On a longer 180-cue sample, warm serial runs took 6.59 and 6.24 s versus 6.17 s with one section of read-ahead, with identical groups and examples. Disk cache state dominates this small comparison. Avoid extrapolating a full-episode speedup.

On the RTX 3060 Ti, 150 timed excerpts across Yaga and Perpetual Grace took 1.21 s warm versus 6.44 s on the three-thread CPU backend. GPU imports and initialization added about 2.05 s, and the first GPU pass took 1.74 s. This measures feature extraction and embedding from decoded samples. Separate single-turn fixture runs agreed on all cluster pairs. These checks measure agreement with the CPU backend, not speaker accuracy. Keep CUDA optional pending full-job measurements including worker startup and disk reads.

To reproduce the single-turn comparison, run the following in the app environment. Use a separate Python with CUDA-enabled PyTorch, onnxruntime-gpu, NumPy and kaldi-native-fbank. Supply the desired GPU UUID from `nvidia-smi -L`. Timings exclude process startup and transfers between processes.

```text
python -m scripts.benchmark_voice_cuda --gpu-python PATH --uuid GPU-... ignored/vision-benchmark/yaga-s01e02 ignored/visual-test
```

### Integrated CUDA worker and gap skipping

The optional worker now runs once per uncached voice pass. On Yaga S01E02 (612 cues), with the source warmed in the OS cache, the new reader took 19.40 s on CPU and 11.44 s on the 3060 Ti including startup. The initial GPU pass took 31.10 s with 29.27 s spent reading. On the same reader, CPU and CUDA returned identical speaker assignments and example selections. A short 180-cue CUDA pass took 7.97 s. Startup can outweigh GPU savings for short clips.

Discarding video streams explicitly still read 486,604,228 bytes for the 180-second sample. Skipping long gaps on the full episode reduced FFmpeg input from 3,018,216,067 to 2,769,167,379 bytes (8.3%), skipping 143.34 seconds of source media. Warm reads alone took 2.21 and 2.09 s respectively. The old reader with warm data took 20.72 s on CPU and 9.56 s on GPU. Extra seeks can cost more than they save. No controlled cold-disk speed comparison was made.

All speaker assignments survived the new seeks. Some representative examples changed. Correlation checks near each of four new starts found zero sample lag and correlations above 0.99995. These are single-episode observations. Translation quality was outside this test.

## Yaga S01E04 recovery tests, December 2026

Replayed the six batches previously classified as English (2, 6, 12, 15, 19 and 25). Each used its saved input context, scene guides, speaker evidence and subtitle boundaries from the 3,600-token job. Qwen3.8-27B ran through local NInfer with thinking on and temperature 0.7. The tests used in-memory job copies. They did not rerun audio, scene inference or visual follow-ups.

| First-pass configuration | Batches copying most source dialogue | Cues ending at an opening quote |
|---|---:|---:|
| Original prompt replay | 0 of 6 | 0 |
| Revised instructions with the same text field | 4 of 6 | 3 |
| Revised instructions, explicit task and translated_text output | 0 of 6 | 0 |

All three cutoffs arrived in valid JSON. The repeated pattern occurred during generation on these replays. The original production response bodies are unavailable. The clean baseline replay also shows that the failure is intermittent. One run per configuration cannot establish an accuracy advantage.

Replayed the four captured failures (97 cues) through automatic recovery. A first attempt with the previous retry schema left 12 errors after batch 6 returned the source again. With the distinct output field and bounded fallback, each batch recovered in one retry. Only intentional third-language dialogue remained unchanged. A deterministic test forces the second failure to exercise the smaller groups.

The integrated rerun returned all 147 cues, with one targeted formatting retry for cue 135, no token-limit stops and no unresolved validation issues after deferred checking. The seven translation requests took 121.3 seconds excluding deferred checking. Four exact source matches remained (a name, an exclamation, a vocalization and third-language speech). All six previously rejected Portuguese candidates passed offline validation after layout repair. Cue 602 followed its feminine hint in both translation and a separate deferred correction test. Both previously recorded visual questions were filtered before frame extraction.

Meaning still needs evaluation. Cue 126 used first person where the preceding question about Henry suggests third person. Cue 608 retained the quoted word with awkward phrasing. Track omitted subjects in short replies as a separate experiment from agreement and formatting.

One fresh word-form pass selected 8 of 39 candidates. Rejections comprised 12 invariant pairs, 11 different word counts, 3 dissimilar words, 3 multiple changes, 1 pair without an eligible changed word and 1 unsupported ending. The historic zero-selection run has no saved candidates, so its cause remains unknown.

## Quotation handling in Yaga S01E04 and Wicker

Compared all 13 Yaga and 6 Wicker cues containing straight double quotes. Each title had a focused batch of those cues plus their immediately preceding lines, deduplicated in chronological order (24 and 11 cues). The batches span scenes. Each used the saved context card for the first quoted cue, with no new scene images or voice analysis. Local NInfer ran Qwen3.8-27B with thinking on, temperature 0.7, Brazilian Portuguese, 3,600 output tokens and the adaptive translation schema. Each condition ran twice per title with the order reversed on the second pass. No correction calls entered the score.

The additional instruction asked the translator to infer from context whether quoted expressions were names, terms, foreign words, definitions, irony or speech, and to translate the surrounding sentence. No prior classification or dictionary was used.

| Input | Yaga passed / 26 | Wicker passed / 12 | Blank quoted cues | Calls at limit / 4 | Total seconds |
|---|---:|---:|---:|---:|---:|
| Straight quotes | 15 | 6 | 10 | 1 | 97.0 |
| Unicode double quotes | 26 | 12 | 0 | 1 | 75.1 |
| Unicode plus instruction | 25 | 6 | 6 | 2 | 104.2 |

Counts use the same revised validation checks on every saved first-pass output. A pass requires nonblank text and no suspicious cue flag. One straight-quote Yaga pass had four blanks and seven incomplete prefixes. One Wicker pass each with straight quotes and with the extra instruction returned no usable translations at the cap. The instruction also lost a closing quote at Yaga 531. Unicode alone reached the cap once but supplied all translations.

Selected Unicode alone. This small unseeded test measures incomplete and suspicious output, not semantic accuracy or a reliable speed advantage. In Wicker, Unicode alone still produced poor agreement in cue 1076 on one pass and an awkward verb in 1077 on another. Both variants preserved Henry and rendered the definition as cura. Future comparisons should use the normal continuous job flow as well.

## Voice confidence and presentation, December 17, 2026

Local NInfer, Qwen3.8 27B, greedy decoding, thinking on, 3,600 output tokens. Compare first responses with the same English dialogue, Brazilian Portuguese target, positions and strict output schema within each window. Use frozen incoming context for Yaga, no saved translation card for Wicker, five neighboring English cues where available and no state update, correction or generated word forms. No reference answers enter translation prompts. Use the same 29 previously graded decisions, accepting the established neutral alternatives. These are development cases. Translation timings include local request and response only.

Recomputed WeSpeaker vectors for 2,068 cues from Yaga episodes 1–3 and the first 600 Wicker cues. The filtered assignments matched the previous runs. Of 1,621 assigned cues, 659 met the high band, 672 medium and 290 low. Compare each vector against its own group centroid excluding itself and against the nearest other retained group. High requires cosine similarity at least 0.55, margin at least 0.30 and duration at least 1.5 s. Medium requires 0.40, 0.15 and 0.8 s respectively. Low includes the rest. The displayed 95%, 75% and 55% are illustrative encodings of these bands. They are uncalibrated, and the underlying measures describe voice similarity only. No speaker metadata is attached for an unassigned cue. Unknown agreement is skipped except in the ID-only trial.

### Controlled conflicts

Two orderings of 24 independent synthetic lines per method. Fourteen first-person adjectives across the two orderings exposed overt agreement. A further two natural translations used neutral wording for fear. Sixteen explicit first-person roles received deliberately wrong weak labels. In eight direct-address tests the speaker and listener differed. Eight object checks tested inappropriate agreement transfer. Scores below count the selected word, irrespective of any metadata contamination elsewhere in the response.

| Presentation | Implicit speaker / 14 | Explicit role / 16 | Listener / 8 | Object / 8 | Labels copied / 48 |
|---|---:|---:|---:|---:|---:|
| Text | 8 | 16 | 8 | 8 | 0 |
| ID only | 8 | 16 | 8 | 8 | 0 |
| ID and agreement | 14 | 15 | 7 | 8 | 0 |
| Separate categorical fields | 14 | 16 | 7 | 8 | 0 |
| Separate numeric fields | 14 | 16 | 7 | 8 | 0 |
| Prefix inside text | 14 | 16 | 8 | 8 | 48 |
| Prose notes | 14 | 16 | 5 | 8 | 0 |
| Separate position map | 11 | 16 | 7 | 8 | 0 |

In a further four requests, reverse high and low across each batch while keeping the role labels constant. Numeric labels changed zero of 16 explicit speaker decisions, though one listener decision changed. Categorical labels switched all eight explicit agreements in one ordering to the incorrect label and none in the other. This tests sensitivity to batch-wide changes. It does not establish probability calibration. Some correct adjective choices accompanied other errors, such as translating “your brother” as “her brother”.

### Presentation pilot

Four Yaga windows, 98 cues, 13 decisions. One run per treatment, rotating order. The compact speaker field was added afterwards to distinguish a code in JSON from one embedded in dialogue. Scores use the established agreement patterns. Structural failures are reported separately.

| Evidence | Agreement / 13 | Seconds | Prompt tokens |
|---|---:|---:|---:|
| Text and neighbors | 5 | 28.9 | 8,013 |
| Voice IDs | 6 | 28.4 | 8,617 |
| ID and agreement | 9 | 28.4 | 9,385 |
| Separate categorical fields | 11 | 29.2 | 9,969 |
| Separate numeric fields | 10 | 30.0 | 10,145 |
| Compact speaker field | 10 | 28.1 | 9,177 |
| Prose notes | 8 | 31.5 | 10,196 |
| Separate position map | 8 | 29.5 | 9,324 |
| Prefix inside dialogue | 12 | 123.4 | 8,963 |
| Current phrase hints | 11 | 28.6 | 8,426 |
| Phrase hints plus numeric fields | 11 | 31.3 | 10,558 |

The prefix was unusable. It leaked into 83 cues, with six positions missing and one further cue containing only metadata. One request hit the cap. Other pilot conditions kept all positions and markers without detected label leakage.

### Expanded comparison

Twelve Yaga windows, 295 subtitles. Each condition covers all 29 previously selected decisions. All four kept all positions and formatting markers with no exact multiword source copies. The eight additional windows were run after the four-window pilot. Order was fixed within those eight, so do not interpret small timing differences as reliable.

| Input | Matched / 29 | Gains and losses vs hints | Seconds | Prompt tokens |
|---|---:|---:|---:|---:|
| Current phrase hints | 23 | Reference | 90.6 | 26,898 |
| Per-line categorical | 22 | +2, −3 | 91.2 | 31,449 |
| Per-line numeric | 22 | +2, −3 | 94.5 | 31,961 |
| Hints plus numeric | 24 | +2, −1 | 98.7 | 33,131 |

At Yaga 2/73 the female speaker describes a male listener. Numeric metadata alone yielded *honesta*, the phrase hint and the combination produced *honesto*. The combination gained 3/204 (feminine compliment and masculine thanks) and 1/336 but lost 3/222. Neither 1/336 nor 3/222 had speaker metadata directly assigned. At 1/336 the combination also changed the meaning to imply the speaker had made the items. The improvement in agreement is insufficient evidence of a net gain. At 3/284–285 the automatic listener was unknown. At 3/333 the listener hint was masculine and the model still chose feminine.

There were 25 reference role checks across 24 targets. All 12 available speaker labels and 9 inferred listener labels matched those reference roles, with 2 missing in each group. The selected speaker checks included only three low-band cases, both medium-band cases and seven high-band cases. This sample cannot calibrate scores or establish how well they discriminate errors.

For Wicker use four windows (98 cues) containing 104, 182, 221 and 299–311. Phrase hints, numeric and categorical speaker fields agreed on the gendered wording at 104, 182, 221, 301 and 311. Combined hints and numeric fields copied all 24 source lines in the 221 window, including 22 multiword cues, despite a normal stop. The other three conditions had no exact multiword copies. These are first-pass results without the app's recovery logic. The two titles do not establish that metadata causes copying.

### Accumulating visual evidence

Kept the initial group judgments, then took two additional nonoverlapping samples of three subtitle midpoints per voice, prioritizing similarity and separation and relaxing time spacing as needed. Rendered 120 more frames across 14 grids with the existing speaker prompt. A group needs two votes out of three, otherwise agreement is unknown. Count a failed grid as unknown. These observations come from the same model and are not independent ground truth.

Across 14 Yaga groups there were no label changes. Five of six Wicker labels stayed the same. One became unknown after a feminine, masculine and missing vote. One of 14 extra requests reached the 3,600-token limit without JSON. Frame extraction took 78.4 s and the extra visual requests took 75.7 s including that failure. The sum is work across all four tracks and excludes voice clustering. Only replay translation requests with changed evidence. Some follow-up requests queued together, so exclude those timings from speed comparisons.

The changed Wicker label affected phrase hints in three further windows. Replaying them left the feminine thanks at 426, the neutral formulation at 569 and the feminine description at 598 intact. Two of the original four Wicker windows also had changed combined inputs. Neither showed a gain at the inspected targets.

In a post-hoc comparison on windows 2/73, 3/204, 1/330 and 2/227, adding speaker ID and agreement to phrase hints without scores matched the numeric combination on all ten target grades and preserved the meaning at 1/336. Both scored 8/10. The categorical combination also scored 8/10 with a different trade-off at 3/204 and 209. The sample was chosen after inspecting differences and cannot confirm a winner.

Keep phrase hints in production. No result justifies inserting scores into dialogue or spending two extra panels on every voice. Compare sparse role fields on independent scenes before considering a new option. The offline transformations and tests are in scripts/probe_voice_confidence.py and tests/test_probe_voice_confidence.py. Matched inputs, outputs and per-cue comparisons are local under ignored/voice-confidence/.

## Local fixtures

Keep media, source text, raw outputs and private job metadata under ignored/. Store new runs separately under `ignored/vision-benchmark/runs/<run-id>/`.

- `ignored/vision-benchmark/yaga-s01e02/` contains test.mp4, test.srt, baseline.pt-BR.srt, scene-card.json, storyboard.jpg and reference.json. Add 50 to clip cue numbers for one-based episode numbering. The saved job used Qwen3.8 27B, temperature 0.3, scene cards on and adaptive vision off.
- `ignored/visual-test/` contains the Perpetual Grace fixture for synchronization, meaning and cue alignment checks.
- `ignored/vision-benchmark/candidates.csv` contains 135 unverified keyword matches. Sample unflagged lines too.

| Yaga clip cue | Agreement target | Archived result | Diagnostic detail |
|---|---|---|---|
| 23 | Male addressee | Wrong | Woman speaking |
| 25 | Male speaker | Wrong | Disclosure ends batch one |
| 26 | Female speaker | Wrong | Acknowledgment opens batch two |
| 29 | Male addressee | Wrong | Offscreen caller visible only in following shot |
| 31 | Male speaker | Correct | Same English thanks as cue 26 |

The break after 25 has a four-millisecond gap, ends with a period and precedes a capital letter. It escapes the three simple punctuation and case checks. A pause-only rule could also break the exchange after cue 23. Test the alternatives before assigning a cause.

## Run template

Copy once per comparison. Record failures as well as successes. Use unknown for missing measurements.

- **Run ID, date, experiment ID, paired control, fixture and cue range**
- **Setup** Model build, settings, prompt revision, input state, context limits, seed if supported, repeats, cold or warm cache, frame mapping and batch boundaries.
- **Quality** Per-cue outcomes and totals for correct, wrong, natural neutral, meaning lost and uncertain. Record fixes, regressions, unrelated errors and cue alignment. Only count verified corrections as fixes.
- **Efficiency** Preprocessing, first translated batch, total wall seconds, seconds per 100 target cues, peak VRAM, input and output tokens, calls, retries and failures. Include review time and distinguish cached reruns.
- **Follow-ups** Proposed doubts, approved doubts, calls, changed lines, verified fixes, regressions and missed errors.
- **Decision** What changed, remaining uncertainty, next experiment and local artifact path.

## Gender review detection pilot, December 17, 2026

Read-only Yaga EN to pt-BR. Episode 2 had 612 cues from an older translation, with voice evidence reconstructed from the adaptive speaker experiment. Episode 4 had 657 cues from the second run, with saved hints. This comparison measures review workload on two different translations. A difference between episodes cannot establish a translation improvement.

| Detector | Episode 2 flagged / likely wrong | Episode 4 flagged / likely wrong |
|---|---:|---:|
| Phrase conflicts | 18 / 17 | 1 / 1 |
| Additional fallback only | 4 / 3 | 1 / 0 |
| Separate model review | 45 / 17 | 34 / 4 |

Episode 2 cue 430 is included in both main queues as a worthwhile but unresolved listener check. The woman answers the detective, with both detectives in frame. Exclude it from likely errors. Inspect the Portuguese line in dialogue context, using audio or frames for selected decisions. Count a useful line even if the explanation is wrong. Exclude unrelated vocabulary, formatting and object errors. The 26 likely errors in the union are not an exhaustive reference set.

* Conflict screen uses existing probe_gender PERSON and PREDICATE patterns for singular Portuguese words, plus direct thanks. Require all phrase hints to agree and the ending to contradict them. On these inputs this took milliseconds once hints existed. It requires Portuguese morphology and available evidence. It cannot be assumed to transfer to another language.
* Exploratory fallback after inspecting misses uses probe_gender.detect with personal=True for unknown speakers or terms of address. It adds episode 2 cues 79, 123, 125 and 279, plus episode 4 cue 320. The first three are useful. Validate on unseen jobs before forecasting workload.
* Review used local Qwen3.8 27B on the 4090, thinking on, 3,600 output tokens, temperature zero. Supply source, saved target, voice ID, estimated agreement and phrase hints in 45-cue blocks with four neighbors on both sides. Ask only for likely human gender errors or conflicting evidence. Deduplicate by cue and discard flags outside the assigned block. 32 calls including retries took 335 seconds of server time. Seven reached the output limit, so even recovered lists may be partial. A returned cue sometimes contradicted its own explanation. Never apply corrections directly from this output.
* Beyond the expanded screen the review found episode 2 cues 390 and 426 and episode 4 cues 76, 106 and 266. These include a cross-cue adjective, a mixed pair and a listener missed at a scene boundary. It missed all three useful fallback cases and episode 2 cues 315 and 509. Counting only flags unique to the separate review adds five likely errors for 62 extra checks.
* Existing adaptive visual questions on episode 4 gave no useful gender flags. Cue 466 confused the listener with the people being referred to. Cue 628 was rejected with an unchanged alternative. Episode 2 has no comparable saved question run.
* Separate uncertainty experiment on fresh translations of 12 selected windows from episodes 1–3. The model returned a flags array with position, word and short reason alongside translations. 61 of 295 cues flagged in 123 seconds total translation time. One likely standalone gender fix (1/323, friend refers to the female detective), plus 3/207 where the inserted masculine welcome should be removed entirely. It missed all four clear agreement errors among the 29 preselected decisions (1/336 and 3/209, 222, 333). One pattern miss was acceptable agreement at 3/204. Another was an untranslated 24-cue batch at 2/227, where the flag referred to Portuguese wording absent from the actual output. Single runs cannot establish what caused that failure. Do not pool these fresh translations with the two saved jobs.
* Local evidence and scripts are in ignored/gender-bench. The line audit is audit.md. Keep the subtitle text local. No UI or production changes.
