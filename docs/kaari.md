# Kaari source extension

Local acquisition and coverage checks, 14 December 2026. This adds the northern and western margins for both directions of 1, 1T, 2, 3, 4, 5, 5T, 6, 7, 8, 9, 9N, 10, 11, 12 and 13. The checks include PUB-0 and exclude line 15. No city bake, gameplay or public release is implied.

## Rebuild and verify

Run from the repository root in the project Python environment. Prepare the [Etelä snapshot](etela.md) and its upstream caches, including the [municipal decoder](helsinki-sources.md), [Helsinki PBF](ground.md), [matched routes](rails.md) and local pubirata routes. Keep all caches under ignored `.local/sources/`. The builder verifies the Etelä manifests and reads upstream files in place. Only `.local/sources/kaari/` receives writes.

```sh
nice -n 15 .venv/bin/python -B sources/kaari/build.py all
nice -n 15 .venv/bin/python -B sources/kaari/build.py audit
shasum -a 256 .local/sources/kaari/{helsinki,osm}/manifest.json .local/sources/kaari/audit.json
```

The optional stages `north`, `west` and `lod2` fetch missing inputs. The `municipal` stage runs all three with at most three concurrent requests and assembles the layers. The `osm` stage extracts from the pinned local PBF. The offline `audit` stage checks the result and records route hashes, bounds and distances in `audit.json`. A lock serializes invocations. Preserve raw bytes and matching sidecars across the cache chain for identical rebuilds. Live services and retrieval timestamps can change.

## Integration bounds

EPSG:3879 easting and northing in metres, N2000 heights. The north strip spans E 25492200…25504200 and N 6677200…6678800. West spans E 25492200…25494000 and N 6670400…6677200. Together with Etelä they tile a 12,000 × 8,400 m rectangle. The OSM request envelope adds 200 m on each side before geographic conversion and the existing vertex filter.

Use 192 m tiles with inclusive indices i = −24…36 and j = −29…12, 61 × 42 cells. Relative to E 25497000 and N 6673000 the local limits are x = −4608…7104 and z = −5568…2496. The compile rectangle E 25492392…25504104 and N 6670504…6678568 leaves 192 m west, 96 m east, 104 m south and 232 m north inside municipal coverage.

Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Municipal sources](helsinki-sources.md) were selected, clipped, repaired, joined, converted and mosaicked on 14 December 2026 local time. Credit © OpenStreetMap contributors, [ODbL and extract limitations](ground.md).

## Local checks

The 161 new raw inputs total 241,646,716 bytes. All eight WFS responses matched their declared counts. No download failures remain. All 100,800,000 one-metre terrain pixels are finite and valid. Integer windows match the Etelä raster and each new WCS strip exactly.

The cache contains 23,844 buildings, 41,878 trees and 119,173 maintenance areas. Each previous collection is an exact record prefix. One of five water geometries grew with the clip and agrees within 0.0001 m² inside Etelä. Of 275 LoD2 references, six point at the empty scene and one contains two models without RATU. The registry join yielded 13,818 meshes and 799,569 triangles, including all 605,840 earlier triangles at their original offsets. Other buildings still need fallback geometry. All 163,696 previous OSM records occur byte for byte among 222,023.

All 309,482 regular route samples and 2,106 PUB-0 samples fit the compile bounds and have valid terrain. Maximum distance to OSM tram or light rail including construction was 0.22 m. These routes were matched to OSM, so this measures extract consistency. Ground elevation does not establish rail or bridge deck height.

Maintenance polygons lie more than 5 m from 16 samples on 6-0 (maximum 17.98 m), 914 on 11-0 (60.26 m), 1,121 on 11-1 (60.53 m) and 20 on PUB-0 (36.85 m). Inspect the southern loop and line 11 surfaces in the compiler. See `audit.json` for the farthest coordinates and each direction's extrema.

| File under kaari | SHA-256 |
| --- | --- |
| helsinki/manifest.json | `c4a2c85d8f8f463d4489d309029fa7ae4a6d0f2e42d5f2c92077bce53d06fef0` |
| osm/manifest.json | `04840b1a2fcb5fb51fc8e0ac83cf72695e5f8d46d0766dce0bf611d97d9e57b4` |
| audit.json | `50720bd9084705b7ebe6d46a24a4e7ae13befa4ca3b5501ca9c2c1d47ef99e1c` |

A second full build in an isolated APFS clone of the cached inputs reproduced both manifests and the audit byte for byte.
