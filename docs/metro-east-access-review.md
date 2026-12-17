# Eastern stations: entrance integration and hold points

The independent inspection of Herttoniemi, Siilitie and Itäkeskus is scoped to
the [private sixteen-station target](metro-east-readiness.md). The source is
unarmed by default: a separately reviewed, exact local pack and city receipt
are required to see any new station in Walk or Ride. Nothing here changes the
ordinary Metro or deployment paths. The actual station diagrams are listed
by [HSL][hsl].

## What the private in-game rehearsal verified

The fixed load test uses Metro SHA-256
`7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54`,
liner SHA-256 `99c2d6e22c16f953d8b0b9aecc1a438f714cb241392af8a8f1f8aa191e447f0b`,
and the separately digest-bound Herttoniemi A/B aperture in tile 24_-15. The pack
marks world qualification pending and deployment refused. In the exact
loopback game, with Chromium/WebGL desktop and 390px mobile-sized viewports:

- M1 and M2 each called at all 16 stations with open doors in both
  directions and at 15/60 Hz. Pause → Main menu → Continue and a hard
  renderer reload restored the same vehicle, schedule, state and rail
  position without altering ordinary saves.
- Ten mapped entrances were entered with real movement from Explore.
  A cold Continue from the stable access pose preserves XYZ, pitch and
  heading. Herttoniemi B can be on the original lower pavement at the
  precise doorway; both the actual streamed surface and the authored
  passage must corroborate it. Wrong-level, blocked or unsupported poses
  are refused.
- The Itäkeskus C passage reaches the actual westbound platform. Native
  walking detours around the stairs to the end of the platform, and the
  Board action enters the genuine scheduled train through its open first
  door. This is separate from the independent geometry sweep at every jamb.
- At Siilitie, a player can walk up A, select B from the island, summon an
  empty cabin without being moved, board and descend 7.165 m through the
  perpendicular lift openings, resume the same stable lower-lobby pose
  after Home and reload, and walk out on the original public approach.
  A lift in transit cannot produce a new stable save.

Repeat the exact private replay with `qa/metro_east_live.py`,
`qa/metro_east_admit.py --resume`, `qa/metro_east_enddoor.py`, and
`qa/metro_east_live_lift.py` against those reviewed bytes on loopback.
This is not a physical phone/Safari test, a current operations/accessibility
claim, a public build, or proof of manual driving. Station approaches remain
fitted where survey geometry is absent. Full shaped visible rail support,
unsupported secondary entrances/lifts, exact compact artifact qualification
and public release approval are separate gates.

## What the original city exposed at each approach

| Approach and source-level destination | Old city at that location | Minimal correction or proof required |
| --- | --- | --- |
| Herttoniemi C, both real leaves at Hertta, on +11.83/+11.85 landings before the lower walk to the +6.90 island | Both thresholds and all three .31m-spaced approach lanes passed ordinary Ground movement from 9m outside to 0.5m inside on the exact 13 predecessor. Both nearest four-neighbour samples are within 0.28m. No existing mesh face crosses the body-height tests. | Start here once track/underdeck is valid. Two leaves lead to one C corridor and lift near the stair fork, not two stations, and not an A/B-style hall. Do not blanket-delete Hertta to create a rail void. |
| Herttoniemi A and B at the same glass hall, one against Hiihtomäentie, the other at the bus forecourt | Packed hall `b743328`, tile `24_-15`, crosses 12/12 body rays at each threshold (A +1.25m outside, B 0.21m inside). Actual browser collision stops all lanes at A +1.50m and B +0.10m, even though B's coarse grid appears clear. | Replace only the named hall shell, only when its new whole render-and-walk envelope exists. Reconcile rebuilt walls and old raster/vector barriers across that aperture, rather than special-casing every wall in the tile. Preserve A↔B cross-concourse with the documented bend, both short banks, two-way walking and separate C. Retain the distinct occupied areas of b740114 and b743764 until a geometric underpass cut exists. |
| Siilitie A ground → shared upper glazed hall → island, and B from separate lower threshold → same hall by lift | A and B are distinct surveys, not two duplicated ground-level entrances in the same hall. On native Ground, A is walkable over its actual slope. On B, packed b755883 (tile 28_-21) stops all three lanes at +1.50m, with its façade at +1.192m; an open 2.441m nearby grid sample does not open the doorway. | A uses real raised bank. B must permit actual doors-open boarding onto the same cab geometry used for walls/floor, elapsed lift travel and doors opening only on arrival; no walkable fake stair, click-to-platform jump or entry from a nearby upper layer. Both must rejoin the documented corridor and walk back to their own public threshold. |
| Itäkeskus C, glazed east entrance to the westbound island | Horizontally tempting: nearest open-grid point 1.248m, but at +5.08 vs the authored +10.90 public floor. All three native low-level walks stop before the door (~0.30m). No actual higher ground exists in this archive. | The private fit now follows the measured Tallinnanaukio surface and real steel link `w1012076726`. Replace only `bw52084398`: its old +8.920 roof intersects the modeled C flight near local x=79.54. Keep the mapped conveying/fixed lanes until a matched-direction source proves otherwise. |
| Itäkeskus A and B, opposite-facing doors of the same west pavilion, reach both boarding islands | Old terrain approximately +5.18/+5.21, not the public bus deck +10.90. No 3m grid anchor at either threshold. | Add source-backed raised deck with apron, genuine connection into both sides and barriers at real edges; standard surface picking is not a valid solution. Replace just the pavilion registration `bw15802301` (`37_-24`) with its correct model/deck and opening; C's separate `bw52084398` is in `38_-24`. Do not lower the hall or clip buses to inherit false terrain heights. |
| Itäkeskus D from Tallinnanaukio via outer `n663817614`, vestibule `n664811223` and internal `n11947656005` into eastbound gallery | Internal threshold is at the mall, above old +5.22 terrain, not a street spawn. `bw6188896` is the **whole Itis mall**, not a disused D doorway shell. | First prove the real outer threshold, level ties and signed shared vestibule. Cut only the bounded corridor/aperture if existing geometry actually enters it. Keep the mall/rail division outside the documented footprint. The photographed descent has white wall to the left, right glazed to the city; verify from both directions. |

