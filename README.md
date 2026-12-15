<p align="center">
  <a href="https://ratikka.emiliarepo.dev/"><img src="web/identity/ratikka-helsinki.png" alt="Play RATIKKA, a Helsinki tram simulator. A green-and-white line 12 tram curves past the harbour." width="960"></a>
</p>

<p align="center">
  <strong><a href="https://ratikka.emiliarepo.dev/">Play RATIKKA in your browser</a></strong> ·
  <a href="CHANGELOG.md">What’s new</a> ·
  <a href="https://ratikka.emiliarepo.dev/data">Credits and open data</a>
</p>

# Helsinki and Espoo by tram

Drive across the water to Laajasalo, watch Helsinki go by from a window seat, or step off at the next stop and explore on foot. You can change trams, take over the cab or keep walking. Your journey stays on your device.

**RATIKKA** is a free 3D tram simulator built from Helsinki’s street surveys, building models and public transport timetables. It runs in a WebGL 2 browser with keyboard, touch or a [gamepad](docs/gamepad.md).

## Pick a first ride

| Line | Where to look |
| --- | --- |
| **15 · Keilaniemi** | Start at Itäkeskus on the turquoise X54. Ride through the rock at Patterimäki, then step out at Aalto-yliopisto and walk the red-brick campus. |
| **12 · Laajasalo** | Take the cab at sunset. Follow the rails past Korkeasaari and across Kruunuvuorensilta, then look for the glazed balconies on Koirasaarentie as you approach Yliskylä. |
| **9 · Ilmala** | Look right at Simonkatu around noon. Someone in the crowd is having trouble holding on to a silver balloon. |
| **4 · Munkkiniemi** | Hop off at Vyökatu around noon and look for the smallest lighthouse on the route. |
| **13 · Länsi-Pasila** | Take a window seat through the allotment gardens at Vallilanlaakso. Get out at Pasila and walk across the glass footbridge by Tripla. |

**For a winter evening**, choose winter and a time after 16:00. Start at the Stockmann Christmas window on Aleksanterinkatu and follow the [Lux Helsinki light installations](docs/events.md#original-winter-installations) to the waterfront.

The public game covers **lines 1–13**, with **1T and 5T** taking over from 1 and 5 at weekends. The journey picker selects the right service day. On lines 11 and 13, try the same stretch in the classic Valmet and the Artic. Lines 1, 4–10, 1T and 5T carry a Beta label while their routes and street details get another pass.

## From the cab to the street

Press **M** to find a stop or a moving tram. Search in Finnish or Swedish. Use **E** by an open door to get on or off, or look at a free seat to sit down. Press **G** to pause the action and fly above the city.

<details>
<summary><strong>Driving, walking, camera controls and sound</strong></summary>

| Activity | Controls |
| --- | --- |
| Drive | Hold W for power, S to brake, F for emergency braking. Release to coast. Space operates the doors at a platform. B rings the bell. You can also use [the physical desk](docs/desk.md). At the final stop, start a return trip in the same car. R switches ends when stopped with the doors shut. |
| Ride | Step aboard through open doors. Walk the aisle with WASD. Look at a free seat and press E to sit or stand. E also boards and steps out at the doors. Q takes the cab, X changes ride speed, K opens a seat plan. |
| Walk | WASD moves, Shift runs. Press T near a stop to wait for the next service. Click to capture the mouse and press Escape to release it, or drag to look. Use the wheel to zoom, C for first or third person. |
| [Bird mode](docs/lento.md) | Press G to freeze a journey and fly. WASD moves, R and F change altitude. O orbits and Space starts or stops cruising. Press G again to return. |
| Cameras | 1–6 choose driver, passenger, aisle, chase, trackside or forward view. V resets the camera. |
| Journey | M finds stops, live trams and your previous location. Search by Finnish or Swedish name, line, destination or code. H hides controls. P pauses and resumes. Esc also pauses once the browser releases the pointer. Continue recovers the last local session. |
| Inspect | F2 opens a survey camera. WASD moves, R and F change altitude. Shift accelerates, Alt slows down. |

Use the keyboard, touch controls or a [standard gamepad](docs/gamepad.md). Tap the destination or choose **All lines** above the map to see the playable services and the wider network. Open **Settings → Sound** from the title screen to audition the [score](docs/score.md), adjust the mix or turn off music during journeys.

Touch devices have a steering pad on foot, cab controls and tap targets for transfers. The game has no telemetry or hosted saves.

</details>

## How Helsinki takes shape

The [city compiler](docs/city.md) brings tram tracks, street surfaces, terrain and building surveys into one coordinate system. The game streams small pieces of the city as you travel. At street level, hand-built landmarks and [short neighbourhood scenes](docs/events.md) sit alongside automatically generated blocks. The [original score](docs/score.md) changes with the journey.

Read about [how we made the 58-second film *Yli veden*](cinema/README.md), explore the [network](docs/central.md), or see [how the public edition is verified](docs/web-edition.md).

## Run locally

### With a prepared city

Run `npm start` from the repository root and open [RATIKKA on this computer](http://127.0.0.1:8123). The local server binds to loopback. On macOS, `native/macos/build.sh` packages the same version for offline use. Launch with `open build/RATIKKA.app`. The development build is ad hoc signed for local testing.

The local game needs `web/city` and `web/vendor`. A fresh clone contains the code that builds them.

### From a fresh checkout

Use Python 3.11+, Node 20+ with npm and a WebGL 2 browser. Install FFmpeg with libmp3lame and ffprobe for the original music. The game also runs with just tram and city sounds. Allow several GB of temporary space and an internet connection for the first build.

```sh
python3 scripts/setup.py
npm start
```

Setup creates a project environment, installs the dependencies, fetches open data, rebuilds Helsinki and checks tile joins. It reuses the data cache if interrupted. Add `--colours` to sample the optional municipal palette or `--mac` to build the local macOS app.

After setup, `.venv/bin/python scripts/build.py` recompiles from the cache. Use `npm run build` for TypeScript edits alone. See [rebuilding the city](docs/rebuilding.md) for individual steps, timetable selection, source fingerprints and offline requirements.

For line 15, follow the [expanded city instructions](docs/extent.md#compile-the-expanded-city). The default local build covers the central tram network. [Bilingual stop calls and street dialogue](docs/speech-playback.md) use optional, locally generated voice files.

## Verify

See the [contributor guide](AGENTS.md) for quick checks. Run the [network checks](docs/central.md#checks) and the [route tests](docs/northbound.md) with the same set of lines used for the city build.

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
