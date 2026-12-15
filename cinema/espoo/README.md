# West to Espoo

An 84-second gameplay film for [RATIKKA](https://ratikka.emiliarepo.dev/). The only speech is an **AI-generated Finnish and Swedish stop announcement**. The first shot discloses this before the voice plays. Retain the notice if recutting.

## Reproduce the cut

Use the expanded 1.4.0 tram build from this checkout with its matching 32-route `web/city`, local `web/audio/tracks/dawn.mp3` and `web/audio/speech/stops/E0772.mp3`. See [rebuilding](../../docs/rebuilding.md), [score](../../score/) and [speech playback](../../docs/speech-playback.md). The recorder needs Node 20+, Python 3.11+, Playwright Chromium with WebGL 2, Pillow with variable-font support, NumPy, SciPy and FFmpeg with libx264, AAC, loudnorm and ffprobe. Allow about 4 GB of working space beyond the prepared city.

Run from the root. Each capture opens one headless browser on loopback. Run the stages in order.

```sh
npm ci
.venv/bin/python cinema/espoo/shoot.py --proof 3
.venv/bin/python cinema/espoo/shoot.py
.venv/bin/python cinema/espoo/cut.py --proof
.venv/bin/python cinema/espoo/mix.py
.venv/bin/python cinema/espoo/cut.py
.venv/bin/python cinema/espoo/verify.py
```

The first proof samples the camera paths in `build/espoo/proof/sheet.jpg`. The second makes `storyboard.jpg` from the full-size takes with type. To replace a take, run for example `.venv/bin/python cinema/espoo/shoot.py east board`, then repeat the mix, cut and verification. The game animates actors between frames. Hardware, streaming and the order of takes can change foliage, crowd poses and lighting slightly. The delivery takes were recorded in batches with a 1/30 s frame clock.

All output stays under ignored `build/espoo/`. The master is `RATIKKA-West-to-Espoo.mp4` (1920 × 1080) and the share copy is `RATIKKA-West-to-Espoo-720p.mp4` (1280 × 720). Both use 30 fps, H.264 BT.709 and 48 kHz stereo AAC. The check decodes each edition, verifies every frame timestamp, tests for blank frames, repeats, large jumps and flashes, checks sound levels and compares the decoded announcement with the source. It extracts `contact.jpg` and `poster.png` from the master. Inspect the sheet and watch both transitions at the doors and tunnel with sound. The numerical tests cannot judge pronunciation or identify every brief occlusion.

## Picture and sound

- **0–18.7 s** · Itäkeskus. The line 15 sign, open doors, walk through a real timetable departure's entrance, passenger aisle and cab. The W and Q titles correspond to [keyboard actions](../../src/ui/controls.ts). The walk must enter ride mode without a teleport. The separate cab take starts aboard a scheduled tram after Karhukallio, calls the game's takeover action and applies power.
- **18.7–41.5 s** · Viikki, a toy cow, sunlight through the trees, a crane above the X54 and the view from seat 11.
- **41.5–67.25 s** · Patterimäki from cab and front cameras, Espoo, Aalto-yliopisto, the student with the occupied chair and the approach to Keilaniemi. The tunnel has an intentional time cut between portals.
- **67.25–84 s** · The shorter Artic X34 on line 13, then line 12 over Kruunuvuorensilta and the browser address.

[Shot list](shoot.py) and [live actions](../../browser-tooling/cinema/espoo/live.ts) use the High renderer, game actors, reflections and the existing [camera director](../../browser-tooling/cinema/camera.ts). These are separate directed gameplay takes with time and camera cuts. Exterior tracking and some interiors use prescribed train positions. Key prompts and titles use the game's Manrope and Finlandica fonts in post.

[Sound](../../browser-tooling/cinema/espoo/sound.ts) replays the per-frame inputs recorded at the game sound engine into its production Web Audio graph using an offline clock. Bells are cued at 15 and 73 seconds. [Mix](mix.py) resolves bar 16 of the original waltz *Aamun puolella* into its last two bars. The music drops under the Aalto call at 54.48 s. The mix targets −16 LUFS and −1.8 dBTP before AAC encoding.

Speech generated locally with Supertone Supertonic 3. See [voice credits](../../docs/voices.md), [data credits](https://ratikka.emiliarepo.dev/data) and [sources](../../docs/sources.md). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
