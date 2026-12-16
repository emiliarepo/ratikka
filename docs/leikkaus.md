# The round garage at Koirasaarentie

Verified with the full city rebuild on 14 December 2026. The owner reported a diagonal slice through the building and a missing walking surface over the tracks. Check the south-facing street view and the roof opening, both road markings and the unmarked strip across the tramway.

## Diagnosis and rebuild

The municipal register identifies a five-storey sheet-metal parking garage at Brynhildankuja, b794758, RATU 66515, VTJ 103671959R. The 14–17 April 2026 municipal aerial, tile 20_0, shows the round body, narrow wing and central opening. The level 15 Helsinki LoD2 tile has a 64-triangle model with the correct identifier and a plausible bounding box. Its projected triangles cover just 62.891% of the registered footprint. The simplification stretches a triangle from ground to roof across the cylinder.

After [normalising Helsinki](helsinki-sources.md) and preparing the [pedestrian](suojatie.md) and [track crossings](railcross.md), run

```sh
PYTHONPATH=.local/sources/helsinki/draco .venv/bin/python -m compiler.leikkaus
.venv/bin/python -m compiler.bake
.venv/bin/python -m compiler.validate
.venv/bin/python qa/leikkaus.py
.venv/bin/python qa/leikkaus.py --capture
```

The scan checks 5,669 linked meshes. Flag shells at least 6 m high and 100 m² in plan when triangles spanning over 55% of the height have over 50 m² of summed absolute horizontal projection and the whole mesh covers under 85% of the footprint (under 90% when tall triangles project over 100 m²; see [Kurvi](kurvi-shell.md)). This conservative screen can miss isolated wall holes. For each candidate, descend only through overlapping REPLACE tiles and require one matching RATU and GML identity, compatible VTJ and at least 95% footprint intersection over union. Local conversion precedes packing. Keep raw tiles, provenance sidecars and the derived .local/sources/leikkaus cache outside Git. A bake without a matching cache uses registered rings and coarse vertical limits with a flat roof and records collapsedFallback in the audit. The measured check requires refined shells.

## Local measurements

All seven candidates had a unique leaf. After centimetre packing, the garage has 860 triangles, 99.994% coverage and no projected triangle inside a 3 m radius of the centre at (4010.24, 111.82). All seven near and skyline meshes match. The lowest coverage is 99.815%. A comparison of 689 tiles against the crossing-only build found changes confined to those seven building entries. Both line 12 directions passed grade checks. The validator checked 1,262 tile joins and 8,460 buildings.

On the mapped footway w546543474 over s658342, all 75 samples across both tracks changed from roadway to asphalt pavement. The two road zebras on w1535151958 and w1535151959 remain separate. The independent track bed has no paint. Both crossing fixes come from the linked passes.

The repeatable Metal WebGL capture uses (4005.28, 7.05, 63.3) looking toward (4006.3, 8.35, 91.3) at 60° vertical field of view. The complete wall now obscures the hillside, and all four railheads remain visible. The sheet folds and ventilation bands are inferred decoration. The entrance, green roof finish and adjoining ground cover remain approximate. The stage omits people, traffic and game UI.

## Source inventory

[Helsinki 3D](helsinki-sources.md), City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Leaf downloads on 13 December 2026 UTC. The existing decoder preserves source transforms and matches IDs before local conversion. The following SHA-256 values identify the selected level 18 GLBs at the [municipal tileset](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json).

| Building | Tile | SHA-256 |
| --- | --- | --- |
| b740628 | lod2_18_149228_75876.glb | 8e2a21435e5bb8f3c257d52b55c16f4695afc239fb658923dedc27afce543640 |
| b740446 | lod2_18_149299_75844.glb | 6528ce325e67f1b12f159d7a0249a3530bb99c4e984e117ff4ce52d5425998c7 |
| b740607 | lod2_18_149226_75874.glb | 5ff9e1cd421bd75e40bdf66a6f7c06dd4a732d084b67aa8a95ce42f57fb50aa8 |
| b754518 | lod2_18_149301_75855.glb | 48cb1a2c3a8cc035dadf8923c6ab4f78189a0c5e76b4a143298703b33507eb69 |
| b761419 | lod2_18_149327_75887.glb | d45f65d73502374536774e726a60cbd0084fc906f8324750641f4f8185b89241 |
| b794758 | lod2_18_149289_75880.glb | bdfe630c09eb9a22fe60ff71ae4aa6ca86f5a56c4c620e9374bf95ef49cd9f02 |
| b741283 | lod2_18_149249_75850.glb | 9439e1a94a2efab7f538927586b2bd7c638d2cfcf835620b285a41ef8d6a81fa |

The unchanged normalized buildings.geojson has SHA-256 e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb and buildings_lod2.npz has 19a27465a4577070a9e63a39806dcdfce858bb74ac044bb42b291ccefd41a096. The [municipal aerial](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi) tile 20_0.jpg has 704b3e4764be67005f90e167ec381638614b01f6d160d60b399bb0312ed5ad5d.
