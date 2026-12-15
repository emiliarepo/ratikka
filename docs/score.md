# Music for RATIKKA

Local masters, 15 December 2026. The requested second collection adds 7 min 58.14 s, bringing the local score to 15 min 40.26 s. Publication is pending. The owner asked for a menu theme and calm background music that leaves space for the journey. Each piece ends on its own. Leave silence between pieces and check announcement intelligibility in the game.

| Local MP3 | Title | Decoded duration | Integrated loudness | True peak | Loudness range |
| --- | --- | ---: | ---: | ---: | ---: |
| `menu.mp3` | Kesä jää ikkunaan | 2:03.260 | −19.0 LUFS | −3.9 dBTP | 5.5 LU |
| `bay.mp3` | Selkävesi | 1:52.480 | −23.0 LUFS | −6.0 dBTP | 6.4 LU |
| `city.mp3` | Kivijalkojen välissä | 1:46.050 | −23.0 LUFS | −6.2 dBTP | 5.3 LU |
| `night.mp3` | Yövuoro | 2:00.330 | −23.0 LUFS | −9.3 dBTP | 6.9 LU |
| `dawn.mp3` | Aamun puolella | 1:58.160 | −19.0 LUFS | −4.5 dBTP | 5.5 LU |
| `arcade.mp3` | Holvikäytävä | 1:49.430 | −23.0 LUFS | −6.6 dBTP | 4.4 LU |
| `lamps.mp3` | Viimeiset valot | 2:00.480 | −22.9 LUFS | −9.8 dBTP | 4.8 LU |
| `ferry.mp3` | Lautan vana | 2:10.070 | −23.0 LUFS | −5.5 dBTP | 6.3 LU |

**Kesä jää ikkunaan** opens with a rising fourth and a step. The piano comes back down across the bar line. A second voice picks up those intervals on plucked strings, and the middle section brings the bass and bowed voices forward. The final statement stays over a suspended harmony until the low D arrives.

**Selkävesi** gives the open fifths to a small wire-strung instrument. The bass moves beneath the spaces between plucks. **Kivijalkojen välissä** walks in five, with short bass notes and a piano part that often waits until after the downbeat. **Yövuoro** stretches a descending third over long overlapping swells, moving from E minor towards E major.

**Aamun puolella** answers a falling sixth with two steps up. In the middle of the waltz, plucked bass takes the downbeat and the piano drops an octave. The return passes through B-flat minor on its way home to F.

**Holvikäytävä** moves the long step in a seven-beat measure from front to back as the piano takes over from wire strings. **Viimeiset valot** holds G above a descending bass, then moves the upper voice into the low strings. **Lautan vana** climbs by thirds in two broad pulses. A quiet plucked reply becomes the lead in the third phrase.

## Render and verify

From the repository root with the project Python environment installed, run

```sh
nice -n 10 .venv/bin/python score/install.py
.venv/bin/python qa/soundtrack.py
```

For a work-in-progress subset, run `score/render.py menu night`. The output directory is `.local/score/`. Keep MP3s and intermediate audio out of Git. The renderer runs one piece at a time without an audio device. The tested toolchain uses Python 3.14.7, NumPy 2.5.5, SciPy 1.18.1 and FFmpeg 7.1.1 with libmp3lame and ffprobe under `/usr/local/bin`.

The note scores in [render.py](../score/render.py) and [journeys.py](../score/journeys.py) are original. Each bar has its own duration in seconds. A note token specifies onset in beats, pitch or chord, held beats and touch. [studio.py](../score/studio.py) synthesizes all audio, including the key and finger sounds and stereo room, from seeded numerical models. There are no external compositions, samples, instrument libraries or impulse responses.

The masters use 32 kHz stereo at 160 kb/s. Gain is constant within each piece. [check.py](../score/check.py) measures the encoded tracks with FFmpeg EBU R128 and checks metadata, duration after removal of encoder padding, loudness, peak headroom, stereo correlation and the last second of each tail. Targets are −19 LUFS for the menu and −23 LUFS for travel, each within 1 LU. The table gives measured values. Listening in context, particularly against announcements and vehicle sounds, remains open.

## Playing the score

The start screen starts unmuted on a fresh install and tries to play immediately. If the browser requires a gesture, the first interaction enables Web Audio. The speaker toggles and remembers mute. Settings → Sound offers a player for all eight pieces on the title screen, independent tram and music levels, and a master fader. Set Music on journeys to Off for city sounds only during play. The default has 48 to 87 seconds of city sound before the first track, then 160 to 312 seconds between pieces. Often shortens those gaps. Each scene has a pair of pieces. Night takes precedence over water, with streets as the daytime inland default. The first journey pick is random within the pair. The last journey recording stays out of the next draw across trips when both recordings are available. Titles alternate starting with Kesä jää ikkunaan. A manual preview counts once it starts. Only the chosen track is fetched. A piece can finish while the scenery changes. The schedule follows audio time and stops on pause. Door movements and the bell briefly lower music gain.

Use FFmpeg and ffprobe on PATH. The installer renders missing or changed masters, verifies decoded files and records source and output digests under the ignored score folder. It only copies the eight pieces to the game's local audio directory. The desktop and site packages verify the digests against the requested commit. All original compositions remain outside of the geographic database.

For the first collection, Chromium on the host GPU, emulated portrait touch and Playwright WebKit all decoded four stereo tracks, suspended and resumed the shared context, and responded to the controls. Peak sampled game mix levels in a short rainy cab and bell test were 0.152, 0.162 and 0.137. These samples are instrumentation, not a listening evaluation or an upper bound on the master signal. The test silences its own destination and leaves the system volume alone.

The second collection passed local desktop Chromium, emulated touch and WebKit playback with all eight tracks, mute, pause, return to title and bell ducking. The sampled rainy cab mix peaked at 0.1375 on desktop. A physical phone remains untested.
