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

Drive a tram, ride the Metro or catch a commuter train across Helsinki, Espoo and Vantaa. You can step off, explore on foot and board the next departure. [Play in your browser](https://ratikka.emiliarepo.dev/) with a keyboard and mouse, touch controls or a [gamepad](docs/controls.md#gamepad). You’ll need WebGL 2.

- **Trams** run on lines 1–13 and 15, with 1T and 5T on weekends. Try line 12 across Kruunuvuorensilta at sunset.
- **Metro** covers 30 stations. Take M1 from Kivenlahti to Vuosaari or M2 from Tapiola to Mellunmäki. Change branches at Itäkeskus.
- **Ring Rail** serves 24 stations. From Helsinki Central, take I via Tikkurila or P via Myyrmäki to the airport.

New trips start in today’s Helsinki season, weather and time, or you can set your own. Take over a [driver’s shift](docs/interface.md#driver-shifts) and get a score, or stop time in [photo mode](docs/controls.md#photo-mode). Buy a ticket, because the [inspectors](docs/events.md#ticket-inspectors) do check. Listen for bilingual announcements and the [original score](docs/sound.md#music), and look out for [street events](docs/events.md) and the yellow maintenance trams at night.

<table>
  <tr>
    <td><img src="docs/images/bridge.jpg" alt="A line 12 tram crossing Kruunuvuorensilta at sunset"></td>
    <td><img src="docs/images/tram.jpg" alt="A green and yellow line 4 tram to Munkkiniemi in summer"></td>
  </tr>
  <tr>
    <td><img src="docs/images/rain.jpg" alt="A tram on a wet street at night, with autumn trees under the street lamps"></td>
    <td><img src="docs/images/cab.jpg" alt="The view from a tram cab on a rainy evening near Senaatintori"></td>
  </tr>
  <tr>
    <td><img src="docs/images/inspectors.jpg" alt="Two ticket inspectors with curling brooms at Urheilupuisto Metro station"></td>
    <td><img src="docs/images/snow.jpg" alt="A line 12 tram between rough ploughed snowbanks in low winter sun"></td>
  </tr>
</table>

## Controls

| Action | Keyboard and mouse |
| --- | --- |
| Drive | Hold **W** for power or **S** to brake. Release to coast. **F** applies the emergency brake. **Space** operates the doors at a platform. See the [tram desk](docs/controls.md#x54-drivers-desk) for cab controls. |
| Walk or ride | Move with **WASD** and drag to look around. Press **E** when prompted to board, sit, stand or step off. See [walking controls](docs/controls.md). |
| Check your route | Press **M** for the map. Press **P** to pause or resume. |
| Explore from above | Press **G** for [Bird mode](docs/controls.md#bird-mode). The journey clock pauses until you return. |

On touchscreens use the movement pad and drag elsewhere to look around. If a trip fails to load, see the [open issues](https://github.com/emiliarepo/ratikka/issues) or [report it](https://github.com/emiliarepo/ratikka/issues/new/choose).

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
- [Contributor instructions](AGENTS.md) cover building and checking. Plans and known defects are in the [issues](https://github.com/emiliarepo/ratikka/issues).

---

RATIKKA is independent of HSL, the cities of Helsinki, Espoo and Vantaa, and the vehicle manufacturers. It uses OpenStreetMap data under ODbL 1.0 and Finnish open data under CC BY 4.0. See [credits and attribution](https://ratikka.emiliarepo.dev/data.html).
