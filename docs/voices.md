# Encounter voices

Local audition on 15 December 2026. The owner asked for several downloadable voices, especially Finnish, then more English for variety and some Swedish. The [cast sheet](../score/voices/lines.tsv) covers 17 existing neighbourhood miniatures with seven Finnish, seven English and three Swedish lines. Each has a stop, role, cue and English caption. No model, sample, clip or player change ships in this commit.

**AI-generated speech.** Show the following clearly to listeners before playback, including in any public build. Metadata alone is easy to miss.

> Encounter voices are AI-generated. Kohtaamisten puhe on tuotettu tekoälyllä. Rösterna är AI-genererade.

## Make an audition

Tested on Apple Silicon with Python 3.14 and FFmpeg 7.1.1 with libmp3lame. From the repository root, review the licences below before downloading. The four model packages together take about 590 MB plus the isolated Python environment. Fetch is explicit. It reuses matching files, retries transfers and stops on a checksum mismatch. Move a damaged file aside before retrying. All pinned files downloaded successfully here.

```sh
python3 -m venv .local/voices/env
.local/voices/env/bin/python -m pip install -r score/voices/requirements.txt
python3 score/voices/render.py fetch
python3 score/voices/render.py verify
nice -n 15 .local/voices/env/bin/python score/voices/render.py render
.local/voices/env/bin/python -B score/voices/test_voices.py
afplay .local/voices/audition.mp3
```

Rendering uses local CPU ONNX sessions with two compute threads and one inter-op thread. No sample, account or network is needed after installation and fetch. [Source hashes](../score/voices/sources.sha256) cover weights, presets, configs, cards and the Supertonic licence. The [renderer](../score/voices/render.py) pins both repository revisions and maps file names to source URLs. The inventory records script and source-list hashes, cast settings, duration, rate and separate audio SHA-256 values. Preserve the actual reviewed files alongside that inventory. Inference and MP3 output can vary with platform or runtime, especially the stochastic Piper comparison.

## Listen and edit

The private montage starts with “Helsinki. Käpylä, Katajanokka ja Hakaniemi.” in Harri, F2 and M3, then the same otter line in Kristin and LJ, then all scenes in sheet order. Harri has noticeable pauses and a rougher sound. F2 and M3 keep the names connected more naturally. Kristin draws out the words and LJ sounds brighter. The Supertonic otter take sounds conversational. The podium and dragon deliveries are more restrained than their exclamation marks suggest. The Swedish takes are intelligible, with no assurance of a Finland-Swedish accent. Ask a local listener to check pronunciation in street ambience before choosing final takes.

1. Add a UTF-8 tab-separated row. Use an existing street role followed by `-fi`, `-en` or `-sv`. Start the scene field with the stop code. Cue is seconds after first proximity, once per scene. Keep dialogue short, spell out numbers and read the subtitle against the action. Translate the sense into English.
2. Pick an included F1–F5 or M1–M5 preset. Change punctuation, the integer noise seed or speed (0.8–1.2, higher is faster) to audition a new delivery. These are fixed voices without an emotion control. Avoid adjacent repetitions. Re-render and test. Rendering replaces local takes, so save favourites outside the output directory first.
3. Listen to both formats. Check first consonants, final syllables, place names, pacing, emotion and intelligibility against tram noise. The renderer removes up to 240 ms of lead and 250 ms of tail with a guard around speech. It targets 0.08 RMS with a 0.8 peak ceiling before encoding. Tests decode both mono formats, validate hashes, reject clipping and check the 1–3 second window. The first reviewed set spans 1.112–2.227 seconds.
4. Use only `.local/voices/inventory.json` entries and corresponding `clips/<id>.mp3` (96 kb/s) for player integration. Keep the 44.1 kHz PCM16 WAV masters local. Never glob the directory, which can retain older takes. Keep `comparison/` and both montage files private. No automatic publication.

## Rights and credits

