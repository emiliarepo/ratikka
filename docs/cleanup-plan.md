# Cleanup plan

A plan for tidying the folders and sharing more code. The moves start after 2.3.0 is out. P0, P1a and the move script are prepared before that. The [decisions](#6-decisions-22-december-2026) are made.

All counts are from `e071ac71` (22 December 2026) and come from scripts over the Git tree. Numbers marked *est.* are estimates.

## Summary

- Three script-made moves take the repository from 16 visible top-level folders to 11, and `src/` from 68 folders to 10. They change no behaviour.
- The proposed `src/` layout was tried against the real imports. Only 22 of 2,907 imports in the running game point the wrong way (50 of 3,746 with type imports). They become a short list to work off.
- Copied code is a small problem: about 1,300 of 154,000 lines. The real cost is **two designs for the same job**: one for trams and commuter trains, one for the Metro, plus one-off station wiring.
- `src/view/stage.ts` is the bottleneck. It names stations one by one, and 96 commits have changed it in ten days.
- About 12,500 unused lines can go early with little risk: 11,200 in check scripts that nothing names, 1,300 in the client. Up to 11,700 more are in check scripts that only secondary guides or other unused scripts name. About 7,500 more (*est.*) go through shared code.

**The five steps that give the most for the least risk:** P1 delete unused scripts and code, P2 top-level moves, P3 the `src/` move with an import check, P4 one station list, P10 one set of interface styles.

## 1. What is there now

### Top level

| Folder | Files | Text lines | Note |
| --- | ---: | ---: | --- |
| `src/` | 883 | 153,869 | Game client |
| `tooling/` | 477 | 61,795 | TypeScript mirror of `tests/`, `qa/`, `scripts/`, `sources/`, `native/` |
| `qa/` | 310 | 37,625 | Mostly one-off checks |
| `compiler/` | 145 | 25,688 | City compiler |
| `tests/` | 167 | 16,840 | Python tests; client tests are in `tooling/tests/` |
| `docs/` | 48 | 8,134 | |
| `sources/` | 75 | 7,145 | Data download scripts, used by the compiler |
| `cinema/`, `score/` | 47 | 5,288 | Trailer and music |
| `scripts/` | 17 | 2,307 | Build, package, publish |
| `web/` | 289 | 1,380 | Static files. Also the build output |
| `browser-tooling/` | 13 | 1,371 | Second TypeScript mirror |
| `types/` | 21 | 530 | Type tests |
| `native/` | 8 | 374 | Holds only `desktop/` |
| `functions/`, `changes/`, `deploy/` | 39 | 191 | |

### Code in `src/`

`metro/` is 408 files and 74,351 lines, 48% of `src/`. Next are `landmarks` 16,706, `view` 8,185, `core` 4,883, `rata` 4,711 and `traffic` 4,055. The other 62 folders average about 650 lines.

| Finding | Number |
| --- | --- |
| Folders used by only one other folder | About 28, nearly all by `view` |
| Folders for one place in the city | 18, such as `haakon`, `meilahti`, `linjat3` |
| Folders in one import cycle | 62 with types, 60 in the running game |
| File cycles in the running game | 2: Metro service with Tapiola service, and work cars with their models |
| `core` importing other folders | 14, including `landmarks`, `tram` and `valmet` |
| `view` importing `metro` | 62 imports, 28 of them in `stage.ts` |

Source files over 800 lines:

| File | Lines | File | Lines |
| --- | ---: | --- | ---: |
| `metro/west/lauttasaari-street` | 1,918 | `metro/journey` | 877 |
| `traffic/index` | 1,616 | `metro/kalasatama/redi` | 873 |
| `metro/hertsi/model` | 1,416 | `main` | 860 |
| `metro/siilitie/model` | 1,174 | `traffic/flow/index` | 855 |
| `view/buildings` | 1,127 | `metro/sornainen/hall` | 843 |
| `metro/west/koivusaari-street` | 1,109 | `core/session` | 837 |
| `hetki/setpieces` | 1,107 | `metro/aalto/passage` | 821 |
| `metro/itakeskus/halls` | 1,093 | `metro/central/mapped-bank` | 814 |
| `metro/keilaniemi/native` | 988 | `view/stage` | 977 |

Outside `src/`: `road-clearance.test.mts` 1,151, `metro-finnoo-west.test.mts` 985, `compiler/roads.py` 800.

### Copied text

Repeated blocks add up to 1,302 lines once names are normalised, 921 of them in the Metro.

| Pair | Lines |
| --- | ---: |
| `kaitaa/access` and `kivenlahti/access` | 132 |
| `matinkyla/west` and `niittykumpu/access` | 86–100 |
| `koivusaari-platform` and `lauttasaari-platform` | 58 |
| `tram/joint` and `valmet/running` (bellows) | 57 |
| `matinkyla/west-view` and `niittykumpu/access-view` | 55 |
| Three Keilaniemi approaches; three Helsinki Central exits | 24–26 each |

### Same job, two designs

| Job | Tram and commuter train | Metro | Shared already |
| --- | --- | --- | --- |
| Board, alight, take over, wait | `core/session` | `metro/journey` | Walking step, shift summary |
| Doors | 1.38 s and 1.75 s | 1.35 s, matched to platform | Door commands and status |
| Saloon and seats | `interior`, one spec per vehicle | `m300/saloon` | No |
| Cab | `desk` | `m300/desk` | Readout, driver demand |
| Fleet on screen | `view/fleet` | `metro/fleet` | No |
| Camera | `view/lens` | `metro/camera` | Head bob |
| Prompts and HUD | `surfacePrompt`, `surfaceTrip` | `metroPrompt`, `metroTrip` | Choice of prompt, `Trip` shape |
| Timetable, holds | `service`, `duties`, `separation` | `service`, `dispatch`, `tapiola-service` | No |
| Signals | Drive on sight, street signals | Speed ceiling from the train ahead | Different on purpose |
| Saves | Session save | Metro save with old-save repairs | No |
| Sound | `audio/index` | `metro/sound` | Audio context |
| Lifts | `rata` uses the Metro lift car | About 45 calls to shared lifts, 7 bespoke families | Partly |
| Passengers | `walkers`, `matkustajat` | `crowd`, `passengers`, `exchange` | Figures from `life` |

### Station code that could be data

- Station IDs appear as text 308 times in 78 files.
- 58 files deal with cutting the ground or sea around a station. 61 exported helpers do it, about 45 of them handwritten shader functions.
- `CityView` takes 25 positional arguments. Eleven are yes/no flags for one place, such as `openUniversityA`, `kamppiD` and `extendedRedi`.
- Rooms return slightly different shapes, so `world.ts` and `client.ts` ask `'points' in room` or `'openings' in west`.
- Metro station rooms branch on style flags in one 600-line `build()` function.
- The "admission" chain is 2,868 lines in `metro/east-access/`, `access/native-*`, `source-*`, `local-*` and the roster. It checks city hashes and binds the same doors again. Nobody asked for it, and its reviewed-city list needs an edit for each new city.

### Unused code, scripts and options

- `qa/unused.mjs` finds 2 modules (116 lines) and 149 declarations (1,173 lines) that no page uses. Most are walking routes that only tests call.
- Of 362 files in `qa/` and `tooling/qa/`, only 48 are reachable from CI, npm commands, `AGENTS.md`, skills or `scripts/`. Another 98 are reachable from the main guides or tests.
- 107 check scripts (11,174 lines) are named nowhere. 14 `central-*-waypoints.json` files also look unused, but tests build their names. **Keep those.**
- Track streaming flags are always on in the game. Tunnel visibility `'visible'` is used only by tests.
- `scripts/city_release_v2.py` looks old but five other scripts use it. It stays until P9.
- CI runs 11 named Python test files of about 166, and the client tests that need no city. The rest run in the [City checks workflow](city-checks.md).

### What changes together

| File | Commits | Usually with |
| --- | ---: | --- |
| `view/stage.ts` | 96 | `metro/world` 23, `view/city` 22, `main` 19 |
| `view/city.ts` | 62 | `stage` 22 |
| `metro/world.ts` | 60 | `client` 20 |
| `metro/client.ts` | 58 | `journey` 22, `main` 22 |
| `main.ts` | 52 | `ui/pages` 22 |
| `metro/journey.ts` | 48 | `core/session` 9 |

28 commits touched three or more station folders.

### Interface styles

Eight style sheets, 756 lines, hold 130 different colours, 33 font sizes, 22 corner radii, 69 paddings and more than 30 screen-size rules. 51 shared variables exist but are not used for everything. This is the measurable part of "sloppy UI".

## 2. What really hurts

| Problem | Evidence | Worth fixing |
| --- | --- | --- |
| Station wiring sits in shared files | `stage.ts` numbers above. Two station agents nearly always meet there | Yes, first |
| Each station cuts the ground its own way | Water showed below escalators at several stations (596fb330), then in the Keilaniemi lifts (62eae493), and the ground needed a separate fix at the outer stations (2e4f9d98). [Finnoo report](https://github.com/emiliarepo/ratikka/issues/689): "Other stations are at risk" | Yes. Open #619 starts with the sea |
| A shared station feature touches every station | e5916835 (lift prompt, floor guides) changed 22 station folders in 103 files | Yes |
| Travel features are written twice | Shifts, inspectors and shared walking each changed `journey` and `session` | Yes, in small steps |
| Admission chain | New city means new client constants. Two cities' rules are kept in one client | Yes, when a bake allows it |
| Hard to find things | 68 folders, Finnish and English mixed, `core` holding both maths and trams | Yes, by moving |
| Large files | Only `stage`, `main` and the station `build()` cause conflicts | Only those three |
| Copied blocks | 1,300 lines | Only as part of other steps |

Sharing works here. One saloon removed 565 lines net (7528f9ba), one prompt removed 436 (0a7c16a3) and one Metro world removed about 22,000 (cb07d9f6).

**Leave these alone:**

- The compiler's structure. Every module is used and the steps are ordered. Only `sources/` moves in beside it.
- The traffic controller. It has its own [model check](traffic.md), and a rewrite is a separate job.
- Landmark geometry and measured station shapes. They are long because places differ.
- The tile worker in `core/files.ts`, the Cloudflare function, `deploy/`, the city format and Three.js.
- Real differences between modes: Metro speed ceiling, berth tolerance, Tapiola turnback, door timings and step rate.
- Encounters. They are content.

## 3. Target layout

### Top level

| Folder | Holds |
| --- | --- |
| `compiler/` | City compiler, with `compiler/sources/` for downloads |
| `deploy/` | City pins, unchanged |
| `desktop/` | Desktop app |
| `docs/` | Guides, with `docs/changes/` for release notes in waiting |
| `functions/` | Cloudflare function. Must stay at the root |
| `media/` | `media/score/` and `media/film/` |
| `qa/` | Everyday checks. `qa/studies/` for the few one-off ones worth keeping |
| `scripts/` | Build, package, publish |
| `src/` | Game client |
| `tests/` | All tests, with `tests/types/` |
| `web/` | Static files and build output |

`.agents/` and `.github/` stay. The two TypeScript mirrors disappear: each `.mts` file sits beside the code it serves.

### `src/`

Ten folders and `main.ts`. A folder may import from the ones above it in this table, not below.

| Folder | Holds | Files | Lines |
| --- | --- | ---: | ---: |
| `core/` | Plain maths, file records, timing. Imports no other folder | 10 | 740 |
| `render/` | Materials, light, weather, packed meshes | 19 | 3,289 |
| `vehicles/` | Trams, trains, saloon, desk, work cars | 71 | 10,785 |
| `travel/` | Timetables, duties, driving, boarding, saves | 18 | 5,130 |
| `town/` | Ground, buildings, streets, track, bridges, water, landmarks, places | 231 | 34,402 |
| `stations/` | Metro and railway stations, shared station parts, tunnels | 388 | 71,326 |
| `life/` | People, crowds, traffic, encounters, wildlife, winter | 76 | 14,800 |
| `audio/` | Music, speech, effects | 5 | 1,259 |
| `ui/` | Menu, HUD, map, lines, finder, gamepad, photo | 38 | 5,622 |
| `scene/` | Puts it all on screen: stage, city view, fleets, cameras | 24 | 5,544 |

**Do not name a folder `src/city/`.** It would compile into `web/city/`, which is ignored by Git and served by the city function. That is why the area is called `town`.

### Where new code goes

1. Ask what the thing is, not which mode uses it first. A lift is a station part. A door timing belongs to a vehicle.
2. One place in the city goes in `town/places/`, a known building in `town/landmarks/`, one station in `stations/metro/` or `stations/rail/`.
3. If two stations need it, it goes in `stations/parts/`.
4. A new folder needs at least two files. A new folder directly under `src/` needs the owner's yes.
5. Station names, IDs and coordinates stay in that station's folder.
6. Folder names are English, except place names.

`qa/check_layers.py`, new and run in CI, enforces the import order. It starts with the 50 known exceptions in a list. The list may only shrink. The largest groups are `travel` → `stations` (16, the Metro journey naming stations), `vehicles` → `travel` (12, mostly types) and `ui` → `scene` (7, camera types).

### Old path to new path, top level

| Old | New |
| --- | --- |
| `browser-tooling/cinema/` | `media/film/` |
| `browser-tooling/qa/`, `browser-tooling/*.mts` | `qa/page/`. Code for the page is compiled with other settings than the tools in `qa/`, so it needs its own folder |
| `changes/` | `docs/changes/` |
| `cinema/` | `media/film/` |
| `native/desktop/`, `tooling/native/desktop/` | `desktop/` |
| `score/` | `media/score/` |
| `sources/`, `tooling/sources/` | `compiler/sources/` |
| `tooling/compiler/` | `compiler/` |
| `tooling/native/rust/` | Delete. Left from the removed Rust trial |
| `tooling/qa/` | `qa/` |
| `tooling/scripts/` | `scripts/` |
| `tooling/tests/` | `tests/` |
| `tooling/web/contact/test.ts` | `tests/contact-network.mts`. The script changes the two Python tests that run it as `web/contact/test.js` |
| `types/` | `tests/types/` |
| `src/quays/test.ts` | Delete. Nothing uses it |
| `.agents/`, `.github/`, `compiler/`, `deploy/`, `docs/`, `functions/`, `qa/`, `scripts/`, `tests/`, `web/`, root files | Unchanged |

A script applied these rules to all tracked files and found no two files landing on one path.

### Old path to new path, `src/`

The longest matching old path wins, so a named file beats its folder. File names stay the same unless shown. Each of the 881 TypeScript files has exactly one new path, and `main.ts` stays where it is. Two station README files follow their folders. `web/lento/`, `web/finder/` and `web/linjat/` style sheets follow their folders.

**`src/core/`** (10 files, 740 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `core/` | `core/` | 10 | 740 |

**`src/render/`** (19 files, 3,289 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `core/`: `helsinki` | `render/` | 1 | 74 |
| `view/`: `cadence`, `held`, `lighting`, `mesh`, `mobile-startup`, `packed`, `panels`, `recovery`, `showers`, `weather` | `render/` | 10 | 1,465 |
| `optics/` | `render/optics/` | 5 | 1,349 |
| `rainlight/` | `render/rainlight/` | 3 | 401 |

**`src/vehicles/`** (71 files, 10,785 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `core/`: `compact`, `stock` | `vehicles/` | 2 | 51 |
| `tram/` | `vehicles/artic/` | 12 | 1,899 |
| `desk/` | `vehicles/desk/` | 2 | 320 |
| `metro/m300/` | `vehicles/m300/` | 8 | 1,485 |
| `metro/classic/` | `vehicles/metro-classic/` | 4 | 449 |
| `metro/stock.ts` | `vehicles/metro-stock.ts` | 1 | 27 |
| `interior/` | `vehicles/saloon/` | 3 | 328 |
| `lahijuna/` | `vehicles/sm5/` | 12 | 1,592 |
| `sparakoff/` | `vehicles/sparakoff/` | 5 | 1,458 |
| `valmet/` | `vehicles/valmet/` | 9 | 1,497 |
| `tyovaunut/` | `vehicles/workcars/` | 7 | 738 |
| `x34/` | `vehicles/x34/` | 6 | 941 |

**`src/travel/`** (18 files, 5,130 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `core/`: `depot`, `drive`, `driver-controls`, `driver-shift`, `duties`, `restaurant`, `separation`, `service`, `session`, `shift`, `workcars` | `travel/` | 11 | 3,121 |
| `metro/`: `data`, `dispatch`, `journey`, `service`, `tapiola-service` | `travel/metro/` | 5 | 1,866 |
| `sharing/` | `travel/sharing/` | 1 | 109 |
| `core/start_slots.ts` | `travel/start-slots.ts` | 1 | 34 |

**`src/town/`** (231 files, 34,402 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `bridges/` | `town/bridges/` | 9 | 1,060 |
| `metrosilta/` | `town/bridges/metro/` | 4 | 572 |
| `pasilansilta/` | `town/bridges/pasila/` | 2 | 457 |
| `decks/` | `town/bridges/raised/` | 4 | 308 |
| `core/`: `kurvi`, `vuorikatu`, `walls` | `town/buildings/` | 3 | 159 |
| `view/`: `central`, `decoration`, `halls`, `roof`, `windows` | `town/buildings/` | 5 | 240 |
| `view/buildings.ts` | `town/buildings/index.ts` | 1 | 1,127 |
| `residential/` | `town/buildings/residential/` | 9 | 1,491 |
| `streetfront/` | `town/buildings/shopfronts/` | 3 | 529 |
| `solid/` | `town/buildings/solid/` | 5 | 583 |
| `kivitalo/` | `town/buildings/stone/` | 3 | 535 |
| `flora/` | `town/flora/` | 5 | 896 |
| `core/`: `elevations`, `files`, `spatial` | `town/ground/` | 3 | 704 |
| `view/`: `distant`, `horizon`, `horizon-stream`, `horizon-worker`, `terrain` | `town/ground/` | 5 | 1,735 |
| `kansi/` | `town/ground/decks/` | 1 | 132 |
| `edges/` | `town/ground/edges/` | 1 | 147 |
| `rock/` | `town/ground/rock/` | 4 | 497 |
| `landmarks/` | `town/landmarks/` | 124 | 16,584 |
| `raide/` | `town/landmarks/central-tracks/` | 1 | 235 |
| `torni/` | `town/landmarks/pasila-tower/` | 1 | 291 |
| `haakon/` | `town/places/haakon/` | 1 | 187 |
| `itavayla/` | `town/places/itavayla/` | 2 | 204 |
| `jokeri/` | `town/places/jokeri/` | 2 | 119 |
| `junatie/` | `town/places/junatie/` | 2 | 483 |
| `linjat3/` | `town/places/kaarlenkatu/` | 1 | 56 |
| `kanava/` | `town/places/kanava/` | 1 | 37 |
| `karhupuisto/` | `town/places/karhupuisto/` | 3 | 332 |
| `niemi/` | `town/places/koirasaaret/` | 1 | 267 |
| `leonkatu/` | `town/places/leonkatu/` | 1 | 149 |
| `meilahti/` | `town/places/meilahti/` | 1 | 91 |
| `sompa/` | `town/places/sompa/` | 1 | 256 |
| `vallila/` | `town/places/vallila/` | 1 | 323 |
| `stops/` | `town/stops/` | 1 | 526 |
| `view/`: `hanging-lamps` | `town/streets/` | 1 | 48 |
| `suojatie/` | `town/streets/crosswalks/` | 1 | 67 |
| `surroundings/` | `town/streets/furniture/` | 1 | 173 |
| `roads/` | `town/streets/roads/` | 3 | 357 |
| `opastin/` | `town/streets/signals/` | 2 | 235 |
| `steps/` | `town/streets/steps/` | 2 | 84 |
| `ura/` | `town/track/groove/` | 1 | 131 |
| `view/track.ts` | `town/track/index.ts` | 1 | 332 |
| `pointwork/` | `town/track/points/` | 1 | 89 |
| `verkko/` | `town/track/wire-supports/` | 1 | 254 |
| `contact/` | `town/track/wires/` | 1 | 262 |
| `marine/` | `town/water/boats/` | 2 | 563 |
| `piers/` | `town/water/piers/` | 1 | 288 |
| `quays/` | `town/water/quays/` | 2 | 207 |

**`src/stations/`** (388 files, 71,326 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `metro/` | `stations/metro/` | 233 | 43,646 |
| `metro/access/`: `whole-map-native-roster` | `stations/metro/admission/` | 1 | 107 |
| `metro/east-access/` | `stations/metro/admission/` | 13 | 1,177 |
| `metro/access/local-*.ts` | `stations/metro/admission/local-*.ts` | 3 | 215 |
| `metro/access/native-*.ts` | `stations/metro/admission/native-*.ts` | 16 | 1,133 |
| `metro/access/source-*.ts` | `stations/metro/admission/source-*.ts` | 2 | 236 |
| `metro/east/hakaniemi-*.ts` | `stations/metro/hakaniemi/*.ts` | 12 | 2,634 |
| `metro/east/itis-*.ts` | `stations/metro/itakeskus/*.ts` | 3 | 301 |
| `metro/west/koivusaari-*.ts` | `stations/metro/koivusaari/*.ts` | 3 | 1,745 |
| `metro/west/lauttasaari-*.ts` | `stations/metro/lauttasaari/*.ts` | 6 | 2,286 |
| `metro/west/`: `junction` | `stations/metro/ruoholahti/` | 1 | 117 |
| `metro/west/ruoholahti-*.ts` | `stations/metro/ruoholahti/*.ts` | 3 | 872 |
| `metro/west/harbour*.ts` | `stations/metro/ruoholahti/harbour*.ts` | 6 | 1,176 |
| `metro/east/`: `kurvi-bank` | `stations/metro/sornainen/` | 1 | 29 |
| `metro/central/university-*.ts` | `stations/metro/university/*.ts` | 13 | 3,852 |
| `metro/west/urheilupuisto*.ts` | `stations/metro/urheilupuisto/` (`index`, `c`, `street`) | 3 | 550 |
| `metro/access/` | `stations/parts/access/` | 13 | 1,829 |
| `metro/displays/` | `stations/parts/displays/` | 1 | 310 |
| `metro/entrances/` | `stations/parts/entrances/` | 1 | 66 |
| `metro/escalator/` | `stations/parts/escalator/` | 1 | 287 |
| `metro/passage/` | `stations/parts/passage/` | 3 | 776 |
| `metro/stations/` | `stations/parts/platforms/` | 19 | 2,752 |
| `rata/` | `stations/rail/` | 28 | 4,711 |
| `metro/bore/` | `stations/tunnel/` | 3 | 519 |

**`src/life/`** (76 files, 14,800 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `matkustajat/` | `life/central-passengers/` | 2 | 266 |
| `hetki/` | `life/encounters/` | 14 | 3,589 |
| `metro/crowd/` | `life/metro-crowd/` | 17 | 2,065 |
| `metro/exchange/` | `life/metro-exchange/` | 1 | 214 |
| `metro/passengers/` | `life/metro-passengers/` | 1 | 152 |
| `life/` | `life/people/` | 6 | 1,005 |
| `traffic/` | `life/traffic/` | 15 | 4,055 |
| `vaihto/` | `life/tripla/` | 1 | 199 |
| `walkers/` | `life/walkers/` | 3 | 587 |
| `wildlife/` | `life/wildlife/` | 9 | 1,834 |
| `talvi/` | `life/winter/` | 7 | 834 |

**`src/audio/`** (5 files, 1,259 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `audio/` | `audio/` | 3 | 950 |
| `metro/sound/` | `audio/metro/` | 2 | 309 |

**`src/ui/`** (38 files, 5,622 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `view/`: `snapshot` | `ui/` | 1 | 16 |
| `ui/` | `ui/` | 20 | 2,733 |
| `finder/` | `ui/finder/` | 2 | 372 |
| `gamepad/` | `ui/gamepad/` | 2 | 252 |
| `linjat/` | `ui/lines/` | 2 | 275 |
| `kartta/` | `ui/map/` | 7 | 1,481 |
| `lento/` | `ui/photo/` | 4 | 493 |

**`src/scene/`** (24 files, 5,544 lines)

| Old | New | Files | Lines |
| --- | --- | ---: | ---: |
| `metro/`: `east-extension`, `east-scenery`, `west-extension` | `scene/` | 3 | 264 |
| `view/`: `bob`, `city`, `fleet`, `lens`, `nearby`, `passenger`, `scene-data`, `stage`, `street`, `warm` | `scene/` | 10 | 3,222 |
| `landmarks/terminus.ts` | `scene/central-station.ts` | 1 | 122 |
| `tarkastus/` | `scene/inspectors/` | 6 | 1,143 |
| `metro/camera.ts` | `scene/metro-camera.ts` | 1 | 108 |
| `metro/client.ts` | `scene/metro-client.ts` | 1 | 298 |
| `metro/fleet.ts` | `scene/metro-fleet.ts` | 1 | 103 |
| `metro/world.ts` | `scene/metro-world.ts` | 1 | 284 |

### Everything that depends on a path

| Place | What to change | Risk |
| --- | --- | --- |
| Imports in `src/` | 3,746 imports. Script rewrites them | Low, the compiler catches misses |
| Tests and tools importing `web/…js` | 2,184 mentions in 437 `tooling/` files, 31 in `tests/`, 16 in `scripts/` | Low |
| Python checks importing `/metro/…js` in the page | 298 mentions in 80 `qa/` files, a few in film scripts | **High.** Plain text, fails only in a browser. The script stops at any `/x/y.js` text it cannot map |
| `package.json`, five `tsconfig*.json` | Tools config: `rootDir` becomes `.`, include `tests`, `qa`, `scripts`, `compiler`, `desktop`. [Tried](#the-move-script), and the script does it | Low |
| `.gitignore`, `qa/check_ignores.py` | Folder patterns, three probe names, then `npm run ignores:sync` | Low |
| `qa/check_tree.py` | Allows audio only under `web/audio/`, which stays | None |
| `qa/check_links.py` | Finds broken guide links. No change | None |
| `ci.yml`, `city-checks.yml` | Test file names, `src/` text search | Low |
| `release.yml`, `deploy-cloudflare.yml`, `.github/actions/city` | `native/desktop/package.py`, `INSTALL.md` | Medium, a release proves it |
| `scripts/package_site.py` | Fixed names: `view/stage.js` and its `fleet.js` import, `core/elevations.js`, `metro/client.js`, `score/…`. It can also package **older revisions**, whose paths differ | **High.** Give it the old names for old revisions, or drop that option |
| `scripts/isolated_extras.py`, `scripts/build.py`, `sync_city_r2.py` | Link `web/core`, `web/bridges`, `web/traffic`, `sources/traffic`, `sources/walkers` | Medium. Only a bake uses them |
| Compiler imports of `sources.*` | Module names. About 18 scripts find the root by counting folders up, which breaks one level deeper | Medium |
| `.local/sources`, `.local/score` | Data caches, **not** these folders. The script must skip `.local/` | High if missed |
| `score/speech.json` | Source hashes by relative path. Check audio still verifies | Medium |
| City and release digests | The source digest is only stamped in the page. The live check uses the pinned city. No new bake needed | None |
| Desktop app | Packs the published file list. Settings and saves are tied to the site address, not to file paths | Low |
| Skills and `AGENTS.md` | Path mentions. The traffic skill reads history of `src/traffic`, so give it both paths | Low |
| Guides | 258 mentions of `qa/`, 184 of `src/`, 102 of `sources/` | Low |
| Players' browsers | No service worker. Pages are always rechecked. Only `/audio/`, `/vendor/` and `/city/tiles/` are kept for long, and those addresses do not change | See below |

**Open tabs.** Someone playing while a version is released may later ask for a file by its old address, for example when first entering the Metro. That fails until they reload. So ship the `src/` move in one version, and first add a "game was updated, reload" message when a late load fails. Do not leave forwarding files: they could load the game twice.

**Relative addresses.** `core/city-url.ts` and `audio/` load files relative to themselves. Keep both one level deep.

### The next step: fewer script files

About 890 script files load before the menu. Bundling them comes after this cleanup. The layout helps by giving clear cut points: `main`, `scene/metro-client`, each station folder and three workers (tiles, horizon, roads). The import check keeps those points clean, and P4 makes stations load from one list.

## 4. Refactoring steps

### The move script

`scripts/move.py` holds the path tables. If this plan and the script differ, the script counts. It has four stages, each a pull request of its own: `small` (P2a), `sources` (P2b), `mirrors` (P2c) and `src` (P3).

```sh
python3 scripts/move.py apply sources                               # rename, rewrite, git add
python3 scripts/move.py prove sources --before main --after HEAD    # then compare both builds
```

It starts from the tables each time. A branch that conflicts is not merged by hand: take fresh `main`, run the stage and commit. For another agent's open branch, run the stage on that branch, commit, then merge.

It changes nothing if a new file has no place in the tables, or if code names an old path it cannot place. That includes paths in parts, like `join(root,'web','core')`, and modules named without `web/`, like `'core/spatial.js'`. The few edits no rule can make, mostly settings, are listed in `PATCHES`. Each must match exactly once.

**Proof for a move.** `prove` builds both revisions in folders of their own and compares every file and every compiled module.

- Outside paths, each byte must be equal. A changed path must be the one the tables give.
- Python files must keep the same syntax tree.
- A separate search, which does not use the rewriting rules, looks for any old path left behind.

Then run the client tests, the Python tests, `check_layers` and the City checks workflow. In the trial the tests found old names that the first version of the proof missed.

**Trial, 22 December 2026.** All four stages ran on a throwaway branch.

| Stage | Files moved | Files rewritten | Differences |
| --- | ---: | ---: | ---: |
| `small` | 139 | 80 | 0 |
| `sources` | 85 | 100 | 0 |
| `mirrors` | 484 | 21 | 0 |
| `src` | 855 | 1,244 | 0 |

The proof compared 2,472 files and 1,362 compiled files in each stage. The finished tree builds and passes the type check. Python tests give the same result before and after: 966 pass, 185 skip and 3 need data this machine lacks. The client tests that need no city pass (1,170, with 154 skipped), and so do the recorded rooms and rides, with the pinned city. Most other tests with a city, the browser checks, a desktop build and a bake were not run on it.

**Tools settings.** With sources and output in one tree, TypeScript finds `web/x.js` before it looks through `rootDirs`, and the tools lose their types. So `types:browser` writes the declarations beside the modules in `web/`, where Git ignores them. `tsconfig.tools.json` then needs no `rootDirs`. This was tried and works.

### Shared code

| Step | What changes | Deleted | Lines, *est.* | Risk |
| --- | --- | --- | ---: | --- |
| P4 Station list | Stations register themselves. `stage`, `city`, `metro-world` and `metro-client` stop naming them. 25 arguments become one object | 11 place flags, shape checks, three extension files | −900 | Medium |
| P5 One journey | Boarding, alighting, taking over, prompts, HUD and saves behind one interface | Second prompt, HUD branches, half of the boarding code | −900 | High |
| P6 Vehicles | One fleet, camera and sound path. Metro saloon joins the shared saloon. Shared bogie, bellows, clean-up | `metro-fleet`, `metro-camera`, parts of `m300/saloon` | −800 | Medium |
| P7 Openings | A station gives floor outlines. One rule cuts ground and sea | About 45 shader functions | −1,200 | Medium, visible |
| P8 Western stations | Kivenlahti, Espoonlahti, Soukka, Kaitaa, Matinkylä and Niittykumpu built from `plan.ts` data by one builder. Split `build()` by part | Copied routes, lifts and views | −700 | Medium, visible |
| P9 Admission | A new bake writes one 30-station Metro file. Then the chain goes | 2,868 lines, the nested older city, old release formats | −3,000 | Medium, needs a bake |

P4 to P9 will add some lines too. The estimates are net. Do not chase the number.

**Station (P4).** Types live in `stations/room.ts`. One list, `stations/list.ts`, holds a loader per station.

```ts
interface StationRoom {
  readonly group: Group
  readonly walk: Walk                    // floor and walls for a person
  readonly doors: readonly StreetDoor[]
  readonly openings: readonly Opening[]  // outline and level, used by P7
  readonly sights: readonly Point[]      // [] when none
  update(frame: RoomFrame): void
  dispose(): void
}
interface StationEntry {
  readonly id: string
  readonly reach: number                 // metres at which to load
  load(): Promise<(site: Site) => StationRoom>
}
```

Every field is always present, so nobody tests for shapes. `CityView` gets `{scene, data, quality, openings}`.

**Journey (P5).** `Session` and `MetroJourney` both implement this first, without changing inside. Shared parts then move into common functions one at a time.

```ts
interface Journey {
  readonly mode: 'walk' | 'ride' | 'drive'
  readonly vehicle: DrivenCar | undefined
  offers(): Offers                       // what the prompt can say
  trip(): Trip                           // what the HUD shows
  board(): void; alight(): void; takeOver(): void
  advance(dt: number, input: DriverInput): void
  save(): unknown
}
interface Authority {                    // stays different per mode
  ceiling(s: number): number
  berth(stop: Stop): number              // allowed stopping error, metres
}
```

**Vehicle (P6).** Data per vehicle, in its own folder:

```ts
interface VehicleSpec {
  readonly saloon: SaloonSpec
  readonly doors: { open: number; close: number }
  readonly cab: CabSpec
  readonly sound: SoundSpec
}
```

`travel/` knows these types and no stations. `stations/` never imports `ui/`. `ui/` sees `Trip` and `Offers`, never a train.

**Saves.** Old saves must still load: 22 station revisions, old track distances and three save slots. Put the repairs in `travel/metro/old-saves.ts` with one fixture per format. Never delete a repair during cleanup.

### Proof that behaviour did not change

| Check | Proves | Needs |
| --- | --- | --- |
| Room hashes: build every station in Node and hash positions, indices, colours and transforms | P4, P6, P8 kept the same shapes | GitHub |
| Replays: fixed rides and drives at 15 and 60 Hz, writing position, doors and prompt per second | P5, P6 kept the same play | GitHub, with the city |
| Save fixtures from released versions | P5 keeps saves | GitHub |
| `qa.regional_selector --rooms --legacy` | Doors, gates and routes work | Mac browser |
| Matching pictures, day and night | P7, P8, P10 look right | Mac browser |

P7 changes ground cuts on purpose, so hashes will differ. Pictures of each shoreline and entrance decide.

## 5. Work packages

| | Package | Depends on | Works in | Where | You can stop here because |
| --- | --- | --- | --- | --- | --- |
| P0 | Land open work, record baselines | 2.3.0 | `qa/` only | GitHub, one city run | Only checks were added |
| **P1** ★ | Delete unused: a) check scripts, b) client code and options | P0 | a) `qa/`, `tooling/qa/`; b) `src/`, tests | GitHub | Nothing used was removed |
| **P2** ★ | Top level: a) small folders, b) `sources/`, c) the two mirrors | P1a | Everything outside `src/` | GitHub. One desktop build | Each is complete alone |
| **P3** ★ | `src/` move, reload message, import check | P1b, P2c | `src/` and every path to it | GitHub, then one short Mac check | Layout is final |
| **P4** ★ | One station list | P3 | `scene/`, `stations/list`, room endings | GitHub, one Mac pass | Per station, old and new wiring can coexist |
| P5 | One journey | P3 | `travel/`, `ui/prompt`, `guidance`, `hud`, `main` | GitHub, one Mac pass | Each shared part lands alone |
| P6 | Vehicles, fleet, camera, sound | P3; fleet and camera after P4 | `vehicles/`, `audio/metro`, then two pairs in `scene/` | GitHub, one Mac pass | One vehicle at a time |
| P7 | Ground and sea openings | P4, #619 | `town/ground`, station cuts | Mac pictures | One station at a time |
| P8 | Western stations from data | P4 | Six station folders, `stations/parts` | GitHub, Mac pictures | One station at a time |
| P9 | Remove admission | P4, a new bake | `compiler/`, `stations/metro/admission`, release scripts | Bake, GitHub, Mac pass | The old city still works until the switch |
| **P10** ★ | Interface styles: one set of colours, sizes, spacing and buttons | P3 | `web/ui/`, `ui/` pages, not `hud.ts` | Mac pictures | One screen at a time |

★ marks the five that give the most for the least risk.

**Order**

1. P0. Merge or close #605, #613, #619, #621 and #622 first. The trailer must be rendered before P2a moves its folder.
2. P1a and P1b together. They share no files if P1b leaves `qa/` alone.
3. P2a, P2b, P2c. They can be prepared together but merge one by one, rerunning the script each time.
4. P3 alone. Nobody else edits `src/` that day.
5. P4, P5, P10 and the `vehicles/` part of P6 together. `scene/metro-client.ts` belongs to P4. P5 waits for P4 before touching it. Style sheets belong to P10, `hud.ts` and `main.ts` to P5.
6. P7 and P8 are split by station, one owner per station folder. P7 takes the eastern and central stations first while P8 has the west.
7. P9 whenever the next city is baked. Do not bake only for this.

Moves and behaviour changes never share a pull request. The Mac runs one browser check at a time, so the packages above queue for it.

**P1a rule.** Delete a script if nothing names it and its question is answered. The candidates are in the [appendix](#appendix-check-scripts-named-nowhere). Another 98 files (11,739 lines) are named only in secondary guides, the log or other unused scripts. Decide those by reading. Default: delete, and keep in `qa/studies/` only what somebody would run again.

**P1b rule.** Move test-only routes into `tests/`. Delete the rest of what `qa/unused.mjs` lists. Set the always-on options and remove them.

## 6. Decisions, 22 December 2026

| Question | Decision |
| --- | --- |
| May old check scripts be deleted? | Owner: yes. Git keeps them. |
| English folder names inside `src/`? | Owner: yes, with place names kept. `kartta` becomes `ui/map`, `hetki` becomes `life/encounters`. |
| Move all of `src/` in one go? | Owner: yes. Players get one interruption, and other work pauses for one day. |
| May the next city bake write one combined Metro file? | Yes, when a bake happens anyway. No bake only for this. |
| Should tools run without a build step on a newer Node? | Not now. The mirrors can go without it. |

## Main risks

- **Page addresses hidden in text.** Python checks load game files by name. A missed one fails only in a browser. The move script refuses unknown names.
- **Old saves.** P5 touches them. No merge without the save fixtures.
- **Stations that differ for a reason.** The shared builder must take measurements as data. If a station needs a special case, leave it out of the builder.
- **Parallel work.** Any `src/` branch left open during P3 needs the script run on it.
- **Small tests on CI.** Most station tests need a city, so each package needs a City checks run, not only green CI.

## Appendix: check scripts named nowhere

No command, workflow, skill, guide, test or other file names these. Read each once before deleting.

`qa/`: `aalto`, `approach_views`, `arabianranta`, `bake_cost`, `baltic`, `burial_views`, `central-b-approach.json`, `coast_map`, `crossfall`, `fast_forward`, `finlandia`, `foliage`, `ground_compare`, `hameentie`, `harbour_court`, `harbour_fixtures`, `hillside_foundations`, `hillside_views`, `jokeri_exit_views`, `jokeri_neighbours`, `jokeri_sites`, `jokeri_tunnels`, `journey_loading`, `kalasatama`, `kansallinen`, `karvat`, `kulosaari_rail`, `laajasalo`, `landmark_motion`, `line8_review`, `linjat3_ground`, `long_tram_views`, `m300_desk`, `map_presentation`, `metro_bore`, `metro_crowd`, `metro_displays`, `metro_east_approaches`, `metro_east_cab_dock`, `metro_east_connectors`, `metro_east_readiness_test`, `metro_east_surface_test`, `metro_east_track_art`, `metro_escalator`, `metro_hertsi_access_seam`, `metro_hertsi_study`, `metro_itakeskus`, `metro_itakeskus_street`, `metro_itis_formation_receipt`, `metro_itis_trench_receipt`, `metro_m300`, `metro_map`, `metro_matinkyla_through`, `metro_matinkyla_west`, `metro_niittykumpu`, `metro_outer`, `metro_passengers`, `metro_siilitie_lift_view`, `metro_siilitie_study`, `metro_stations`, `metro_tapiola_drive_audit`, `metro_tapiola_h_geometry`, `metro_tapiola_preview`, `metro_urheilupuisto`, `metro_views`, `metro_whole_map_matrix`, `nearby_stations`, `neighbours`, `nihti_depth`, `northwest`, `now`, `rail_verge_views`, `ratapiha`, `reference`, `residency`, `scheduled_departure`, `sidewalk_finish`, `slab_views`, `start_memory`, `street_atlas`, `test_corridor_review`, `test_metro_entrance_registry`, `test_metro_grouped_same_map`, `test_metro_relay_preflight`, `test_outer_streets`, `title_shadows`, `tripla_depth`, `ura`, `vaunu`, `virta`, `west_vantaa`, `whole_openings`, `whole_views`, `x34_glass`

`tooling/qa/`: `entries`, `hakaniemi_b_lift_boundary`, `hakaniemi_deep_boundary`, `hertsi-formation-lining-reproduce.py`, `jokeri_service`, `karvat`, `kolari`, `line-6-access`, `line6_review`, `metro-east-legacy-probe`, `metro-lift-access`, `metro-residency`, `virta`
