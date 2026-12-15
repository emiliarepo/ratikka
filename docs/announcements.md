# Bilingual stop calls

The compiler matches platform codes in the packed city and metro to © [HSL](https://www.hsl.fi/hsl/avoin-data), GTFS 12 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It adapts abbreviations and punctuation for speech and keeps the original Finnish and Swedish labels for captions. The [voice guide](voices.md) records the source models and rights.

Each MP3 contains the Finnish name, a short pause and the Swedish name. Shared names reuse one recording across tram and metro platforms. The ten-station city has 383 platform codes and 186 distinct bilingual calls. Decoded calls span 1.621 to 4.108 seconds. In the game the platform code comes from the next scheduled stop in the current direction.

## Rebuild and verify

Use the [voice environment and model fetch](voices.md#make-an-audition). A full render replaces local takes. Keep a copy of the previous private inventory before replacing it.

```sh
PY=.local/voices/env/bin/python
set -- .local/sources/hsl/hsl.zip web/city/paths.rc
"$PY" -B score/stops/announce.py "$@" --metro web/city/metro.rc
"$PY" -B score/stops/test_announcements.py "$@" web/city/metro.rc
```

For a route extension with unchanged voices, append `--reuse` to the render command. Reuse verifies the model inventory and every retained prompt and clip against its recorded hash. Keep the original HSL attribution with the game. Follow the [installation check](voices.md#install-the-reviewed-speech-locally) after reviewing the recordings.

## Playback checks

```sh
.venv/bin/python -B qa/speech_playback.py
.venv/bin/python -B qa/speech_playback.py --phone
.venv/bin/python -B qa/speech_playback.py --webkit
.venv/bin/python -B qa/metro_speech.py
```

The game offers independent levels for vehicle sounds, music and speech. Riders can switch off stop names, street voices and captions separately. See [playback](speech-playback.md) for triggering, muting and cancellation.
