# Central Helsinki metro input

Run `.venv/bin/python -m compiler.metro` from the repository root with the pinned sources and prepared city tiles below. The command writes only `.local/metro/metro.rc`. Run `.venv/bin/python -m pytest -q tests/test_metro.py` after compilation. The tests skip without the local artifact and rebuild it once for a byte comparison.

To install the [ten-station section](metro-west.md) on an existing expanded city, use `.venv/bin/python scripts/build.py --extras-only --metro` with the same line selection used to build the city. For a shorter comparison, choose `--metro central` for three stations, `--metro extended` for [five](metro-extension.md), `--metro east` for [six](metro-east.md), `--metro daylight` for [seven](metro-daylight.md), `--metro kulosaari` for [eight](metro-kulosaari.md) or `--metro lauttasaari` for [nine](metro-west.md). This updates the manifest, linked layers and build receipt together. A build without `--metro` keeps the city tram-only.

## Scope and service

Both M1 and M2 call at Kamppi, Rautatientori and Helsingin yliopisto. The modeled ride covers that section of a through trip. Each direction includes about 350 m of track before the first and after the last call. Keep the actual destination on the train. Neither end is a turnback or a tunnel mouth.

The [source selection](../sources/metro/central.json) includes Ruoholahti and Hakaniemi as control stations for the short comparison. The compiler checks both neighbouring calls on every trip, the order of the five station platforms on both route relations and the stop nodes on each track. The extended section includes both control stations. No commuter rail is included.

| Station and HSL parent | East stop ID, code, OSM platform way | West stop ID, code, OSM platform way |
| --- | --- | --- |
| Ruoholahti / Gräsviken 1000101 | 1201601 H0015 559501548 | 1201602 H0014 132880861 |
| Kamppi / Kampen 1000102 | 1040601 H0017 300319780 | 1040602 H0016 28931419 |
| Rautatientori / Järnvägstorget 1000103 | 1020601 H0019 300319781 | 1020602 H0018 18378772 |
| Helsingin yliopisto / H:fors universitet 1000104 | 1020603 H0021 560328564 | 1020604 H0020 35744431 |
| Hakaniemi / Hagnäs 1000105 | 1111601 H0023 18377424 | 1111602 H0022 560325308 |

[HSL GTFS](hsl.md) routes 31M1 and 31M2 give 1,919 trips each way for 14–20 December 2026. Preserve spaces in trip IDs or lose 154 services. Direction 0 runs to Vuosaari / Nordsjö or Mellunmäki / Mellungsbacka. Direction 1 runs to Kivenlahti / Stensvik or Tapiola / Hagalund. The compiler joins Swedish translations by field and Finnish value. The abbreviation H:fors universitet matches both the feed and mapped platform ways.

The central calls have equal GTFS arrival and departure stamps, 60 or 120 seconds apart. These minute-resolution values do not measure dwell. For example, eastbound M1 trip `31M1_20261214_Ma_1_0449` calls at 05:18, 05:19 and 05:20 on Monday. Budgeting 12 s for doors leaves 48 s to travel the longer 608 m interval. At a 70 km/h cap with equal 1.2 m/s² acceleration and braking, the ideal level run takes about 47.5 s. Longer dwells or slower driving can delay the train.

## Track and station geometry

Eastbound OSM relations 2390282 and 2390349 agree on ways 320761265, 1302542786 and 35744552. Westbound relations 2390310 and 2390370 agree on 122595259 and 1302542787. The tunnel ways carry nominal 60 and 70 km/h tags. Way 35744552 cites extrapolation and local knowledge. Treat the alignments and limits as map evidence, without assuming surveyed curves or operational speed orders.

The compiler projects the midpoint by length-weighted centroid of each platform way onto its running track. OSM stop nodes can sit near a cab and the GTFS locations can be near an entrance. Neither defines the middle of an 88 m train. The platform ways describe lines inside the waiting area. A straight fit over the central 96 m and a least-squares penalty on second differences smooth the sparse track vertices. The fit fixes the berth tangent and allows each track its own curvature. Samples stay within 2.52 m of the source lines on this build. Platform edges follow the train envelope, with each corner within 3.15 m of its mapped platform way.

