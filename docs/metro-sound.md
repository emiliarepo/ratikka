# Check the M300 sound

Use a compiled city with `web/city/metro.rc` and the installed bilingual speech pack.
Run these commands at the repository root.

```sh
npm run build
METRO_FILE=web/city/metro.rc node --test tests/metro-sound.test.mjs tests/metro-service.test.mjs tests/speech.test.mjs
.venv/bin/python qa/metro_sound.py
```

The Node tests follow both directions of the first scheduled trips at 15 and 60 Hz.
Check for one call per leg and one warning per dwell. A passenger who boards mid-dwell hears
the warning as the doors start closing. Set `manualDoors` while driving so the scheduled
departure cannot trigger a warning when the driver holds the doors open.

The browser check plays each station name through the shared speech player in headless Chromium.
It checks the speech signal, caption and cancellation. The metro matches Finnish names in the
speech index because a tram and a metro platform can share a name with different stop codes.
Missing clips stay silent. The effects fade under speech.

Listen to `metro-60.wav`, `cab-60.wav` and `platform-60.wav` under `.local/captures/`.
These local excerpts contain the departure, part of the tunnel run and arrival.
The effects use oscillators, seeded noise and two synthetic stereo impulse responses.
The M300 sound is an interpretation. No recorded train or station audio is required.

Compare the printed peak as a fraction of full scale and the one-second stereo RMS levels
in dBFS. The 48 kHz offline test gives the line 12 X54 mix and the M300 the same speed,
curvature, doors and acceleration on the first Kamppi to Rautatientori leg. It runs each
at unity volume without speech. The final four seconds test host mute, restored volume,
silence and disposal. The tram keeps running as a reference.

## Replay installed M300 calls

After the build above, run `.venv/bin/python qa/metro_speech.py` with the five-station
city, local music and speech packs, and Playwright Chromium installed. The replay starts
trips from the menu at 15 Hz on desktop and 60 Hz at 390 × 844. It checks each next-stop
label, bilingual caption and MP3 request, then samples the metro limiter with effects off.
It also checks pause, live mute, speech controls, manual door warning scheduling, cab
playback and a delayed request across journeys.

The replay advances the client clock, skips GPU draws and silences the browser output.
It measures signal presence, not pronunciation or speaker loudness. Live preference
changes use the game's settings handler while the train is moving.
