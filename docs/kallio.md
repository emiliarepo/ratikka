# Kallion kirkko and the church hill

Check the line 3 sightline from Pitkäsilta, Karhupuisto in both directions, the uphill approach, the stepped granite terraces and the street-level entries.

## Integration

The [southern landmark layer](../src/landmarks/south.ts) keeps [Kallion kirkko](../src/landmarks/kallio/index.ts) visible at skyline distances and updates its lighting with the night fraction. The [replacement set](../src/landmarks/replacements.ts) excludes `b740965` from generic drawing. The compiled walls remain in place.

[Ground](../src/core/spatial.ts) applies [kallioSurface](../src/landmarks/kallio/ground.ts) to ordinary ground. It preserves existing barriers and handles the step heights, terrace coping and stair cheeks. For southern builds the [city compiler](../compiler/bake.py) [grades the hill and clears the steps](../compiler/kallio.py). Only generated undergrowth in the stair outline on tile `1_-9` is removed. Mapped trees remain.

## Evidence and dimensions

The [Finnish Heritage Agency account](https://www.rky.fi/read/asp/r_kohde_det.aspx?KOHDE_ID=1586) describes Lars Sonck’s grey granite church, the south tower over the choir and the Unioninkatu–Siltasaarenkatu axis. [Helsinki City Museum](https://www.hel.fi/static/liitteet-2019/KuVa/Unioninakseli_Kallion_kirkko_verkkoversio.pdf) documents the 1912 church and carved ornament. [Open House Helsinki](https://openhousehelsinki.fi/portfolio/kallion-kirkko/) gives a cross height of 94 m above sea level.

Measurements are adapted from the City of Helsinki, Urban Environment Division, City Survey Services and registers, [Helsinki 3D](https://kartta.hel.fi/3d/), building register, YLRE and Korkeusmalli 2021 at 1 m resolution, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain credit and [city data terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot). See the [source inventory](helsinki-sources.md) and the etela cache manifest.

RATU 2408, VTJ 103170992H, Castréninkatu 15, source 740965, WFS Rakennukset_alue_rekisteritiedot.73459, BID_00e099d2-fc6c-4b2a-887f-6b294c9d2414. LoD2 triangles 302148 through 302417. Source height range 26.559–94.277 m N2000. Use EPSG:3879 E − 25497000 and 6673000 − N for game X and Z. The local choir centre is (190.36, −1581.05), with +0.054 radians around Y. Local U increases east and V south. For local U,V, game X is 190.36 + U cos(.054) + V sin(.054) and Z is −1581.05 − U sin(.054) + V cos(.054).

- The measured south curve has radius 6.14 m. Tower centre V −8.7, approximately 11.84 m square. Shoulders 78.4, crown ledge 85.1, copper cap 89.4 and cross tip 94.277 m. The fitted choir cupola reaches 52.74 m.
- The south wings reach U ±24.2 with roofline near 42.4 m. Nave eaves at U ±9.25, height 48.5 m, ridge 56.1 m between V −14.7 and −44.2. Outer aisles at U ±13.9 and 38.4–39.4 m. North porch V −50.55, width about 10 m. These are fitted dimensions, with interpreted window rhythms, door panels, carved stone, vents, turrets, cupolas and ribs.
- On the raw DEM, U −30, 0, +30 at V −30 read 30.6, 30.0 and 25.5 m. The municipal street polygons include Itäinen Papinkatu 67235, planting 67241, granite wall 67242 and Läntinen papinkatu 67234. The street continues alongside the hill. The fitted east stair has 22 rises of .19 m and .31 m going, U 25.23 to 18.41, V −32.75, clear width 2.56 m. The two shallow north steps rise to 30.38 m. The east entrance is simplified to a straight flight and a high lateral walk. Precise stair plans were unavailable.

SHA-256 of local measurement inputs under `.local/sources/etela/helsinki` and the separate rail snapshot follows.

| Input | SHA-256 |
| --- | --- |
| manifest.json | b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe |
| normalized/buildings.geojson | 1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae |
| normalized/buildings_lod2.npz | ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5 |
| normalized/streets.geojson | a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4 |
| raw/terrain.tif | bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac |
| southern partial paths.rc | d15d3b673a3c11e2a896827374101722d920b8e56e9e5fe1a283e57a9a39d870 |

Visual references on Wikimedia Commons, used for observation only. The image rights remain with their authors.

| View | Original SHA-256 |
| --- | --- |
| [South tower and choir](https://commons.wikimedia.org/wiki/File:Kallio_church,_Helsinki_2004-06.jpg) | 1f02206528e98cc7042ea2520b32185b1bc0414b3423156c928b3e2a724c28e2 |
| [East terrace, piers and clerestory](https://commons.wikimedia.org/wiki/File:2018-07-11_Kallio_18.jpg) | 38e858e6c5825d4f58409d40980dc248012be6d07ff0b5cda3430ae799d4577a |
| [North front](https://commons.wikimedia.org/wiki/File:2018-07-11_Kallio_21.jpg) | 29bdddf6ffc819dd1d8295836dc56459298cc934d8c3c0a624331203b6422012 |
| [East silhouette](https://commons.wikimedia.org/wiki/File:Kallion_kirkko_E.jpg) | f98d3b21b8423fbdbd59768f10221640cc6ddaef06e4f3ecfa1035d9d25d3215 |
| [Portal detail](https://commons.wikimedia.org/wiki/File:Kallion_kirkko_ovi_300508.jpg) | 4567e44c6bbb2869f09068ada85fe716f3079230d704484a00066689e86b9809 |

Three extra image requests for Kallion_kirkon_portaita_300508.jpg, Kallion_kirkon_torni_ja_muuri_300508.jpg and Tower_Kallio_Church_Helsinki.jpg returned error pages and were excluded.

## Checks

```sh
npm run build
node --test tests/panels.test.mjs tests/landmark-replacements.test.mjs
```

The [panel test](../tooling/tests/panels.test.mts) compares stonework coverage across independent builds. With a prepared city and browser environment, run `.venv/bin/python qa/depth_ties.py kallio` for the [fixed church view](../qa/depth_ties.py). Check the east stair, north doors and tile seam separately on foot.

## Local review, 14 December 2026

The original review staged a Valmet against six-direction scenery using line 3 poses from a partial ten-direction build. Two indexed Lambert meshes held 47,306 masonry and roof triangles and 1,104 glazing triangles. The local grade check compared tiles `0_-9` and `1_-9` before and after the hill correction. It found 448 unique lowered vertices across the seam, no raises, maximum cut 3.72 m, closest line 3 rail sample 93.80 m, and identical seam columns. Only generated bush 740833173 at (213.42, −1614.68) was culled. Initial captures showed a paving ramp through the east wall, a gap under the north portal and a bush in the bottom steps on mobile. Rechecked after the cuts, porch foundation, stone apron and planting correction. Six Ground.move walks in .1 m increments completed, including three transverse positions on the east stair, descent, and the north doors. Coping and street probes passed.

Chromium 160 WebGL 2 via ANGLE Metal on Apple M1 Max. Summer clouds, reflections off, 24 views each at 1200 × 800 high with shadows and 844 × 390 touch emulation low. Five frame steps of 1/60 s or 1/15 s respectively. No timed GPU measurements or physical phone test. No GL, tile or browser errors on the completed runs. Local captures were stored in `.local/captures/kallio` and excluded from Git.

| View | Eye X,Y,Z m | Aim X,Y,Z m | FOV |
| --- | --- | --- | --- |
| bird | 269,82,−1522 | 190,54,−1602 | 52° |
| roof | 134,80,−1681 | 188,55,−1606 | 55° |
| axis | 197,19.817,−1454 | 190,56,−1590 | 35° |
| steps | 220,27.177,−1614 | 207,31,−1614 | 61° |
| door | 187,31.487,−1639 | 187.6,33,−1631 | 58° |
| east | 233,26.737,−1610 | 201,40,−1607 | 69° |
| blue, dusk | 315,24.517,−1589 | 190,53,−1590 | 41° |
| Pitkäsilta cab | 235.736,7.404,−727.954 | 190,56,−1590 | 40° |
| Hakaniemi cab | 209.924,6.274,−1211.839 | 190,54,−1590 | 47° |
| H0255 seat 6 | 354.024,23.710,−1543.554 | 190,51,−1590 | 58° |
| H0256 seat 8 | 378.698,23.040,−1518.929 | 190,51,−1590 | 58° |
| 3-0 seat 6 | 315.699,24.966,−1594.900 | 190,51,−1590 | 60° |
| 3-1 seat 8, dusk | 312.912,24.940,−1590.948 | 190,51,−1590 | 60° |

Street blocks obscure most of the landmark at the exact stop positions. The clearer view opens around Z −1590, through the side windows. The tower reads faintly in the bridge haze and more strongly uphill. Trees screen some of the choir and north gable. The old paving strip is offset beside the new east apron, the grass return ends abruptly, and distant roof seams can shimmer. The surrounding generic buildings, tree distribution, path materials and line 3 street furnishings need review with the integrated bake. These are staged static views, separate from a playable through-service check.
