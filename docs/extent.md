# Expand the source cache

Line 15 needs terrain and street data beyond Kaari, including Espoo. The local
assembler accepts a rectangle of 192 m tiles. It leaves the compiler, public
edition and service definitions unchanged.

## Rebuild

Use the repository Python environment and run `python sources/extent/build.py`.
Add `--offline` to require all six extra elevation sheets in the local cache.
The default `--tiles -42 -39 39 13` gives half-open x and z indices. The
rectangle contains Kaari and both directions of line 15 with a full tile to
spare. The importer adds another tile of source data on each edge. Custom
rectangles must retain the Kaari source area and fit available terrain.

Keep the following paths under `.local/sources`.

- The [base hashes](../sources/extent/base.sha256) cover the ten intersecting NLS rasters, Helsinki OSM extract, Kaari features, terrain and building meshes, and five HSY files. The assembler verifies these bytes directly. Acquisition timestamps and optional bridge reports can vary.
- `region/normalized` supplies the HSY building sample. With the regional line list, `scripts/build.py --fetch` prepares it via `python sources/region/normalize.py --buildings`. This fetches only the five HSY windows and leaves any broader regional inventory in place. See
  [regional source URLs and hashes](../sources/region/snapshot.tsv).
- `extent/raw` holds the new [MML 2 m sheets](https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/).
  The [sheet hashes](../sources/extent/sheets.sha256) pin the six downloads.
  Their combined size is 137,271,748 bytes.
- `hsl/lines.json` enables both direction checks in `python -m pytest -q tests/test_extent.py`.

## Read the result

Use `.local/sources/extent` as the geodata root. Its `manifest.json` records
EPSG:3879 bounds, output hashes and the N2000 terrain inputs in coarse-to-fine
order. The compiler must use these bounds and DEM paths when selecting the
expansion. The Kaari-only DEM list omits the northern and western sheets.

The 1 m raster in `helsinki/raw/terrain.tif` has a matching `coverage.tif`.
Each byte gives the survey spacing in metres. The default assembly used
100,800,000 Helsinki pixels and 64,424,448 MML 2 m pixels. No pixel needed the
10 m fallback. An uncovered pixel stops assembly. Each row of `coverage.json`
reports the Kaari rectangle overlap in square metres and counts of intersecting
municipal carriageways, OSM roads, buildings and water features. An empty road
count may indicate open water or a source gap.

Kaari IDs and mesh offsets stay intact. The extension adds 492 HSY footprints
and 16,388 OSM ways and relations with no assigned elevation or mesh.
The source importer keeps layer, location and parking tags. It omits below-ground
footprints when location is explicitly underground or underground parking is
paired with a negative layer. An explicit surface location or positive count of
above-ground storeys takes precedence. This excluded w688214510 and w1323916721
and preserved the surface levels of w168200784. Exactly two records disappeared
from the 40,726 original buildings. The other geometries were unchanged.
Municipal tree and street inventories end at Kaari. OSM features beyond it
depend on mapped tags. The importer preserves the Kaari water polygons and
clips OSM coastline faces and inland water to the extension. Shoreline surveys
can disagree at the join. The synthetic seam test checks continuity for matching
surveys. No visual inspection or full city bake has run here.

## Compile the expanded city

Run `RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15 .venv/bin/python -Bu scripts/build.py` from the repository root after assembling the regional source data. The default profile keeps the 30 central directions. The extended profile reads the ordered DEM mosaic from the assembler manifest and sends the two extra directions through the same grade, deck, surface and platform checks as the central city. See [the stop and bridge review](corridor-review.md).

The new OSM ways preserve mapped sidewalk sides, cycleway sides, segregation, buildings, covered links and squares. Existing Kaari rows retain their original bytes, so a missing tag in those rows still means unknown. Keep mode and source priority separate from material selection. Rebuilding the regional files offline on the pinned cache attributed 100,800,000 pixels to the city survey and 64,424,448 to the 2 m sheets. No pixel required the 10 m fallback. The output count includes the survey margin.
