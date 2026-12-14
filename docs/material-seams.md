# Terrain materials across tile seams

The placement and occupancy grids are sampled at integer-metre vertices. A ground material texture instead describes cells. The runtime samples cell `floor(local * factor)` plus a one-texel guard band. Previously the coarse material texture sliced the vertex-centred placement grid, which shifted its material boundaries by +0.5 m relative to fine tiles. The compiler now rasterizes the same prioritized surfaces at the texel centres at both resolutions, including the guard band.

This changes only rasterized base materials and their resulting edge data. Terrain heights, occupancy samples, path geometry, surface priorities and the separate meshes for decks and custom structures are unchanged. A genuine cliff or woodland edge can still show the expected sampling difference between 1 m and ⅓ m texels. Do not equate textures on an upper bridge with the ground below.

## Checks

    .venv/bin/python -m pytest -q tests/test_material_seams.py

The regression keeps a narrow gravel path through forest registered on both sides of the seam while the adjacent forest remains forest. It checks both axes and both coarse/fine orientations with negative tile origins and guard samples. All four cases failed with the old sampler and passed with the correction.

On the public city with manifest SHA prefix `3ee20f59e2ee05b46`, comparing 192 coincident material centres from each coarse guard and neighbouring fine tile found eight different labels at `26_-6 / 27_-6` and 21 at `30_-9 / 30_-8`. A separate raster-only replay of live Helsinki YLRE and OSM features clipped around those eastern line 12 edges reproduced the eight exact discrepancies at the first edge, and 22 at the second. The new sampler gave zero at both on the same features. The two source slices are not a full city rebuild or a GPU pass.

For a matching full city and derived bundles, run `env -u RATIKKA_LINES .venv/bin/python scripts/build.py` with the prepared Kaari cache. The change is in tile generation, so `--extras-only` cannot apply it. Run the [network checks](network-gate.md) and review both sides in motion before release. Verify bridge and path height interfaces independently on the correct level. No generated tile or published build is changed by this patch.
