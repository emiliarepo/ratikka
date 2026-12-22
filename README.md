<p align="center">
  <a href="https://ratikka.emiliarepo.dev/"><img src="web/identity/ratikka-helsinki.png" alt="Play RATIKKA — a Helsinki region transit simulator" width="960"></a>
</p>

<p align="center">
  <strong><a href="https://ratikka.emiliarepo.dev/">Play in your browser</a></strong> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://ratikka.emiliarepo.dev/data.html">Open Data &amp; Credits</a> ·
  <a href="https://tramdle.emiliarepo.dev/">Tramdle Daily Puzzle</a>
</p>

# RATIKKA

Drive a tram, ride the Metro or catch a commuter train across Helsinki, Espoo and Vantaa. You can step off, explore on foot and board the next departure. [Play in your browser](https://ratikka.emiliarepo.dev/) with a keyboard and mouse, touch controls or a [gamepad](docs/controls.md#gamepad). You’ll need WebGL 2.

- **Trams** run on lines 1–13 and 15, with 1T and 5T on weekends. Try line 12 across Kruunuvuorensilta at sunset.
- **Metro** covers 30 stations. Take M1 from Kivenlahti to Vuosaari or M2 from Tapiola to Mellunmäki. Change branches at Itäkeskus.
- **Ring Rail** serves 24 stations. From Helsinki Central, take I via Tikkurila or P via Myyrmäki to the airport.

Choose a departure from the simulated HSL timetable and set the weather and season. Look out for [street events](docs/events.md) and listen for bilingual announcements and the [original score](docs/sound.md#music).

## Controls

| Action | Keyboard and mouse |
| --- | --- |
| Drive | Hold **W** for power or **S** to brake. Release to coast. **F** applies the emergency brake. **Space** operates the doors at a platform. See the [tram desk](docs/controls.md#x54-drivers-desk) for cab controls. |
| Walk or ride | Move with **WASD** and drag to look around. Press **E** when prompted to board, sit, stand or step off. See [walking controls](docs/controls.md). |
| Check your route | Press **M** for the map. Press **P** to pause or resume. |
| Explore from above | Press **G** for [Bird mode](docs/controls.md#bird-mode). The journey clock pauses until you return. |

On touchscreens use the movement pad and drag elsewhere to look around. If a trip fails to load, see [known issues](docs/issues.md).

## Run locally

Install Node.js 20 or newer with npm and Python 3.11 or newer. From the repository root, run

```sh
export RATIKKA_LINES=12,13,11
python3 scripts/setup.py
npm start
```

Open [the local game](http://127.0.0.1:8123). Setup creates a Python environment, installs dependencies, downloads source data and compiles a local city. Allow several GB of disk space. This three-line build avoids the additional pinned surveys required by the default central build. Keep the same line profile for later rebuilds. Read [rebuilding](docs/rebuilding.md) and [expanded terrain](docs/surveys.md#line-15-and-the-metro-corridor) before choosing a larger build. Keep experiments in a separate output directory to avoid overwriting a working city.

For client changes, run `npm run build && npm run typecheck`. With a prepared city you can also build the [macOS, Windows and Linux previews](docs/desktop.md).

## Project guide

- [Guides](docs/README.md) lists every page in `docs/` and when to read it.
- [Architecture](docs/architecture.md) explains how the Python compiler produces [city tiles](docs/city.md) for the TypeScript and Three.js client.
- [Sources and licences](docs/sources.md) documents the data. The [web edition guide](docs/web-edition.md) covers Cloudflare Pages and the city files stored in R2.
- [Contributor instructions](AGENTS.md), [roadmap](docs/roadmap.md), [known issues](docs/issues.md) and [development log](docs/progress.md) cover current work and verification.

---

RATIKKA is independent of HSL, the cities of Helsinki, Espoo and Vantaa, and the vehicle manufacturers. It uses OpenStreetMap data under ODbL 1.0 and Finnish open data under CC BY 4.0. See [credits and attribution](https://ratikka.emiliarepo.dev/data.html).
