# Line 12 quay walls

## Integration

After the city has its final land, building and deck geometry, call
`quays = make_quays(space)` from `compiler.quays` once. For each existing
RC v1 tile include `tile['quays'] = quays[i,k]` when that key exists.
The current JS hydrator preserves unknown fields. Create one
`createQuays()` from the generated `web/quays/index.js` ([source](../src/quays/index.ts)) per scene, add the non-null group
returned by `makeTile(tile, level)` to the tile's object group, forward
`update(ctx)` and call the tile group's `userData.dispose()` on eviction.
Call the factory's `dispose()` on scene teardown. Keep other object groups
and their disposal callbacks. No terrain, collision or bridge edits are
part of this pass.

Each row contains `[source, stone, a, b, fenceWayOrNull, items]`.
Each endpoint contains `[x,y,z,nx,nz,s]` in local metres. Y is the coping
top in N2000, X east and Z south from E 25497000, N 6673000 in EPSG:3879.
The seaward miter vector scales the profile at bends. Station s runs
along a clipped water boundary and anchors joints across tile seams.
The segment midpoint owns the record. Items are `[osmNode,kind,u]` with
u in [0,1] along the segment. Levels 0 and 1 batch masonry and fittings
separately. Level 2 keeps the wall, apron, coping and submerged foundation
in a single mesh. Grain, seams, stains and wet stone are procedural.
The shared seasonal uniform lightens coping in winter.

## Evidence and limits

* [City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare](helsinki-sources.md#sources-and-credit), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), downloaded 13 December 2026. Preserve the normalized water and YLRE source IDs and the hashes in the municipal manifest. Clip the oriented sea boundary to selected waterfront areas and split at most every 2.4 m. Select Rantamuurit first, then OSM retaining walls. Examples include granite s483377 at Pitkänsillanranta and concrete s649603 at Merihaka. Siltavuorenranta s231812 deviates up to about 4 m in plan, so its matching radius is locally wider. The municipal shoreline still supplies every endpoint.
* Where wall records are incomplete, the named w0/ guides use rounded municipal water vertices to select straight engineered edges. These include the north landing of Hiekkasilta w1103242090 and the southern basin at Kruunuvuorenranta. The rough shore at the eastern tram bridge landing is excluded. Do not extrapolate the guides to other coastlines. Recheck them when hydrography changes. [2026 aerials](aerial.md) were inspected locally. No image bytes or textures enter the build.
* [© OpenStreetMap contributors via BBBike](ground.md), [ODbL 1.0](https://www.openstreetmap.org/copyright), 12 December 2026 PBF. Retain the acquisition manifest and verify the live SHA-256 as in the ground inventory. The common way extract supplies walls and fences. A node-only pass with osmium and pyproj reads emergency and mooring tags omitted by the common extract. For example n9759075837 and n9759075838 identify a ring and ladder by Aallonhalkoja. Snap within 2.3 m, reject conflicting roads, tracks, decks, buildings and platforms. Only mapped low fences near the edge receive stylized metal rails. Exact fence designs, fixture dimensions, colors and the finishes of unclassified walls are estimates. No qualifying mooring bollards were found. Road bollards and generic mooring locations provide insufficient evidence. Keep OSM IDs and observe the database attribution and sharing requirements in the ground inventory before distribution.
* Heights come from smoothed dry-side DEM samples 1.65–4.6 m inland. The coping minimum is +0.615 m. The 2021 terrain still places reclaimed ground at +0.34 m on parts of Hakaniemenranta and Kruunuvuorenranta. Those walls look low, and lumpy pavement remains behind the coping, especially at Aallonhalkoja. The stepped foot covers the visible 1 m terrain facets in the Nihti test. Coarser terrain, tight corners and shoreline ends can still expose wedges. Recheck the two Hiekkasilta landings and Pitkäsilta after adding secondary decks. The optional city.crossings index suppresses nearby fixtures and rails while retaining vertical faces.

## Local verification, 13 December 2026

The overlay used the existing RC city and a separately built Space before
secondary crossings. It contained 2,276 segments in 30 loaded cell keys,
4,796 m total including 1,563 m stone and 3,233 m concrete, 807 m of rails,
20 life rings and 15 rescue ladders. Of those segments, 1,185 matched
municipal walls, 706 matched OSM walls and 385 used w0 guides. Independent
gzip members for the arrays at level 5 totalled 51,824 bytes. Two builds
agreed. Checked midpoint-to-water distance under 1 mm after rounding, cell
ownership, existing RC file coverage, segment lengths, unique fixture IDs,
clearances and a synthetic crossing exclusion.

For a fresh check, follow [the city setup](city.md), then run the
following from the repository root. This leaves shared bundles untouched.

```sh
.venv/bin/python - <<'PY'
from compiler.bake import City, Space, Buildings, foundation
from compiler.geo import OUT, compact
from compiler.quays import make_quays
city = City()
foundation(city.land)
space = Space(city)
buildings = Buildings(city)
rows = make_quays(space)
assert rows and rows == make_quays(space)
assert all((OUT/f'{i}_{k}.rc').is_file() for i,k in rows)
print(len(rows), sum(map(len,rows.values())), len(compact(list(rows.values()))))
PY
```

In a QA page with the Three.js import map, run
[The checked QA module](../src/quays/test.ts) emits to the same browser path:

`(await import('./quays/test.js')).checkQuays(Object.values(data))`
where data maps RC keys to quay rows. This checks finite attributes,
indices, mesh counts, empty inputs and geometry disposal. Triangle totals
for the whole dataset at levels 0, 1 and 2 were 129412, 67432 and 36416.
These are aggregate counts across all cells.

Local scripts in `.local/quays/` used the journey stage harness, a custom
tile callback and Chromium ANGLE Metal on Apple M1 Max. The route probe
moved 10 m near Finkensilta in each direction with 60 and 15 simulation
steps per second. No WebGL errors or failed tile loads occurred. This
short probe does not measure sustained FPS or validate the full route.
The stock camera uses outbound pose(2640,12.5) +6.38 m aiming at
pose(2609,0) +3.8 m, FOV 52, summer clouds at 20.56 without fleet or track
overlays. Other captures use 1400 × 840, FOV 50, summer clouds at 15.4.

| Capture | Eye XYZ | Aim XYZ |
| --- | --- | --- |
| nihti | 1762,5,-897 | 1716,2,-920 |
| sompasaari | 1804,6,-967 | 1758,2,-1010 |
| merihaka | 1010,4,-1051 | 965,2,-1015 |
| hakaniemi | 780,5,-835 | 864,1,-889 |
| pitka | 303,3,-744 | 322,1,-715 |
| kruunu | 3789,2,189 | 3770,0.55,166 |
| finken | 1910,12,-835 | 1760,6,-973 |
| ladder | 1831,3.8,-1107 | 1815,1.7,-1113 |
| canal | 1617,4,-1082 | 1720,2,-1014 |
