<h1 align="center">
  <a href="https://ratikka.emiliarepo.dev/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="web/identity/ratikka.svg">
      <img src="docs/images/wordmark-light.svg" alt="RATIKKA" width="420">
    </picture>
  </a>
</h1>

<p align="center">
  <strong><a href="https://ratikka.emiliarepo.dev/">Play in your browser</a></strong> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://ratikka.emiliarepo.dev/data.html">Open Data &amp; Credits</a> ·
  <a href="https://tramdle.emiliarepo.dev/">Tramdle Daily Puzzle</a>
</p>

Drive a tram, ride the Metro or catch a commuter train across Helsinki, Espoo and Vantaa. Step off, explore on foot and board the next departure. [Play in your browser](https://ratikka.emiliarepo.dev/) (WebGL 2) with keyboard, touch or a [gamepad](docs/controls.md#gamepad).

![A line 12 tram crossing Kruunuvuorensilta at sunset](docs/images/bridge.jpg)

Pick a line by colour, choose a stop on the map or search for a place on the [trip page](docs/interface.md#choosing-a-trip), then **Drive**, **Ride** or **Walk**.

- **Trams:** lines 1 to 13 and 15, plus 1T and 5T at weekends.
- **Metro:** 30 stations, M1 (Kivenlahti to Vuosaari) and M2 (Tapiola to Mellunmäki). Change at Itäkeskus.
- **Ring Rail:** 24 stations, I via Tikkurila and P via Myyrmäki to the airport. At Helsinki Central waits the 106-metre green Sm7, where walking to the front counts as exercise.

New trips follow [today’s Helsinki](docs/interface.md#now-in-helsinki) season, weather and time, or you can set your own. While the game follows Helsinki, other I and P trains run with real delays, and station boards show tracks, delays and cancellations. Winter brings ploughed snowbanks and slippery rails.

![A line 12 tram beside ploughed snowbanks in winter sun](docs/images/snow.jpg)

Press **L** for a free ticket, because two [ticket inspectors](docs/events.md#ticket-inspectors) sometimes board. Caught outdoors, you fly into a hedge or snowbank. Underground, they curl you along the platform with curling brooms.

![Two ticket inspectors with curling brooms at Urheilupuisto Metro station](docs/images/inspectors.jpg)

Look for [street scenes](docs/events.md), yellow [maintenance trams](docs/events.md#maintenance-cars-at-night) at night, bilingual announcements and an [original score](docs/sound.md#music).

![A green and yellow line 4 tram on a wet autumn street at night](docs/images/rain.jpg)

## Driving and controls

Take a [driver’s shift](docs/interface.md#driver-shifts) for a score on timekeeping, smoothness, doors and speed. Press **N** for [photo mode](docs/controls.md#photo-mode) or **G** for [Bird mode](docs/controls.md#bird-mode). Both pause your journey until you return.

![The view from a tram cab on a rainy evening near Senaatintori](docs/images/cab.jpg)

| Action | Keyboard and mouse |
| --- | --- |
| Drive | **W** for power, **S** to brake, **F** for emergency brake. **Space** for doors, **B** for the bell, **R** to change ends, **E** to sand rails. See the [X54 desk](docs/controls.md#x54-drivers-desk). |
| Walk or ride | **WASD** to move, drag to look. **E** to board, sit, stand or step off, **L** for a ticket, **T** to wait. See [all controls](docs/controls.md). |
| Map and pause | **M** opens the map, **P** pauses or resumes. |

On touchscreens, use the movement pad and drag to look. Offline desktop previews for macOS, Windows and Linux are on the [releases page](https://github.com/emiliarepo/ratikka/releases). They are unsigned, so your system asks you to confirm on first launch, and the menu flags updates; see [install notes](desktop/INSTALL.md).

## Run locally

Install Node.js 20+ with npm and Python 3.11+:

```sh
export RATIKKA_LINES=12,13,11
python3 scripts/setup.py
npm start
```

Open [the local game](http://127.0.0.1:8123). Setup creates `.venv`, downloads open data and compiles a city (allow several GB). This profile avoids the extra pinned surveys of the default build. Keep `RATIKKA_LINES` for rebuilds, read [rebuilding](docs/rebuilding.md) and [expanded terrain](docs/surveys.md#line-15-and-the-metro-corridor) before building more, and put experiments in a separate directory so a partial build cannot overwrite a working city. For client changes, run `npm run build && npm run typecheck`; with a prepared city, see [desktop previews](docs/desktop.md).

## Project guide

- [Guides](docs/README.md) lists every page in `docs/`.
- [Architecture](docs/architecture.md) and [city tiles](docs/city.md) explain the Python compiler and Three.js client.
- [Sources and licences](docs/sources.md) documents the data; [web edition](docs/web-edition.md) covers Cloudflare Pages and R2.
- [Contributor instructions](AGENTS.md) cover building and checks; plans and defects are in [issues](https://github.com/emiliarepo/ratikka/issues).

---

RATIKKA is independent of HSL, the cities of Helsinki, Espoo and Vantaa, and the vehicle manufacturers. It uses OpenStreetMap data under ODbL 1.0 and Finnish open data under CC BY 4.0. See [credits and attribution](https://ratikka.emiliarepo.dev/data.html).
