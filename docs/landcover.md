# Mapped greenery beyond individual street edits

Local compiler work for the eastern end of line 12 and ordinary streets elsewhere. The public edition has not changed.

## Evidence and precedence

The ordinary OSM export includes nodes and ways. A garden can instead consist of several open ways carrying no garden tags, with a relation describing the planted outer boundary and a house or paved yard as an inner ring. Closing those ways independently would invent edges and lose holes.

Use the same cached BBBike Helsinki extract as the export. For the central network the input is `kaari/osm/Helsinki.osm.pbf`, SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`, © OpenStreetMap contributors, ODbL. The compiler checks the active manifest or the original line 12 ground receipt. It assembles multipolygons with libosmium, transforms to EPSG:3879 and offsets the result into local metres. No new download is needed.

The central extent intersects 347 eligible relations before exclusions, including 241 grassy areas, 82 woods, 19 scrub patches and five flowerbeds. Generic residential plots are insufficient evidence. Only tagged planting qualifies. Existing mapped and authored surfaces take precedence. Broad parks rank below more specific relation cover. Stable relation IDs break ties. No new material, plant density or walking rule is introduced.

The compiler reserves water, buildings, platforms, bridge and crossing footprints, rail corridors, grass pavers, tree locations and mapped hardstandings before painting. Existing procedural planting still uses the shared occupancy and clearance checks. The pass runs after local corrections and before the placement grid, tile textures and edge samples are generated.

## Reproduction

Run `python3 -m pytest -q tests/test_landcover.py` with the compiler dependencies installed. The fixture assembles a split perimeter and a courtyard hole from a temporary PBF. Synthetic raster checks cover both texel densities.

With the baseline city in `web/city`, the built client and the changed tiles in a separate directory, run `python3 qa/landcover.py .local/after/tiles`. The review compares the nine named tiles, omits the texture gutters from area counts and intercepts only their requests in the second browser session. It writes matched PNGs under `.local/captures/landcover`. Camera coordinates are in the script. The cab checks step both directions of line 12 at 15 and 60 Hz with low and high quality. These are fixed simulation steps, not timing measurements.

## Local sample, 15 December 2026

345 relation geometries retained at least one square metre after clipping. Areas below count only actual transitions from default material in the nine sampled cells. Each cell covers 192 × 192 m. Group totals use unrounded texel counts.

| Area | Cells | Recovered cover | m² |
| --- | --- | --- | ---: |
| Yliskylä approach | 29_-5, 30_-5 | lawn | 154.8 |
| Eastern line 12 residential gardens | 28_-3, 29_-3 | grass | 4,982.4 |
| Eastern line 12 woodland | 27_-4, 28_-4, 24_-1 | wood | 4,267.2 |
| Line 9 courtyard | -7_4 | scrub | 320.7 |
| Line 10 corridor | -3_-2 | grass | 778.2 |

For this partial build the compiler ran through the authored corrections and Space placement. Baseline texture bytes regenerated without the relation layer matched the original nine tiles. I regenerated ground, edge samples and plants in copies of those tiles and left other fields in place. All previously classified texels and all recorded plant rows survived. The existing seeded understory generator draws in tile order, so the exact positions of some procedural plants elsewhere in changed cells can shift. This check covers neither distant horizon crowns nor an entire route drive.

Chromium WebGL 2 on Apple M1 Max produced 28 frames. At both profiles the lawn beside the apartment now has scattered flowers, the garden shows a strip of grass tufts between the houses, and shrubs occupy the previously empty courtyard around the lamps. The lawn outline still has a conspicuous angular colour transition. The garden tufts look repetitive and the scrub uses a single rounded form. The two cab views retain clear rails. The change is easiest to see on foot.
