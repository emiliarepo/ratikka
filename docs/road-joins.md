# Dry road approaches at water crossings

At Katajanokanlaituri, the municipal asphalt polygon s481500 meets the bridge road s46452. OSM w1552581003 connects to bridge member w24336451. The packed deck w203855343 starts on the dry side of the water boundary, but a terrain triangle still interpolates from dry asphalt at (637, 211) to the seabed at (638, 211). A car crossing the last part of the bank loses its visible surface.

The compiler adds independent asphalt faces only on dry land outside the existing deck. The faces use the same metre grid diagonal as the terrain. Each dry corner retains its packed height. Only the new mesh uses the bridge grade in place of a seabed sample. The renderer and walking queries share those triangles through `meshLevels`. The original deck, terrain, and water stay in place.

## Rebuild or audit

Use the same `RATIKKA_LINES` and `RATIKKA_GEODATA` as the city. Run these commands from the repository root on a prepared local copy.

```sh
.venv/bin/python -m pytest -q tests/test_road_joins.py tests/test_surface_cover.py
.venv/bin/python -m qa.road_joins web/city
.venv/bin/python -m qa.road_joins web/city --apply
.venv/bin/python -m qa.road_joins web/city
```

The audit reads all manifest tiles. It reports mixed shoreline squares with asphalt at a single crossing edge, including off-route tiles. Review the tile, coordinates, crossing ID, and reason for each skipped square. `--apply` replaces only generated road joins in `paths.rc`. The last run should report `changed=false`.

The compiler entry point is `compiler.road_joins.repair(paths, meta['cells'], OUT, city.ways, city.streets, city.land.sea)` once all tiles exist and before packing paths. It skips tiles outside crossing bounds. The standalone command runs the same geometry code on a finished city.

## Local verification

The expanded and central grids contained 3,632 and 2,171 tiles. Each had 26 candidate squares. Fifteen had protected geometry or mixed materials, seven lacked confirmed ownership, and one had no dry join at deck grade. The three accepted squares on s481500 added five triangles covering 0.416 m². The greatest difference from the analytic bridge grade at their deck-edge vertices was 2.2 cm.

A focused replay started car 12000088 at 6 m/s on the directed w24336452 edge leading to w1552581003. Ten starts spaced 0.1 m apart from 0 to 0.9 m each ran for three seconds with the camera focus at (637.2, 211.29). The original surface lost the car on 3 of 450 frames at 15 Hz and 17 of 1,800 frames at 60 Hz. Both repaired runs retained every frame. This isolates the crossing from the full line 5 boarding replay.

For the matched client view, use line 5-0 at 4,655 m, eye (633, 5.5, 210), aim (637.25, 2.6, 211.33), and 45° vertical field of view. Line 12 cab controls used 2,300 m in both directions. All views used summer clouds at 11.22 decimal hours and 15 and 60 Hz simulation steps.
