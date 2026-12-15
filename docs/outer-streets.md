# Outer street inference

Local compiler pass for the extended city. Call `outer_streets.enrich(city)` once
after assembling buildings, registered vegetation, streets and land cover and
before constructing `Space`. The original central rectangle stays unchanged.
The pass uses the same survey and OSM layers as the rest of the city. It adds
no download, route-distance requirement or renderer dependency.

- Keep each path's original footprint and ID. Apply explicit asphalt or loose
  finishes to ground paths wholly outside the original bounds. A ground road
  gains a 1.9 m walk only on an explicitly tagged side. Separate and ambiguous
  sidewalk tags add nothing. Geographic left is negative in the south-positive
  compiler frame.
- Use mapped hedges for shrub cover. Fill narrow gaps between streets and
  independent paths up to 8 m apart, or between either and planted land up to
  4.4 m apart. Extend both banks through a 12 m halo before clipping to the
  output tile. Existing hard surfaces, survey polygons and structures take
  precedence. The verge is painted below all regular land cover.
- Sample mapped tree rows at about 8 m. Add smaller avenue trees only within
  grass between a road and a separate path with a consistent gap over 12 m.
  Reserve surveyed and mapped trunks first. Reject conflicting buildings,
  platforms, rails, grade separations, walls, water and major traffic corridors.
  The existing terrain, collision and understory checks run afterwards.
- Added surface IDs describe the material and tile. Tree IDs use source way
  IDs and sample indices. Distances and species are estimates. A mapped tree
  row does not establish a surveyed trunk position.

## Local checks

Run `python -m unittest qa.test_outer_streets` for precedence, obstacles,
sidedness, duplicate rows and the tile seam. With the optional extent extract,
run `RATIKKA_GEODATA=.local/sources/extent python qa/outer_streets.py --north`.
The replay compares production ground textures at three samples per metre.
It uses local OSM ways and survey layers, omitting tram beds, overrides, DEM
checks and relation recovery. The printed areas are changed texels divided by
nine. Omit `--north` for just the eight western cells.

On the 15 December extract the 56-cell replay changed 162 path finishes,
added 67 tile surface records and proposed 78 trees before terrain filtering.
The northwest corner (-42, -39) gained 1,041.9 m² of grass and 27.8 m² of
shrub. Silkkiniitty (-40, -8) gained 1,127.8 m² of grass and 63.4 m² of
asphalt walk. At Perkkaa (-36, -28) the corresponding areas were 2,505.2 and
233.7 m². These figures describe a fixture, not the public edition.

The available gameplay bundle ends at the original bounds. Inspect the new
cells after integration, especially whether broad grass margins near station
approaches cover unmapped hardstand, whether short sidewalk ends line up and
whether tree crowns clear buildings. The pass cannot identify missing surface
surveys, bridge footprints or unmapped obstructions.
