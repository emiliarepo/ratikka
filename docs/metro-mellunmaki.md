# Itäkeskus to Mellunmäki

Build the local supplement with the pinned sources and the geometry20 trunk.

```sh
.venv/bin/python -m compiler.metro_mellunmaki .local/geometry20/metro.rc .local/mellunmaki.json
.venv/bin/python -m pytest -q tests/test_metro_mellunmaki.py
```

The two M2 relations 2390349 and 2390370 provide the running ways. Join at the exact final eastbound and initial westbound main-axis samples. Discard the overlapping Itäkeskus approach and its station when joining. Keep the dated trip ID and match the Itäkeskus call. The branch includes 943 eastbound trips and 963 westbound trips. The latter include 87 M1 trips.

The centreline between the paired OSM platform polygons sets each island's orientation. The boarding target is the island midpoint. Individual OSM stop nodes can lie near the platform ends. Fit straight rails 1.68 m outside the edges so all M300 doors meet the platform. The profile follows samples of NLS terrain on open sections, with fitted levels through covered ways and across the valley. The street floors and railheads are estimates. Check packed terrain, clearances under the viaduct and every transition before release.

## Station evidence

Rechecked each link in the [HSL map index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat) on 20 December 2026. HSL governs station layout and transfers. The [operator](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) still links an older [Mellunmäki plan from 3 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/mellunmaki_865x1180_03062024.pdf). Use the newer map below for bus bays. The shared [Itäkeskus diagram from February 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/itakeskus_865x1180_02_2026.pdf) belongs to the trunk integration.

* [Myllypuro, 6 October 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/myllypuro_865x1180_06102025.pdf) places the Myllyaukio A hall on level 1 above the south end of the island. Use the lift or the escalator bank. The operator confirms the Jauhokuja B works closure. Keep B out of the entrance list.
* [Kontula, 3 October 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kontula_865x1180_03.10.2025.pdf) shows the shopping centre A and B doors sharing the eastern hall, a separate C approach and D across Kontulankaari to the west. All three banks connect level 1 to the island on level 0.
* [Mellunmäki, 15 June 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/mellunmaki_865x1180_15062026.pdf) places A below the railway at the bus terminal and B above the platform at Korvatunturinpolku. Both ends have stairs, an escalator and a lift.

No numeric Metro platform is shown on these three diagrams. The six GTFS stops H0042–H0047 have blank platform codes. The numbered bays are for buses. At Myllypuro and Kontula the southeast face leads to Mellunmäki, the opposite face towards the centre via Itäkeskus. The Myllypuro diagram and both arrows at the terminal give Tapiola/Matinkylä. Kontula gives Tapiola/Kivenlahti. Destination panels reproduce this difference. The map labels do not change the pinned timetable. The current service simulation still uses one arrival track and one departure track.

| Station | Transfer guidance and access |
| --- | --- |
| Myllypuro | A serves bus bays 1 and 2. B is crossed out on both HSL views. |
| Kontula | A serves 21 and 22, C serves 16, D serves 12, 14 and 16. HSL marks A, C and D for wheelchairs. B connects the shopping centre to the A/B lift hall. Its outer route is unverified for step-free travel. |
| Mellunmäki | Lift and escalator access at A connects the level 1 platform to the level 0 bus terminal for 11–18, 20 and 21. B reaches level 2. The diagram lists 570 at 11 and 587 at 12. |

