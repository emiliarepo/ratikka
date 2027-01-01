# Yli veden

A 58-second film for [RATIKKA](https://ratikka.emialis.chatgpt.site/). The cut is 1,392 frames at 24 fps with a stereo score. The first four seconds are an offline Cycles shot. The other 54 seconds are recorded from the High WebGL renderer with the interface hidden. The tram, camera, time and weather are directed for the film.

## Make the film

Use a working [central build](../../docs/rebuilding.md), including the compiled city, client, typefaces and the vendored Three.js modules. The recording uses the project’s Python environment, NumPy, SciPy, Pillow, Playwright Chromium with WebGL 2, Blender with Cycles, and FFmpeg and ffprobe with libx264 and AAC. The release was recorded with Blender 5.3.1 on Apple Silicon. No remote footage or music is fetched. Run from the repository root.

```sh
.venv/bin/python media/film/shoot.py
.venv/bin/python media/film/shoot.py steeple square curve --supersample 2
.venv/bin/python media/film/export.py
/Applications/Blender.app/Contents/MacOS/Blender -b -t 6 --python-exit-code 1 --python media/film/macro.py -- --metal
.venv/bin/python media/film/viiva.py
.venv/bin/python media/film/cut.py
```

Omit `--metal` for CPU rendering. Set `--proof` after Blender’s `--` for three small sample frames, or run `media/film/shoot.py --proof 3` for a gameplay contact pass. Pass shot names such as `trees doors` to re-record just those takes. The recorder owns the frame clock, so a slow capture still yields 24 samples per second. Fixed seeds and camera paths help reproduce the edit. GPU, browser and streamed crowd variations can affect individual pixels.

The output is `build/RATIKKA-trailer.mp4`. The untracked `.local/dev/film/` folder holds the intermediary images, exported tram, original PCM master and transparent titles. Rerun `cut.py --reuse-titles` to avoid re-rendering unchanged graphics. A half-size `--rough` assembly allows a temporary held frame during the depot render. The full edit requires every frame of every selected take.

The shot files in the release all use 1920 × 1080 JPEG with 4:2:0
chroma sampling. The editor checks the input sequence before encoding and
validates a temporary file before replacing the master. Mismatched sampling
can silently restart FFmpeg's frame counter partway through the film.
Re-record the named shot with the same settings if this check fails.

For the lighter 720p copy, retain the master’s stereo mix and first check
the master decodes all the way through.

```sh
ffmpeg -v error -xerror -i build/RATIKKA-trailer.mp4 -f null -
ffmpeg -i build/RATIKKA-trailer.mp4 -vf scale=1280:720:flags=lanczos \
  -c:v libx264 -crf 20 -maxrate 6200k -bufsize 12400k -preset fast \
  -tag:v avc1 -c:a copy -movflags +faststart build/RATIKKA-trailer-720p.mp4
```

The trailer on the front page has its own [shots and commands](next/README.md). An older one left its opening render, its [recorder](trailer/README.md) and its [score](virroitin/README.md), which the new one builds on. Three [sketches for a countdown to midnight](keskiyo/README.md) use its band.

## Picture and sound

- **0–4 s** · A moving close-up in a purpose-built depot. [Export](export.py) takes the same Artic X54 geometry as the game. [Cycles](macro.py) lights the headlamps, glass and rail-side details. This is the only ray-traced shot.
- **4–16 s** · Cross the water, find the station and cathedral, then trace one real alignment for each numbered line. The [map and type](captions.ts) use the game’s route pack, wordmark, Manrope and Finlandica.
- **16–36 s** · Drive, board, ride and walk. Look for Karhupuisto’s lamp, the green Valmet and the red SpåraKOFF. [Shot list](shoot.py) and [recorder](camera.ts) use the actual stage, lens, tram and actors.
- **36–58 s** · Change light, weather and season. The [cut](cut.py) lets the last bell ring over the bridge before the logo, play address and map credits.
- [Score and foley](viiva.py) arrange the opening notes of the game’s title into a new piece using the [instrument studio](../score/studio.py). Motor tones, rail noise, doors, rain and bell are synthesised for the edit. The master uses two-pass loudness measurement, BT.709 video and 48 kHz stereo AAC.

[City and transport credits](../../docs/sources.md) and [the in-game data notice](https://ratikka.emialis.chatgpt.site/data) apply to the photographed game. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Architectural detail in motion

`python media/film/stability.py` replays the station and cathedral at 1280 × 720.
It advances the eye 4 mm per frame through a frozen scene and counts pixels
with three or more large luminance changes across eight frame pairs. A
single high-contrast edge passing a pixel is expected. Repeated reversals
suggest unstable depth or undersampling. Run on the same renderer for both
passes. The comparison uses the 65 mm indoor near plane and the live
outdoor camera. It is a regression check for these two views.

The second recording command above renders the two buildings and the
Kumpulanpuro cycleway at 3840 × 2160 before downsampling to 1080p. This
offline override leaves interactive resolution limits unchanged.
