<a id="readme-top"></a>

[![](https://dcbadge.limes.pink/api/server/EwKE8KBDqD)](https://discord.gg/EwKE8KBDqD)
[![Stars](https://img.shields.io/github/stars/diodiogod/ai-subcontext?style=for-the-badge)](https://github.com/diodiogod/ai-subcontext/stargazers)
[![Issues](https://img.shields.io/github/issues/diodiogod/ai-subcontext?style=for-the-badge)](https://github.com/diodiogod/ai-subcontext/issues)
[![Forks](https://img.shields.io/github/forks/diodiogod/ai-subcontext?style=for-the-badge)](https://github.com/diodiogod/ai-subcontext/network/members)
[![Version](https://img.shields.io/badge/version-0.6.0-1f6feb?style=for-the-badge)](https://github.com/diodiogod/ai-subcontext)
[![Ko-Fi](https://img.shields.io/badge/Ko--fi-F16061?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/diogogo)

# AI SubContext v0.6.0

Make quality subtitles with live context control using local models.

Drop an `.srt`, pick languages and model, watch the context card update, and intervene when needed.

<p align="center">
  <img src="images/readme-hero.png" alt="AI SubContext modern translation overview" width="100%">
</p>

<details>
<summary>View the legacy interface</summary>

<p align="center">
  <img src="images/readme-legacy.png" alt="AI SubContext legacy interface" width="100%">
</p>

</details>

## Start Here

- [Launch](#launch)
- [What It Does](#what-it-does)
- [Features](#features)
- [Notes](#notes)

## Quick Links

- Local app URL: `http://127.0.0.1:7861`
- Legacy interface: `http://127.0.0.1:7861/legacy`
- The former `/modern` URL remains available for existing bookmarks.
- Windows launcher auto-switches to the next free port if `7861` is already in use.
- Linux launcher: [`start_linux.sh`](/mnt/j/aitools/subtitle-studio/start_linux.sh)
- Windows launcher: [`start_windows.bat`](/mnt/j/aitools/subtitle-studio/start_windows.bat)
- Review Workspace route: `/review/{job_id}`
- Prompt Lab route: `/prompt-lab`
- Tested model: [HauhauCS/Qwen3.5-35B-A3B-Uncensored-HauhauCS-Aggressive](https://huggingface.co/HauhauCS/Qwen3.5-35B-A3B-Uncensored-HauhauCS-Aggressive)
- Local runtime option: [LM Studio](https://lmstudio.ai/)

## What It Does

AI SubContext uses a large language model to translate subtitle files with context awareness, preserving meaning, terminology, and character consistency across an entire script instead of treating each line in isolation. It supports local or remote OpenAI-compatible endpoints, keeps a rolling context card while translation runs in batches, and gives you direct review tools when you need to inspect, fix, or retranslate individual lines.

Right now, testing has been centered on [LM Studio](https://lmstudio.ai/) using [HauhauCS/Qwen3.5-35B-A3B-Uncensored-HauhauCS-Aggressive](https://huggingface.co/HauhauCS/Qwen3.5-35B-A3B-Uncensored-HauhauCS-Aggressive).

## Features

### Translation

- translate `.srt` subtitles with local or remote OpenAI-compatible models
- choose source language, target language, model, and base URL
- add secondary subtitle languages as aligned reference tracks to help the model resolve ambiguity
- process subtitles in batches with live status and progress tracking
- enable **Intelligent batching** under **Advanced runtime settings** to choose breaks from subtitle timing and punctuation, with extra reply cues for English. Batch Size remains a hard maximum. The planner uses no model calls and preserves the number of planned batches. Exact multiples of Batch Size leave no room to move a break.
- validate an already translated `.srt` against the source without retranslating the whole file to fix or check untranslated segments.

### Context Control

- rolling structured context card with premise, tone, scene context, glossary, characters, and ambiguities
- live context updates as translation progresses
- edit the main context card while a job is running
- save, inspect, generate, and edit per-batch context snapshots
- edit all translation and context prompts through Prompt Lab using runtime variables for readable source and target language names
- optional visual scene guides built from ordered frames before translation and attached only to overlapping subtitle batches
- optional evidence-based clarification that requires two different translations before requesting a short frame sequence
- visual revisions are checked again before replacing the provisional translation
- choose or drag videos through native local dialogs to read the original path without copying; an explicitly labeled upload-copy fallback remains for remote setups

### Review

- dedicated Review Workspace with table-style line review
- **Gender review** for English → Brazilian Portuguese (pt-BR), European Portuguese (pt-PT), Spanish (es), Italian (it), French (fr), Romanian (ro), Russian (ru), Polish (pl), Ukrainian (uk), Czech (cs) or German (de). Open **Subtitles → Gender review** to check highlighted words. Voice hints prioritize possible conflicts. Without saved voice evidence, the list uses broader text checks. These checks cover selected expressions and can miss errors. Coverage focuses on singular personal descriptions and terms of address. Russian, Polish, Ukrainian and Czech also check selected past-tense verbs. German focuses on personal nouns and occupations after forms of *sein* and selected terms of address. Regional codes such as es-MX and fr-CA use the same rules as their base language.
- Play the scene when the source video and FFmpeg are available. Choose **Masculine** or **Feminine** for a model preview, or enable **Queue choices** and use **Preview all**. Review and save each change individually. **Undo** restores the latest saved text during the current session. **Looks correct** dismisses a candidate in this tab. Use **Reopen** to bring dismissed lines back.
- suspect / fixed / error counters and filters
- live pending, translating, retrying, missing, and provisional line states while a batch is still running
- program-owned subtitle color/font restoration, malformed-format detection, and neighboring-cue drift recovery
- per-line save, resolve, remove, and retranslate actions
- optional extra instruction when retranslating a line
- access batch cards directly from review flows
- verbose execution log with retry and validation events

### Reliability

- pause, resume, stop, and resume-from-failed translation jobs
- restart canceled jobs from line one with new instructions while reusing completed visual scene guides
- stricter retry, batch autosplit, and weak-model recovery handling
- less aggressive isolated auto-retry so borderline lines stay available for manual review
- invalid JSON model errors are surfaced with clearer messages
- translated exports append a branded final disclosure subtitle

## Launch

Windows:

```bat
start_windows.bat
```

Linux:

```bash
./start_linux.sh
```

## Translation recovery and diagnostics

The app converts straight double quotes in subtitle dialogue to typographic quotes for the model. It leaves the source file intact and keeps the model's output punctuation. No extra inference is needed for normalization. Validation checks the surrounding dialogue separately from short retained terms, character names and glossary entries marked for preservation. Longer copied speech and incomplete quotations can still trigger recovery.

New translations default to thinking **On**. Saved choices are respected. Select **Server default** for endpoints that do not accept `enable_thinking`. The standard output budget is 3,600 tokens per request.

The app checks for copied dialogue, text cut off before a quotation and missing formatting. It restores supported positioning tags and clearly marked speaker breaks before validation. If a large retry copies most of its input again, the app tries smaller groups once. A model can still produce fluent but incorrect translations or miss a short reply.

The job history keeps the full log. Look for **Unchanged before validation**, **Word forms** and **Attempting JSON repair** to diagnose a run. Word-form entries include local model candidates and selection reasons. Set `SUBTITLE_LOG_INVALID_JSON=1` before startup to include up to 320 characters of model output around a JSON decoding failure. This optional excerpt can contain dialogue. Review logs before sharing them.

## Optional speaker and listener context

For English subtitles, choose **Automatic agreement hints** under **Context strategy**, then select the matching video. Use a vision-capable model. The app compares voices locally and sends sample frames and dialogue to your configured model. Short replies, overlapping speech and offscreen speakers can lead to incorrect hints.

Under **Video context**, check **Speaker analysis audio track**. Auto prefers English even when a dub is the default. Pick a stream explicitly if the tags are wrong or several English tracks are present. With the upload fallback, **Scan tracks** uploads a temporary copy before the job upload. A local path avoids both transfers.

**Hints + generated word forms** adds two model calls per group of up to 25 candidate phrases. **Intelligent batching** can use speaker turns without extra model calls.

**Reuse compatible speaker analysis** is on by default. Keep a completed job in history and select the same local video and audio track for a rerun. The app checks file metadata, the voice model, subtitle timings and which lines qualify for analysis. A new upload may count as a different file. Changing batch size or output token limit still allows reuse. Turn this option off to force a fresh speaker pass.

The job log shows which results were reused. A change of translation model can keep voice groups while refreshing roles. Changing target language refreshes word forms. The app rebuilds dialogue hints and speaker-aware batches for the new job. The cache stores derived results in job history without saving extracted audio or voice embeddings.

On a fresh run, voice analysis can run alongside context preparation. FFmpeg reads one section ahead and skips gaps of at least 20 seconds between eligible cues, allowing two seconds of preroll. The logged skipped_media value measures seconds of source material skipped. Model requests remain sequential. The audio and embedding times overlap, so use elapsed time for comparisons.

For a new installation, put FFmpeg and FFprobe on PATH, install `requirements-speakers.txt` in the app environment and place `wespeaker_en_voxceleb_resnet34_LM.onnx` in `data/speaker_models/` or the directory specified by `SUBTITLE_SPEAKER_MODELS`. The weights are separate from the repository.

### Optional NVIDIA acceleration

CPU is the default. With a CUDA worker installed and NVIDIA GPUs visible to nvidia-smi, **Voice analysis device** appears when you enable speaker context. Select any listed card, including the only GPU on a single-card system. Sharing the translation GPU can increase VRAM pressure. The browser remembers the card by UUID. A cache hit skips GPU startup. If the selected card becomes unavailable during a job or the worker fails, the app logs a warning and continues on CPU.

Use a separate Python environment for the worker. Set **SUBTITLE_VOICE_PYTHON** to its absolute Python executable path before starting the app, or create the environment in **data/speaker_models/cuda-env**. The tested Windows configuration used Python 3.10, PyTorch 2.1.2+cu118, onnxruntime-gpu 1.17.1, numpy 1.24.4 and kaldi-native-fbank 1.23.3. Install these in the worker environment only. Keep the regular speaker dependencies in the app for CPU fallback and clustering. The worker uses the same WeSpeaker model and releases its GPU after audio processing.

## Notes

- This project currently focuses on `.srt` only.
- Adaptive vision requires a multimodal model and FFmpeg available on `PATH`.
- It expects an OpenAI-compatible endpoint such as LM Studio, OpenRouter, or another compatible local or remote server.
- Prompt templates and runtime controls are editable in Prompt Lab. Reference, visual, and rolling-context instructions are attached only when active for a request.
- Settings are stored in browser local storage for convenience.
- Jobs are persisted to `data/jobs.json`, and unfinished translation jobs are restored as paused on startup.
- Review imports detect and ignore AI SubContext's own branded footer subtitle automatically.

- AI SubContext was developed with inspiration from Bazarr workflows and [LavX/ai-subtitle-translator](https://github.com/LavX/ai-subtitle-translator).
