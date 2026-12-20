# Weekday 1 and weekend 1T and 5T

The [central compiler](../compiler/central.py) includes 1, 1T and 5T with
`include1=True` for both routes and turns. See [service acceptance](service-acceptance.md)
for calendar checks and the [expanded-city journeys](full-replays.md) for 5T.

## Original prototype, 14 December 2026

These notes describe the horizontal alignment experiment and its standalone
5T option. The experiment did not include terrain, live traffic or visual review.
Even standalone 5T needed both 1T shapes for 65 m of incoming rail and
45 m of outgoing rail. Only 5T-0 had a next leg in standalone mode.

## Calls and duty boundaries

| Route | Start | End | Calls | Matched trips |
|---|---|---|---:|---:|
| 5T-0 | H0238 Länsiterminaali 2 | H0420 Katajanokan term. | 18 | 89 Sat, 81 Sun |
| 5T-1 | H0420 | H0239 Länsiterminaali 2 | 18 | 89 Sat, 80 Sun |
| 1-0 | H0446 Telakkakatu | H0285 Pohjolanaukio | 27 | 90 per weekday |
| 1-1 | H0285 | H0446 | 27 | 89 per weekday |
| 1T-0 | H0239 | H0285 | 28 | 81 Sat, 73 Sun |
| 1T-1 | H0285 | H0238 | 27 | 80 Sat, 71 Sun |

The matched 1 and 5 schedules have zero weekend departures. Both T variants
have zero weekday departures. Use the trip service date even after midnight.
The joint weekend sequence runs forward 5T-0 → 5T-1 → 1T-0 → 1T-1 → 5T-0.
Weekday 1 runs forward between its two directions. No synthetic passenger
call, harbour crossover or reversing movement is required.

At H0238 the same-direction movements are 1T-1 → 5T-0 and 7-1 → 9-0.
At H0239 they are 5T-1 → 1T-0 and 9-1 → 7-0. Protect shared berths and
approaches from simultaneous waits, including the standalone 7 connector.
The next same-date departure at or after arrival is 4–5 minutes later for
101/151 arrivals from 1T and 105/169 from 5T. There is no later same-date
departure for 2 and 18 arrivals respectively. The other intervals include
zero. Reserve an available trip with enough dwell or end duty. Do not assign
a second car the same departure. HSL trips.txt has no block_id. Timing and
rail continuity support the cycle without identifying actual vehicle duties.

## Local West Harbour dispatch

A service day counts only active routes when assigning berths. A car can
wait at H0420 or H0285 with its doors open while the other calendar is
inactive. At H0238 and H0239 two incoming lines share their last three
calls and change line number at the terminus. Order the linked departures
before entering that common section. If the order would invert, the later
car waits at its last independent stop until the earlier one is due at the
first shared stop. The berth still reserves 22 seconds after departure.
Once its slot is clear, the incoming tram can finish the ride and board
at the terminus. Depot starts keep their place in the reservation order.

For example, on Saturday the 07:05 trip on 7 holds at H0821 until 07:47:54.
The 07:14 trip on 1T reaches H0238 at 07:51. The same car leaves as 5T
at 07:51:25. The 7 reaches the berth at 07:51:47 and leaves as 9 at 07:57.
The extra wait at H0821 is a simulation choice. The shared approach has
no passing track. See [service acceptance](service-acceptance.md).

## Geometry and open checks

The 5T shapes span EPSG:3879 E25494841.110–25498363.129,
N6670853.132–6673078.924. The 1 and 1T source shapes together span
E25495327.816–25498015.796, N6670891.406–6678247.566. With borrowed leads
and tails their western and southern limits become E25495300.170 and
N6670857.744. Extend the old Etelä compiler north from N6677032 to
N6678568 (z −5568, tile −29). This leaves 320.434 m north of the loop.
Survey the city to N6678800 and OSM to N6679000. The earlier municipal
extract stops at N6677200. Northern widths beyond it remain estimates.

Check these crossings against height and deck data. Coordinates are local
x east, z south in metres. OSM layers imply ordering only.

- The 5T-1 diamond at (−1973.274, 1919.686) has station 5678.853 including
  lead. Bind both visits of the 7 connector. 5T-0 is 3.113 m away here.
  The paired tram bridges use w772942444/772942447, w60823588/60823590
  and w28592510/28592528.
- Both 1 variants pass over Baana w4253744 near (−608, −273), under the
  railway and cycle decks near (−545…−483, −1730), under Wallininkatu
  w5236092 and its footways near (−135, −1833), over Junatie on
  w26427987/28563029 near (1010, −2172) and under cycle bridge w21486415
  near (10, −3299). Check the bridge ends and approaches.
- 1T passes over the Ruoholahdenkanava tunnels w26829967/26829981 near
  (−1340, 902). Preserve water and street levels separately.

