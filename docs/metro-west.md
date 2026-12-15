# Lauttasaari and Koivusaari through Kulosaari

These two private builds prepend stations to the [eight-stop pack](metro-kulosaari.md). Both keep the [version 1 contract](metro-sources.md#file-contract-and-provenance), including the Kulosaari section fields. Read stations west to east and calls in travel order. Read all chainages from the selected direction. The eastbound origin changes. The default `--metro` build spans Koivusaari to Kulosaari. Select `--metro lauttasaari` for the nine-station variant.

## Reproduce

Use the expanded line 15 city, the pinned archives and the extent water layer. Build the [earlier packs](metro-kulosaari.md#reproduce-the-pack) before the comparison tests.

```sh
.venv/bin/python -m compiler.metro --west lauttasaari
.venv/bin/python -m compiler.metro --west koivusaari
.venv/bin/python -m pytest -q tests/test_metro*.py
```

| Local gzip | Bytes | SHA-256 |
| --- | ---: | --- |
| .local/metro-lauttasaari/metro.rc | 279031 | 0144fb12b8d91263da749cfacdb778661cd8231a3fa045aaf9196b7241d9205c |
| .local/metro-koivusaari/metro.rc | 308308 | b65439346ef02b6a25dea874063e8db73be4dc296565225b9de0f9e4d9a9b7e1 |

The three, five, six, seven and eight-stop builds reproduced their original bytes. The two longer fits reuse the Kamppi sampling phase eastbound. They recompute the former Ruoholahti tail and the platform corners. Do not mix samples or station records from different builds.

## Calls and transfers

The [selection](../sources/metro/west.json) uses the same M1 and M2 relations as [central Helsinki](metro-sources.md). The existing eastbound w384381070 and westbound w373890219 continue past both stations. Both are mapped tunnels with an 80 km/h limit. Their nodes, in travel order, match each relation's stop members and HSL platform codes.

| Station and HSL parent | Direction | HSL stop and code | OSM stop and platform |
| --- | --- | --- | --- |
| Lauttasaari / Drumsö 1000118 | E | 1310601 H0013 | n3931920519 w559529290 |
| | W | 1310602 H0012 | n3876852411 w489587019 |
| Koivusaari / Björkholmen 1000119 | E | 1310603 H0011 | n3931920529 w559493965 |
| | W | 1310604 H0010 | n5320327937 w489577759 |

| Entrance | Node and lower flight | Street xyz | Landing xyz rounded to cm |
| --- | --- | --- | --- |
| Lauttasaari A | n4169114696 w489587024 | −3847, 3.53, 1227 | −3793.34, −25, 1175.13 |
| Lauttasaari B | n4709018766 w489587018 | −3648, 4.74, 1113 | −3708.56, −25, 1150.70 |
| Koivusaari A | n4107592801 w489577771 | −5041, 0.34, 734 | −5074.21, −30, 706.64 |

Each mapped doorway has a dry, open anchor within 3 m on a listed city tile. The four-neighbour dry components contain 35,488, 27,947 and 20,675 open grid vertices respectively. The tiles have no explicit walking paths. These checks establish local movement on the packed mask only. Koivusaari A lies 20.88 m from mapped water. Its +0.34 m height is the compiler's dry minimum, 14 cm above the sea plane. The source does not establish a surveyed threshold or continuous accessible passage.

## Bores and boarding

[Länsimetro, 15 December 2022](https://www.lansimetro.fi/tag/syvyys/) gives approximate platform depths below sea level. The model uses −25 and −30 m as N2000 estimates. The assumed 1.1 m floor rise gives rail levels of −26.1 and −31.1 m. Between Ruoholahti and Lauttasaari two cubic transitions meet at an estimated −40 m rail low point midway between the berth ends. This keeps the peak grade below 2.5% and deepens the crossing. A single cubic joins the western islands.

The 96 m usable decks span the two fitted edges. Their minimum widths are 15.86 and 16.64 m. All 48 M300 jambs per station face left and meet the 70 to 90 mm gap and 1 mm floor tolerance. The smallest western track separation measures 17.47 m for nine stops and 16.47 m for ten.

The [audit](../tests/test_metro_west.py) samples the centre and both sides of the 3.2 m body every metre through the Ruoholahti call. The minimum vertical margin above the 3.7 m car exceeds 22 m across both packs. Under mapped water it measures at least 33.33 m for nine stops and 25.80 m for ten. This compares the roof to the game's −1.6 m sea terrain. The missing tile `-15_3` lies entirely inside the water polygon. No seabed survey, rock thickness or structural tunnel clearance follows from these numbers.

## Through service

Each direction keeps 1,919 trips and all eight prior stamps for 14 to 20 December 2026. HSL rounds to minutes. The host model applies the lowest speed anywhere on a leg to its full length. The 60 km/h section at Ruoholahti therefore affects the entire crossing. The estimated minimum includes 12 s dwell and 1.2 m/s² acceleration and braking.

| Leg | Metres | Trips at 120 s | Trips at 180 s | Model minimum |
| --- | ---: | ---: | ---: | ---: |
| Lauttasaari to Ruoholahti | 2167.475 | 661 | 1258 | 156 s |
| Ruoholahti to Lauttasaari | 2177.466 | 1213 | 706 | 157 s |
| Koivusaari to Lauttasaari | 1539.235 | 1919 | 0 | 100 s |
| Lauttasaari to Koivusaari | 1523.034 | 1919 | 0 | 100 s |

Fitting outward from index 4 in either pack retains a minimum 120 s headway. Short crossing intervals need at least 36 s earlier departure eastbound or 37 s later arrival westbound. The compiler preserves the original times in the pack. The client fits the service outward from Rautatientori, keeping the three central stops unchanged. At Koivusaari the adjustment propagates to 661 eastbound departures (16 seconds early) and 1,213 westbound arrivals (17 seconds late).

The `node qa/metro_service.mjs .local/metro-{koivusaari,lauttasaari}/metro.rc` simulation passed all 396 passenger and 428 driving cases on the longer route, and all 352 passenger and 384 driving cases on the shorter. The delayed-train check measured at least 91.24 m between 88.22 m trains. Both station signs and map services derive their displayed endpoints from the installed section. The sound player uses the platform code of the next scheduled call directly.

## Input hashes

The [source inventory](metro-sources.md#file-contract-and-provenance) covers © OpenStreetMap contributors under ODbL and © HSL under CC BY 4.0. The expanded city combines [municipal data](helsinki-sources.md) and [National Land Survey terrain](ground.md) under CC BY 4.0. All digests below are SHA-256. The extent manifest identifies the individual elevation rasters and source hashes.

| Input | Digest |
| --- | --- |
| osm/Helsinki.osm.pbf | 46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09 |
| hsl/hsl.zip | e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7 |
| extent/manifest.json | 8da94170a72987ddbe90fe70b889f6c1d50c4dae669df1d89d25ab716a252b66 |
| extent/helsinki/raw/terrain.tif | ec1eb610ff4e44283fa6fc3fbebcf199217a820b7616ae2b768683d0644c06d5 |
| extent/helsinki/normalized/water.geojson | ab1ceceb4184a73442c6d42e525633b97a11d06c518870d869c542e09bec51ac |
| web/city/paths.rc | baa222724f6d58a02ee1d2a4e0e3bda9d93386326e0b9c02fc81d395195f01c2 |
| tiles/-21_6.rc | a98e4484b1be2ea54e5b0d948eacdfc37586b06f5212f04bb5c027611ac87c57 |
| tiles/-19_5.rc | 23f0a20f2b6853b1a8f1f1f814c905bcc4a88d436531b531db7bb3966ce0df53 |
| tiles/-27_3.rc | bdd7c6add131f06f1facc8e82fa7f82b6176bc376b3d219b02955f4b5bf1fa67 |
