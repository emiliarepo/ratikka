# RATIKKA

Drive an Artic X54 between Helsinki Railway Square and Yliskylä on **line 12**, or take **line 13** from Nihti through Kalasatama and Vallilanlaakso to Pasila. Both run in either direction. Board a scheduled tram, change seats, explore the city on foot or fly above the tracks. This independent simulator shares a game and an offline city between a WebGL 2 browser and the Mac app. The atlas also shows services beyond the playable area.

## Play

[Play the browser test edition](https://ratikka-helsinki.emialis.chatgpt.site/) · [Data, credits and licences](https://ratikka-helsinki.emialis.chatgpt.site/data.html) · [Verification](docs/web-edition.md)

## Play a prepared checkout

Run `npm start` from the repository root and open [RATIKKA on this computer](http://127.0.0.1:8123). The local server binds to loopback. On macOS, `native/macos/build.sh` packages the same version for offline use. Launch with `open build/RATIKKA.app`. The development build is ad hoc signed for local testing.

The new checkout needs `web/city` and `web/vendor` first. These generated resources stay out of version control.

## Build from open data

Use Python 3.11 or newer, Node 20+ and a recent WebGL 2 browser. Install FFmpeg with libmp3lame and ffprobe for the original music. A local build without it still has tram and city sounds. The tested host is an Apple Silicon Mac with Python 3.14. Allow several GB of temporary space for geospatial inputs. All commands start at the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
.venv/bin/python scripts/build.py --fetch
npm start
```

`--fetch` populates the local cache, converts GTFS, matches physical rails, extracts municipal geometry and refines low-coverage meshes, aligns the city, draws the map and checks all tile seams. To include the optional measured wall and roof colours during a first build, add `--colours`. This downloads thousands of small municipal tiles and compiles twice. The game builds its landmarks procedurally. Municipal photos only inform geometry and colour estimates. The full pipeline reads existing cache inputs whenever available. On a prepared checkout run `.venv/bin/python scripts/build.py` to recompile without refreshing source inputs. `--extras-only` rebuilds the map and streetfront data. `--mac` adds packaging.

The timetable snapshot used during development is the week of 14 December 2026. A fresh download selects the first complete service week available. Pin `--week YYYY-MM-DD` only to a Monday covered by your cached GTFS feed. Public services change over time. Preserve the hash-identified input cache to reproduce an exact build. Future geometry, feature IDs and timetable changes may require new anchor reviews. No account or API key is needed for the playable build.

## Controls

| Activity | Controls |
| --- | --- |
| Drive | Hold W for power, S to brake, F for emergency braking. Release to coast. Space operates the doors at a platform. B rings the bell. You can also use [the physical desk](docs/desk.md). At the final stop, start a return trip in the same car. R switches ends when stopped with the doors shut. |
| Ride | Step aboard through open doors. Walk the aisle with WASD. Look at a free seat and press E to sit or stand. E also boards and steps out at the doors. T skips to the next service. Q takes the cab, X changes ride speed, K opens a seat plan. |
| Walk | WASD moves, Shift runs. Click to capture the mouse and press Escape to release it, or drag to look. Use the wheel to zoom, C for first or third person. |
| [Bird mode](docs/lento.md) | Press G to freeze a journey and fly. WASD moves, R and F change altitude. O orbits and Space starts or stops cruising. Press G again to return. |
| Cameras | 1–6 choose driver, passenger, aisle, chase, trackside or forward view. V resets the camera. |
| Journey | M finds stops, live trams and your previous location. Search by Finnish or Swedish name, line, destination or code. H hides controls. P pauses and resumes. Esc also pauses once the browser releases the pointer. Continue recovers the last local session. |
| Inspect | F2 opens a survey camera. WASD moves, R and F change altitude. Shift accelerates, Alt slows down. |

Use the keyboard, touch controls or a [standard gamepad](docs/gamepad.md). Tap the destination or choose **All lines** above the map to see the playable services and the wider network. Open **Settings → Sound** from the title screen to audition the [score](docs/score.md), adjust the mix or turn off music during journeys.

Touch devices have a steering pad on foot, cab controls and tap targets for transfers. The game has no telemetry or hosted saves.

## Verify

Start with the [route and integration checks](docs/northbound.md) for the northern extension. Run them with the same set of lines used for the city build.

```sh
npm run typecheck
npm run build
node --test tests/*.test.mjs
.venv/bin/python -m pytest -q tests sources/hsl/test_convert.py sources/rails/test_match.py sources/fronts/test_fronts.py
.venv/bin/python -m playwright install chromium --no-shell
node qa/headways.mjs web --strict
.venv/bin/python qa/stability.py
.venv/bin/python qa/turns.py
.venv/bin/python qa/station.py
.venv/bin/python qa/finder.py
.venv/bin/python qa/controls.py
.venv/bin/python qa/play.py --profile all
.venv/bin/python qa/play.py --measure 18
```

The journey test starts its own loopback server and saves game captures and measurements in `.local/captures/play`. Inspect the GPU identifier in `run.json` before comparing machines. Smaller studies use `qa/stock.py`, `qa/stage.py` and `qa/kit.py`. See the [Mac app tests](docs/macos.md) for WebKit verification. A separate [Godot Metal viewer](docs/godot.md) checks portability.

## Development notes

- [Strict TypeScript](docs/types.md) · [Architecture](docs/architecture.md) · [Engine assessment](docs/engines.md) · [Compiled city format](docs/city.md)
- [Data inventory](docs/sources.md) · [Bridge sections](docs/bridges.md) · [Tram model](docs/vehicle.md) · [Map](docs/kartta.md)
- [Known issues](docs/issues.md) · [Roadmap](docs/roadmap.md) · [Progress](docs/progress.md) · [Reference baseline](docs/baseline.md)

Unofficial and independent of HSL, the municipalities and vehicle manufacturers. The software uses public transport data, municipal models, national elevation data and OpenStreetMap. Review attribution and database obligations before any release. The previous game, its processed data, unlicensed imagery, private livery study and public deployment are outside this source tree.
