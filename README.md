<p align="center">
  <a href="https://ratikka.emiliarepo.dev/"><img src="web/identity/ratikka-helsinki.png" alt="Play RATIKKA — a 3D Helsinki tram and metro simulator" width="960"></a>
</p>

<p align="center">
  <strong><a href="https://ratikka.emiliarepo.dev/">Play in your browser</a></strong> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://ratikka.emiliarepo.dev/data.html">Open Data &amp; Credits</a> ·
  <a href="https://tramdle.emiliarepo.dev/">Tramdle Daily Puzzle</a>
</p>

# RATIKKA — Helsinki and Espoo by tram and Metro

Drive a tram across Kruunuvuorensilta, take the Metro from Tapiola to Itäkeskus, or explore Helsinki on foot. [Play in your browser](https://ratikka.emiliarepo.dev/) with a keyboard and mouse, touch controls or a [gamepad](docs/gamepad.md). The game needs WebGL 2.

RATIKKA uses HSL timetables, municipal building surveys, laser scans and OpenStreetMap to recreate the city. Choose a day and departure time, then change the season or weather to see the same route in different conditions. Listen for Finnish and Swedish stop calls, the [original score](docs/score.md) and [street events](docs/events.md).

## Pick a first trip

| Choose | What to look for |
| --- | --- |
| **Drive · 12** from Rautatientori | Cross the bay past Korkeasaari and continue to Yliskylän keskusta. Try sunset for a view back towards the city. |
| **Ride along · 15** from Itäkeskus | Take the turquoise X54 through the Patterimäki tunnel and across Espoo to Keilaniemi. |
| **Ride along · M1 or M2** from Ruoholahti | Watch the train emerge into daylight after Sörnäinen. Stay aboard past Kalasatama for the crossing to Kulosaari. |
| **Explore on foot** in Pasila | Follow the platforms and footbridges around Tripla, then look for tram 13 towards Nihti. |

## Routes in the browser edition

- **Trams** run on lines 1–13 and 15. On weekends choose 1T and 5T in place of 1 and 5. Lines 1, 1T, 4, 6, 9 and 10 are playable in Beta. The [route guide](docs/roadmap.md#regular-routes-and-scenery) lists endpoints and areas still being detailed.
- **[Metro](docs/metro.md)** covers 16 stations between Tapiola and Itäkeskus on M1 and M2, both in Beta. The timetable includes M100, M200 and M300 trains. A train can display a destination beyond the playable section. Use the planner to check your trip and marked entrances to reach the street. Some doors, lifts and shopping passages are still closed.
- The [western extension](docs/metro-kivenlahti-track.md) through Matinkylä to Kivenlahti is being tested locally. It is not in the public route selector.

## Controls

| Action | Keyboard and mouse |
| --- | --- |
| Drive | Hold **W** for power or **S** to brake. Release to coast. **F** applies the emergency brake. **Space** operates the doors at a platform. See the [tram desk](docs/desk.md) for cab controls. |
| Walk or ride | Move with **WASD** and drag to look around. Press **E** when prompted to board, sit, stand or step off. See [walking controls](docs/controls.md). |
| Check your route | Press **M** for the map. Press **P** to pause or resume. |
| Explore from above | Press **G** for [Bird mode](docs/lento.md). The journey clock pauses until you return. |

On touchscreens use the movement pad and drag elsewhere to look around. If a trip fails to load, see [known issues](docs/issues.md).

## Run locally

Install Node.js 20 or newer with npm and Python 3.11 or newer. From the repository root, run

```sh
export RATIKKA_LINES=12,13,11
python3 scripts/setup.py
npm start
```

Open [the local game](http://127.0.0.1:8123). Setup creates a Python environment, installs dependencies, downloads source data and compiles a local city. Allow several GB of disk space. This three-line build avoids the additional pinned surveys required by the default central build. Keep the same line profile for later rebuilds. Read [rebuilding](docs/rebuilding.md) and [expanded terrain](docs/extent.md) before choosing a larger build. Keep experiments in a separate output directory to avoid overwriting a working city.

For client changes, run `npm run build && npm run typecheck`. With a prepared city you can also build the [macOS app](native/macos/build.sh) or try the [Windows and Linux packages](docs/desktop.md).

## Project guide

- [Architecture](docs/architecture.md) explains how the Python compiler produces [city tiles](docs/city.md) for the TypeScript and Three.js client.
- [Sources and licences](docs/sources.md) documents the data. The [web edition guide](docs/web-edition.md) covers Cloudflare Pages and the city files stored in R2.
- [Contributor instructions](AGENTS.md), [roadmap](docs/roadmap.md), [known issues](docs/issues.md) and [development log](docs/progress.md) cover current work and verification.

---

RATIKKA is independent of HSL, the cities of Helsinki and Espoo, and the vehicle manufacturers. It uses OpenStreetMap data under ODbL 1.0 and Finnish open data under CC BY 4.0. See [credits and attribution](https://ratikka.emiliarepo.dev/data.html).