- **Scene candidates** use [Supertone Supertonic 3](https://huggingface.co/Supertone/supertonic-3/tree/3cadd1ee6394adea1bd021217a0e650ede09a323), including only the publisher's ten bundled presets. [OpenRAIL-M](https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE) §6 leaves output rights unclaimed subject to the terms. Attachment A(e) requires express machine-generation disclosure and (g) prohibits unauthorised impersonation. These fictional lines use no reference voice or custom embeddings. The publisher offers these presets for inference under the package licence. The card does not identify individual performers or give a complete corpus or speaker-release ledger. No independent rights to the underlying recordings are assumed. Use only the generated dialogue with disclosure, never claim a real speaker’s participation. Recheck current terms and version before release. Model redistribution or hosted synthesis would trigger separate obligations under §§4–5.
- **Listening only** for all Piper comparisons. [Harri medium](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/fi/fi_FI/harri/medium/MODEL_CARD) uses Kyubyong Park’s [Finnish CSS10](https://www.kaggle.com/datasets/bryanpark/finnish-single-speaker-speech-dataset), one LibriVox volunteer, CC0, with a CC0 Flemish rdh base. Harri low is the same speaker with a different training chain. [Kristin](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/en/en_US/kristin/medium/MODEL_CARD) uses one LibriVox reader and [LJ](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/en/en_US/ljspeech/medium/MODEL_CARD) uses [LJ Speech](https://keithito.com/LJ-Speech-Dataset/). Both were trained from scratch and [Bryce Beattie](https://brycebeattie.com/files/tts/) lists public-domain voices. [Piper's training-chain audit](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md) includes all three. Its [licensing guidance](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md) distinguishes dataset terms from model grants. No separate speaker permission for portrayal or explicit game output licence verified. The repository MIT tag alone cannot establish those.
- Skipped [Asmo Koskinen's Finnish Piper](https://huggingface.co/AsmoKoskinen/Piper_Finnish_Model) because of cloned training speech and noncommercial terms, [MMS Finnish](https://huggingface.co/facebook/mms-tts-fin) because of noncommercial terms and [Zundanen](https://huggingface.co/Zundanen/finnish-normal-vits) because of character and database restrictions.
- Local tools only. [Supertonic SDK](https://pypi.org/project/supertonic/1.3.1/) and [ONNX Runtime](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) use MIT. [Piper](https://github.com/OHF-Voice/piper1-gpl) uses GPL-3.0-or-later and includes eSpeak NG. [FFmpeg](https://ffmpeg.org/legal.html) licensing depends on the build. No tools, dependencies or weights go to the client. Suggested credit alongside the disclosure is “Speech generated locally with Supertone Supertonic 3. Original dialogue by the RATIKKA team.”

## Install the reviewed speech locally

Ordinary builds need no speech inputs. To enable speech, restore the two private inventories and their listed MP3s under `.local/voices` and `.local/stops`. Run `python3 score/speech.py` from the repository root. It uses the Python standard library and never downloads or renders speech. It installs 181 [bilingual announcements](announcements.md) and 17 encounter lines. Show the AI notices and credit Supertone Supertonic 3 and © HSL 2026-12-12, CC BY 4.0, with the name adaptations and links documented above and in the announcement notes.

The installer writes `web/audio/speech/index.json` last. Version 1 has `stops` and `voices` arrays. Look up a stop by platform code in `codes` and check its Finnish and Swedish labels. Use the row ID for the filename under `stops/` or `voices/`. Cue and duration are seconds. The package script checks source files and installed bytes against the [reviewed SHA-256 values](../score/speech.json) in the selected commit. A missing speech directory or a revision before the inventory omits speech. Partial installs fail. Move the entire generated directory outside the web root to disable speech.

To replace a take, preserve the current private inputs first. Follow the audition and announcement rebuild procedures. Run both decoder checks and listen to changed lines in context. After review, generate a candidate list without changing the approved hashes.

```sh
python3 -c 'import json; from score.speech import ROOT, review; print(json.dumps(review(ROOT), indent=2))' > .local/speech-candidate.json
diff -u score/speech.json .local/speech-candidate.json
```

Check every changed digest against the reviewed audio, labels, cast sheet and source revisions. Update the tracked digest list and exact generated paths in `.gitignore` together. Keep the inventories, models, masters, comparisons and audio outside Git. Run the installer again and test with `python3 -m unittest discover -s tests -p test_speech.py` and `python3 qa/check_ignores.py`.
