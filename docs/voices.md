# Voices and recordings

Street encounters use local Piper voices. Stop announcements use the separate synthetic Supertonic 3 F1 voice, selected for Finnish and Swedish. The speech package contains MP3s and a lookup index. Models, training data and synthesis tools stay outside the web build.

## Make an audition

For playback, [install the reviewed package](#install-the-reviewed-speech-locally). Rebuilding the full audition is currently blocked. Run `python3 score/voices/test_voices.py` to reproduce the first failure. The [renderer](../score/voices/render.py) rejects the underscores in the voice name for `filmreel-en`. The [input ledger](../score/voices/sources.sha256) also lacks pins for `en_GB-northern_english_male-medium`, `en_GB-alba-medium` and `en_US-amy-medium`.

Once the cast checks pass, install FFmpeg and use a Python with wheels for the [locked versions](../score/voices/requirements.txt).

```sh
python3 -m venv .local/voices/env
PY=.local/voices/env/bin/python
"$PY" -m pip install -r score/voices/requirements.txt
"$PY" score/voices/render.py fetch
"$PY" score/voices/render.py verify
"$PY" score/voices/render.py render
"$PY" score/voices/test_voices.py
```

[The cast sheet](../score/voices/lines.tsv) lists each role, language, text, speed and pitch. The renderer writes one line per encounter, with local WAV masters, compressed takes, an audition montage and an inventory. It trims leading and trailing silence with guards around quiet consonants. Check place names, pacing and intelligibility against vehicle noise. Decoder tests verify clip integrity and level, but cannot assess pronunciation. Native-speaker review remains open.

## Rights and credits

The [input ledger](../score/voices/sources.sha256) pins the model cards, weights and configs at [revision 58a8b94](https://huggingface.co/rhasspy/piper-voices/tree/58a8b9408e89ae616f72cdef2df05ebce43aa58d). The build uses the medium variants. The cards describe the source corpora. No character purports to be a particular speaker.

- Finnish uses [Harri](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/fi/fi_FI/harri/medium/MODEL_CARD). Its training data is listed as CC0.
- Swedish uses [NST](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/sv/sv_SE/nst/medium/MODEL_CARD). The [National Library of Norway](https://www.nb.no/sprakbanken/en/resource-catalogue/oai-nb-no-sbr-17/) lists the Swedish speech corpus under CC0.
- The ledger covers Joe, Kristin, LJSpeech and Mike for English. See the [English voice cards](https://huggingface.co/rhasspy/piper-voices/tree/58a8b9408e89ae616f72cdef2df05ebce43aa58d/en/en_US) for the public-domain and CC0 corpora and training details.

[Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md) and ONNX Runtime run locally. Recheck [commercial use guidance](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md), the cards and source terms before substituting a voice or distributing an engine. The previous Supertonic 3 recordings remain subject to [their original terms](https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE). Keep the original notice with those older editions. The current stop inventory uses a new independent F1 performance, subject to the same original model terms. It is not a recording or clone of the HSL PA speaker.

## Install the reviewed speech locally

Ordinary builds need no speech inputs. To enable speech, restore the two private inventories and their listed MP3s under `.local/voices` and `.local/stops`. Run `python3 score/speech.py` from the repository root. It uses the Python standard library and never downloads or renders speech. It installs 192 [bilingual announcements](announcements.md) and the existing encounter inventory. The game and trailers use the same masters. Keep the HSL credit and the adapted name records with the data release.

The installer writes `web/audio/speech/index.json` last. Version 1 has `stops` and `voices` arrays. Look up a stop by platform code in `codes` and check its Finnish and Swedish labels. Use the row ID for the filename under `stops/` or `voices/`. Cue and duration are seconds. The package script checks source files and installed bytes against the [reviewed SHA-256 values](../score/speech.json) in the selected commit. A missing speech directory or a revision before the inventory omits speech. Partial installs fail. Move the entire generated directory outside the web root to disable speech.

To replace a take, preserve the current private inputs first. Follow the audition and announcement rebuild procedures. Run both decoder checks and listen to changed lines in context. After review, generate a candidate list without changing the approved hashes.

```sh
python3 -c 'import json; from score.speech import ROOT, review; print(json.dumps(review(ROOT), indent=2))' > .local/speech-candidate.json
diff -u score/speech.json .local/speech-candidate.json
```

Check every changed digest against the reviewed audio, labels, cast sheet and source revisions. Update the tracked digest list and exact generated paths in `.gitignore` together. Keep the inventories, models, masters, comparisons and audio outside Git. Run the installer again and test with `python3 -m unittest discover -s tests -p test_speech.py` and `python3 qa/check_ignores.py`.
