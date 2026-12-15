# Line 15 rail bridges

Local compiler work. The CPU fixture checks the nine tagged bridge groups in each direction, their approaches and six lower cycle passages. The integration build still needs a render and a walking check.

Call `jokeri_bridges.prepare(city)` after the [line 15 grade fit](jokeri-grade.md), `route.finish()`, normal street grading and shore registration. Store the profile in `land.jokeri` and the crossing inventory in `land.jokeri_inventory`. Return `jokeri_bridges.supported(land, r, ground, wet)` at the end of the ground support check for line 15.

## Geometry and sources

Pair opposite bridge groups in reverse station order. Match both running ways to one OSM bridge outline in the extent extract. Reserve the tram bed, then partition the slab using municipal Silta polygons and mapped upper members. Only upper members inherit its shore grade. The shared span renderer receives triangles sampled 35 mm below the mean of both fitted railheads. The simpler three-point axis approximates that grade for attached ways.

At Ystävyydenportti, the stream meets the northwestern edge of w574874045. Extend the slab 2.5 m west and 3.2 m north to reach dry lattice vertices. Keep Postipuunkäytävä on the lower level. The five other short cycle passages use one mapped roof and four estimated 14 m wide roofs. Their floors interpolate the portal heights with a target clearance of 2.65 m under the slab. The municipal terrain can follow the roof across the passage.

Deep service tunnels, the Leppävaara concourse and the construction way w14438082 retain street grade above them. This module does not model their interiors. The two rail tunnels and overhead road and railway crossings are separate work.

## Checks and gaps

Run `python -m qa.jokeri_bridges` for JSON rows and `python -m pytest -q tests/test_jokeri_bridges.py` for assertions. Use the [profile cache](jokeri.md) and the extent terrain, water, street and OSM files. The fixture reads terrain windows and samples the actual rounded triangles at 20 cm intervals. It checks both banks out to 4 m. The local run found under 8 mm of deck error and under 62 mm of approach error against the target wearing course. All six lower centrelines had over 2.6 m of clearance.

Inspect curved Räisälänsilta, the skew bank at Ystävyydenportti and the narrow Maaherrantie edges first. Slab depth and approach blends are estimates. Pier positions, retaining faces, path joins beyond the portals and the water level at Mätäjoki still need field or scene checks. No piers are placed on unverified lower routes.
