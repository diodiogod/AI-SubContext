# Translation research backlog

**Goal** Reduce speaker and addressee mistakes in Brazilian Portuguese while preserving meaning, natural wording and speed. Keep production unchanged during experiments. Use the same local model unless a trial explicitly adds a component.

**Current state** Version 0.5.1 offers intelligent batching, recurring voice analysis, automatic listener links, phrase agreement hints and optional word forms. The confidence trials use offline replays only. Keep thinking enabled. [Listener, batching and memory results](translation-results.md#automatic-listener-and-speaker-aware-batches-december-12-2026) · [Vision protocol](visual-translation-benchmark.md)

## First round

Use the two consecutive 25-cue batches in the local Yaga fixture. Score cues 23, 25, 26, 29 and 31. Preserve the correct answer at 31. Inspect all 50 for collateral changes. Keep reference answers out of prompts.

| ID | Change | Compare against | Question |
|---|---|---|---|
| B0 | Replay saved settings, original card and incoming context three times | Archived output | Does the failure recur? |
| T1 | Include five preceding source cues as read-only context | B0 | Does the next batch recover who is thanking whom? |
| T2 | Also include five upcoming source cues | T1 | Does seeing the reply help identify the addressee? |
| T3 | Move the split from after cue 25 to after 31, with no overlap | B0 | Does keeping the exchange together help? This is a hand-picked diagnostic. |
| S1 | Add manually verified anonymous speaker IDs only | B0 | Is turn continuity enough? |
| S2 | Add verified agreement information for those speakers | S1 | How much could reliable character information help? |
| S2b | Compare explicit agreement instructions alone, with speaker IDs, and with both speaker and addressee IDs | S2 | Which part of the manual turn annotation helps? |
| V0 | Translate only 23–31 with the scene card | Other nine-cue trials | Establish the matched short-window control |
| V1 | Add the labeled storyboard to V0 | V0 | Does synchronized vision add information beyond the card? |

Check incoming state and exact payload availability first. If unavailable, label the run a reconstruction and use the same reconstructed state across variants. Preserve original cue IDs in full replays. For T1/T2 use episode neighbors outside the excerpt where available. Only target cues may generate subtitles or memory updates. Verify context limits before enlarging batches. Run all variants on the same cases even when B0 succeeds. Report variability rather than choosing the worst run.

## Text and timing experiments

**Design constraint** Automatic batching must work from the source SRT alone. No LLM, media decoding, network, diarization, embeddings or manual labels at runtime. Translation and optional context experiments consume the completed plan separately. The same inputs and settings must always yield the same cuts.

Run the [offline prototype](../scripts/probe_batching.py) with the project Python environment. It prints one-based cue counts at each cut and the signals for both choices.

```powershell
.\venv-win\Scripts\python.exe scripts/probe_batching.py ignored/vision-benchmark/yaga-s01e02/test.srt
```

The first version scores punctuation, lowercase continuations, English reply words, overlaps and pauses. Dynamic programming selects a sequence of cuts within six cues of the original cuts, balancing the scores against a quadratic batch size penalty. It preserves the planned batch count and permits a short final remainder. Set `--radius 0` for fixed batching. These provisional rules implement parts of H1–H4 and H6. Compare with a conservative variant that charges a small penalty for moving an existing break. Validate against full episodes as well as excerpts.

Start with English source subtitles. Rank possible cuts near the target size, logging each reason. Strip markup for analysis while preserving speaker dashes and original output. Separate a change of speaker from a change of scene.

| ID | Signal to test | Failure to watch for |
|---|---|---|
| H1 | Avoid cuts after commas, unclosed quotes, trailing conjunctions or before lowercase continuations | Lyrics, names, missing punctuation, quoted monologues |
| H2 | Keep a question with a likely reply, including clarification questions and short answers | Rhetorical questions and runs of questions |
| H3 | Link disclosures to acknowledgments, thanks to replies, greetings to greetings, and names or calls to the following sentence | A short reply can end one exchange or begin another |
| H4 | Prefer longer gaps relative to local dialogue pace, especially after complete sentences | Dramatic pauses within a turn and tightly edited scene changes |
| H5 | Look for shared names, repeated phrases, pronouns, unfinished thoughts, interruptions and two-speaker cues | Topic continuity can span locations. A dash alone is weak evidence |
| H6 | Combine signals, then remove each in turn. Compare local cut selection with optimizing all cuts across an episode | Excess calls, tiny final batches, lost or repeated cues |

First label candidate cuts as acceptable, disruptive or uncertain without seeing model outputs. Include unflagged cuts and a sample of alternative cuts. Track disruptive cuts, extra batches, size distribution and runtime. Compare fixed 25, variable size and fixed 25 with read-only overlap. Hold call count constant where feasible. Test a soft target of 25 with a ±6 search range, subject to prompt capacity. If no good break exists, try overlap. Require complete ordered coverage, deterministic resume and stable cue IDs. Never score a heuristic solely by how often it avoids its own triggers.

## Active first-pass work

- [Voice confidence and presentation](translation-results.md#voice-confidence-and-presentation-december-17-2026). Compare any future approach to phrase hints using paired outcomes. Measure voice attribution, speaker agreement and listener links separately. Treat percentages as experimental until calibrated against independently verified examples, especially short, overlapping and offscreen speech. Keep voice labels outside subtitle strings.

Resume here after a context reset. The objective is automatic first-pass translation. Snapshot the initial output before validation. Keep reference labels out of prompts and count missing, untranslated and degraded lines. Record changed boundaries, extra calls and time separately.

- [Adaptive speaker tests](translation-results.md#adaptive-voice-coverage-december-13-2026) completed on Yaga and Wicker. Freeze the filtered six-group rule for the next unseen title. Check instability of the visual labels when other rows change. Include silent coverage gains and regressions in addition to fixes.
- [Generated agreement forms and Wicker](translation-results.md#learning-agreement-forms-from-dialogue-december-13-2026). Compare voice coverage at three and six groups on a new cast before evaluating optional generated words. Test whether cached forms help enough to pay for preprocessing. Check untranslated fragments and changed meaning on surrounding lines as well as agreement.
- [Selective wording experiment](translation-results.md#selective-agreement-tests-december-13-2026). Opposing English role hints alone overselect naturally neutral lines. Test the small agreement lexicon on a different cast with a frozen test list. Check idioms, false positives, conflicting voice estimates and unmarked neighboring lines. Preserve natural neutral alternatives. Keep reporting roles experimental.
- First priority. Replicate sparse English phrase hints on a new cast with confirmed mistakes. Compare against an identical prompt without hints. Freeze the cue list before looking at translations. Include end-to-end audio and vision time, plus a full sequential episode to measure context drift.
- Separate missing evidence from ignored evidence. For unknown voices try short local voice groups. For mixed cues try aligning each dash to a separate speech segment (Yaga 3, 209 and 222). For ignored hints compare direct local wording against a line-level role map (204 and 333). Check third-person descriptions against adjacent pronouns (Yaga 2, 138–140).
- L1 and H7 have a first paired test. Compare one-sided and two-sided links separately on new exchanges, including overheard speech, interruptions and plural address. Keep abstentions in the denominator.
- H7. Repeat the speaker-aware comparison with several nearby cut positions. Separate boundary sensitivity from failed responses and count copied lines.
- M1 and C1. Source titles helped one exchange in three repeats. Test shared surnames and scene changes before expanding memory. Compare periodic context updates with continuous updates for a full episode.
- V4, V5 and V6. Nine local midpoints failed to identify two key listeners. Test whether choosing frames with visible speech and reverse shots improves attribution. Score the evidence independently of its effect on translation.
- D1 and X1. Try bounded pre-translation questions only on ambiguous roles. Remove components one at a time. Verify on another cast before changing defaults.

## Deferred automatic correction backlog

Keep these experiments separate from first-pass scoring. Save corrections to copies and measure new errors as well as fixes. Manual review is a grading tool.

| ID | Experiment to resume | Regression case or metric |
|---|---|---|
| R3 | Detect whole-batch English copying, including short fragments after recovery. Compare a strict retry, changing thinking, and splitting immediately. Revalidate recovered lines. | Yaga 2, 219–242. Ten English cues survived a reported success. Record actual HTTP calls, latency and remaining omissions. |
| R4 | Detect translator notes, explanations, copied metadata and malformed markup. Retry just the affected span with context. | Yaga 3, 221. Preserve timestamps, tags, line alignment, lyrics, names and intentional foreign speech. |
| R5 | Restrict agreement checks to people and the particular word at issue. Compare deterministic thanks checks, masked endings and constrained proofreading against no edit. | Yaga 3, 204 mixes speaker and listener. Track false changes to correct words, objects and neutral phrasing. |
| R6 | Compare selective visual doubts with a hard call budget against cached voice evidence and audio or neighboring frames. Abstain on conflicts. | Include confident mistakes and random unflagged cues. Measure fixes per extra second and false corrections across titles. |
| R7 | Check consistency across adjacent batches, prevent errors from propagating through memory and replay the original draft on regressions. | Compare first-pass and recovered SRT independently, including a full sequential job. |

See [the test log](translation-results.md) and private runs in `ignored/vision-benchmark/runs/`.

## Further experiments

Each row can be run independently once its control is available. Split variants into separate runs. Keep negative results and unsupported configurations.

| ID | Experiment | Decision it informs |
|---|---|---|
| B1 | Text only vs scene cards at 9 and 25 cues | Separate batch size from visual benefit |
| V2 | Grid alone vs separate indexed images vs grid plus cards | Compare fidelity, mapping errors and prompt cost |
| V3 | Cached per-cue facts vs dialogue-aware observations vs brief evidence in the translation response | Compare one pass with two, including reuse |
| V4 | Midpoint vs start/middle/end selection, blur and cut avoidance, neighboring frames, duplicate removal, tile sizes | Test whether useful evidence survives preprocessing |
| V5 | Compare no card, the full 80-cue scene card and a card restricted to the current exchange with identical context | Check whether unrelated character descriptions affect agreement |
| V6 | Infer speaker and addressee per cue from synchronized images before translation. Track attribution errors separately from translation errors | Identify whether better turn detection or clearer use of evidence would help |
| D1 | Current Adaptive Vision vs selective agreement questions vs off | Count unnecessary calls and confident misses |
| R1 | Review only gender-sensitive outputs using neighbors, then add frames | Catch confident errors. Check false positives and missed forms against full manual review |
| R2 | [Three-episode comparison completed](translation-results.md#three-episode-review-december-12-2026). Test the personal screen on a different title with blind review of both hits and randomly selected misses | Check the extra review workload and whether a different cast changes results. Keep acceptance manual |
| C1 | Compare subtitle windows, shot boundaries and grouped scenes using location, participants and dialogue | Improve card relevance without splitting every camera reversal |
| S3 | Combine anonymous speaker IDs with frames, then compare with S2 | Can vision associate the right person with a voice? |
| S4 | [Local CPU pilot](translation-results.md#speaker-aware-translation-december-12-2026) with pyannote plus WeSpeaker and timestamped WeSpeaker alone | Compare real batches, mixed turns and performance on another cast before integration |
| M1 | Maintain speaker-to-character notes with evidence, uncertainty and correction across batches | Measure identity drift, persistence of errors and recovery |
| X1 | Combine the strongest text, speaker, vision and review changes, removing one at a time | Find the lowest-cost combination that preserves gains |

For S4 map speech intervals to subtitle spans, allow multiple speakers and abstain on ambiguous overlap. Speaker clusters alone do not establish identity, gender or addressee. Test offscreen dialogue separately.

## Choosing what to ship

Screen single changes before combinations. Carry forward options that fix different failures or save time at comparable quality. Compare finalists on continuous unseen material, including ordinary scenes and neutral translations. Report raw counts for small samples. Reserve a title outside development for confirmation. Consider separate fast and higher-quality options only if results show a repeatable tradeoff. Leave the default unchanged while evidence is limited.

For a new idea, assign an ID, name the failure, smallest comparison, expected benefit and cost. Link the run in the results log and mark the next decision as repeat, expand, combine, defer or drop.
