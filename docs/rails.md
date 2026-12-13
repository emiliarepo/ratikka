# Physical tram paths

Run from the repository root with the local PBF and converted HSL feed present.
The matcher uses pyosmium, pyproj, NumPy, Shapely and SciPy. Pillow is only
needed for the review sheet.

```sh
.venv/bin/python sources/rails/extract.py
.venv/bin/python sources/rails/match.py
.venv/bin/python sources/rails/test_match.py
.venv/bin/python sources/rails/review.py
```

All generated files live in ignored `.local/sources/rails/`. Coordinates are
absolute EPSG:3879 easting, northing in metres, rounded to millimetres. Project
to a local origin before packing floats. These products contain no heights.

* `tracks.geojson` is a projected FeatureCollection for internal use. Each
  LineString carries a numeric OSM way ID in properties.id and flat original
  tags. It includes the running tracks too. Avoid drawing those twice.
  Filter railway=construction for live scenery as needed. This projected
  format needs reprojection for RFC 7946 viewers.
* `network.json` retains ordered OSM node IDs, coordinates, tags and PBF hash.
  Only shared node IDs connect tracks. Geometric crossings do not add links.
* `routes.json` preserves HSL top-level metadata and route keys. Each record
  replaces points, length and stop s and offset, and adds a boolean fallback.
  A failed match uses the smoothed HSL shape for the entire route with
  fallback=true. The snapshot tests reject any such substitution.
* `diagnostics.json` records live input SHA-256 values, ordered OSM way runs,
  bridge and service ways, length change, maximum spacing, heading change
  in degrees, stop offset and discrete Hausdorff distances against HSL and
  the raw walk. Distances are metres. `walks.json` stores ordered triples of
  node, arriving way and HSL sample index. A synthetic subdivision node is
  [way ID, zero-based segment index, subdivision number].
* `review.png` is a fixed north-up overview and six terminal and switch
  details. Red is outbound, blue inbound, grey OSM and dots HSL platforms.

## Method and checks

Dijkstra searches the directed OSM graph paired with ordered HSL samples at
up to 5 m intervals. States retain the arriving edge and cannot decrease
the guide index. Advancing either path independently accommodates unequal
sampling. The 22 m corridor, one-way constraints, reversal and sharp-turn
rejections, distance cost and service penalty keep paths on connected
running rails. Untagged ways allow both directions. Construction is excluded
from routing. Switches follow OSM topology without modelling signalling
or relation-based turn restrictions. Terminal positions are graph samples.

A uniform cubic B-spline with 2.5 m maximum control spacing limits movement
at output samples to 0.22 m before rounding. Chords between samples can
deviate further. Stop projection uses the matched guide progress, bounded
by neighbouring visits and an 80 m window. Tests replay every edge, rebuild
the spline, check stop order, offsets, spacing and source inventory, and
exercise a repeated loop, disconnected nodes and wrong-way travel.

## Measured snapshot, 2026-12-13

2,296 OSM ways include 1,840 tram, 435 light rail and 21 construction ways.
68 have bridge=yes and 14 tunnel=yes. All 53 HSL variants matched with zero
fallbacks. Across all variants maximum output spacing was 0.835 m and maximum
discrete smoothing deviation was 0.278 m. The largest HSL deviation was
15.644 m on 9N-1. Maximum platform offset was 24.816 m on 13-0 and 13H-0.

| Route | Length m | Bridge ways | HSL deviation m | Smoothing deviation m | Max step m | Max turn ° |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-0 | 7593.092 | 10 | 6.565 | 0.235 | 0.834 | 4.155 |
| 12-1 | 7556.064 | 9 | 5.859 | 0.171 | 0.834 | 3.755 |

Map review found the two directions on separate tracks through the Hakaniemi
turn, Nihti junction and Korkeasaari and Kruunuvuori crossovers. Neither
uses service ways. At Rautatientori the outbound platform lies behind the
HSL departure boundary (23.089 m source offset, 24.134 m matched). The
inbound route continues beyond that stop to meet the outbound path.
Yliskylä has distinct arrival and departure positions. These paths do not
supply an extra depot or turnback movement. Map checks do not verify
vehicle clearance, bridge height or runtime rendering.

## Sources and attribution

* © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Local Helsinki.osm.pbf, modified 2026-12-12 16:28 UTC, SHA-256
  `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`.
  Filtered, projected and matched here. Preserve attribution and account
  for ODbL share-alike requirements when distributing derived databases.
* © HSL 2026-12-12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  [Feed details and conversion](hsl.md). Local lines.json SHA-256
  `76cf9494f450607999d58ab7179ab77e4e6e96307dbbc54eb47dd1c1296c3fb2`.
  Replaced route geometry and recomputed platform distances.
