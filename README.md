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

Step into the cab of a Helsinki tram, ride the Metro out to Espoo or catch a commuter train around the airport loop and west to Kauklahti. Whenever something catches your eye, step off, wander the streets and station halls on foot, and board whatever rolls in next. [Play in your browser](https://ratikka.emiliarepo.dev/) on a computer, phone or [gamepad](docs/controls.md#gamepad), watch the trailer there, or [play offline](#play-offline).

![A line 12 tram crossing Kruunuvuorensilta at sunset](docs/images/bridge.jpg)

## Around the region

Pick a line, stop or place on the [trip page](docs/interface.md#choosing-a-trip), then choose **Drive**, **Ride** or **Walk**. On the live map (**M**), trams and trains keep moving while your trip is paused; tap any vehicle to board it.

- **Trams** run on lines 1 to 13 and 15, with 1T and 5T at weekends.
- **Metro** serves 30 stations, with M1 from Kivenlahti to Vuosaari and M2 from Tapiola to Mellunmäki. Change branches at Itäkeskus.
- **Commuter trains** serve 35 stations: I and P around the airport loop, plus A to Leppävaara and E, L, U, Y and H west to Kauklahti, coupled into longer trains in the rush.
- **City bikes** wait at 542 real stations in Helsinki, Espoo and Vantaa. Take one from a rack, ride where you like and return it at another station.

![A cyclist on a yellow city bike passes a line 7 tram in front of Helsinki Cathedral on a summer day](docs/images/bike.jpg)

![A purple and white Sm5 commuter train on the I line at Helsinki Central, with a green train on the far platforms](docs/images/train.jpg)

Alongside the purple Sm5, the 106-metre green Sm7, older Sm4 and weekday-rush Sm2 share the main line with InterCity, Pendolino and night trains. Long-distance trains call at Helsinki Central, Pasila and Tikkurila and pass other platforms behind a warning chime.

![Double-deck InterCity trains, a Pendolino, an Sm2 and an Sm5 under the glass roof of Helsinki Central](docs/images/intercity.jpg)

Step off to wander the rebuilt stations on foot, from the vaulted hall and lit Asematunneli passage at Helsinki Central to the rock caverns of Lentoasema and Aviapolis and the coloured glass halls of Kivistö.

![The vaulted entrance hall of Helsinki Central with wooden kiosks, travellers, benches and the departure board ahead](docs/images/hall.jpg)

## Today’s Helsinki

New trips start in [today’s Helsinki](docs/interface.md#now-in-helsinki) season, weather and clock, or you can set your own. While following Helsinki, commuter and long-distance trains match real delays, and station boards show their tracks, delays and cancellations. Rain leaves puddles that dry over time; winter piles snowbanks beside the tracks, sends orange plough tractors down the streets and makes rails slippery enough to need sand.

![A line 12 tram beside rough ploughed snowbanks in low winter sun](docs/images/snow.jpg)

## Tickets and street life

Press **L** at a stop or on board for a free ticket; two [ticket inspectors](docs/events.md#ticket-inspectors) sometimes board. Outdoors, they send fare-dodgers flying into a hedge or snowbank; indoors, they bring out curling brooms and curl you along the platform. Try to board an InterCity or Pendolino, and they explain why HSL tickets are not valid there either.

![Two ticket inspectors with curling brooms beside an orange M300 train at Urheilupuisto Metro station](docs/images/inspectors.jpg)

Shopping streets fill with walkers, prams and wheelchairs, while cars, articulated lorries and lit buses roll past after dark.

![Helsinginkatu at autumn dusk, with a lit tram at the stop, people on the platform, street lamps in the red trees and lit windows above](docs/images/dusk.jpg)

Keep an eye on the streets too. [Street scenes](docs/events.md) come and go with the seasons and the clock, from pigeon judges in Aviapolis to yellow [maintenance trams](docs/events.md#maintenance-cars-at-night) sweeping snow or grinding rails after dark. Bilingual stop announcements call the way ahead, backed by an [original score](docs/sound.md#music).

![A green and yellow Valmet line 4 tram in heavy autumn rain at night near Lasipalatsi](docs/images/rain.jpg)

## Driving and controls

Take a [driver’s shift](docs/interface.md#driver-shifts) for a score on timekeeping, smoothness, doors and speed. Press **N** for [photo mode](docs/controls.md#photo-mode) to adjust the sky and lens, or **G** for [Bird mode](docs/controls.md#bird-mode) to fly above the city; both pause your journey until you return.

![The view from a Valmet tram cab in heavy rain on an evening along Aleksanterinkatu](docs/images/cab.jpg)

| Action | Keyboard and mouse |
| --- | --- |
| Drive | Hold **W** for power, **S** to brake and **F** for emergency brake. **Space** operates doors, **B** rings the bell, **Z** switches the wipers of a tram, **R** changes ends when stopped and **E** sands slippery rails. See the [X54 desk](docs/controls.md#x54-drivers-desk). |
| Walk or ride | Move with **WASD** and drag to look. Press **E** to board, sit, stand or step out, **L** for a ticket and **T** to wait at a stop. See [all controls](docs/controls.md). |
| Cycle | Press **E** at a yellow rack to take or return a bike. Pedal with **W**, brake with **S**, steer with **A** and **D**, and ring with **B**. Cross tram rails at a good angle. |
| Map and pause | Press **M** for the live map and **Esc** or **P** to pause or resume. |

On touchscreens, use the movement pad and drag elsewhere to look, with touch pedals for driving. If a trip fails to load, see [open issues](https://github.com/emiliarepo/ratikka/issues) or [report it](https://github.com/emiliarepo/ratikka/issues/new/choose).

## Play offline

Desktop builds for macOS (Apple silicon), Windows (x64) and Linux (x64) are on the [releases page](https://github.com/emiliarepo/ratikka/releases). Each archive packs the whole city (about 1.3 GB) to run offline. Both the web and desktop versions draw with WebGPU and fall back to WebGL 2.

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

## Licence

The code is under the [MIT License](LICENSE). Map data, fonts, voices, scanned materials and other third-party parts keep their own licences, listed in [sources and licences](docs/sources.md).

---

RATIKKA is independent of HSL, the cities of Helsinki, Espoo and Vantaa, and the vehicle manufacturers. AI agents write the code, and a person directs them. The voices are [synthetic](docs/sound.md#street-voices). It uses OpenStreetMap data under ODbL 1.0 and Finnish open data under CC BY 4.0. See [credits and attribution](https://ratikka.emiliarepo.dev/data.html).