| Direction | Stop centres along track in travel order, m | Intervals, m | Minimum sampled radius, m | Maximum grade |
| --- | --- | --- | --- | --- |
| East | 349.83, 822.60, 1430.80 | 472.77, 608.20 | 208.66 | 2.994% |
| West | 349.69, 919.31, 1412.50 | 569.62, 493.19 | 238.17 | 2.829% |

The [operator's M300 specification](https://kaupunkiliikenne.fi/liikennointi/metrolla/metrokalusto/) gives four cars, 88.22 m length, 3.2 m width, 3.7 m height and 90 km/h maximum. Floor rise of 1.1 m, 1.3 m door width, twelve door centres per side and an 80 mm horizontal gap are simulation estimates. The island sits left of both trains. Tests sample the full body length. The compiler checks both jambs of every door for matching floor height, a 70–90 mm gap and an interior point 4 m left of track centre. Minimum separation of the two running lines is 18.61 m. These checks cover static boarding geometry before adding walls, pillars, furniture or animated trains.

| Station | Mapped platform way lengths east / west, m | Modeled length and minimum width, m | Deck / rail top, m |
| --- | --- | --- | --- |
| Kamppi | 130.1 / 130.2 | 120 × 33.56 | −15 / −16.1 |
| Rautatientori | 134.0 / 134.8 | 124 × 26.35 | −22 / −23.1 |
| Helsingin yliopisto | 175.1 / 173.0 | 148 × 38.71 | −22 / −23.1 |

The quadrilaterals describe the usable longitudinal extent and span between tracks. They simplify potentially divided halls. The [Finnish Tramway Society](https://www.raitio.org/metro/helsinki/perustietoja/) gives approximate sea-relative levels for Kamppi, Rautatientori and Kaisaniemi, the old name for Helsingin yliopisto. We use these as estimated deck heights in the N2000 scene. Their datum and exact reference surface are unverified. A cubic transition joins level berths and the outer approaches continue level. The [operator's station descriptions](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) give a 31 m escalator rise at Kamppi, consistent with the estimated 31.38 m drop from entrance A. They also document the shopping centre connection, Kompassitaso at Rautatientori and Opintoputki at the university.

## Access anchors

The HSL area maps below identify the station surroundings. Each street anchor uses a mapped subway entrance node and the nearest open metre vertex within 3 m with four open neighbours. Heights come from the same city's terrain grid. Each island landing uses the mapped escalator end nearer the island centre, moved inside a 4 m margin where needed.

| HSL map | Exit | OSM node / escalator way | Street x, y, z in metres | Island x, z in metres |
| --- | --- | --- | --- | --- |
| [Kamppi](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/Kamppi_1730x1180_01102026.pdf) | A | 14258325022 / 28931420 | −890, 16.38, 140 | −826.01, 113.85 |
| Kamppi | D | 256267084 / 28931418 | −658, 10.16, 32 | −746.32, 57.92 |
| [Rautatientori](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf) | A | 189437356 / 1113147176 | −317, 4.14, −93 | −342.90, −58.12 |
| Rautatientori | [toward B (old pack: I)](metro-central.md#rautatientori) | 1369465775 / 1113147178 | −305, 4.25, 42 | −342.94, −59.21 |
| [Helsingin yliopisto](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/helsingin_yliopisto_865x1180_07112026.pdf) | A | 4435014124 / 35744433 | 87, 6.28, −160 | 113.84, −254.27 |
| Helsingin yliopisto | B | 2246154380 / 35744433 | 73, 6.01, −254 | 113.84, −254.27 |

Use explicit transfers at these anchors. Rautatientori has [one escalator connection to Kompassitaso](https://kaupunkiliikenne.fi/kaupunkiraidehankkeet-ja-kunnossapito/rautatientorin-metroasema-uudistuu/). Its two exits share that bank. Both university exits share an estimated landing since way 35744433 lacks a level tag. Preserve an exit choice there. The sources do not resolve all intermediate levels, passable corridors, construction closures or accessible paths. Do not cut through buildings or terrain between anchors, infer a continuous ramp or open a railway portal.

## File contract and provenance

`metro.rc` is gzip-compressed UTF-8 JSON with `version` 1, `week`, `train`, `stations` west to east and `directions` in GTFS order. Local metres use x east of EPSG:3879 easting 25497000, z south of northing 6673000 and y up. IDs are strings except numeric direction IDs.

- `train.doors` gives signed longitudinal offsets from train centre, positive forward. All dimensions use metres.
- Each station has `id, fi, sv, platform, entrances`. The open ring of four xyz corners follows the eastbound edge west to east, then the westbound edge east to west. Each entrance has `id, label, x, y, z, landing`. The landing is an xyz triple.
- Each direction has `id, points, limits, stops, trips`. Points are `[s,x,y,z]` with horizontal distance s and rail-top y. Limits are `[s,km/h]` effective until the next change. Stops carry `station, stopId, code, s, side` in travel order. Each trip has `date, id, line, fi, sv, arrivals, departures`. Times use seconds since Helsinki service midnight in stop order.

Source hashes are SHA-256. The compiler checks both raw archives against the selection before parsing.

- [BBBike Helsinki](ground.md), 12 December 2026, © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `.local/sources/osm/Helsinki.osm.pbf` hashes to `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. Preserve attribution and the adapted database or alteration offer described in the ground inventory.
- [HSL](hsl.md), © HSL 2026-12-12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). `.local/sources/hsl/hsl.zip` hashes to `e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7`. The compiler selects trips and calls, translates names and expands the service calendar.
- The prepared line 15 tiles combine [City of Helsinki](helsinki-sources.md) and [National Land Survey of Finland](ground.md) terrain, CC BY 4.0, with city collision data. Recheck the six anchors after a rebake. The operator and HSL maps provide factual references only. No map art or photos are bundled.

| Local tile in `web/city/tiles` | SHA-256 at verification |
| --- | --- |
| -5_0.rc | d1ed2fd25c9247a49eed2c1748e709f2c4bd2a9b3ffa7f2c2ec0b132cb449e88 |
| -4_0.rc | 9bfd36ade7cad6452efa8a9e80ba950bf37c1a87d02927044b14dde4ae3c1c91 |
| -2_-1.rc | 4e53c36e13fe5e9ed93cd47170137557d7674fb63083e527e85850e87c5570b6 |
| -2_0.rc | 2a53a12a3ac612f8dbbef06873a8b3b9ba146e25a68fa9805e1480371948651e |
| 0_-1.rc | f5b3108ee069675568641b931f01d79b78ae70862fdad3d5e81ceec47b37c317 |
| 0_-2.rc | ea2770bfe2317a113c8214df3341f90007a2031f390d75fe6e7332555e487a9d |

## Full service patterns

Run `.venv/bin/python -m qa.metro_patterns` with the pinned HSL archive. The report groups trips by their ordered platform IDs. The line number alone cannot select a branch. During the week of 14 December 2026, 67 eastbound M2 trains start at Kivenlahti and 87 westbound M1 trains start at Mellunmäki.

| Termini, west to east | Eastbound runs | Westbound runs |
| --- | ---: | ---: |
| Kivenlahti to Vuosaari | 976 | 956 |
| Tapiola to Mellunmäki | 876 | 876 |
| Kivenlahti to Mellunmäki | 67 | 87 |

All six patterns pass through the same 16 stations between Tapiola and Itäkeskus. Run `.venv/bin/python -m pytest -q tests/test_metro_patterns.py` to check station order, service dates and timings. This inventory leaves the playable endpoints unchanged.