Myllypuro photographs include [A frontage](https://commons.wikimedia.org/wiki/File:Myllypuro_metro_station_entrance_April_2022.jpg), [green escalators](https://commons.wikimedia.org/wiki/File:Myllypuro_metro_station_escalators_April_2022.jpg), [south view](https://commons.wikimedia.org/wiki/File:Myllypuron_asemalaituri_etel%C3%A4%C3%A4n_2017-08-28.jpg), [north view](https://commons.wikimedia.org/wiki/File:Myllypuron_asemalaituri_pohjoiseen_2017-08-28.jpg), [older northern stair](https://commons.wikimedia.org/wiki/File:Myllypuro_metro_station_%28Helsinki,_Finland%29_northern_%28B%29_stairs_September_2023.jpg), [former north enclosure](https://commons.wikimedia.org/wiki/File:Myllypuro_metro_station_%28Helsinki,_Finland%29_northern_entrance_%28B%29_September_2023.jpg).

Kontula photographs include [A canopy](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_eastern_%28A%29_entrance_%28Helsinki,_Finland%29_Oct_6,_2025.jpg), [east hall](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_escalators_April_2022.jpg), [rebuilt D](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_western_%28D%29_entrance_%28Helsinki,_Finland%29_Sep_26,_2023.jpg), [D stair](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_western_%28D%29_stairs_%28Helsinki,_Finland%29_Sep_26,_2023.jpg), [D lift](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_western_%28D%29_stairs_and_elevator_%28Helsinki,_Finland%29_Oct_6,_2025.jpg), [platform ceiling](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_platform_%28Helsinki,_Finland%29_Oct_6,_2025.jpg), [reverse angle](https://commons.wikimedia.org/wiki/File:Kontula_metro_station_platform_level_%28Helsinki,_Finland%29_Aug_13,_2026.jpg).

Mellunmäki photographs include [bus terminal A](https://commons.wikimedia.org/wiki/File:Mellunm%C3%A4ki_metro_station_bus_terminal_entrance_April_2022.jpg), [B glazing](https://commons.wikimedia.org/wiki/File:Mellunm%C3%A4ki_metro_station_Korvantunturinpolku_entrance_April_2022.jpg), [B approach](https://commons.wikimedia.org/wiki/File:Mellunm%C3%A4ki_metro_station_at_Korvatunturinpolku_in_Mellunm%C3%A4ki,_Mellunkyl%C3%A4,_Helsinki,_Finland,_2022_April.jpg), [platform end](https://commons.wikimedia.org/wiki/File:Mellunm%C3%A4ki_metro_station_April_2022.jpg), [mural](https://commons.wikimedia.org/wiki/File:Mellunm%C3%A4ki_metro_station_art_April_2022.jpg), [roof lights](https://commons.wikimedia.org/wiki/File:Mellunm%C3%A4ki_metro_station_platform_%28Helsinki,_Finland%29_September_2023.jpg), [train side](https://commons.wikimedia.org/wiki/File:Platform_at_Mellunm%C3%A4ki_metro_station_on_an_afternoon_in_May_2025.jpg).

The photos do not resolve every lift door, back wall, street gradient or cab sightline. Older views predate the Kontula rebuild and the Myllypuro closure.

## Local client check

Run `npm run build` and `node --test tests/metro-mellunmaki.test.mjs` after compiling the supplement above. The check uses MetroJourney to depart each nonterminal call, board at the new stations, walk through seven doors and ride six lifts at 15 and 60 Hz. The branch module provides station rooms, bridge decks and tunnel linings. The shared world owns the running rails and selector.

The first isolated WebGL pass used the client station and M300 models in Chromium on Metal. Inspect both directions with a 65 degree vertical field of view, 23 m inside each island end, eye height 1.66 m, and from the leading cab and passenger door 4. The second pass corrected reversed sign faces. The hall shells and finishes are approximate. These views do not prove the surrounding city, street handoffs or integrated selector. Check Myllypuro A against the raised plaza, not the ground under it. The geometry20 tile at the door has a ground height of 21.82 m. Kontula and Mellunmäki lie outside the available geometry20 cells.

## Street connections

Pass the local city's surface route key to `createMellunmakiStations`. The default is `15-0`. Its `doors` array uses OSM node IDs for the entrance IDs. Keep each station's shared group and contact together. Register these once in the local StreetPortals registry. The station update takes elapsed seconds. The portal component update takes absolute time.

Myllypuro A follows the three escalator ways 35744549, 1362787409 and 1362787410. The west side of plaza 459154085 meets the packed ground near (7214, −6047) at 28.86 m. The fitted deck is 28.90 m. The plaza extent and walls simplify the curved footprint of building 22731698. Kontula C follows the elevated footway 35361682 towards Kontulankaari. The upper floor at 36 m approximates the 35.9 m NLS sample by the far end. D uses the alignment of steps 1391800814 and 1391800816. The model still combines these flights. Mellunmäki A uses footway 315422949. B meets footway 471897350 at the fitted 24.7 m level. The railhead at 20.05 m is an estimate between the two ticket halls.

The local registry test checks both threshold directions, a supported street start and wrong-floor rejection for each entrance. It does not certify street continuation beyond the fitted decks. The operator's closure still excludes Myllypuro B.

## Street decks and hall finishes

The packed ground beside covered track sits near rail level and omits several bridges. The client draws the missing paving until the city bake carries it. [approach.ts](../src/metro/access/approach.ts) holds the shared slabs, bridges, rails and walking levels. The station plan lists each deck in station metres.

| Station | Decks | Mapped ways |
| --- | --- | --- |
| Myllypuro | Myllyaukio around A, with ramps to the packed square | 459154085 |
| Kontula | Ostaribulevardi at A, mall passage at B, canopied bridge at C, cycle bridge at D | 177445829, 35361682, canopy 1254942149, 694262751, 35361658 |
| Mellunmäki | Paving below the viaduct at A and between B and the square | 315422949, 471897350 |

The plan used the HSL maps dated 11 August 2025 (Myllypuro, file 06102025), 3 October 2025 (Kontula) and 15 June 2026 (Mellunmäki), read on 21 December 2026. Hall linings follow the Commons photographs linked above. Ceiling grids, lamp spacing, notice cases and the exact panel joints are approximate. Kontula hides station building 8041406 because the packed model gives it apartment windows and lets it cross the platforms. The mall interior beyond B, the shops in the Mellunmäki pavilion and the closed Myllypuro B remain unmodelled.

```sh
PYTHONPATH=.:qa .venv/bin/python -m qa.metro_east_approaches STAGE
```

This walks 26 routes between packed ground and the doors of all six eastern surface stations, both ways at 15 and 60 Hz.

## Optional local terrain

Run from the repository root with the geometry20 city and pinned sources available.

```sh
.venv/bin/python -m compiler.metro_mellunmaki .local/geometry20/metro.rc .local/mellunmaki.json --surroundings .local/ground
.venv/bin/python -m pytest -q tests/test_metro_mellunmaki.py
npm run build && npm run typecheck
node --test tests/metro-mellunmaki.test.mjs
```

The supplement uses the two NLS 2 m sheets L4133F and L4134E checked by [metro_ground.py](../sources/metro_ground.py) and the existing [pinned sources](sources.md). Geometry20 needs 48 extra cells within 155 m of the eastbound alignment. The result includes 576 OSM building shells. Street widths, storey heights and missing floor counts are estimates. This pass omits trees, traffic, bridge roadways, distant building cards and multipolygon relations. The terrain follows the DEM under bridges and approaches the ballast under open tracks. It matches covered city edges in packed centimetres. No covered tile is written.

Use `mellunmakiSurroundings(baseMeta, manifest, read)` from the station module. Load `manifest` from the supplement's surroundings.json. The synchronous `read(key)` returns a preloaded ArrayBuffer from its tiles directory. Use the returned `meta` with the supplement's **horizon.rc** and pass `scopedTileBytes` to City. The base horizon uses a different grid width. Keep other local byte sources as fallbacks for keys where this function returns undefined. Generate against the same base used at runtime. Keep the two Myllypuro replacement IDs from the door's `replaces` in the station shell list and use the registered terrain cuts. Both the old station and entrance shells intersect the model.

The optional scenery is local. The NLS grade below the Kontula footbridges is about six metres below the upper level. The raised paths at A and D follow Ostaribulevardi way 177445829 and bridge ways 35361658 and 694262751. The northwest end at D still lacks a surveyed onward grade. The ticket hall, footbridge approaches and platform have independent support. This increment does not establish a continuous accessible path through the shopping centre or certify steps between the street decks and surrounding terrain.


## Local verification

In the isolated client scene, load the native terrain and building kits alongside the branch, use the station shell replacements, and inspect all seven street starts. The original Myllypuro platform shell and the entrance shell both covered the stair view before replacement. The packed Kontula embankment crossed the rail before cutting. The second pass cleared those views. The focused gameplay suite exercises both 15 and 60 Hz. It enables the through-service interaction flag in a test fixture to check physical boarding at every door on the four interstation legs between these three stations, followed by a ride and a physical exit. This does not verify a joined trunk timetable or a public selector.

## Local clearance pass

Call `createMellunmakiStations(stations, surfaceKey, directions)` with both branch directions. The first Myllypuro component supplies `nearTerrainFragment` for nearby track clearances and `fitTile` for the two shopping centre shells bw666255535 and bw8041408. Compose these through the existing StreetPortals component hooks. Omitting directions preserves the standalone room API but leaves sections of the running rails obscured in geometry20. The cuts affect visible faces only. They leave the source height grid, wall footprints and blocked cells in place.

The cab sweep used the same route poses and 65 degree lens in both directions. It sampled 36 positions per direction, including the Itäkeskus lead, the two ends of both bridges and both portals of the covered approaches. On the local eastbound axis, recheck 1,880 m, 2,450 m and 3,510 m. On the westbound axis recheck 1,580 m and 3,260 m. The nearby terrain and building kits used the original city plus the supplement. The local scene loaded the cab tile and cells 70 and 160 m ahead. The outer skyline, foliage, full street traffic, common Itäkeskus building treatment and complete through service were outside this view. The isolated lead still shows trunk building faces near the join. The shared integration must keep its Itäkeskus cuts.

The line 12 control used the normal WebGL client against geometry20 in drive and ride modes, both directions, with 15 and 60 Hz steps. The branch checks never changed the public edition.
