# Next stop announcements

Local build for the 15 December 2026 request. Announce each upcoming stop in Finnish and then Swedish on every playable tram line, including both directions of 15, and on the five-station metro corridor. One fictional announcer uses the stock Supertonic 3 F2 preset in both languages. These are isolated place names, without a chime, a sentence introducing the stop or a recording of an operator. The game controls playback.

**Display this before playback**

> Announcements and street voices are AI-generated. Kuulutukset ja kohtaamisten puhe on tuotettu tekoälyllä. Utropen och rösterna är AI-genererade.

## Names and sources

Credit **© [HSL](https://www.hsl.fi/hsl/avoin-data) 2026-12-12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. Selected tram and metro stops and adapted names for speech. See the [GTFS acquisition record](hsl.md) for the feed version, archive hash and service week. Preserve those links and the adaptation notice with the release.

Each packed stop ID must match the feed's code and Finnish name. Swedish comes from the same feed’s translations by Finnish field value. Eteläranta (Södra kajen), Kalevankatu (Kalevagatan) and Vihdintie (Vichtisvägen) use the stop description translation because the name translation is absent. All match the packed Swedish labels. Lahdenpohja, Tilkka and Vermo have identical spellings and still receive two readings. Missing translations fail the build.

[Reading overrides](../score/stops/readings.json) expand abbreviated names and numbers. The [builder](../score/stops/announce.py) drops the metro symbol, separates slash names and speaks directional qualifiers after a comma. These are editorial readings. The original HSL names remain in the manifest. Hakaniemi and Hakaniemi (M) retain separate entries. Recheck the overrides against the names in any future feed.

| Input | Directions | Stop calls | Distinct pairs | SHA-256 of paths.rc |
| --- | ---: | ---: | ---: | --- |
| Released | 30 | 626 | 144 | 42937d35bf14d2f1847c13ad4b4b8b354d1406a45b4e4f4d580895e6b5ff4d33 |
| With line 15 | 32 | 694 | 178 | 2f8cd73a3ecb3851cb9923b13e924cb27a4b956c9c3b374dcfba7016c8b8cc6a |

## Speech rights and provenance

Credit “Speech generated locally with Supertone Supertonic 3.” The [pinned model licence](https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE) §6 leaves output rights unclaimed subject to its terms. Attachment A(e) requires express disclosure and (g) prohibits unauthorised impersonation. The [source inventory](../score/voices/sources.sha256) pins the licence, model and F2 preset. See the [voice audit](voices.md#rights-and-credits) for scope and limits. No custom embedding, real person's identity, reference audio or Piper output is used. Individual training releases have not been independently established. Distribute only generated audio and its metadata. Keep the listener notice visible and retain the licence evidence with the build records.

## Rebuild and verify

Use the [voice environment and model fetch](voices.md#make-an-audition) at the repository root. Set CITY to the local city directory with all 32 tram directions and the packed metro. Use `--reuse` with the reviewed private manifest and clips to render only new names. It checks existing prompts and MP3 hashes before generation. Omit it for a full rebuild that replaces the local takes.

```sh
PY=.local/voices/env/bin/python
set -- .local/sources/hsl/hsl.zip "$CITY/paths.rc"
nice -n 15 "$PY" -B score/stops/announce.py "$@" --metro "$CITY/metro.rc" --reuse
"$PY" -B score/stops/test_announcements.py "$@" "$CITY/metro.rc"
```

With no arguments the test runs the reading checks only. The full check decodes each MP3 and checks both networks against the feed. It verifies hashes, exact names by code, language order in the prompts, duration, signal in each half, quiet edges, a silent break and peak headroom. It cannot certify pronunciation.

Use only the files listed in `.local/stops/manifest.json`. Each object in `clips` holds an ID (the lowest tram code for that pair, otherwise the lowest metro code), all codes, fi and sv labels, ordered prompts, seed, relative path, duration and fiEnd in seconds, and SHA-256. Match by code and labels. The manifest also records the source, renderer and readings hashes. Each language uses ten inference steps at speed 1.0, seeded from the ID. The 44.1 kHz signals have independent gain limits and a 200 ms silent insert before encoding together as mono 24 kHz MP3 at 56 kb/s. Retain the reviewed output hashes because different runtimes can produce different takes.

## Local check, 15 December 2026

The combined inventory covers 379 platform codes with 184 bilingual clips. Both platforms at each metro station use the same recording.

| Platforms | Finnish | Swedish label | Clip |
| --- | --- | --- | --- |
| H0014, H0015 | Ruoholahti | Gräsviken | H0014 |
| H0016, H0017 | Kamppi | Kampen | H0016 |
| H0018, H0019 | Rautatientori | Järnvägstorget | H0342 |
| H0020, H0021 | Helsingin yliopisto | H:fors universitet | H0020 |
| H0022, H0023 | Hakaniemi | Hagnäs | H0251 |
| H0024, H0025 | Sörnäinen | Sörnäs | H0024 |
| H0026, H0027 | Kalasatama | Fiskehamnen | H0026 |
| H0028, H0029 | Kulosaari | Brändö | H0028 |

The [eastern inventory checks](../score/stops/metro-inventories.md) cover the last three additions. Adding Kulosaari preserved all 200 earlier speech files byte for byte.

The voice says “Helsingfors universitet”. The first Gräsviken take obscured the r. After auditioning four variants, we used “Gräs-viken” in the Swedish prompt to make it clearer. The new Ruoholahti call lasts 2.231 seconds. Two builds from the previous three-station inventory produced identical manifests and MP3 hashes. The Hakaniemi call reuses the tram recording. Both terminal calls were auditioned in isolation. All 180 previous announcements and 17 encounter MP3s matched their original bytes and reviewed hashes.

To verify the installed package after committing the updated [receipts](../score/speech.json), run `python3 score/speech.py` and `python3 -c 'from scripts.package_site import speech; assert len(list(speech("HEAD"))) == 199'`. This checks 198 recordings and the index against the selected commit.

In the earlier tram-only check, all 178 clips decoded and covered 363 distinct platform codes across both inputs. The MP3s total 3,278,176 bytes. Measured duration was 1.616–3.570 seconds, maximum decoded peak 0.773 of full scale and RMS per language 0.058–0.082 including the edges. The gap between samples above 0.01 amplitude across the join measured 0.361–0.749 seconds, including the model's own pauses.

Listening included Rautatientori, Hakaniemi, Nihti, Korkeasaari, Yliskylän keskusta, Itäkeskus, Keilaniemi, both Linnanmäki qualifiers, Lahdenpohja and Tilkka. The first Aalto-yliopisto take swallowed the start of yliopisto. A space in the Finnish prompt made the vowel clearer. Swedish delivery can sound Swedish from Sweden, especially on Finnish place names. This is a sample review in isolation. Native-speaker review and listening against tram noise remain open.

For the optional player build, follow the [reviewed speech installation](voices.md#install-the-reviewed-speech-locally). The public index keeps only the ID, platform codes, original Finnish and Swedish names and duration for each stop.

## Playing announcements in the game

The first audible line after leaving a platform is the next public stop in Finnish and Swedish. The trigger normally lies 16 m past the departure marker, or a quarter of a short interval. It requires forward motion and at least 12 m remaining to the stop. It skips terminal connectors. Changing the journey resets the call history. A PA call interrupts nearby conversation.

Sound settings control speech level, next stops, nearby voices and captions. The start screen and About identify the synthesized voices. Captions reproduce the bilingual stop names and the English meaning of local dialogue. Speech is optional on local builds that lack the recordings.

After installing the [reviewed recordings](voices.md#install-the-reviewed-speech-locally), run the browser checks from the repository root.

```sh
.venv/bin/python -B qa/speech_playback.py
.venv/bin/python -B qa/speech_playback.py --phone
.venv/bin/python -B qa/speech_playback.py --webkit
```

The expanded build exercised line 12 cab and line 15 saloon views in both directions. Each run checked 15 and 60 Hz simulation steps, four English, Finnish or Swedish performances, captions, mute and pause. Chromium desktop, Chromium phone emulation and desktop WebKit all produced audible output without digital clipping in the sampled intervals. This checks mixed samples and cue selection. Human judgments of pronunciation and intelligibility against street noise remain open.
