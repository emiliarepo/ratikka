# RATIKKA in Godot 4.8

This standalone geometry viewer uses Forward+ on Metal. It reads the compiler's
gzip JSON RC v1 files directly from disk. No server, reference game, imported
models or generated assets inside the Godot project are needed.

Run from the repository root with a local Godot 4.8 app and a compiled city.
Use absolute paths after `--` because Godot changes the working directory.
During compiler development `CITY` can point at
`"$PWD/.local/worktrees/compiler/web/city"`.

```sh
APP="/Applications/Godot.app"
G="$APP/Contents/MacOS/Godot"
PROJECT="$PWD/native/godot"
CITY="$PWD/web/city"
QA="$PWD/.local/godot"
mkdir -p "$QA"
"$G" --path "$PROJECT" --rendering-driver metal -- --city "$CITY"
```

Hold the right mouse button and drag to look. WASD flies relative to the camera,
Q descends, E climbs, Shift accelerates and Escape exits. The initial camera is
at (−61, 8, −106) looking at (−105, 7, −210), vertical FOV 52°. To start on a
track add `--route 12-0 --station 100` or `--route 12-1 --station 7490` after
the city argument. Station is horizontal metres from the start of the exported
point array, including lead-in. Omitting it selects the first stop. The eye is
2.7 m above the path and looks 16 m ahead. The camera remains free to fly.

## Repeatable checks

```sh
"$G" --headless --path "$PROJECT" -- --city "$CITY" --check
capture_city() {
    name="$1"
    shift
    open -n -g -j -W --stdout "$QA/$name.log" --stderr "$QA/$name.err" "$APP" \
      --args --path "$PROJECT" --audio-driver Dummy --rendering-driver metal \
      --quit-after 320 -- --city "$CITY" --capture "$QA/$name.png" "$@"
    cat "$QA/$name.log" "$QA/$name.err"
}
capture_city square --frames 180
```

The macOS command launches a fresh hidden background instance and waits for it.
For the two lower-rate checks add `--max-fps 30` before `--quit-after` in the
function, then run

```sh
capture_city line12-0 --frames 60 --route 12-0 --station 100
capture_city line12-1 --frames 60 --route 12-1 --station 7490
```

Check the new PNG and JSON log line for each run. The launcher exit status
alone does not verify capture. Increase the safety limit if sampling more than
280 frames. The headless check only decodes data and constructs scene geometry.
Capture and timing require an actual Metal renderer. Either `--frames N` or
`--capture FILE` locks the camera, warms up 30 frames, measures N consecutive
wall-clock intervals between post-draw callbacks (default 120), then exits.
The optional PNG readback follows timing. Percentiles use nearest ranks.
These are static frame intervals including OS and display pacing. They exclude
initial tile construction and do not measure GPU duration, interactive travel,
the AppKit wrapper or simulation.

## Scope and gaps

The viewer synchronously loads a 5 × 5 neighbourhood on tile crossings. This
can stall flight. Missing cells show water and distant buildings stop at the
loaded boundary. Geometry uses the compiler's local metre coordinates, terrain
diagonal, material gutter and centre-relative building triangles. Both routes
have schematic rail strips. Decks use the supplied bridge widths and tangents.
The sea is a flat plane at 0.20 m. Trees, lamps, seats, bins, crossing stripes
and window patterns are illustrative. No tram, timetable, collisions, landmark
models, bridge supports, side tracks or distant skyline are simulated.

## Local observation, 13 December 2026

Godot 4.8.stable.official.6b1d9928d reported Forward+ and Metal 4.0 on Apple M1 Max
(Apple7). Each hidden 1280 × 720 capture loaded 25 live compiler tiles. Values
are milliseconds from one run per camera, with no performance target implied.

| Pose | Cap | Frames | p50 | p95 | p99 | Worst | Draw calls |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Rautatientori | default | 180 | 8.485 | 24.533 | 25.459 | 25.915 | 144 |
| 12-0 at 100 m | 30 fps | 60 | 33.283 | 35.374 | 36.777 | 36.777 | 123 |
| 12-1 at 7490 m | 30 fps | 60 | 33.587 | 36.246 | 37.611 | 37.611 | 150 |

The square has visibly faceted tree crowns and a sparse plaza. The outward
curve shows repeated window bays that wrap some corners awkwardly. Inbound,
the rails remain visible through the crossing but the street lacks overhead
wire and stop detail. The two capped samples check fixed views in both
directions. They do not validate motion along the full line.
