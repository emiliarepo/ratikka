# Matinkylä west walk

Local station module for the [mapped D/E paths](metro-matinkyla-access.md), 20 December 2026. The facade fit is local to matin-fixed21. Journey registration and the public edition remain separate.

## Evidence

The [station operator](https://www.lansimetro.fi/asemat/matinkyla/) links the [HSL map dated 17 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf). Follow the western end of the island towards Finnoo. The first bank leads to a turn north across the alignment. The next reaches the ticket hall. A final bank rises west to the hotel entrance, with D straight ahead towards Tynnyritie and E turning south towards Suomenlahdentie. Two pairs of lifts bypass the flights via a separate corridor. No intermediate lift stop, independent public staircase or service route was added at the turn.

Compare these views before adjusting the model.

- [Operator platform screen](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynti-metrolaiturilta.jpg), [approach](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynnin-liukuportaat.jpg) and [HKP island](https://hkp.fi/wp-content/uploads/2021/01/MAK-PL-web.jpg) locate the warm bank south of the lift approach. The [2018 view](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_1.jpg) predates the opening.
- [HKP's 2020 project](https://hkp.fi/?project=matinkylan-metroaseman-lantinen-sisaankaynti) shows [three belts](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-15.jpg), [descending view](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-18.jpg), [platform doors](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-19.jpg) and [orange to violet glass](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-21.jpg).
- Compare [the hall from a landing](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-1.jpg), [angled view](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-11.jpg), [reverse with lifts](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-5.jpg), [descent](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-6.jpg) and [ascent](https://hkp.fi/wp-content/uploads/2021/01/MAK-L-6b.jpg). The ceramic stripes, pale floor, columns and black ceiling tracks distinguish this space.
- The [April 2026 entrance interior](https://commons.wikimedia.org/wiki/File:Western_entrance_to_Matinkyl%C3%A4_metro_station_in_April_2026.jpg) shows the street-level lifts opposite the doors, dark surrounds, striped end wall and bilingual bands. Still missing are independently identified exterior views at each threshold, reverse lift interiors, the long diagonal passage and tunnel views from both cabs.

## Fit and integration

OSM coordinates from the [access audit](metro-matinkyla-access.md) use the pinned BBBike extract, © OpenStreetMap contributors, ODbL. Local u follows the approximate west track tangent and v runs towards the north side. The crossway node 5396172665 is the origin. Bank axes are rounded and straightened. The two opposing walking lanes straddle the divider 0.9 m south of the centre belt. The third lane direction, widths, lighting and ceiling heights are modelling choices.

Use the [rail supplement](metro-matinkyla-track.md) island at −20 m, based on [Länsimetro’s approximate depth](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/). The 8.60 m street hall interpolates between the doors. Estimated intermediate floors at −10.48 and +0.28 m distribute the 28.60 m rise approximately by the three mapped runs. No surveyed landing section was found. The following N2000 heights come from the client terrain in matin-fixed21 tile `-61_6`.

| Exit | Door node and y | Outside way | Walkable node and x, y, z |
| --- | --- | --- | --- |
| D | 7896284964, 8.67147 | 846354155 | 7896284963 at −11665.221, 8.68358, 1155.042 |
| E | 7883434396, 8.50687 | 846354154 | 7899821158 at −11649.058, 8.44538, 1165.468 |

1. Append each `westDoors[].entrance` from [west.ts](../src/metro/matinkyla/west.ts) to station 2000106. Return its paired `point` in the street access lookup. The D threshold lies on the edge of `br11591517`. The straight approaches from D and E to their outside nodes cross the first packed footprint of `bw1206435028` for 4.19 m and 2.39 m respectively. Both outside nodes clear those two footprints. Keep the route active over these final 6.56 and 3.24 m to the first outside nodes. Both points support ordinary asphalt walking. Apply both parts of the local facade fit below before enabling access.
2. Select `westPassage(station,label)` for the regular PassageWalk. Both exits land at the same island crossway. The island renderer owns the end screen and boarding surfaces. Keep the opening clear between local v −5.84 and +5.12. Mount [createMatinkylaWest](../src/metro/matinkyla/west-view.ts) once per station in world space, call `update(seconds)` and `dispose()`. Suppress generic tunnels along these walks.
3. For step-free motion use `westRoute(label,[lower,upper])` with indices 0 or 1. Its ordered legs start outside. Vertical legs use metres of rise as path distance and hold x,z fixed. Drive `moveLift(bank,index,sample(s).y)` on the selected cars, bank 0 below the hall and 1 above. The shared single-lift controller cannot drive both cars. Calling, door interlocks and route selection remain integration work.

## Local verification

Run after compiling with the matching city. Without the environment variable the three packed-city checks skip.

```sh
npm run build
MATINKYLA_CITY=/Users/emialis/.t3/projects/ratikka/.local/matin-fixed21 node --test tests/metro-matinkyla-west.test.mjs
```

The six original checks passed. PassageWalk ran both directions at 15 and 60 Hz. CPU rays sampled the opposing lanes and all four lift combinations each way every 0.30 m, checking 0.32 m sideways at chest height and overhead to 2.11 m. Ground.move walked a metre out and back from each outside node. These checks cover the module in isolation. They do not prove an integrated street transition or full swept volume.

Rendered the compiled client module in Chromium with SwiftShader, 73° vertical field of view, 400 × 250. Compare local camera positions (u, y, v) at (2.6, −18.4, −3) looking up, (25, −10, −3) looking down, (35, −8.9, 0) looking north, (66, 1.9, 23) and (82, 1.9, 23) facing each other, (109, 10.2, 12) looking north and (112, 10.2, 24) looking east. Lift headers now close the gaps above the openings. The transfer passages still have plain finishes. Cab clearances, both boarding sides, street facades and the shared station shell need an integrated walkthrough.

## Local D and E facade fit

Use [west-openings.ts](../src/metro/matinkyla/west-openings.ts) only with the local Matinkylä journey enabled. In the [stage](../src/view/stage.ts) construction of CityView, include that selection in both callback guards. Append `matinkylaWestTerrainCut(x,z,size)` to the station terrain shader, including the no-argument horizon call. Pass the result of the existing tile fits to `await fitMatinkylaWestTile(tile)` once per hydrated tile. CityView uses that result for both rendering and Ground. Mount the west view once as above. No source city files change.

The hotel mesh belongs to `-61_5` and the outer frontage to `-61_6`. Both tiles carry both collision outlines. The fit checks the original mesh hashes, keeps the corner between exits and opens only the covered approaches and street room to ordinary walking. Keep PassageWalk in control from the outside nodes through the bank. Free walking stops at the bank and lift shafts. The terrain shader clears the upper flight, both upper cars and the street floor. Ground retains the original heights.

The [April 2026 reverse view](https://commons.wikimedia.org/wiki/File:Western_entrance_to_Matinkyl%C3%A4_metro_station_in_April_2026.jpg) shows pale paving, striped walls and the sign band facing the lifts. The blue reveals, outer signs, clear widths of 5.60 m and 4.75 m and 2.65 m headroom are estimates. The outer floor edges meet the packed pavement at approximately 8.68 m and 8.46 m. The outer frontage lacks confirmed photographs of each lettered door.

The seventh test above compares rays through both original and fitted building meshes in both directions. It checks the jambs, lintels, corner, swept walking lanes and terrain along both upper lift routes and the escalator. Reproduce the SwiftShader views with the client building and terrain kits on both tiles, 400 × 250 at 73°. In local coordinates look from (122, 10.3, 24) towards (109, 10, 24) for D and from (109.5, 10, 5) towards (109.5, 10, 17) for E. Reverse both views. Check the upper flight between (107, 10.2, 23) and (97, 6.8, 23). These checks exclude shared journey admission, cab and platform integration.
