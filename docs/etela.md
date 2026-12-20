# Southern Helsinki source extension

The 14 December 2026 survey supplies the [five-line build](rebuilding.md#choose-a-line-profile) and the base for [Kaari](kaari.md). Keep all source data, manifests and derivatives under ignored `.local/sources/etela/`.

## Rebuild

Run from the root with the [north snapshot](north.md), original [municipal raw data and DracoPy](helsinki-sources.md), [Helsinki PBF and ground inventory](ground.md), [matched routes](rails.md) and [PUB-0](pubirata.md) in `.local/sources/pubirata/routes.json`. Use the project Python environment on macOS or Linux. Preserve original bytes and sidecars for repeatability against changing services.

```sh
nice -n 15 .venv/bin/python -B sources/etela/build.py all
nice -n 15 .venv/bin/python -B sources/etela/build.py audit
shasum -a 256 .local/sources/etela/{helsinki,osm}/manifest.json
```

For independent WFS and WCS downloads replace `all` with `south` or `west`. The `lod2` stage fills only missing 3D hierarchy entries. The `municipal` stage completes those three downloads and merges the layers. The `osm` stage reuses the verified local PBF. The offline `audit` stage checks hashes, preserved records, mesh ordering, raster coverage and route distances. The CLI serializes runs because an initial overlapping acquisition raced on the temporary south WCS file. Its completed hash verified and the rebuild succeeded. No outstanding download failures.

## Bounds for integration

Use EPSG:3879 easting and northing in metres and N2000 heights. The north rectangle extends 1,000 m west and 1,600 m south. South covers E 25494000…25504200 and N 6670400…6672000. West covers E 25494000…25495000 and N 6672000…6677200. The municipal union has a 200 m OSM buffer on all sides. OSM retains the extractor's geographic envelope and way vertex filter.

Proposed 192 m grid relative to E 25497000, N 6673000 is **x −2880…7104, z −4032…2496**. Tile multiples are −15…37 and −21…13 with exclusive upper limits, 52 × 34 cells. The rectangle E 25494120…25504104, N 6670504…6677032 leaves at least 96 m inside every municipal edge. PUB-0 spans E 25496089.709…25497577.297 and N 6671195.870…6673472.833. Line 3 reaches E 25494573.699. The southern line 9 approach reaches N 6670853.132.

## Verified snapshot

The 112 additional raw inputs total 148,798,561 bytes. Both WCS strips joined by integer windows. All 69,360,000 pixels in `helsinki/raw/terrain.tif` are finite and valid at 1 m resolution. The north window is identical. WFS joins require complete responses and matching geometry and properties for repeated source keys. The merged `helsinki/normalized/` contains 16,721 buildings, 30,592 trees, 87,858 maintenance areas and five water features. Existing serialized records remain exact prefixes except for water. One water geometry extends to the new clip and agrees within 0.0001 m² over the old window. Tree registry checks found 690 KAIVOPUISTO and 43 EIRAN PUISTO records.

Of 200 LoD2 references, five point to the empty scene and one contains two models without RATU. The registry join retains 7,877 earlier meshes and adds 1,675. All 496,689 prior triangles and their offsets survive in the 605,840 triangle array. Unmatched footprints still need fallback geometry. All 140,724 earlier OSM records occur byte for byte among 163,696 records in `osm/features.jsonl`.

Both directions of 2, 3, 7, 11 and 13 and all 2,106 PUB-0 points fit with valid terrain. Both directions of 1, 4, 6 and 9 were checked south of N 6673000, including Katajanokka and the Jätkäsaari and West Harbour approaches. This does not claim their entire northern or western alignments. Maximum distance to OSM tram or light rail including construction was 0.22 m across the checks. The alignments themselves use OSM.

All line 2 and 3 points intersect municipal maintenance polygons. **20 PUB-0 points are farther than 5 m from them**, up to 36.85 m at E 25496141.48, N 6671210.74. Line 6 direction 0 has 16 such southern points around the same loop. Earlier line 11 gaps remain up to 60.53 m. Inspect these surfaces before riding. Terrain alone cannot establish deck or rail height. See `audit.json` for per-direction extrema, counts and route hashes.

Manifest SHA-256 values are `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` for Helsinki and `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7` for OSM. Credit City of Helsinki, [municipal layers and urban model](helsinki-sources.md), extended and normalized 14 December local time, and © OpenStreetMap contributors, [ODbL and extract limitations](ground.md).
