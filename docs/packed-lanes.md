# Packed road and walking lane screen

Run against the city payload installed in a local build or taken from the web edition's [data offer](web-edition.md). No raw OSM download, world rebuild or third-party Python packages are needed.

    python3 -m qa.packed_lanes web/city > .local/packed-lanes.json
    python3 -m qa.packed_lanes web/city --tile 20_0 --tile 29_-4
    python3 -m unittest discover -s tests -p test_packed_lanes.py

This is a first pass for off-track continuity. It compares centre points of each **retained road lane and pedestrian path** to the packed material raster, terrain triangles and static ground occupancy bits every 0.5 m. It looks up the tile containing each probe rather than assuming everything belongs to the lane's owner tile. At least 1.5 m of consecutive bad samples bracketed by good samples is a **review lead**, not an automatic failure. Sources and compiled assets are never changed.

- **Surface:** no matching material in the packed raster along the centre strip. Ordinary pavement/crossing/material transitions count as connected.
- **Occupancy:** the packed static ground bitmap blocks the lane. This is not a full player capsule or vehicle sweep.
- **Other level:** the lane and base terrain differ by more than 0.6 m. Do not compare the underlying pavement or collision to an elevated/underpass lane.
- **Outside coverage:** the target tile is not in the manifest. Missing listed tiles are errors, not an empty or valid surface.

Report rows identify the lane, owner tile, sampled tiles, approximate length, and local XYZ (EPSG:3879 horizontal offset; N2000 height). The two approach points support revisiting the same lead from both sides. Run the entire manifest for a coverage baseline; a `--tile` restricts **ownership**, not all lanes crossing that tile. Use `--tile=-1_0` for negative keys. The manifest hash is a quick profile identifier, not a byte-for-byte proof of all the tile contents.

The packing step filters short, blocked or unsupported lane fragments, so a clear report does not mean all public streets or crossings exist. Unpaved trails and legitimate lane ends should not be turned into pavement; the bracket rule deliberately leaves ends unjudged. This screen does not certify curb ramps, path width, cycling links, bridge slabs, foundations, collisions above ground, traffic or visual rendering. Follow up with [source junction checks](junctions.md), [building foundation probes](perustus.md), and a paired cab/pavement view before fixing a lead.

## First public-corpus spot check

The published manifest SHA-256 started `3ee20f59e2ee05b46` and listed 2,171 cells. A read-only check on owner tiles `20_0`, `29_-4`, `30_-5` and `30_-4` used eight additional sampled neighbours. It checked 45 walking and 17 road lanes (10,013 centre samples); three bracketed surface leads appeared on two walking lanes. They were at (5655.97, 8.17, −661.47), (5784.98, 3.87, −608.54) and (5767.36, 4.51, −600.46). The largest sampled interval was 27.5 m. No lead was classified as a confirmed gameplay defect: these may be legal unpaved transitions. This run does not cover every line or the Yliskylä terminus.

Use the [local walking catchment](walk-catchment.md) to compare the surrounding ground from a fixed start and named points; it independently reports where coverage or level prevents a verdict.

See [terrain material registration](material-seams.md) for a compiler correction to mixed-resolution seams. Rerun the same lane screen on the regenerated city, not the public baseline.
