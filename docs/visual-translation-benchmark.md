# Does synchronized vision improve Brazilian Portuguese agreement?

See the [research backlog](translation-research.md) for experiment IDs, pilot scope and priorities. Record observations in the [results log](translation-results.md). The five-decision pilot can start immediately. The larger reference set below is for confirmation.

Use one local Qwen3.8 27B model throughout. Preserve the current scene-card workflow as the reference. Run isolated replays with separate output and cache directories, leaving saved jobs untouched.

## Establish the reference

1. Verify the local NInfer model ID and vision support. The inspected launcher sets a 15,192-token context and a 4,096 vision-token limit. Check actual usage, response format compatibility and truncation on a full prompt before testing quality. Record the model build, launcher flags, prompt version and sampling settings.
2. Use the five-minute Perpetual Grace fixture for plumbing. Check that burned-in cue IDs match timestamps and padding cells are blank. Try a 3×3 sheet of 448×252 tiles and nine individual frames at the same resolution. Ask about visible details in selected cells to check mapping. Record unsupported inputs as failures. Test a partial batch and retry with remapped IDs.
3. Reproduce recent production settings with 25 cues, scene cards, no adaptive follow-up and temperature 0.3. Also run nine cues with identical settings. This isolates the effect of changing batch size. Include a nine-cue text-only control.

## Build a reference set before comparing outputs

The local ignored candidate CSV contains 135 keyword hits from five completed jobs with available videos. They are leads, not known errors. Hide matched_word and previous_translation while labeling. Watch surrounding footage with audio and original dialogue. Verify subtitle sync. Mark the agreement target (speaker, addressee, third party, object or irrelevant), acceptable forms and supporting evidence. Exclude unresolved cases from accuracy and retain them to check overconfident guesses.

Start with 30 confirmed decisions from several scenes. Include reaction shots, offscreen dialogue, rapid turns, two speakers in one cue, and straightforward cases. Add randomly chosen continuous stretches independent of keyword hits to catch omissions and neutral wording. Reserve at least one complete title for confirmation before tuning. Keep private material under ignored/.

## Screen on the same nine-cue windows

Use the same movie card, incoming memory, dialogue context, target tips and output validation for each paired window. Use the same midpoint frames for all synchronized modes. Do not assume a visible person is speaking. Keep future dialogue access equal. Save the exact request settings, frame mapping and per-stage timings.

| Trial | Difference from the nine-cue scene-card baseline | What it tests |
|---|---|---|
| Adaptive | Existing doubts, maximum one per batch | Whether current Qwen asks useful questions |
| Selective adaptive | Only ask when two valid forms differ in agreement, the target is unresolved and nearby footage could identify it. Explicitly permit an empty list. | Whether fewer calls preserve corrections |
| Grid | Replace cards with one labeled 3×3 sheet | Whether direct vision can replace preprocessing |
| Separate | Replace cards with nine indexed images | Whether grid layout loses information |
| Hybrid | Keep cards and add the grid | Whether wider context helps |
| Two passes | Replace cards with cached, cue-indexed observations from grid and source dialogue. Translate with normal context and observations only. | Whether separating tasks helps |
| Single pass | Grid only, emit brief observable evidence by ID before translations in the same response | Whether explicit evidence helps without a second call |

For the two-pass trial, compare factual observations with dialogue-aware agreement evidence on difficult windows. Keep uncertain speaker attribution explicit. If midpoint errors cluster near cuts, test a different frame or short sequence on those cases. Avoid changing sampling during the main comparison.

## Decide what to offer

Blind and shuffle outputs for review. Score each confirmed decision as correct, wrong, natural neutral wording, or meaning lost. Report wrong decisions per 100 eligible decisions, raw fixes and new errors against both baselines, neutral rate, meaning loss, unnatural phrasing, missing lines and validation retries. Count a revision as a fix only after review.

For adaptive trials, count batches with proposed doubts, rejected doubts, actual follow-up calls, changed lines, verified fixes, regressions and missed errors. Inspect cases where the model confidently produced the wrong form without asking. Compare total wall time including preprocessing, time to first batch, warm reruns, peak VRAM and prompt usage where available.

Replay the best two modes and production baseline on continuous held-out scenes with independent evolving memory. Repeat three times to check variability. Compare the best direct mode with and without persistent, evidence-linked character notes here, since isolated windows cannot test memory drift. Check how long a wrong attribution persists. Test a second sheet layout for larger batches only if smaller batches hurt continuity or throughput.

Keep the current default unless fewer errors recur across titles and runs without a translation-quality regression. If results are sparse or mixed, expand the sample and report uncertainty. Offer a faster selective mode if it preserves most verified fixes with fewer calls, or a higher-cost synchronized option if it reliably fixes errors missed by doubts. If all visual modes fail on offscreen speakers, investigate speaker tracking before increasing image density.
