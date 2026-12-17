# Changelog

All notable changes to AI SubContext are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.0] - 2026-12-17

### Added

- Open Gender Review in Subtitle Workshop to check English subtitles translated into Brazilian or European Portuguese, Spanish, Italian, French, Romanian, Russian, Polish, Ukrainian, Czech or German.
- See highlighted words and likely conflicts with saved voice hints first. Without voice hints, the filter offers a broader list of expressions worth checking.
- Play a short clip from the source video or read nearby dialogue to check who is speaking and who they mean.
- Choose masculine or feminine agreement to preview a revision, or queue several choices and preview them together. Save each revision individually, dismiss correct lines and undo the latest saved change.

## [0.5.1] - 2026-12-14

### Added

- Choose an optional NVIDIA GPU for voice analysis. CPU remains the default and takes over if the GPU worker fails.
- Reuse compatible voice groups, roles and word forms from completed jobs.
- Follow preparation progress and inspect visual questions, answers and translation decisions in job history.
- See the output token limit in New Job and open Prompt defaults to change it.

### Changed

- Voice analysis can run alongside context preparation. Audio extraction reads ahead and skips long gaps between eligible cues.
- New translations default to thinking on and respect saved preferences.
- Job logs retain the full run and explain word-form selection, copied dialogue and JSON repairs.

### Fixed

- Recover missing dialogue breaks and positioning tags before rejecting translations.
- Keep speaker agreement hints available during retries and corrections.
- Handle quotations more reliably and retry incomplete replies or copied dialogue while allowing retained names and terms.
- Skip visual questions with equivalent alternatives or an unrelated listener in common pronoun questions.

## [0.5.0] - 2026-12-13

### Added

- Experimental speaker and listener context for English subtitles uses video frames and recurring voices to guide grammatical agreement. Choose automatic hints or add generated word forms.
- Choose the audio track used for speaker analysis. Automatic selection prefers English, and the track list shows language, title, codec and channel details when available.
- Intelligent batching uses timing, punctuation and available speaker turns to keep dialogue together within your batch size. Review follows the planned batches.
- Set NInfer thinking on or off for a translation, or keep the server default.

## [0.4.2] - 2026-12-07

### Added

- Download a partial SRT from the job list or Review Workspace as soon as translated cues are available. Partial exports preserve the original cue timestamps.
- Setup warns when the uploaded SRT appears to use a different source language. You can continue with the selected language.
- Job Log shows saved per-batch request details, including stop reasons, token usage, and missing cues.

### Changed

- The default model output limit is now 3,600 tokens per request.
- Short Spanish and Portuguese cues with shared wording use nearby translations as evidence before triggering a retry.

### Fixed

- Recover incomplete or unusable model replies by retrying affected cues in smaller groups. Resume picks up unresolved cues and honors intentional removals.
- Keep the original validation reason on recovered cues and count each cue according to its current status.

## [0.4.1] - 2026-11-25

### Added

- Browse saved screenshots and observations beside the matching subtitle cue. You can attach a selected frame to a retranslation with an image-capable model.

### Changed

- Improve job setup and saved-job navigation with search, pagination, subtitle upload summaries, and inline reference-track feedback.
- Add cue-number and timestamp jumps, formatting controls with undo, copy actions, and bulk-edit progress to the Subtitle Workshop.
- Make Quick review, Job Log, Batch Cards, and the visual evidence viewer fit the screen while keeping their controls in place. Logs can be filtered by batch and severity and copied.
- Show the prompts saved with each job in Prompt Lab and let users undo template resets.

### Fixed

- Preserve subtitle timing, formatting, and manual edits through validation, retries, and SRT export. Accept UTF-16 and UTF-32 subtitle files with a byte-order mark.
- Improve pause, resume, stop, and restart recovery. Keep the selected job, its prompts, and in-progress editor drafts available through navigation and browser reloads.
- Preserve saved subtitle text when marking a finding resolved in Quick review and load the complete saved context when reopening a Batch Card.

## [0.4.0] - 2026-09-12

### Added

- Introduce the redesigned AI SubContext interface
- The modern translation console now opens by default, with the previous interface available at /legacy
- Translation setup, saved jobs, live context, character sheets, visual evidence, subtitles, Prompt Lab, and settings now share one cohesive workspace
- Dark and light themes provide readable, consistent styling throughout the application
- Job menus, navigation, context expansion, character details, and review actions behave more reliably
- Subtitle validation and retranslation handling are more robust
- Project documentation now shows the current interface while keeping the legacy view available
## [0.3.0] - 2026-06-25

### Added

