# Stock entrance thresholds

Local F pack replay on 15 December 2026 from 3c8ee08. The owner asked for automatic checks of buried and unsupported entrances throughout ordinary tiles, including off-route buildings. The [fitted threshold survey](burial.md) covers real front manifests. The detailed stock shader also paints a door in the central bay of each qualifying wall. It used the same sill byte (3) on every grade. On shallow, nearly level paving this clipped the bottom rail across its entire width.

## Limits of the repair

Only adjust the bottom of an existing synthetic door after [wall coverage](uphill-openings.md) accepts its whole frame. Require a vertical municipal mesh wall with no party cut on the building, no fitted sash, front manifest, landmark or Sompa detail. Require every downward triangle to be horizontal at the packed base and a floor under a point 10 cm inside the centre. This rejects split soffits and unsupported projections. A single point does not establish a continuous interior or a surveyed doorway.

Invert the rounded shader tangent on the survey plane. Bound all one-metre terrain triangles under both jambs and the intervening width, out to half a metre in front. Use all grid vertices enclosing this rectangle, even on a diagonal. Every vertex must be 10–22 cm above the floor with at most 8 cm relief. The lower limit clears even the tallest original sill. The upper and relief limits restrict the adjustment to a shallow rise with a nearly level approach. Leave 2 cm above the highest vertex and round up to a whole atlas byte. Require at least 2.05 m remaining to the quantised head, allowing for the full arch drop. These are visual tolerances. The frame and trim can extend below the glass.

Only the detailed sill byte changes. No entrance is added or moved horizontally. No edit to the floor, hall, ramp, collision, approach, street, shell, deck or passage. Distant buildings lack the grid and keep the original atlas. Coarser ground, overlays and trim can still intersect. The client cannot establish an underground garage or an entrance level from these heights. Retain deep burial, drops, rises and incomplete owner tiles for inspection. No city bake, format change or publication.

## Repeat the survey

Use the F city with 3,632 cells and local x,z bounds [−8064, 7488] × [−7488, 2496] metres. The city.json SHA-256 was 56fc76f040446547b3fc99fb39cffca836837dd51b2a82bc51dbaa874e9517c8. Run from the repository root after npm ci.

```sh
UPHILL_CITY=web/city node --test --test-concurrency=1 tests/openings.test.mjs tests/roof.test.mjs
ENTRY_DETAIL=1 node qa/entries.mjs web/city > .local/entries.jsonl
.venv/bin/python - <<'PY'
from collections import Counter
import json
from pathlib import Path
from qa.burial import context
from qa.support_audit import routes, nearest
rows = [json.loads(line) for line in open('.local/entries.jsonl')]
context(rows, Path('.local/sources/kaari/osm/Helsinki.osm.pbf'))
network = routes(Path('web/city'))
for group in [rows, [r for r in rows if r['status']=='raised']]:
    print(len(group), len({r['id'] for r in group}), len({r['key'] for r in group}))
    print(Counter(k for r in group for k in r.get('near', {})))
    print(sum(nearest(network, (r['x'], r['z']))[1]>192 for r in group))
PY
```

This is a companion to city_quality and perustus. It uses hydrated tiles and the same layout as the stock renderer before live replacement selection or occlusion. Counts are estimates of generated bays. The source ID, tile, centre and outward normal identify a wall. Heights are metres N2000. Low and high bound terrain across the landing and can exaggerate variation. Boundary rows have null bounds.

Of 53,100 synthetic entrances, 6,327 crossed the owner boundary. In priority order the rest included 104 raised, 556 more than 25 cm above all sampled ground, 15,199 buried by more than 1.2 m across the sample, 12,763 with relief above 25 cm, 15,551 other wholly buried and 2,600 remaining. Deep rows may be basements. Among shallow cases, the first screen without the floor and cut checks admitted 733 including five within 3 m of a mapped passage end. The final 104 on 70 buildings in 67 tiles include 76 over 192 m from every packed route. The new sill clears the enclosing vertices by 2.03–11.65 cm. Four have nearby entrance tags. None have a passage end, retaining wall, underground feature, bridge, tunnel end or planted roof within the same 3 m context search. This uses the [burial extract](burial.md), omits relations and is a repeatable cross-check outside the renderer.

Korkeasaari b832899 in 11_-4 has two deep cases and one beside n10543677340 and retaining wall w1314931121 with bounds 7.00–8.26 m. Laajasalo b878284 in 20_0 has six deep and one boundary case. Keep the uncertain basement near underground parking w1334551030. Neither building changes.

## Matched headless Chromium views

Compare a built base root with the changed root sharing the same F data. Use qa/burial_views.py with TAKE at quality 0 and 2, 800 × 500, clear summer at 13:00. Repeat square (12-0) and road (12-1) at both 15 and 60 Hz. At 60 Hz keep threshold, deck, retaining and the zoo and court cameras from [uphill openings](uphill-openings.md). For each raised row below use the same fixed shot at 57 degrees. Place the eye 3.6 m outward along the reported normal and 1.6 m above after, aiming at the centre 95 cm above after.

* At b793522 in 3_1 the timber bottom rail clears the setts. The opening rose from 2.322 to 2.492 m. At b749008 in -20_-21, 738 m from the nearest route, a black frame clears the pavement at 10.126 m instead of disappearing at 9.964 m.
* Also checked b749658, b876780, b747578, b752891, b786492 and b763316. The eight street pairs changed 621–5,960 pixels each across both qualities using a difference above 10 in any RGB channel. Across the 34 pairs, controls changed 0–121 pixels, square 0–1 and road 89–248. Counts include frame variation. The local menu track returned 404 in both roots. All scenes passed the WebGL and tile checks. These are stationary simulation steps, with no GPU timings.
