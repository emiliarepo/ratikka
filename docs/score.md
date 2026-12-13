# Music for RATIKKA

Local masters, 14 December 2026. The owner asked for a menu theme and calm background music that leaves space for the journey. Each piece ends on its own. Leave silence between pieces and check announcement intelligibility in the game.

| Local MP3 | Title | Decoded duration | Integrated loudness | True peak | Loudness range |
| --- | --- | ---: | ---: | ---: | ---: |
| `menu.mp3` | Kesä jää ikkunaan | 2:03.260 | −19.0 LUFS | −3.9 dBTP | 5.5 LU |
| `bay.mp3` | Selkävesi | 1:52.480 | −23.0 LUFS | −6.0 dBTP | 6.4 LU |
| `city.mp3` | Kivijalkojen välissä | 1:46.050 | −23.0 LUFS | −6.2 dBTP | 5.3 LU |
| `night.mp3` | Yövuoro | 2:00.330 | −23.0 LUFS | −9.3 dBTP | 6.9 LU |

**Kesä jää ikkunaan** opens with a rising fourth and a step. The piano comes back down across the bar line. A second voice picks up those intervals on plucked strings, and the middle section brings the bass and bowed voices forward. The final statement stays over a suspended harmony until the low D arrives.

**Selkävesi** gives the open fifths to a small wire-strung instrument. The bass moves beneath the spaces between plucks. **Kivijalkojen välissä** walks in five, with short bass notes and a piano part that often waits until after the downbeat. **Yövuoro** stretches a descending third over long overlapping swells, moving from E minor towards E major.

## Render and verify

From the repository root with the project Python environment installed, run

```sh
nice -n 10 .venv/bin/python score/render.py
.venv/bin/python score/check.py
```

Pass one or more track keys to render a subset, for example `score/render.py menu night`. The output directory is `.local/score/`. Keep MP3s and intermediate audio out of Git. The renderer runs one piece at a time without an audio device. The tested toolchain uses Python 3.14.7, NumPy 2.5.5, SciPy 1.18.1 and FFmpeg 7.1.1 with libmp3lame and ffprobe under `/usr/local/bin`.

The note scores in [render.py](../score/render.py) and [journeys.py](../score/journeys.py) are original. Each bar has its own duration in seconds. A note token specifies onset in beats, pitch or chord, held beats and touch. [studio.py](../score/studio.py) synthesizes all audio, including the key and finger sounds and stereo room, from seeded numerical models. There are no external compositions, samples, instrument libraries or impulse responses.

The masters use 32 kHz stereo at 160 kb/s. Gain is constant within each piece. [check.py](../score/check.py) measures the encoded tracks with FFmpeg EBU R128 and checks metadata, duration after removal of encoder padding, loudness, peak headroom, stereo correlation and the last second of each tail. Targets are −19 LUFS for the menu and −23 LUFS for travel, each within 1 LU. The table gives measured values. Listening in context, particularly against announcements and vehicle sounds, remains open.
