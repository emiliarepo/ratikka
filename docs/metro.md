# Metro

Use this when you work on Metro trains, tunnels, station rooms or timetables. For the steps of researching and finishing one station, follow the [station skill](../.agents/skills/station-work/SKILL.md). What each station is based on is in the evidence pages for the [west](metro-stations-west.md), [centre](metro-stations-central.md) and [east](metro-stations-east.md), and photo lists are in [station references](metro-station-references.md).

## What the player gets

M1 and M2 run from Kivenlahti and Tapiola through Itäkeskus to Vuosaari and Mellunmäki. Pick **Ride along** or **Drive** for a scheduled trip, or walk in from the street in **Explore on foot**. You can drive an M100, M200 or M300. In a cab, **Space** works the doors, **W** or **↑** is power, **S** or **↓** is brake and **F** is the emergency brake.

A city without Metro station rooms has no playable Metro. A build made with `--metro` packs the timetable, track and platforms. The rooms come from the regional city described in [rebuilding](rebuilding.md) and the [city bake skill](../.agents/skills/city-bake/SKILL.md).

## How it fits together

The Metro has its own simulation in [`src/travel/metro/journey.ts`](../src/travel/metro/journey.ts), next to the tram session. [Architecture](architecture.md#systems-by-transport-mode) lists what the two share and why the rest differs. While you are in the Metro the street keeps running on the same clock.

| Part | Where |
| --- | --- |
| Trains, tunnels and rooms on screen | `src/scene/metro-world.ts`, drawn inside the city by `src/scene/stage.ts` |
| Timetable, stops and holding trains | `service.ts`, `dispatch.ts`, `tapiola-service.ts` |
| Rolling stock: M1 mixes M100, M200 and M300, M2 is M300 | `stock.ts`, `m300/`, `classic/` |
| Tunnels and daylight sections | `bore/` |
| Platforms and halls | `stations/`, and one folder per station |
| Street doors, stairs and lifts | `entrances/`, `access/`, `passage/`, `escalator/`, `exchange/` |
| Departure boards and signs | `displays/` |
| Seated passengers and platform groups | `passengers/`, `crowd/` |
| Track beyond the first packed section | `west-extension.ts`, `east-extension.ts` |
| Compiler | `compiler/metro*.py`, with inputs selected in `compiler/sources/metro/` |

## Rules for rooms and entrances

These come from defects that kept returning.

- **One geometry, one floor.** The mesh you see is the surface you walk on. Never add a second invisible path beside it.
- **No teleports.** A walker crosses a real opening at walking speed. A sign or a button must not move the player to another room.
- **One even strip.** The red and white strip of a platform is lit like the name panels on it, with no edge where a panel starts. Both use `bandRed` and `bandWhite` from `platforms/symbols.ts` at full light, and `box(…, true)` leaves out the shade of the sides. There are no exceptions: at Itäkeskus photographs show the name in the red half of the strip, too.
- **Every sign leads somewhere.** An exit that is not modelled looks closed. Do not leave an open doorway with nothing behind it.
- **Doors live in world coordinates.** Test the actual opening. Being near a marker, or at the wrong height or on the wrong side of the wall, must not let anyone in.
- **Lift doors are interlocked.** The car and landing doors shut before the car moves, and a landing stays closed until a car is there. Calling an empty car never moves the walker.
- **Do not save on a moving belt or in a moving lift.** A saved walker stands on a fixed floor.
- **Moving belts add velocity only.** Walking input still works on an escalator.
- **Cut the ground only where the opening is.** Limit terrain and building cuts to the portal. Never clear the whole depth buffer to make a room show through the street.
- **Keep packed entrance IDs.** Saves refer to them. `n1369465775` at (−305, 42) opened as “B” or “I” in older versions. It is the approach from Kaivopiha, not the real B door on Kaivokatu.

A letter on the HSL plan can cover several doors, and one door can serve several letters. Tapiola's F and I share a place on the plan but keep separate lifts. Kalasatama has two A doors, north and south.

Kaitaa and Kivenlahti use the same floor outlines for walking and drawing the hall. Mark open edges, windows and guards in the plan. The hall builder leaves openings clear and divides solid edges into panels. The station supplies the finishes. Both stations and Espoonlahti describe their platform lifts in the plan. Espoonlahti's transfer lift has a separate route and door direction.

### Walls at the street doors

- What a station draws within 14 m of a street door stops people on the street. [door-walls.ts](../src/stations/parts/access/door-walls.ts) reads the finished models once near each door, so write no collision for them by hand.
- A thing stops people when it stands between their knees and their head, 0.3 to 1.7 m above their feet, and within 0.2 m. [drawn-solids.ts](../src/town/ground/drawn-solids.ts) holds these numbers for all drawn walls, also those of commuter train stations. Escalator steps are left out, because they move.
- The usable width of every door stays free from 1.05 m inside to 1.3 m outside, whoever drew the leaves in it. List each door of a western room in `thresholds`.
- After a change at an entrance, run `node qa/metro_walls.mjs STAGED_CITY --only NAME`.

### Entrances that are really closed

Checked on 17 December 2026. Recheck before you open one.

| Station | What is closed or missing |
| --- | --- |
| Hakaniemi | A and B are the Metro entrances. D and E reach shops only. C, F and the market hall link are shut, from the [operator's notice](https://kaupunkiliikenne.fi/uutisartikkelit/hakaniemen-metroaseman-torin-puolen-kulkuyhteys-metron-ja-katutason-valilla-poissa-kaytosta-1-10-alkaen/) |
| Koivusaari | Only [A at Sotkatie 11](https://www.lansimetro.fi/asemat/koivusaari/) exists. The west entrance is planned |
| Kalasatama | The map labels B, but works notices restrict it. Unconfirmed |
| Kaitaa | Iivisniemenkallio at Hannuskallio 5 is a reservation |

`qa/fixtures/metro-public-entrances.json` records every public door with its packed IDs and caveats. `python3 qa/metro_entrance_registry.py --pack PATH/metro.rc` compares it with a built city.

## Numbers worth knowing

| Item | Value | Basis |
| --- | --- | --- |
| M300 train | 88.22 m long, 3.2 m wide, 3.7 m high, 90 km/h | [Operator's data](https://kaupunkiliikenne.fi/liikennointi/metrolla/metrokalusto/) |
| Floor above rail, door width, door pitch | 1.1 m, 1.3 m, 7 m, with 12 door centres a side | Estimates |
| Gap to the platform | 70–90 mm, checked at every door jamb | Estimate |
| Dwell and door travel | 12 s and 1.35 s | Gameplay |
| Escalator | 0.65 m/s, run 4–100 m, rise 0.30–0.63 of the run | `escalator/`. The slope of real escalators is about 30° |
| Tunnel sections | Built in 72 m pieces, 4.15 m clear height | Gameplay and estimate |
| Tapiola turnback | Three switches, laid by the railway rule in `src/stations/rail/turnouts.ts` from where the mapped tracks part. Tracks that share sleepers are level | Gameplay |
| Low points | About −40 m Ruoholahti–Lauttasaari, −39 m Keilaniemi–Koivusaari, −25 m Aalto-yliopisto–Keilaniemi | Estimates |
| Closest trains in the full timetable check | 91.4 m between centres | Measured |

HSL gives whole-minute times with equal arrival and departure. The compiler shifts some calls by seconds so trains can brake and stop within the mapped limits. `dispatch.ts` holds a train at a station when the one ahead is late. HSL trip IDs contain spaces. Stripping them loses 154 services.

Track alignments come from OpenStreetMap ways and the platform centre is the length-weighted middle of the mapped platform way, not the OSM stop node, which can sit by a cab. Levels at the older central stations come from the [Finnish Tramway Society](https://www.raitio.org/metro/helsinki/perustietoja/) and their datum is unverified.

Departure boards round minutes up until 12 seconds before departure and mark the last train **Viimeinen / Sista**. A board is hidden beyond 100 m, or when it is more than 14 m above or below you. Platform groups keep off the tactile strip.

## Service patterns

Run `.venv/bin/python -m qa.metro_patterns` with the pinned HSL archive. The report groups trips by their ordered platform IDs. The line number alone cannot select a branch. During the week of 14 December 2026, 67 eastbound M2 trains start at Kivenlahti and 87 westbound M1 trains start at Mellunmäki.

| Termini, west to east | Eastbound runs | Westbound runs |
| --- | ---: | ---: |
| Kivenlahti to Vuosaari | 976 | 956 |
| Tapiola to Mellunmäki | 876 | 876 |
| Kivenlahti to Mellunmäki | 67 | 87 |

## File format

`metro.rc` is gzip-compressed UTF-8 JSON with `version` 1, `week`, `train`, `stations` west to east and `directions` in GTFS order. Local metres use x east of EPSG:3879 easting 25497000, z south of northing 6673000 and y up. IDs are strings except numeric direction IDs.

- `train.doors` gives signed longitudinal offsets from train centre, positive forward. All dimensions use metres.
- Each station has `id, fi, sv, platform, entrances`. The open ring of four xyz corners follows the eastbound edge west to east, then the westbound edge east to west. Each entrance has `id, label, x, y, z, landing`. The landing is an xyz triple.
- Each direction has `id, points, limits, stops, trips`. Points are `[s,x,y,z]` with horizontal distance s and rail-top y. Limits are `[s,km/h]` effective until the next change. Stops carry `station, stopId, code, s, side` in travel order. Each trip has `date, id, line, fi, sv, arrivals, departures`. Times use seconds since Helsinki service midnight in stop order.

Output is byte-identical for the same inputs. The compiler checks both raw archives against `compiler/sources/metro/central.json` before it reads them.

## Checks

| Need | Command |
| --- | --- |
| Every station room, street door and old save, in a staged regional city | `python -m qa.regional_selector STAGED_CITY --rooms --legacy` |
| The same without loading a city on this Mac | the `regional` suite in [city checks](city-checks.md) |
| Whole rides at 15 and 60 Hz on three days, stepping off and on at every stop, and every train door at every platform | `node qa/metro_rides.mjs STAGED_CITY`, with `--only TEXT` for some of them |
| Every open entrance between the train and the door and back, by stairs and by lift, with the walking keys | `node qa/metro_entrances.mjs STAGED_CITY`, with `--station Hakaniemi,Kamppi` or `--part 1/10`. `--map` draws a plan of each fault |
| Every street door lets people in and out, and no wall drawn within 8 m lets them through | `node qa/metro_walls.mjs STAGED_CITY`, with `--only Kontula` or `--part 1/2`, and `--high` for the high quality models |
| Changing between M1 and M2, and walking from a Metro door to the nearest tram stop and back | `node qa/metro_transfers.mjs STAGED_CITY` |
| The same entrances in the running game, from the pavement through the door onto a train and back, with pictures | `node qa/metro_entrances.mjs STAGED_CITY --routes --out ways.json`, then `python -m qa.metro_walks STAGED_CITY ways.json --minutes 4` as often as needed. It goes on where it stopped |
| Every lift to each of its floors, and out of the car there | `node qa/metro_entrances.mjs STAGED_CITY --lifts` |
| Timetable, holding and spacing | `node qa/metro_service.mjs PATH/metro.rc` |
| Module tests | `RATIKKA_GEOMETRY_DIR=PATH node --test tests/metro-*.test.mjs`, with the previous public release that [city checks](city-checks.md) also use |
| Outside views of a station | `python -m qa.metro_outer_views STAGE Finnoo --out DIR` |
| Ground and buildings around stations | `python -m qa.metro_neighbourhoods CITY` |
| Sound and announcements | `python qa/metro_sound.py` and `PYTHONPATH=.:qa python -m qa.metro_speech STAGE` |

A test that finds a door in the pack does not show that a person can walk through it. Walk each route both ways with the street loaded, at 15 and 60 Hz.

The local browser check starts no new walk after four minutes by default. It records each attempt in `results.jsonl`. Use `--again` to retry failures. City checks use `--complete` so a part cannot pass by stopping early. The browser driver allows 12 minutes per round trip including pictures and 20 minutes for the transfer to commuter trains. A timeout fails that attempt and closes the page before anyone starts the next walk. To check for a blocked door, repeat the walk on its own and check where the player stops.

The test draws the pictures after the walk. On stairs it looks both ways at each change of six metres in height. On a lift ride it waits for the walker to step onto the landing, since the car can be on another floor by the time the picture is drawn.

Many Metro tests skip when a pack is missing, so read the skip count.

## Known gaps

- Most room sizes, finishes and lift details are estimates. The evidence pages say which.
- Tunnel views from a side window are dark and repeat.
- M100 and M200 braking, a physical gamepad and a physical phone still need a hands-on check.
- Open defects are in the [Metro issues](https://github.com/emiliarepo/ratikka/issues?q=is%3Aopen+label%3Ametro).
