# Asphalt sidewalks outside the municipal inventory

Local compiler comparison on the city available at commit 5716372. No published data changed.

The ground layer drew [OSM way 1315144978](https://www.openstreetmap.org/way/1315144978) as concrete paving slabs. Its tags specify an asphalt sidewalk. The fallback in `osm_surface` recognized setts and loose surfaces but lost the asphalt finish. Ground-level ways with `highway=footway`, `footway=sidewalk` and `surface=asphalt` now use asphalt pavement (23). The same buffered geometry, source ID and priority 7 remain. Covered, indoor and elevated ways are excluded. Existing bridge, tunnel and area handling runs first.

In cell `20_0`, the isolated comparison clips the way to local x 4015–4030 and z 2–46 m. It excludes municipal polygons and other path or road strips. The pre-fix tile had 725 pavement texels (6) in this mask. All 725 changed to 23, about 80.6 m² at three texels per metre on each axis. This is a material change only. It adds no route, width, entrance or connection.

Keep `23_0` at (4557.813, 90.377) as a control. The Koirasaarentie municipal sidewalk s539048 has unknown finish and overlaps asphalt way w546543481. Its surveyed footprint still wins with material 6. The test also covers a road, a cycle strip, greenery, a kerb, an authored pavement and a crossing.

## Repeat the comparison

Use the repository Python environment, the Kaari source cache, a pre-fix local city and a built web client with its vendor files.

```sh
python -m pytest -q tests/test_{sidewalk_finish,material_seams,ajotie,junctions,packed_lanes,railcross}.py
python qa/sidewalk_finish.py --render
```

The script prints live SHA-256 hashes. The local prefixes were `939109309d01` for normalized OSM, `9bd18a207dc8` for YLRE and `20f70cf21a23` for the compressed cell. Set `RATIKKA_GEODATA` to an external Kaari directory if needed. Omit `--render` for the source and raster check alone.

The browser receives two in-memory versions of the same tile. Both omit the optional edge stream because its offsets depend on material transitions. All other tile data stays fixed. The game stage renders both line 12 directions at 5172 m outbound and 2478 m inbound, advancing at 8 m/s for two steps of 1/15 and 1/60 s. These are deterministic camera steps without a frame-rate benchmark. The walking camera looks north from (4020.7, 6.0, 29.6). Captures stay under `.local/captures/sidewalk`.

At (4022.2, 19.7) the live game returned 4.432 m and unblocked in both versions, with the finish changing from pavement to asphalt pavement. The walking view shows aggregate in place of rectangular joints. The change is subtle from the tracks, especially inbound where the corner building hides much of the strip. The grassy edges look stepped without the optional edge stream. Check the regenerated edges and the complete affected cell list on the integrated bake. This replay covers one window and does not establish citywide coverage or entrance access.