- Translation jobs can prepare concise visual scene guides from ordered video frames before translating
- Optional visual clarification now evaluates a concrete alternative instead of asking open-ended questions
- Subtitle validation now detects text drifting into neighboring subtitle lines and automatically retries the batch
- The interface shows clearer visual processing progress and evidence
- Internal project guidance now documents the architecture and local testing workflow

### Changed

- Improve visual context and translation reliability
## [Unreleased]

### Added

- Optional visual scene guides prepared before translation from ordered video frames
- Evidence-based visual doubts with explicit current and alternative translations
- Multi-frame visual sequences and post-vision translation validation

### Changed

- Visual scene analysis and adaptive clarification are now separate runtime options
- Adaptive vision defaults to one high-impact doubt and four sequence frames

## [0.2.6] - 2026-05-10

### Added

- Active jobs now show adaptive ETA based on completed batch timing
- Verbose logs now open newest-first with Events, References, and Issues tabs
- Timeout warnings explain LM Studio background generation and the timeout display updates live
- Resumed jobs can apply current Prompt Lab runtime settings such as request timeout
- Stop now cancels active app work instead of waiting through retry and split loops
- Reference subtitle alignment now shows coverage, confidence, line-count deltas, and quality

### Changed

- Improve translation monitoring and recovery
## [0.2.5] - 2026-04-27

### Added

- Retry-fixed subtitles now show the previous validation findings for context
- Review panels no longer collapse fixed lines to only a generic cleared after retry note

### Changed

- Users can better understand what was wrong before automatic recovery

### Fixed

- Improve retry-fixed issue transparency
## [0.2.4] - 2026-04-27

### Added

- You can now edit target language tips directly inside Edit Context and reuse them across jobs
- Context updates can now be applied for retranslations on completed jobs, not only active batches
- Translation context now shows a clearer live visual cue while model calls are running

### Changed

- Improve translation context control and feedback
- The context editor better distinguishes whole-movie premise from scene context

### Removed

- A saved tips history dropdown makes it faster to apply or remove past language guidance
## [0.2.3] - 2026-04-27

### Added

- Context card premise now clearly targets whole-movie context
- Premise is labeled as Whole Movie Premise in editor and review views
- Release automation now handles current README version markers

### Changed

- Improve context card quality and troubleshooting

### Fixed

- Fixed a server-side error path that could break Generate Card
- Generation failures now show actionable error details instead of generic alerts
## [0.2.2] - 2026-04-21

### Added

- Review Workspace now shows live translation status and percentage while a job is still running
- Automatic subtitle repair is less aggressive and leaves borderline suspect lines for manual review instead of over-retrying them
- Exported translated subtitles now include a branded final disclosure line
- Reviewing one of the app's own exported subtitles ignores that disclosure footer automatically
- The final disclosure subtitle now stays on screen for only two seconds

### Changed

- Improve review workflow and subtitle export disclosure
## [0.2.1] - 2026-04-21

### Added

- Translation context updates now visually highlight only the fields that changed
- Previous context snapshots stay collapsed by default and remain open while you inspect them
- The verbose log no longer snaps you away while reading older entries
- Failed jobs now show clearer invalid-JSON model errors instead of raw parser exceptions

### Changed

- Improve live context feedback and failure diagnostics

### Fixed

- Job error text can be copied without accidentally opening the review workspace
## [0.2.0] - 2026-04-21

### Added

- Add multilingual subtitle references and stronger review tools
- You can now load supporting subtitle tracks in other languages to give the model extra aligned context
- Reference tracks are visible in jobs, logs, and the Review Workspace, including per-line confidence and matched reference lines
- Initial movie card generation now uses cleaned subtitle text with configurable whole-text or sampled strategies
- The console now shows an initial card size estimate so you can judge what your model is likely to handle
- Context card cleanup is stricter, reducing instruction-like garbage in premise and style notes

### Fixed

- The Review Workspace now supports a more complete fix loop with bulk review actions and better diagnostics
## [0.1.0] - 2026-04-20

### Added

- Standalone subtitle translation web app with drag-and-drop `.srt` upload
- Source and target language controls with OpenAI-compatible model and base URL settings
- Batch translation workflow with optional structured context card
- Pause, resume, stop, and live context editing for active translation jobs
- Job persistence to `data/jobs.json` so unfinished jobs can be restored after restart
- Local model history dropdown plus LM Studio model fetching
- Windows and Linux launchers with separate virtual environments

### Changed

- Use a focused, local-first UI instead of requiring Bazarr or Radarr

### Fixed

- Preserve running jobs across app restarts instead of losing them in memory
