<p align="center">
  <a href="https://ratikka.emiliarepo.dev/"><img src="web/identity/ratikka-helsinki.png" alt="Play RATIKKA — a 3D Helsinki tram and metro simulator" width="960"></a>
</p>

<p align="center">
  <strong><a href="https://ratikka.emiliarepo.dev/">Play in your browser</a></strong> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://ratikka.emiliarepo.dev/data.html">Open Data &amp; Credits</a> ·
  <a href="https://tramdle.emiliarepo.dev/">Tramdle Daily Puzzle</a>
</p>

# RATIKKA — Helsinki & Espoo by Tram and Metro

Step into the cab of an Artic tram crossing Kruunuvuorensilta at sunset, take a window seat west to Espoo on the turquoise Jokeri light rail, or head down the escalators into the Helsinki Metro. Hop off at any stop and explore the city on foot.

**RATIKKA** is a free, open-data 3D transit simulator built from real Helsinki street surveys, LiDAR terrain, building models, and HSL timetables. It runs straight in any WebGL 2 browser on desktop or mobile — with keyboard, touch, or [gamepad](docs/gamepad.md) controls, and no telemetry or accounts.

## Highlights

- **Real Helsinki & Espoo network** — Tram lines **1–13 and 15** (plus weekend **1T** and **5T**), driven by real HSL timetables and rolling stock (Artic, classic Valmet, turquoise X54, and orange M300 metro trains).
- **Manual cab & passenger modes** — Drive with full traction/braking, doors, bell, and an end-of-shift **Shift Scorecard**, or ride as a passenger, walk the aisle, and step out onto the street at any stop.
- **Helsinki Metro (Beta)** — Sixteen stations from **Tapiola to Itäkeskus** on **M1** and **M2**, with detailed M300 cab controls, underground stations, and the surface crossing to Kulosaari.
- **Living city & wildlife** — Four seasons, dynamic rain/snow/sunlight, bilingual Finnish/Swedish stop calls, an [original adaptive score](docs/score.md), [neighbourhood street scenes](docs/events.md), and **11 stylized Helsinki wildlife species** (pigeons, gulls, ducks, hooded crows, barnacle geese, red squirrels, city hares, red foxes, roe deer, and white-tailed deer) that forage and scatter as trams approach.
- **Free exploration** — Walk or sprint anywhere on foot, or press **G** for [Bird mode](docs/lento.md) to freeze time and fly over the harbour.

## Where to start

| Route | What to try |
| --- | --- |
| **12 · Laajasalo** | Take the cab at sunset across **Kruunuvuorensilta** past Korkeasaari and into Yliskylä. |
| **15 · Keilaniemi** | Ride the turquoise X54 from Itäkeskus through the Patterimäki rock tunnel and stroll the red-brick **Aalto University** campus. |
| **Metro · M1 / M2** | Start at Ruoholahti in the orange **M300**, switch to the cab after Sörnäinen as the train bursts into daylight, and cross the bridge to Kulosaari. |
| **13 · Länsi-Pasila** | Enjoy the allotment gardens at Vallilanlaakso, then step out at Pasila and cross the glass footbridge at Tripla. |
| **Winter evening** | Pick **Winter** after 16:00, start by Stockmann's Christmas window on Aleksanterinkatu, and follow the [Lux Helsinki light installations](docs/events.md#original-winter-installations) to the waterfront. |

## Controls

Press **M** at any time to open the city map or metro diagram (searchable in Finnish and Swedish), **E** to board/alight or sit down, and **G** to fly.

<details>
<summary><strong>Full keyboard, mouse, touch &amp; gamepad controls</strong></summary>

| Mode | Controls |
| --- | --- |
| **Drive (Tram & Metro)** | **W** power, **S** brake, **F** emergency brake, release to coast. **Space** opens/closes doors at platforms, **B** rings the bell, **R** switches cabs when stopped with doors shut. Also supports the [clickable cab desk](docs/desk.md). |
| **Ride** | **WASD** walks the aisle, **E** sits/stands or boards/alights through open doors, **Q** takes over the cab, **X** changes time speed, **K** opens the seat plan. |
| **Walk** | **WASD** moves, **Shift** runs, **T** waits for the next service at a stop, **C** toggles first/third person. Click to capture mouse (**Esc** to release) or drag to look; scroll to zoom. |
| **Metro** | Follow a red **M** entrance (or press **E** to skip the walk). Press **T** on the platform for the next train, **E** to board, **Q** to drive. |
| **[Bird mode](docs/lento.md)** | **G** freezes time and flies; **WASD** moves, **R / F** adjusts altitude, **O** orbits, **Space** toggles cruise. Press **G** again to return. |
| **Cameras & UI** | **1–6** switch driver, passenger, aisle, chase, trackside, and forward views; **V** resets camera; **H** hides HUD; **P** pauses; **F2** opens the survey camera. |

</details>

## Run locally

Requires **Node 20+**, **Python 3.11+**, and a WebGL 2 browser.

```sh
# First-time setup (installs deps, fetches Helsinki open data, compiles the city)
python3 scripts/setup.py
npm start
```

Open [http://127.0.0.1:8123](http://127.0.0.1:8123). Setup reuses cached downloads if interrupted and requires a few GB of disk space for the initial city build.

- **TypeScript-only changes:** `npm run build && npm run typecheck`
- **Recompile city from local cache:** `.venv/bin/python scripts/build.py` (see [docs/rebuilding.md](docs/rebuilding.md))
- **Expanded city (line 15) & metro:** see [docs/extent.md](docs/extent.md) and [docs/metro-sources.md](docs/metro-sources.md)
- **macOS offline app:** `native/macos/build.sh` → `open build/RATIKKA.app`

## Architecture & deployment

- **Python compiler (`compiler/`, `sources/`)** ingests EPSG:3879 Helsinki/HSY/MML/OSM/HSL open data and bakes compact, lossless `.rc` tiles with vector surface edges, building models, and service timetables.
- **TypeScript + Three.js WebGL 2 client (`src/`, `web/`)** streams tiles around the camera with instanced pedestrians, traffic, flora, and wildlife, tuned for smooth performance from desktop High down to mobile Light.
- **CI/CD (`.github/workflows/`)** runs strict TypeScript checks, 110+ Node unit tests, and Python compiler/QA tests on every PR, and automatically deploys the client + audio to **Cloudflare Pages** on pushes to `main` while `/city/*` tiles stream directly from **Cloudflare R2** via `functions/city/[[path]].js` (see [docs/web-edition.md](docs/web-edition.md)).

## Docs & verification

- [Contributor guide](AGENTS.md) · [Architecture](docs/architecture.md) · [Compiled city format](docs/city.md) · [Web edition & Cloudflare](docs/web-edition.md)
- [Data sources & licences](docs/sources.md) · [Roadmap](docs/roadmap.md) · [Known issues](docs/issues.md) · [Progress log](docs/progress.md)

---

*Unofficial and independent of HSL, the cities of Helsinki and Espoo, and vehicle manufacturers. Built from OpenStreetMap (ODbL 1.0) and Finnish open public data (CC BY 4.0) — see the in-game [data & attribution page](https://ratikka.emiliarepo.dev/data.html).*
