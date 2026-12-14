# Bent survey walls · visual mesh repair

At Eteläranta 10 (b739961, tile 1_2), triangle 99 connects a short bend at
ground level to the far end of an 83 m façade. Its unit normal has vertical
component +0.355. The original triangulation bridges the bend, leaving a dark
diagonal across the windows. The upper and lower boundaries agree in plan to
within one centimetre per coordinate.

Use `compiler.wall_faces.repair(tri)` on one ordinary survey mesh at a time,
in integer centimetres, shape (faces, 3, 3). Apply the returned row-to-triangle
mapping to a render copy before computing façade cuts and packing both levels
of detail. Keep the original for collision and entrance calculations. The
walking footprint uses downward normals, which can change during repair.

A face with absolute vertical normal component between 0.2 and 0.6 seeds
inspection only. Follow shared diagonals between two horizontal courses at
least 3 m apart until both ends close on vertical columns. Require paired
courses, consistent winding, unique interior adjacency and matching columns
within survey rounding. Restrict changes to runs at least 10 m long with
segments at least 1 m long pointing within about 20° of the run. Join each
pair of corresponding edges into a panel using existing vertices. This keeps
the directed perimeter, including every roof and base edge. Short runs,
returns, unmatched projections and varying heights remain unresolved.

## Verification on the local city

Run `python qa/wall_faces.py` against the original city. Of 12,982 eligible
survey meshes, six matched with 50 triangles in their strips. None overlapped
existing cuts. A second pass returned no changes.

| Building | Strip triangles |
| --- | ---: |
| Aleksanterinkatu 15 · b740143 | 8 |
| Ratamestarinkatu 8 · b740154 | 10 |
| Köydenpunojankatu 8 · b739726 | 6 |
| Siltasaarenkatu 12 · b740394 | 4 |
| Eteläranta 10 · b739961 | 14 |
| Katajanokanlaituri 4 · b879030 | 8 |

`python -m pytest tests/test_wall_faces.py` covers the directed boundary,
winding, ordering, centimetre rounding, a pitched roof inside the seed range,
a 30 cm overhang, a gable, missing triangles and attached faces.

After building the client, `python qa/wall_faces.py --render` overrides only
the Eteläranta tile response in the corrected browser context. Compare the
960 × 600 WebGL captures under `.local/wall-faces` at noon and 16:00 in clear
summer weather, 56° field of view, looking at (356,16,509) from (394,17,508),
(370,6,522) and (365,5,483). In all six local Metal comparisons the diagonal
disappeared and windows continued across the bend. The repetitive window
pattern and sparse street-level detail remain visible. The other five
buildings have geometry checks only. No full bake or public release.

The production hook runs in `compiler.facades.supplement` from the bake, after collision generation. The integrated replay detected 50 bent faces and wrote the six affected shells and their raw skyline mirrors.
