# Helsinki by rail

The combined local film follows line 15 to Espoo and catches line 12 at sunset. At 00:51.9 it cuts from Kruunuvuorensilta to Rautatientori. Walk through the street entrance, ride a moving escalator, join the M300 and watch the tunnel open onto Kalasatama. The 37 takes run at normal speed. Cuts skip time and distance. The final cab reveal holds for 9.6 seconds.

Keep the original [West to Espoo](../espoo/README.md) frames and `running.f32` in `build/espoo`. Build the game with the ten-station pack, score and replacement announcements. Install the [metro capture dependencies](../metro/README.md). The editor uses fresh Metro frames, the same speech files as the game, and game sound rendered from the new motion. A four-second crossfade carries the two scores across the cut.

```sh
node_modules/.bin/tsc --ignoreConfig --strict --target es2023 --module nodenext --rootDir . --outDir build/journey media/film/metro/live.mts media/film/metro/sound.mts
.venv/bin/python -B media/film/journey/capture.py
.venv/bin/python -B media/film/journey/cut.py
.venv/bin/python -B media/film/journey/cut.py --verify
```

Pass `--web` to the capture command for a separately built client. Run with `--proof 3` for a quick contact sheet. Giving just the names `stairs belt hall` recaptures the three walking shots. The camera approaches the Rautatientori entrance using forward input, rides the first flight and reaches the platform through the final landing. Keep the platform visible behind the foot of the escalator. The old staircase used to fill the doorway with a dark panel four metres from the platform.

The 15 December edit runs 117 seconds at 30 fps. Both exports decoded 3,510 frames, measured −16 LUFS and peaked at −1.8 dBTP. Correlation with the Aalto-yliopisto and Kalasatama calls was 0.978 and 0.983 respectively. The landing sequence had no blocked opening across 93 frames. Visual checks used sampled frames and a contact sheet. Physical phone playback and native pronunciation remain unverified.

The master, 720p copy, poster, contact sheet and log stay in local `build/journey`. Keep all media out of Git and Sites.
