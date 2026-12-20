# Line 6 street and passenger review on matin40

All 44 passenger calls were reachable. **H0807 failed the all-door
check on the original matin40 bake.** See the [subsequent fix](#compiler-correction-after-the-review). On 6-0 at 1,311.667 m, the first Valmet door opens beyond the
marked platform at Hietalahdentori. The other four doors have landings.
This leaves a door alignment issue, without stranding the passenger.

## Repeat the finding

Use client `d0219c07fc08` and the [CPU review](line-6-review.md) city
with paths SHA-256 prefix `5245a8eee029`. After `npm ci`, set CITY to the
absolute path of matin40 and run these from the repository root.

```sh
.venv/bin/python qa/corridor_review.py --city "$CITY" --keys 12-0 12-1 --limit 1 --out .local/control
.venv/bin/python qa/corridor_review.py --city "$CITY" --keys 6-0 6-1 --sections 0 --out .local/six
```

The second command saves the frames and exits nonzero. Inspect
`geometry.json` at 6-0, stop index 3, missed door 0. In the client,
[Valmet portals](../src/valmet/interior.ts) at that stop gave asphalt
pavement at all four offsets (1.73, 2.1, 2.5 and 2.9 m with entryOffset).
The closest probe was at (−813.58, 843.28). Calling landing with doors
set to 1 and rider z = −11.62 selected the next door at (−818.40, 846.62),
5.86 m away. This tests the open-door calculation on the prepared train.
Repeat after changing the berth or platform and check the opposite stop H0808.

## Coverage

- Line 12 controls at H0342 and H0889 ran first. At 15 and 60 Hz the
  WebGL client rendered cab, window, pedestrian and side views at all
  23 outbound and 21 inbound calls plus the empty connector endpoint
  H0827. The 360 frames used matching cameras at noon, clear summer,
  quality 0, 800 × 450. No tile or GL failures occurred.
- Another 320 frames used the same four views and rates. Sample each
  deck in the corridor report 20 m before, at entry, midpoint, exit and
  20 m after in both directions. Also start 25 m before H0829, H0801,
  H0701, H0301, H0313, H0312, H0302, H0702, H0802 and H0828.
  No broken track or impassable grade change was apparent at the
  waterfront, central junctions, Hämeentie or the three bridge crossings.
  A bus obscured the inbound window at midspan on w34140075.
  These are short stationary samples, separate from the full ride replays.
- Both platform ends and walks between valid landings passed at both
  rates, including H0807, H0321, H0330, H0320 and H0802. Separately,
  use [central_views](../tests/service_acceptance.py) with platform
  indices 0–22 and 0–20 respectively. Walk 12 m from each stopPoint
  and back in steps of at most 10 cm. At 43 calls both straight walks
  passed. At H0318 a pole blocked step 13 from (1032.40, −2593.67).
  The [post detour](../qa/line9_review.py) passed both ways with a
  55 cm sidestep for 3 m. Static ground walks omit moving crowds.
- The drive and map directories both showed “6 Eiranranta – Arabia”
  with Beta. Front signs read “6 Arabia” at H0807 and “6 Eiranranta”
  at H0330. To repeat, look from 22 m ahead and 2.5 m to the side
  toward the track 16 m ahead, eye height 2.6 m, field of view 44°.

## Compiler correction after the review

Line 6 now uses the same crossing-safe berth as 1T at H0807, seven metres
earlier at 1,304.667 m. A replay with the corrected positions in memory
cleared all 225 doors per vehicle for Valmet and X34. The original matin40
files still reproduce the overrun. The [geometry20 check](line-6-review.md#line-6-leaves-beta) covers the client correction. Repeat it after baking.

## Packed access check

With the client and QA tools compiled, set `CITY` to the new city directory
and run the [focused test](../tooling/qa/line-6-access.mts) from the repository root.

```sh
node qa/line-6-access.mjs "$CITY"
```

Record the printed `paths.rc` SHA-256 and expect 34 passes. Before the client correction, the original
matin40 file `5245a8eee029` passed 29. The old H0807 berth and both cars'
front doors at 15 and 60 Hz account for all five failures. A temporary copy
`820beb6884f8` passed all 34 after recalculating only the 6-0 H0807 stop
with `arabia.correct`. It reused the packed 1T platform and original tiles.
The next full city still needs verification.

The test checks all five doors by landing and boarding through the same
entrance, then walks between them and off both ends and back at both rates.
H0808 stayed at 6,824.005 m. The forward edges lie 18 m ahead of the corrected
H0807 berth and 19 m ahead of H0808. The walk between ramps via the ends of
zebra n292859320 passed both ways. Inspect the painted crossing in the client
separately. At H0318 the direct path still meets the pole. Stepping 55 cm
aside for the first 3 m clears it on the 12 m walk and return.

H0285 is on Lines 1 and 1T. Two straight paths between adjacent X34 doors
cut inside the curved platform onto asphalt pavement. Following the packed
platform samples kept the walker on the platform for all four calls. Valmet
passed the straight paths. No change to the loop or platform was needed.
