# Bilingual stop calls

The compiler matches platform codes in the packed city and metro to © [HSL](https://www.hsl.fi/hsl/avoin-data), GTFS 12 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It adapts abbreviations and punctuation for speech and keeps the original Finnish and Swedish labels for captions. The [voice guide](voices.md) records the source models and rights.

Each MP3 contains the Finnish name, a short pause and the Swedish name. Shared names reuse one recording across tram and metro platforms. The 2.0 city has 395 platform codes and 192 distinct bilingual calls, including both directions at all 16 Metro stations. Aalto Metro uses the unabbreviated Swedish display name; only the two matching GTFS platform IDs may use the feed abbreviation during validation. In the game the platform code comes from the next scheduled stop in the current direction.

## Rebuild and verify

Render with Python 3.12+ (tested on 3.14.7), Supertonic 1.3.1, ONNX Runtime 1.32.0, NumPy 2.5.5 and FFmpeg 7.1.1. Use the independent Supertonic 3 female F1 style in both languages with language selection per phrase. Download the files in [clearassets.json](../score/stops/clearassets.json) from [the pinned model revision](https://huggingface.co/Supertone/supertonic-3/tree/3cadd1ee6394adea1bd021217a0e650ede09a323) to `.local/clear/model`; the renderer verifies their digests and never downloads weights. Provide the exact release map and matching HSL source. Keep model weights, intermediate inventories and old masters private.

```sh
PY=.local/clear/env/bin/python
set -- .local/sources/hsl/hsl.zip web/city/paths.rc
"$PY" -B score/stops/clear.py "$@" --metro web/city/metro.rc --out .local/clear-take
```

Never overwrite the existing encounter inventory or alter the timing logic for a voice-only refresh. Check the new stop inventory against both route packs, validate all mono MP3s and audition both languages before replacing the packaged stop assets. The game credits disclose that the announcements are synthetic and retain HSL attribution for stop names. Follow the [installation check](voices.md#install-the-reviewed-speech-locally) after reviewing the recordings.

## Playback checks

```sh
.venv/bin/python -B qa/speech_playback.py
.venv/bin/python -B qa/speech_playback.py --phone
.venv/bin/python -B qa/speech_playback.py --webkit
.venv/bin/python -B qa/metro_speech.py
```

The game offers independent levels for vehicle sounds, music and speech. Riders can switch off stop names, street voices and captions separately. See [playback](speech-playback.md) for triggering, muting and cancellation.
