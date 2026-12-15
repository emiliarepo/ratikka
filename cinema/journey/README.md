# Helsinki by rail

The combined local film follows line 15 to Espoo, catches line 12 at sunset and joins an M1 at Rautatientori. At 1:20 the picture cuts from Kruunuvuorensilta to the square. A four-second crossfade carries the two scores across the cut. The opening and final credits each appear once.

Use the original directed takes and stereo masters from [West to Espoo](../espoo/README.md) and [Into daylight](../metro/README.md). Those captures predate the walkable entrances and the new driving desk. Their gameplay cuts skip time and distance. Keep both sets of takes under their original build directories. Install the matching speech clips for verification.

```sh
.venv/bin/python -B cinema/journey/cut.py
.venv/bin/python -B cinema/journey/cut.py --verify
```

The first command writes a 1080p master, a 720p copy, a poster and a contact sheet in `build/journey`. The second checks both existing exports. Both commands decode every frame and check the audio mix and the two station calls against the installed clips.

The 15 December edit runs 176 seconds at 30 fps. Both exports decoded 5,280 frames, measured −16 LUFS and peaked at −1.6 dBTP. Correlation with the Aalto-yliopisto and Kalasatama clips was 0.954 and 0.982 respectively. Preview frames were inspected. Physical phone playback and native pronunciation remain unverified. Keep all media local.
