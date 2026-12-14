# East Pasila pedestrian crossings

Local prototype for lines 13 and 11. Call `compiler.kansi.prepare(city)` after Vallila and before Pasilansilta and Space. Append the polygons in `city.kansi_blocks` to ground collision and wall indexing. The normal crossing pass draws the slabs, rails and soffits. Call `addKansi(root,paths)` once from [web/kansi](../web/kansi/index.js) for abutments, stairs and fascia. No additional paths field is needed. The member index supplies upper levels without adding the decks to the nearby-way fallback.

Create `const k = kansiWires(paths)` once per loaded network. Use the minimum of the existing contact profile and `k.contactHeight(p)` for contact geometry and pantograph. Combine `k.covered(p)` with the existing exclusions for poles, hangers and transverse wires. These functions expect local x,z metres on the tram route. The three low spans use 4.78 m above rail through the deck and 4 m beyond, easing back to 5.50 m over 38 m. Kirjurinkatu only needs the fitting exclusion. Check sag, sampled chord lengths and actual collector motion after integration.

## Evidence and limits

[The corridor survey](pasila.md) and [line controls](../compiler/overrides/13.json) supply the estimated N2000 upper levels and pre-extension track stations. All fits use local EPSG:3879 coordinates. The north OSM cache provides member ways and the Topparikuja outline. Helsinki YLRE street polygons supply finishes and deck edges. The following values come from the scratch six-route alignment and the modelled soffit, sampled at intervals of at most 10 cm on the four intersecting tracks. They are estimates for this build only.

| Crossing | YLRE street parts | End heights (m) | Minimum soffit above rail (m) |
| --- | --- | --- | --- |
| Topparikuja | 43449, 43454 | 20.82 to 20.74 | 5.06 |
| Opastinsilta | 43489, 113416, 113413–415 | 29.36 to 29.28 | 5.02 |
| Kirjurinkatu | 43364 | 35.30 to 35.25 | 6.12 |
| Junailijankuja | 43318, 570758–759 | 35.19 to 35.27 | 5.14 |

Pairs of walkways retain open wells. Narrow drainage gaps are closed. The western extension of 43318 follows the terrain past the eastern stair head. Kirjurinkatu and Junailijankuja use approximate flights based on 533163 and 43313 with a continuous collision slope. Depths, abutment setbacks, tread counts, rail finishes and the short crowns are modelling decisions. No soffit survey establishes actual free height.

## Repeatable checks

Run `.venv/bin/python -m pytest -q tests/test_kansi.py` with the north and matched route caches. This exercises the unextended controls, client triangle lookup, raised and lower surfaces, wire profiles and two-way walking over all six longitudinal walks with ground walls enabled.

The local scratch fixture in `.local/kansi` uses `run.py` followed by `gpu.py` with the saved alignments and DEM. WebGL 2 ran on ANGLE Metal, Apple M1 Max. Each 576 × 320 view uses 54° vertical FOV. Project each deck midpoint onto each direction of line 13, place the eye 23 m before it at rail +2.4 m and aim 2 m past at rail +3.4 m. Inspect the stairs looking backwards from 1 m into each deck, 1.6 m above the walking surface, offset −3.8 m on the paired walks. For the forward walking view start 2 m before the span and aim 12 m along it.

The isolated render shows rounded earth shoulders beside the wall returns and abrupt transitions to the surrounding DEM. The stair nosings sit above the smooth walking grade. The fixture lacks adjacent buildings, traffic, full street materials and the production contact network. Check those, the longer connecting plazas and both tram directions at reduced frame rate in the integrated bake. No public build was changed.
