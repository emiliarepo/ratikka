# The city compiler and RC v1

Use this when you read or write a packed city file, or change the order of compiler steps. To build a city, see [rebuilding](rebuilding.md).

The game consumes static files. No running spatial server, proprietary map API, geometry library, Python environment or live location is required at play time. The browser and the desktop apps read the same files. Treat the raw data as a versioned external input to a reproducible build.

## Rebuild from the repository root

Follow the [setup and line profile instructions](rebuilding.md) before compiling. With a prepared cache and the matching profile, run `.venv/bin/python scripts/build.py`. This builds the client, bakes the city, generates dependent layers, validates the result and writes a local receipt. Running `compiler.bake` alone omits the dependent layers. Use a [separate output directory](rebuilding.md#refresh-a-separate-tram-bake) for experiments.

The [textured model study](surveys.md#textured-buildings) is offline reference material. The [station district](landmark-evidence.md#elielinaukio-5), theatre and Ateneum use site-specific models with no photographic textures. See [ground](surveys.md#ground-and-public-infrastructure), [municipal sources](surveys.md#line-12-municipal-data), [HSL](surveys.md#hsl-timetable), [physical rails](rails.md) and [bridges](bridges.md) for attribution and hash policy. [Aerial checks](surveys.md#orthophotos) use reference images only. The [line 15 extension](surveys.md#line-15-and-the-metro-corridor) uses five [regional](surveys.md#regional-samples) HSY building samples. Neither the old game nor personal files participate.

## Spatial ownership

The ingested EPSG:3879 easting and northing are double precision until the compiler subtracts (25497000, 6673000). X increases east, Y is N2000 metres, Z increases south. Positive X is right of a vehicle moving north, towards negative Z. Sea level is a nominal +0.20. Every reader uses the same local metres. Keep those conventions at importer boundaries.

1. Match the complete ordered journey to connected physical rails. Extend through the H0342 loop and both Yliskylä ends so the whole vehicle, including the rear truck, can stand at the platform. Project the original platform positions again within a local search interval. H0342 is a left-side stop. Both services use one physical island.
2. Sample the 1 m municipal and 2 m national DEMs onto a common one-metre grid. Weight the newer data higher in Laajasalo. Replace known voids and false underpass readings with engineering profiles. Blend grades smoothly. Derive a common cross-section from both physical running rails. Use the same rail levels for deck landings, the cab, movement and terrain conditioning.
3. Keep the land under grade-separated decks independent. The city hydrography takes precedence over dry elevations. Repair former seabed under the new Mieritzinranta embankment, and meet the Paanu thresholds. Modelled elevations are approximate. They have not been compared against an as-built survey.
4. Index local features using Shapely STRtrees. Draw OSM-derived infill, municipal YLRE surfaces, rail beds and boarding areas in explicit priority order. A street that runs 12 m or more over surveyed greenery, two metres clear of surveyed paving, is newer than the survey and lies above that greenery. Protect the running lines and platforms when fitting buildings. If clearance changes a footprint, discard the now-invalid mesh and use the clipped polygon. Suppress tiny residuals. The Hopealaakso platform end is shortened against a divergent siding.
5. Check registered and supplementary trees and furniture against land, roads, platforms, structures and each other. Surveyed grates can coexist with paving. Seeds come from feature IDs or tile coordinates. Arbitrary iteration order is never used as an identity. Forest samples require classified ground. Interior building rings are retained.
6. Bake independent cells and a shared 8 m horizon. Check both the source representation and the decoded output, including joins, grade, seating, stop order, platform size, clearance, navigation levels and non-finite values. These tests are regression guards. They cannot establish real-world accuracy.

The [manual corrections](../compiler/overrides/12.json) use a named source, distance along the outbound HSL-matched path and exact IDs. Every build checks planimetric anchors and refuses to shift the whole bridge profile silently if the track geometry changes. Speed values are provisional scenario limits. They are unsuitable for operational use. An updated profile needs a review against current municipal drawings and signs.

## File contract

`web/city/city.json` is the index. It includes version, tile size, metre origin, coordinate system, material order and preview colours, extent, present cell keys, service week and source counts. Each `.rc` file is a gzip member containing compact UTF-8 JSON. Check the version for each layer. Core city files use version 1 and [signals](../compiler/signals.py) use version 2. The build also writes plain JSON files such as `fronts.json`. Serve RC files as opaque bytes, without Content-Encoding. The loader decompresses them once. Byte strings use standard Base64 and little-endian arrays. A compressed tile is independently addressable. There are no JavaScript object serializations or engine scene dependencies.

- `paths.rc` stores all compiled routes, physical boarding islands and decks. Route xyz samples include lead-in and run-out at uniform horizontal arc length, sample station = index × length / (N − 1). The tram coordinate is its centre. Use first and last for passenger service. Side signs are +1 on the right, −1 on the left. Island and deck tuples are [x,y,z,tx,tz] with unit forward tangent. Right normal in the ground plane is [−tz,tx]. `paths-short.rc` holds the same values as whole numbers and differences, at a third of the size, and the game loads it instead. `compiler/short_paths.py` writes it as a last step and checks that every value comes back. It names the digest of its `paths.rc`, so the game falls back to `paths.rc` when a later step changed that. Tools always read `paths.rc`.
- `timetable.rc` holds dated HSL runs for the compiled routes. `service.rc` includes the larger regional schedule and variant shapes. Raw arrival and departure times are service-day seconds, sometimes beyond midnight or identical at adjacent stops. Do not divide by zero during interpolation. `network.rc` contains simplified display geometry and bilingual stop references.
- `tiles/i_k.rc` covers [192i,192(i+1)] × [192k,192(k+1)] metres. The key uses mathematical floor, including negative values. h stores 193 × 193 signed 16-bit vertex elevations in centimetres, +X first, +Z down. ground is an unsigned byte material texture, (192 × factor + 2) square, with a one-texel guard band. blocked encodes row-major building occupancy bits, least significant bit first. Shared boundary samples are identical.
- Building tri values are independent CCW triangle lists in XYZ order, signed 16-bit centimetre offsets from the cell centre at elevation zero. Godot reverses winding. Rings are absolute horizontal metre coordinates, outer contour then holes. mesh flags municipal LoD2 rather than a generated extrusion. Heights, year, facade and RATU fields allow renderers to style and replace individual records without changing geometry.
- Plants use [x,y,z,height,type,seed,optional source id]. Props use [type,x,y,z,yaw,size,id]. Side rails, foot and vehicle lanes store an identifier and xyz polyline. The far view comes in squares of 1,536 m: `land-I-K.rc` has the coarse elevation and ground, and `skyline-I-K.rc` the simplified houses and trees by tile. `horizon.rc` is their index. It also lists where tram lines run high above the ground, so that cars may use the street below. `compiler/far_view.py` cuts the squares as the last step of a bake and describes their form. Read the far view with `far_view.whole`, which also understands the single file of an unfinished bake. `audit.json` logs checks and corrections. Pure sea cells can be absent.
- `map.webp` is a north-up overview at 2 m per pixel, or 3 m when the city is wider than 32 km, because WebP holds 16,383 pixels. `kartta.rc` stores the [atlas](interface.md#the-map) layers, relief and platforms. The `extras` array in `city.json` lists the squares of the far view, the piers, traffic, walkers, marine fleet and any installed signals or Metro layer. Landmark replacements apply at both near and horizon detail from the first draw. The source buildings retain their IDs for inspection.

For the road solve, secondary decks, material codes 23–25, pier extension, rail contacts and measured exceptions see [streets and landings](terrain.md).

### Ground beside retaining walls

An optional `splitGround` row replaces one terrain triangle. Its first number is twice the row-major cell index on the 192 m grid, plus 0 for the northwest triangle or 1 for the southeast triangle. The rest are triples of local x, local z and N2000 height in metres, three vertices per face. The two sides of a wall share positions along the cut but have their own heights. The tile reader, terrain mesh, foot placement and street scan must use the same triangles. Keep the ordinary grid at tile edges and preserve mapped paths.

### Web tile heights

The compiler emits the signed `h` grid. For the web edition, `city.json` advertises `"tileHeights":"hPlanes"`. Each downloaded tile has exactly one of `h` and `hPlanes`. The two representations give identical heights, including the shared border vertices. Other tile fields retain their original values. Save a compact tile as `.local/tile.rc`. Run this example from the repository root with the project Python environment.

```python
import gzip, json
from scripts.compact_tiles import unpack_heights

with gzip.open('.local/tile.rc') as f:
    heights = unpack_heights(json.load(f)['hPlanes'])
print(heights.shape, heights[0, 0] / 100)
```

In row-major order, subtract the left neighbour and then the preceding row. Missing neighbours are zero. Use signed 16-bit arithmetic with wraparound. Map each signed difference `d` to `2*d` for nonnegative values or `-2*d-1` for negative values. Store bits 0 through 15 in separate 4,657-byte planes, least significant plane first. Within each byte the earliest sample is bit 0. Seven unused bits at the end of each plane must be zero. Concatenate the planes and Base64 encode once. The decoder recovers the differences and sums first down columns and then across rows.

The [client implementation](../src/town/ground/elevations.ts) restores a single Int16Array. The [packaging check](../qa/packed_elevations.mts) compares every decoded height and every other JSON property to the local city.

## Recheck and extend

Use the [aerial comparison tool](surveys.md#orthophotos) for selected cells. Source-independent unit tests run even without a city. The end-to-end validation runs whenever city.json exists. The dry-ground rail separation is deliberately near 35 mm. Corridor or survey changes require new inspection, including both directions, all landing ramps, both sides of each terminal and all major switches.
