# Line 15 X54 boarding check

Local horizontal design for the [pinned HSL and OSM profile](jokeri.md).
Call `fit(profile)` from `compiler.jokeri_platforms` after loading and before
grading. It updates the calls in place and returns the profile. Use
`settings(rail, stop) or measured` after other platform lookups in layout.
The standard 1.35 m face offset and rail poses work throughout. The optional
`platform_pose` hook passes those poses through unchanged.

## Decisions for the 27 source flags

* Keep the 23 suspect lateral measurements as evidence. Regenerate faces
  parallel to the operating rail on the mapped side, including left boarding
  at Keilaniemi. Keep closed-way IDs and equivalent widths.
* H0744 and H0745 use estimated 45 × 3 m rectangles swept along the rail,
  centred at the HSL projections. Their open ways remain in the issue list.
* Give H0740 a 38 m design span. At H0711 retain the 20 m departure position,
  clip at the buffer and extend the opposite end to station 39 m.

Allow 19 m either side of the car centre for the outer jambs at 15.108 m
and two mesh intervals covering each 2.3 m ramp. This moves the H0710 arrival
1 m earlier along the same alignment. Keep its scheduled times. Trim 6 m
from the approach ends of E0757, E0763, E0766 and H0747 where the moving
body crossed the original design edge. Trim another 2 m at the departure
ends of E0757 and H0747 for clearance. These are simulation choices.
The source footprints, call IDs, schedule, rail geometry and switches stay intact.

## Reproduce

Run `python -m qa.jokeri_platforms` for one row per call and
`python -m pytest -q tests/test_jokeri_platforms.py` for regression checks.
Use the local sources listed in [the profile](jokeri.md). Pass a finished
graded profile to `audit(profile)` to check the integrated alignments.

The flat run covered 68 calls, both cab orientations and five openings per
boarding side. The audit solves the five section chords as in
`src/core/route.ts` at 0.1 m centre intervals and at each stop. It uses
a conservative 1.255 m half-width at platform height. The sill samples
include both jambs and 15 interior points per opening at 1.21 m lateral,
using the dimensions in `src/interior/layout.ts` and `src/tram/body.ts`.

| Horizontal measurement | Local result |
| --- | --- |
| Minimum moving body to island | 0.0257 m at E0772 |
| Minimum whole island to any mapped tram rail axis, including crossovers | 1.2919 m at E0756 |
| Minimum sill margin to first sloped mesh interval | 0.7237 m at H0710 |
| Sill to platform face range | 0.1224–0.1716 m at H0745 |

These are sampled model distances. The rail check includes both short ends
and the back of each island. It does not simulate traffic on every siding.
Height, open leaf animation, driver stopping errors, adjacent walking paths
and the gap between the two Keilaniemi island halves still need in-game
review. No surveyed boarding height or accessibility claim is implied.
