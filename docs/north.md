# Local source extension for lines 11 and 13

14 December 2026, prepared against 777831f. Local acquisition only. The compiler, active datasets and public game are unchanged. Acceptance covers both directions of both lines, preservation of earlier records and valid 1 m terrain throughout the requested city.

## Reproduce from the project root

Use the existing [municipal cache and DracoPy installation](helsinki-sources.md), [ground inventory and OSM extract](ground.md) and [matched routes](rails.md). Keep the original raw bytes, sidecars and manifests. The live services can change.

```sh
nice -n 15 .venv/bin/python -B sources/north/build.py all
nice -n 15 .venv/bin/python -B sources/north/build.py audit
```

The independent stages are `municipal`, `osm` and `audit`. Each runs from the project root. Use normal Python assertions. The CLI writes under `.local/sources/north/`. Keep its manifests and audit.json alongside the cache. The ignored optional patch `.local/north/integration.patch` adds `RATIKKA_GEODATA="$PWD/.local/sources/north"` for these three inputs only. Tile extent selection is separate. Leave HSL, MML, rails and other sources on their existing paths.

- `helsinki/normalized/` contains buildings.geojson, buildings_lod2.npz, streets.geojson, trees.geojson and water.geojson. The street layer includes maintenance areas and ground labels.
- `helsinki/raw/terrain.tif` is 9,200 × 5,200 float32 N2000 metres. No missing pixels. EPSG:3879 E,N bounds are (25495000, 6672000, 25504200, 6677200).
- `osm/features.jsonl` covers the extractor window (25494800, 6671800, 25504400, 6677400) using the existing Helsinki PBF. It retains footway, cycleway, indoor and access for crossing analysis. The original geographic envelope and way vertex filter still apply.

## Snapshot and checks

Two WFS and WCS strips cover the north above N 6675800 and west below it to E 25495900. The third concurrent request stream traverses the LoD2 hierarchy. Cached inputs are checked by SHA-256. Full WFS geometries are deduplicated by source key before normalization. Conflicting geometry or properties stop the build. Raster strips use integer windows without interpolation. Both WCS downloads succeeded.

The union contains 13,990 buildings, 24,719 trees, 73,765 maintenance areas and 5 water features. Each prior serialized building, tree and maintenance record survives byte for byte, although new records can appear between old ones. One prior water shape extends to the new clip boundary. Its overlap with the old window agrees within 0.0001 m². Terrain pixels in the original window and the prefix of the triangle array compare exactly. Complete files have new hashes.

Of 149 LoD2 references, two use the empty scene and one tile (15/18660/9479) contains two models without RATU. Neither can be joined safely. The other 146 references yielded 7,877 matched meshes and 496,689 triangles. OSM contains 46,127 nodes and 94,597 ways. All 95,879 previous records retain their IDs, coordinates and original tags.

| Matched route | Valid DEM samples | Maximum distance to OSM rail (m) | Within 5 m of municipal areas |
|---|---:|---:|---:|
| 11-0 | 11,257 | 0.20 | 10,343 |
| 11-1 | 11,437 | 0.16 | 10,316 |
| 13-0 | 7,051 | 0.22 | 7,051 |
| 13-1 | 7,075 | 0.16 | 7,075 |

All points fit x −1920…7104 and z −4032…960. Rail distance includes tram and light rail, including construction, following the matcher. This measures extract consistency because the alignments already use OSM. Terrain alone cannot establish deck height. Line 11 has municipal coverage gaps inside the previous window. Maximum distances are 60.26 m at (25500940.801, 6672320.754) and 60.53 m at (25501114.823, 6672628.338). Review surface and bridge treatment separately.

Credit City of Helsinki, [municipal layers and urban model](helsinki-sources.md), extended and normalized on 14 December local time, and © OpenStreetMap contributors, [ODbL and extract limitations](ground.md). Snapshot manifest SHA-256 values are `9a4dac919441fe304260f893527c43b466eb47c5d90a6b1b83d4ceb9b019cea5` for Helsinki and `19968f2b016ab4f184e0494e7e4a2a08d189d75d4023e5da72ae962daca597fc` for OSM.

[Nihti and Sompasaari](sompa.md) also use selected entrance and shop nodes from the same Helsinki PBF. The filtered line extract omits these tags. The compiler retains their OSM IDs and local metre offsets.
