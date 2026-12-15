# Into daylight

A 96-second RATIKKA 1.6 gameplay film. From a line 12 tram at Rautatientori, follow the signs to an eastbound M1, meet two friends on the platform and board the M300. The five dots mark the five stations in this ride. The uncut cab shot at 01:07 follows the real game alignment through the portal. The last shot returns to the street at Kalasatama.

These are directed takes with cuts in space and time. The surface camera tracks a prescribed tram position. Underground, the client samples a Monday service, including its doors, passengers and desk readouts. The platform camera uses a scripted path. The boarding shot calls the game's wait and board actions and checks reach. The window and cab use the in-game cameras and glass. Key prompts, route labels and captions use the game's fonts in post.

**The Finnish and Swedish announcement uses an AI-generated voice.** Retain the opening disclosure. Speech generated locally with Supertone Supertonic 3. See [announcements](../../docs/announcements.md). The Kalasatama / Fiskehamnen clip is H0026, shared with H0027, cued at 62.65 s. The mix starts on bar two of the game's *Holvikäytävä*. The offline game sound graph follows the recorded train speeds and doors with simplified distance, station reverb and centred panning. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). [Game and data credits](https://ratikka.emiliarepo.dev/data).

## Make a local copy

Start at the repository root with Node 20+, Python 3.11+, Playwright Chromium with WebGL 2, Pillow with variable fonts, NumPy, SciPy and FFmpeg with libx264, AAC, loudnorm and ffprobe. Use the prepared 1.6.0 city including [metro.rc](../../docs/metro.md), installed game audio and about 4 GB of free working space. The delivery used b701c57. Run one capture at a time.

```sh
npm ci
node_modules/.bin/tsc --ignoreConfig --strict --target es2023 --module nodenext \
  --rootDir . --outDir build/metro cinema/metro/live.mts cinema/metro/sound.mts
.venv/bin/python cinema/metro/shoot.py --proof 3
.venv/bin/python cinema/metro/shoot.py
.venv/bin/python cinema/metro/cut.py --proof
nice -n 10 .venv/bin/python cinema/metro/mix.py
nice -n 10 .venv/bin/python cinema/metro/cut.py
nice -n 10 .venv/bin/python cinema/metro/verify.py
```

All media stays in ignored `build/metro/`. Inspect `proof/sheet.jpg` before recording and `storyboard.jpg` before encoding. To repeat individual takes, pass their names to shoot.py. The delivery retook `stairs friends orange board` together. Streaming, poses and street traffic can vary with hardware and take order.

Check both `RATIKKA-Into-Daylight.mp4` and `RATIKKA-Into-Daylight-720p.mp4` with sound, especially the doors, caption, portal and credits. Verification decodes both streams, checks timestamps, cut boundaries, visual changes and audio levels, compares the call to the installed speech and extracts `poster.png` and `contact.jpg`. It cannot judge acting, pronunciation or every momentary obstruction.
