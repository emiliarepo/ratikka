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

Step into the cab of a Helsinki tram, ride the Metro out to Espoo or catch a commuter train around the airport loop. Whenever something catches your eye, step off, wander the streets and station halls on foot, and board whatever rolls in next. [Play in your browser](https://ratikka.emiliarepo.dev/) (WebGL 2) with keyboard and mouse, touch or a [gamepad](docs/controls.md#gamepad), or [play offline](#play-offline).

![A line 12 tram crossing Kruunuvuorensilta at sunset](docs/images/bridge.jpg)

## Around the region

Start on the [trip page](docs/interface.md#choosing-a-trip): pick a line by colour, click a stop on the map or search for a place, then choose **Drive**, **Ride** or **Walk**.

- **Trams** run on lines 1 to 13 and 15, with 1T and 5T at weekends.
- **Metro** serves 30 stations, with M1 from Kivenlahti to Vuosaari and M2 from Tapiola to Mellunmäki. Change branches at Itäkeskus.
- **Ring Rail** loops through 24 stations to the airport, with I via Tikkurila and P via Myyrmäki. At Helsinki Central, the new green Sm7 waits at the platform. It is 106 metres long, so walking to the front counts as exercise.

![A purple and white Sm5 commuter train on the I line at Helsinki Central](docs/images/train.jpg)

## Today’s Helsinki

New trips start in [today’s Helsinki](docs/interface.md#now-in-helsinki) season, weather and clock, or you can set your own. While the game follows Helsinki, the other I and P trains run as late as the real ones, and station boards show their tracks, delays and cancellations. Winter piles ploughed snowbanks beside the tracks, sends orange plough tractors down the streets and makes the rails slippery enough to call for sand.

![A line 12 tram beside rough ploughed snowbanks in low winter sun](docs/images/snow.jpg)

## Tickets and street life

Press **L** at a stop or on board for a free ticket, because two very serious [ticket inspectors](docs/events.md#ticket-inspectors) sometimes climb aboard. If they catch you without one outdoors, you leave the stop by air and land in a hedge or snowbank. Underground or under a roof, they bring out curling brooms and curl you neatly along the platform.

![Two ticket inspectors with curling brooms beside an M300 train at Urheilupuisto Metro station](docs/images/inspectors.jpg)

Keep an eye on the streets too. [Street scenes](docs/events.md) come and go with the seasons and the clock, from pigeon judges in Aviapolis to yellow [maintenance trams](docs/events.md#maintenance-cars-at-night) sweeping snow or grinding rails after dark. Bilingual stop announcements call the way ahead, backed by an [original score](docs/sound.md#music).

![A green and yellow line 4 tram on a wet autumn street at night near Lasipalatsi](docs/images/rain.jpg)

## Driving and controls

Take a [driver’s shift](docs/interface.md#driver-shifts) for a score on timekeeping, smoothness, doors and speed. To pause and look around, press **N** for [photo mode](docs/controls.md#photo-mode) to adjust the sky and lens, or **G** for [Bird mode](docs/controls.md#bird-mode) to fly above the city. Both hold your journey until you return.

![The view from a Valmet tram cab on a rainy evening along Aleksanterinkatu](docs/images/cab.jpg)

| Action | Keyboard and mouse |
| --- | --- |
| Drive | Hold **W** for power, **S** to brake and **F** for emergency brake. **Space** operates doors, **B** rings the bell, **R** changes ends when stopped and **E** sands slippery rails. See the [X54 desk](docs/controls.md#x54-drivers-desk). |
| Walk or ride | Move with **WASD** and drag to look. Press **E** to board, sit, stand or step off, **L** for a ticket and **T** to wait at a stop. See [all controls](docs/controls.md). |
| Map and pause | Press **M** for the map and **P** to pause or resume. |

On touchscreens, use the movement pad and drag elsewhere to look. If a trip fails to load, see [open issues](https://github.com/emiliarepo/ratikka/issues) or [report it](https://github.com/emiliarepo/ratikka/issues/new/choose).

## Play offline

Desktop previews for macOS (Apple silicon), Windows (x64) and Linux (x64) live on the [releases page](https://github.com/emiliarepo/ratikka/releases). Each archive packs the whole city (about 1 GB) to run offline and needs WebGL 2.

Because the previews are unsigned, your system asks you to confirm on first launch. They do not update themselves, though the main menu tells you when a newer version is ready to download. See [installation notes](desktop/INSTALL.md) for each system.

## Run locally

Install Node.js 20+ with npm and Python 3.11+, then run from the repository root:

```sh
export RATIKKA_LINES=12,13,11
python3 scripts/setup.py
npm start
```

Open [the local game](http://127.0.0.1:8123). Before building:

- Setup creates `.venv`, installs dependencies, downloads open data and compiles a city into `web/city`. Allow several GB.
- This three-line profile avoids the extra pinned surveys of the default build. Keep the same `RATIKKA_LINES` for rebuilds.
- Read [rebuilding](docs/rebuilding.md) and [expanded terrain](docs/surveys.md#line-15-and-the-metro-corridor) before building more.
- Put experiments in a separate output folder so a partial build cannot overwrite a working city.

For client changes, run `npm run build && npm run typecheck`. With a prepared city, you can also build the [desktop previews](docs/desktop.md).

## Project guide

- [Guides](docs/README.md) lists every page in `docs/`.
- [Architecture](docs/architecture.md) explains how the Python compiler builds [city tiles](docs/city.md) for the TypeScript and Three.js client.
- [Sources and licences](docs/sources.md) documents the data; [web edition](docs/web-edition.md) covers Cloudflare Pages and R2.
- [Contributor instructions](AGENTS.md) cover building and checks; plans and defects live in [issues](https://github.com/emiliarepo/ratikka/issues).

---

RATIKKA is independent of HSL, the cities of Helsinki, Espoo and Vantaa, and the vehicle manufacturers. It uses OpenStreetMap data under ODbL 1.0 and Finnish open data under CC BY 4.0. See [credits and attribution](https://ratikka.emiliarepo.dev/data.html).