The 31 new edge rows give OSM way, YLRE part, usable limits relative to
the HSL projection and model width in metres. Zero indicates unavailable
evidence of that type. H0446, H0807 and H0812 use tram stop nodes and
municipal pavement. H0446's 30 m strip is provisional. H0807's marker
moves back 8 m to clear a crossing. Verify the narrow 1.45 m H0281 strip
and street furniture. Shared H0331 projections differ by 31 mm.

At Kampintori, 5T uses the same rail corridor as 5, 7 and 9. Two sharp
chords in the matched 5T shapes need a local correction. The compiler
smooths the source vertices within 8 m of each matched joint, with a
cosine taper and a 60 mm displacement limit. The other shapes stay fixed.
The test compares rounded metre samples to all four source lines within
60 mm, inside the 150 mm range of full weight for shared grade ties.
Recheck the anchors if the matched shapes change.

At H0285 both shapes meet on one-way w53185059 with an 11.28° chord break.
The compiler eases 8 m either side with displacement capped at 22 cm.
The lead reduces a clipped 12.519 m source offset to 4.16 m. The outer
platform follows w28982157 with a model edge at 1.90 m from the rail axis
to clear swinging car ends. The ten stationary jamb gaps span 0.155–1.006 m.
The middle doors need boarding treatment. Do not claim level accessibility.

Run `python -m pytest -q tests/test_viikonloppu.py` with the platform hooks.
Eight checks passed locally. These cover the Kampintori curves, schedule arrays and dates, selected
keys, joins over ±30 m, right-hand edges, crossing centres, stationary walls
and jambs, plus H0285 body walls sampled every 25 cm over ±30 m.

## Weekday journeys

The local client used geometry20 with paths `4d35b6e8b6aa`, traffic
`69341ed46836` and the matching service week of 14 December 2026.
The selector and Explore map showed “1 Telakkakatu – Käpylä” with
the weekday calendar. The weekend pattern has its own entry.

Run these checks with the matching service file beside the timetable.

```sh
for mode in list origin transfer; do
  node qa/service_acceptance.mjs web/city 1 --"$mode"
done
node qa/service_acceptance.mjs web/city 1
.venv/bin/python qa/corridor_review.py --keys 1-0 1-1 --sections 0
node qa/line-6-access.mjs web/city
```

Monday’s 11:11 outbound and 11:16 inbound rides passed all 108 calls
at 15 and 60 Hz. The same vehicle continued in the opposite direction
at both terminals. All four origin checks and four transfers passed.
At H0313 the passenger
changed to 6-0 and at H0270 to 7-1. The Friday 07:07 queue check
passed at both rates with `qa/flow_sweep.mjs --case=1-1,4,07:07,0,1`.

Both directions passed the packed clearance, door and exit checks.
The network scan flagged individual doors at H0813, H0282, H0802 and
H0444. With the actual Valmet and X34 door positions, all 270 landings
per vehicle allowed reboarding through the same door.
The client rendered cab, window, platform and side views at 15 and
60 Hz at every stop. For each deck and underpass in `geometry.json`,
inspect both ends, the midpoint and 20 m beyond each end. The
Pohjolanaukio walk follows the curved platform between X34 doors.

## Weekend journeys

On the same geometry20 build, repeat the service commands above with
`1T 5T` in place of `1`. For the corridor review use `--keys 1T-0 1T-1`.
The selector and Explore map showed “1T Länsiterminaali 2 – Käpylä”
with the weekend calendar.

All eight Saturday rides passed at 15 and 60 Hz. Each ride included
alighting and reboarding at every call. The same vehicle continued
as 5T at H0238 and as 1T at H0239. The samples start independently.

| Departure | Calls per ride | Next service | Transfer |
| --- | ---: | --- | --- |
| 1T-0 11:16 | 28 | 1T-1 | H0278 to 3-1 |
| 1T-1 11:15 | 27 | 5T-0 | H0106 to 10-1 |
| 5T-0 11:08 | 18 | 5T-1 | H0409 to 4-1 |
| 5T-1 11:15 | 18 | 1T-0 | H0302 to 6-1 |

All eight origin checks and eight transfers passed. Both rates also
passed the Sunday 10:50 start on 1T-0 and Saturday 07:30 start on 5T-0.
The client rendered all 55 Line 1T calls and both canal approaches
at both rates. All 275 Valmet and 275 X34 entrances allowed same-door
reboarding on 1T, including the curved H0285 platform.

## Source inventory

The test reclips the cached BBBike Helsinki OSM PBF to E25494000–25499000,
N6670200–6679000 in a temporary directory. Attribution and licences follow
[the source inventory](sources.md). SHA-256 digests of inputs follow.

| File | SHA-256 |
|---|---|
| rails/routes.json | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |
| rails/tracks.geojson | `dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a` |
| hsl/schedule.json | `c2f3aba423341eb1086383c79cf1133fdac77d74209d30f203f61ad86d02c2b7` |
| hsl/lines.json | `76cf9494f450607999d58ab7179ab77e4e6e96307dbbc54eb47dd1c1296c3fb2` |
| hsl/hsl.zip | `e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7` |
| etela/osm/Helsinki.osm.pbf | `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09` |
| etela/helsinki/normalized/streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
