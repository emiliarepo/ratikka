# Short breaks in pavement

Check roads, walks and cycle lanes across tile boundaries. Run from the repository root with the compiler dependencies installed.

    python3 -m qa.path_gaps web/city > .local/gaps.json
    python3 -m qa.path_gaps web/city --line 12 --radius 150 > .local/gaps-12.json
    python3 -m unittest discover -s tests -p test_path_gaps.py

The compiler calls `compiler.path_gaps.complete(city)` after mapped landcover and before `Space(city)`. The audit reads the installed game independently of the compiler's input cache.

## Reading the report

By default the audit covers every packed tile, including those away from transit. Use `--radius` for the whole network or combine it with `--line` for a single service. Each tile reads a four-metre margin from its neighbours' interiors. The tile containing the section midpoint owns it. Missing coverage cannot supply a bank. Coarse materials are repeated at the fine pitch, so their effective precision remains one metre.

Scan east and south for 1–6 bare texels bounded by at least one metre of identical road, walk or cycle finish on both sides. Combine adjacent equal spans across at least 2 m for roads or 1⅓ m for paths. Report unknown for mapped cover, ground occupancy, nearby route tracks, crossings, bridges, platforms or uncertain grade. At a third of a metre between probes the maximum accepted change is 4 cm, with at most 55 cm over the whole rectangle including banks. A candidate still requires source review. Matching material by itself cannot distinguish parallel strips from a broken path.

Rows sort by status, then decreasing length times width divided by (10 m plus distance to the nearest service), then ID. The packed feature key denotes mode, finish and scan axis. IDs add centre N2000 height and integer bounds in thirds of local metres. The raster does not retain source polygon IDs. Compiler repairs include both bank IDs. The report hashes the manifest and, separately, paths plus the ordered material windows. The latter excludes collision and elevation.

The compiler considers all cells with eligible surfaces, regardless of tram proximity. It accepts only one missing fine texel across a width of at most 7 m. Each side needs a unique mapped polygon covering every bank probe, at least one municipal. Reject other positive-priority material in the gap, protected ways and nodes, steps, barriers, separate levels, mapped structures, water, planting obstacles and tracks. Priority 0.5 puts repairs above inferred landcover and below ordinary source surfaces. Heights remain unchanged. The scan can miss diagonal, tapered, long or unbounded breaks, and unmapped obstacles cannot be excluded. These checks do not certify legal or physical passage.

## Initial whole-city scan

On the copy used below, 1,202 sections met the shape test. 843 lay more than 150 m from the nearest active route. The packed audit set aside 684 for ambiguous cover, grades, tracks, obstructions or other structures. The other 518 are candidates. A second check against source polygons is required before filling a gap. Running the same code within 150 m of line 12 recovered all 59 original reports. An independent test places the only tram more than 300 m away and checks that the two halves of a path survive the tile seam.

## Line 12 local replay

On the copied packed game (manifest SHA-256 `c951eab024f9490359bd6fef909ea4b184cfd1bce962cfccd734edabc8f6c011`), two baseline scans agreed byte for byte. Of 59 sections, 55 were unknown and four candidates. Replaying a single supported repair left the same 55 unknown and three candidates. No other finding changed.

In tile `0_-2`, the section `road:7:z:5.50:424,-1083,434,-1082` is 20.96 m from line 12. Replay the local municipal and OSM polygons in x 132–154, z −370 to −350 with a 1/3 m cell-centred raster. Surveyed road s56881 and mapped way w25455464 bound the gap. Check the original packed ground agrees at every changed sample. Ten texels changed from ground to asphalt. The local replay removed the corresponding obsolete edge crossings from the packed edge stream, retaining ambient and bevel data. It used packed heights, nearby source features and packed route and structure masks. It did not rebuild the whole city, regenerate scenery or establish the count of eligible repairs elsewhere.

Matched Chromium WebGL 2 views at 560 × 350, 54° vertical field of view, clear summer at 15 h. Aim at (143, 5.5, −360.83) from (143, 7.8, −360.83 ± (4 − 4t)), t from 0 to 1/15 s at both 15 and 60 Hz. The green strip disappears over the repaired span from both directions. The adjacent 6 m section remains green near a wall, gate and Kluuvitunneli. No timing measurements or public release.