A/B vs C are real topology differences, not alternatives to draw one generic
concourse everywhere. The 2025 Herttoniemi and 2026 Itäkeskus renovations are
documented by the [Herttoniemi operator report][hert] and [Itäkeskus operator
report][itis]. Independent views at 1.65m show recognizable upper green truss
and covered island at Herttoniemi, recognizably long C gallery at Itäkeskus and
separate platforms; they also show open hall areas needing real exit signs and
visible threshold furnishing. Herttoniemi C particularly needs the visible
central lift face between its darker stair wells. Bank scene/profile, material
and signed exit at arrival all need to hold up. Fixture pictures are estimates,
not a real player approach or operational accessibility claim.

## Repeat the report and playability gates

Use the real fresh HRI city whose manifest SHA-256 is
`8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1` and the
verified 13 preview against the mounted (unchanged) `web/city`. Do not bypass
the actual Tapiola/Helmakuja byte proof with a repacked tile.

```sh
npm run build
python -m qa.metro_east_surface --siilitie --city web/city --manifest-sha \
  8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1 \
  > .local/east-surfaces.json
python -m qa.metro_east_surface_browser .local/east-surfaces.json
python -m unittest qa.metro_east_surface_test
```

For Siilitie B specifically, `python -m qa.metro_siilitie_lift_view` checks
the actual station mesh in both graphics tiers. Every level has an aperture
only when the matching gate opens; shoulder and head rays clear in both
directions, while both doors block throughout travel. The moving floor and
one-time admission use the same height. Empty calls move only the cabin;
when carrying, consume `passengerY` and preserve the rider's X/Z and view.
Both graphics tiers passed 3,340 motion states, 216 open door/body rays,
2,520 closed/moving barriers and 2,610 floor rays each. The same branch
checks 384 occupied cycles under 15/60 Hz and irregular time steps, and the
small archived A/B terrain changes agree exactly across surrounding tile
seams without mutating an existing tile. This identifies a real render and
contact envelope; the loopback tests above separately verify the actual
input, save and admission handoffs, not just the fixture.

The subsequent [A–D Itäkeskus raised-surface proof](metro-itakeskus-street.md)
starts on the genuine Turunlinnantie sidewalk. On exactly the same raw city,
an independent eye/shoulder/body sweep through every named approach cast
36,576 rays against the neighboring packed building meshes on the raised outdoor paths. The original D
façade obstructed the D route in 12 rays; all were clear after the one-triangle,
byte-guarded aperture, with the other buildings untouched. This does not yet
test active bus/cycle crossings or boarding from these halls. The actual old C roof intrusion is separately checked on the lower bank and is not solved by the D cut.

The first probe samples actual triangle meshes and the raw blocked grid.
The browser audit loads and asserts each city's Ground tile residency,
passes movement through the actual Ground collision code, and refuses a
false match merely because a nearer *other* level is open. It doesn't prove
stairs, a functional station entrance, or rail service. The separately gated player
test above checks mapped doors from real UI at 15/60 Hz and Light/High;
real entrance identity and walk-out level after a save/resume; rejected entry
from below and from the rail bed; same graph-to-train transition on both
boarding faces, including Itäkeskus's actual split islands and normal-service
westbound/left, eastbound/right. A scoped public deck/gate must ship together
with the real replacement collision and exact compatible pack. Don't set any
global whole-tile mask or release a part under an all-stations claim.

[hsl]: https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat
[hert]: https://kaupunkiliikenne.fi/metroasemat/herttoniemen-metroaseman-kunnostuksessa-kuultiin-matkustajia-ja-parannettiin-viihtyisyytta/
[itis]: https://kaupunkiliikenne.fi/uutisartikkelit/itakeskuksen-metroaseman-ilme-kirkastui/
