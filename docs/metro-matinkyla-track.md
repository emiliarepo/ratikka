# Matinkylä rail supplement

Local integration file `/tmp/matinkyla21.json` is a JSON object with `week`, `stations` and `tracks`. Append no duplicate join sample.

- `stations` lists Matinkylä (2000106), Niittykumpu (2000105), Urheilupuisto (2000104) in west-to-east order. Same fields as metro.rc, with four [x,y,z] platform corners and empty entrances pending street integration.
- `tracks[0]` runs east. Prepend its `points.slice(0,-1)`. For westbound `tracks[1]`, append `points.slice(1)`. Samples are [s,x,y,z] in metres, y at railhead. Existing chainage stays fixed. Eastbound s starts negative.
- Each track has `id`, `stops` (only three new calls in running order) and `patterns`. Each pattern has `sourceStopIds` (full feed), `stops` (complete playable sequence), `trips` (original fields with expanded arrivals and departures). Match by date and id. Tapiola short workings retain 16 calls, through workings have 19. Keep the existing Tapiola pocket.

## Rebuild and verify

```sh
python -m compiler.metro_west_extension .local > /tmp/matinkyla21.json
METRO_LOCAL=.local python -m pytest -q tests/test_metro_west_extension.py
```

Use the pinned [OSM and HSL inputs](metro-sources.md) and geometry20/metro.rc. The supplement leaves the original city untouched. OSM M1 relations 2390282 and 2390310 supply the running ways and paired platform outlines. The compiler checks the HSL platform codes against the OSM refs. All 1,043 through trips per direction include Matinkylä. The 876 short trips per direction still begin or end at Tapiola. Preserve original headsigns beyond the playable area. Matinkylä is a simulation boundary with over 350 m of track beyond the berth on each side of the island. No physical crossover or invented scheduled reversal there. The Niittykumpu–Urheilupuisto leg has both 60 and 120 second feed times. Runtime pacing remains a client check.

### Cab and portal checks

After `npm run build`, run the [clearance sweep](../tooling/tests/metro-west-clearance.test.mts) with the archived trunk under `.local/geometry20`, the supplement above and the expanded terrain.

```sh
METRO_LOCAL=.local METRO_WEST_FILE=/tmp/matinkyla21.json MATINKYLA_CITY=.local/matin-fixed21 \
  node --test tests/metro-west-clearance.test.mjs
```

Check that all six track cases and the Niittykumpu turn run. Missing supplement or terrain variables skip the suite. The test samples the M300 cab every 25 cm from 105 m before each stop to 105 m beyond it. Vertical rays check overhead cover and angled rays check both portal views. This covers the high-detail meshes and does not measure rendered lighting or continuous clearance between samples.

## Geometry and evidence

[Länsimetro’s depth table](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/) gives approximate platform depths below sea level. Subtract the game’s 1.10 m floor rise for railhead. Heights and the cubic blends from the existing −26.90 m level are estimates without surveyed datum or intermediate tunnel controls. The generated peak grades are 10.15‰ eastbound and 10.31‰ westbound, below the game limit of 32‰.

| Station | Platform / railhead (m) | East / west stop s (m) | OSM half-islands |
| --- | --- | --- | --- |
| Matinkylä | −20 / −21.1 | −3919.58 / 25308.47 | 559493971 / 490072431 |
| Niittykumpu | −25 / −26.1 | −2074.54 / 23467.53 | 559493970 / 489603958 |
| Urheilupuisto | −20 / −21.1 | −902.70 / 22279.96 | 559493969 / 489592917 |

The two mapped halves locate each berth. Raw Niittykumpu outlines come within 1.39 and 1.04 m of the source axes, inside the M300 half-width. Fit straight berths and derive each usable 90 m island edge 1.68 m to the train’s left. End spans range from 14.04 to 16.08 m. The closest running axes are 16.98 m apart. Tests check all 144 door jamb positions for level boarding and 80 mm horizontal gap. The tests use the local train heading because the diagonal platforms cross their centroid’s northing.

## Station references

HSL diagrams establish boarding sides and connections. The operator’s photographs and HKP design descriptions provide visual checks. Use these as references only. The schematics do not establish metric offsets.

- [Urheilupuisto, HSL 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/urheilupuisto_865x1180_11082025.pdf) shows A/B opposite C. [Platform, hall, exterior and escalator gallery](https://www.lansimetro.fi/asemat/urheilupuisto/) and [architecture](https://www.lansimetro.fi/asemat/urheilupuisto/energinen-urheilupuisto/) show white columns, circular lights, patterned ceiling and a blue escalator wall.
- [Niittykumpu, HSL 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/niittykumpu_865x1180_11082025.pdf) shows the island at −3, an intermediate −2 and the ticket hall at −1. [Train, concourse and access photos](https://www.lansimetro.fi/asemat/niittykumpu/) and [architecture](https://www.lansimetro.fi/asemat/niittykumpu/vehrea-niittykumpu/) show a dark ceiling and bright meadow artwork across the tracks.
- [Matinkylä, HSL 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf) shows A/B on the bus terminal side and D/E at the western end of the −2 island. [Six station photos](https://www.lansimetro.fi/asemat/matinkyla/) and [architecture](https://www.lansimetro.fi/asemat/matinkyla/poutapilvien-matinkyla/) show the undulating white ceiling, central seating, western glass screen and illuminated escalator walls.

## Ride locally

With the archived geometry20 city in `.local/geometry20` and its pinned sources in `.local/sources`, run `npm run build` and then `.venv/bin/python -m qa.metro_matinkyla`. Open the printed loopback address. The temporary server pairs the archived trunk with its original release metadata and generates the three-station supplement offline. The client verifies the supplement and shifts eastbound distances to start at zero. This does not update the public city.

With the supplement saved as `/tmp/matinkyla21.json` and the 4,732-tile bake, run these checks after building the client. Substitute `.local/matin-fixed21` to compare the older 4,685-tile map. Both manifests are pinned by SHA-256.

```sh
.venv/bin/python -m qa.metro_matinkyla --terrain .local/matin40 --check
for station in urheilupuisto niittykumpu matinkyla_west; do
  for hz in 15 60; do
    .venv/bin/python -m "qa.metro_$station" --local .local --terrain .local/matin40 \
      --matinkyla /tmp/matinkyla21.json --hz "$hz" --output ".local/$station-$hz" || exit 1
  done
done
```

Use `--local DIR` if another checkout holds `geometry20` and `sources`. With a saved supplement, pass `--matinkyla FILE` to skip compilation. The server checks the terrain manifest and serves the bake at `/city/` without release metadata. The client verifies the original Metro archive separately at `/trunk/`. Neither directory receives writes.

The check selects M1 in Chromium, advances the same train through all four calls from Tapiola to Matinkylä and loads the terrain mesh above its final stop. Omit `--check` to explore the printed address.

For Monday, select Ride, M2 eastbound at Matinkylä and 22:00. The 22:03 train runs toward Mellunmäki. The playable section ends at Itäkeskus. For the other direction, choose Drive, M1 westbound at Tapiola and 21:45. The 21:47 train runs toward Kivenlahti and the playable section ends at Matinkylä.

HSL labels the 67 Kivenlahti to Mellunmäki trips M2 and the 87 reverse trips M1 in the 14–20 December feed. The trip's actual calls determine whether it serves the extension. A time window would miss daytime exceptions. The expanded local terrain includes the [Urheilupuisto A/B walk](metro-west-access.md#walk-the-local-ab-link). The same local selection opens [Matinkylä D/E](metro-matinkyla-west.md#walk-the-local-de-link). Niittykumpu still lacks street connections.
