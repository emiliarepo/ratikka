# Exposed walls below a deep uphill cut

Local replay on the [approach baseline](approach-foundations.md), 15 December 2026. A street or side yard can sit entirely below a surveyed floor while the far side lies more than 3.60 m underground. Check whole walls independently in that case, without inferring an entrance level, lifting the floor or filling a courtyard.

## Limits

Require a single residential shell, the original simple floor test, exactly paired triangle edges and one connected component. Both measured and registered boundaries must follow each other within 35 cm. Reject another registry feature within 35 cm of either footprint, any mapped way or node within 1.9 m, and the usual protected structures, transit clearances, water, collision and inward probe failures. Reject terrain reaching the top of the shell. Check both one-metre offsets at the wall samples for rises and drops over 65 cm. Use the existing 105 cm datum relief limit as a conservative cap on the exposed height. Retain the whole wall if even one terrain break lies above the floor.

The last condition matters. A trial allowing walls partly in the bank produced six panels on three homes. The client's wall coverage check then admitted two extra synthetic entrance records, one on the tile boundary and one on uneven ground at Tiilimäki 33, 523 m from the nearest route. The stricter rule leaves Tiilimäki unchanged. Repeat the entrance comparison on future packs because extending a facade can affect the generated bays.

## Source and packed checks

Across the 3,632 installed tiles, 74 measured residential shells passed the initial simple floor and elevation screen. Protected registry geometry stopped 45 and the remaining checks stopped 28. Only Laajalahdentie 9 (b745300, −21_−16) qualified. Its 72 municipal triangles matched the installed mesh exactly. The uphill side reached 4.93 m above the +3.77 m floor. Two downhill panels reduced the rendered maximum from 69.66 cm at (−3900.337, −3079) to 25.22 cm at (−3897, −3078.5874) on a partly buried return. One repair extends beyond the owner tile. All four available borders agree. The original maximum is 20.09 m from line 4.

Two independent fits matched. All original triangles, walking outlines and metadata survived. Both feet reached at least 7.99 cm below ground. The clone matched the predictions and all 53,100 synthetic entry records compared byte for byte, including existing uphill burial. The mesh audit passed with 1,255,958 effective faces and the existing 433 float32 cut fragments collapsing over 0.067 m². The replay omits generated crossings, platforms and route-specific changes as in the [stock checks](stock-foundations.md). A full build may veto more cases.

The real controls pair passage w4554128, retaining wall w27088343, delivery road w189661374 and garage entrance n7230539526 with intersecting registry shapes. None received panels. The delivery and garage controls fall outside the residential class. Unit cases place the same hazards beside an otherwise eligible shell.

* Isosaarentie 8, b880510. The 62 source triangles and 61 packed triangles differ. The source rim still gives 77.95 cm at (5747, −734.4771) and 729.93 cm uphill burial. The meadow wall adjoins a leaning side and fails the independent rim test. Another registry part, b880512, lies within 35 cm. The grass remains visible below the plinth.
* Koirasaarentie 43, b877865. The 58 source triangles survive alongside the four [verified faces](perustus.md#koirasaarentie-43-closed-west-foundation). The residual 167.23 cm at (3853, 51.1281) is on the opposite courtyard return from (3843.73, 50.82) to (3853.96, 51.16). The courtyard rises sharply beside it. Keep the raised yard, stair and parking level for review.

Headless Chromium WebGL 2 on Apple M1 Max Metal, 960 × 600, stationary for a third of a second at 15 and 60 Hz. At Laajalahdentie the masonry now meets grass below the central door. The threshold remains high. Each rate changed 20,263 pixels by more than 10 in any RGB channel. The Tiilimäki control changed zero, the meadow and yard 36–54, and both line 12 cabs 0–5. Menu audio returned 404 in both runs. No GPU timing, journey, bake or release.

## Repeat

Use the matching extended source cache and 1.4 pack with manifest SHA-256 56fc76f040446547b3fc99fb39cffca836837dd51b2a82bc51dbaa874e9517c8. Choose a fresh clone destination.

```sh
export RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15
nice -n 12 npm ci
nice -n 12 npm run typecheck
nice -n 12 .venv/bin/python -m pytest -q tests/test_{hillside_foundations,approach_foundations,perustus,stock_foundations,slab_rim,saari_base}.py
nice -n 12 .venv/bin/python qa/hillside_foundations.py .local/checked.json .local/checked
nice -n 12 .venv/bin/python -m qa.mesh_audit .local/checked
nice -n 12 .venv/bin/python qa/hillside_views.py .local/checked.json
ENTRY_DETAIL=1 nice -n 12 node qa/entries.mjs web/city > .local/pre.entries
ENTRY_DETAIL=1 nice -n 12 node qa/entries.mjs .local/checked > .local/checked.entries
cmp .local/pre.entries .local/checked.entries
```
