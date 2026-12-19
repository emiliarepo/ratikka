# Private check: both Kalasatama decks and University E/D

Source checked on the isolated `dot/metro-all-pilots-north` line starting at
`220d00e`. The relay serves these compiled modules over loopback only; it does
not alter the frozen 16-station archive or deployment settings. The archive
marker is `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`;
its inner city manifest is `8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f`.
Nothing here is a release approval or a survey of all 16 stations.

- **Kalasatama:** behavioral delta `8effb0f..5ebb5e2`, with the full transfer
  admitted only by the existing exact-archive loopback A flag. The two doors
  stay `n1110673069` and `n1721173720`, one contact/group in the original
  surface Stage. Stairs connect the original south/eastbound H0027
  (`1100601`, direction 0) and north/westbound H0026 (`1100602`, direction 1)
  through the street-level REDI hall. The old upper crossover remains
  physically closed. Service direction changes on the real destination deck,
  not when walking across a street threshold, through a key command or in the
  closed middle gallery. The two stock rails were compared vertex by vertex.
  The separate `975ab10` sign change and subsequent partly verified lifts are
  not included.
- **Helsingin yliopisto:** E threshold `n1110723793` at Kaisaniemenkatu 9–11
  joins the same A/B/D/F hall and original −22 m platform. Its fit is bounded
  to rendered wall `b740978` and terrace in its own stair footprint; missing
  inputs keep the older door unchanged. Exact regression checks that
  `b741008` keeps its previous B clip byte-for-byte and all other tile
  building references are unchanged. D now miter-fits the **full width** of
  the real angled hall joint, not just its centreline. Carries the functional
  portions of `abc3e8e`, `9b891e7`, and `9cf5193` adapted to the previously
  retained D textures, not `70b8ec3`, `149d902`, or `edb2c05` artwork. E is
  stairs only; no unverified bank branch or lift is exposed.
- **Excluded:** Keilaniemi A egress had not yet completed an ordinary
  full-route run at this checkpoint. No new Keilaniemi runtime path is mounted.

## How to reproduce

Run `sh qa/metro_joined_components.sh PRIVATE_PACK FORUM_STOCK_CITY ORDINARY_METRO_RC`
from this source checkout. This includes build and typecheck, **109/109**
focus checks, **26/26** original controls, all with zero skips. Those tests
cover the actual two published platform direction IDs, both transfer route
orders at 15/60 Hz and Light/High, no shortcut at the old upper crossing,
north stair saves, original and clipped shell identity, narrow doorway lanes,
and separately closed controls.

Use the same exact archive on a localhost-only relay for the two distinct
real browser representatives:

```sh
python qa/metro_kalasatama_street_a.py "$BASE" north --bank south --transfer --quality 2 --joined-pilots
python qa/metro_university_shared.py "$BASE" --route e-d --joined-pilots
```

Each verifies the exact 31-door registry beforehand. Kalasatama watches the
native Stage and camera draw below the stairs, through both approaches and
at both decks. It compares the two stop IDs against the actual route after
walking each deck, and requires reaching the ground hall *without* exiting
Metro during the transfer. University watches the real E recess, D's
opposite-facing public threshold and the original physical platform. Both
observe the original road/traffic/table/Metro service objects and advancing
clock; neither sends a fake position, steps simulation manually, or runs
another identical hall walk merely to count another door.
