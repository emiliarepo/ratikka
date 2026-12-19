# Private integration: Itäkeskus A and the Kalasatama north lift

Built from the private `2484efe` checkpoint. The original 31 street registry
doors remain; neither a special Itäkeskus dispatch nor the Keilaniemi A fit
becomes a new general registry entry. The previous `4b850f7` stairs transfer
proof remains separate and unmodified. No change to the frozen city archive,
its deployment, public state, or archived dispatch/services.

## Itäkeskus A only

Checkpoint `4d03645` carries the physical-A donor `2da4095` and its report
`bda2dd8`. The real A mouth and the installed atlas must agree in the
original Stage. Wrong side, wrong height, adjacent walls, wrong archive,
ambiguous owner, or a different Stage deny the new handoff. In original
Explore the route remains in the native city; it cannot fall back into a
second scene when the original Stage cannot supply it. The previous B/C/D
dispatches continue to use their existing rules. No additional lifts, no
mirroring A into another exterior, and no provider-wide ground relaxations.
Continue for owned A is gated by the exact separate local checkpoint and
mount; no claim of a combined hardware reload.

The donor passed one Chromium ordinary westbound A sidewalk → hall → stock
+6.305 m platform → A sidewalk return. The integration verifies exact
archived body/eye rays, all modeled mouth negatives, both A deck contacts
under 15/60 Hz and Light/High, authority, stale saves and original B/C/D
dispatch. It does not repeat the long Itäkeskus walk merely to check a
neighboring lift. A's eastbound full hardware walk is not certified here.

## Kalasatama: one independently mounted car, north only

Checkpoint `2fdbad1` carries only the functional `1b6203a` north lift and
`79a3d59` bounded REDI trim after the original stair transfer. Neither the
earlier optional sign revisions nor any south/mall entrances, shaft or
operation are imported. The old upper cross-connection remains closed.
Candidate and REDI trim need the exact archive, a private URL, both A
thresholds and an actual mounted north support. The extra lift-lobby terrain
mask is a small shader-only footprint outside the original stair slabs;
it is not a terrain, collider, tile or mesh-data export edit.

The existing Ruoholahti vertical mechanics, station hooks, save logic and
lift actions are reused byte-for-byte. Separate owners and car clocks are
exercised together: north calls cannot change Ruoholahti, lift 2 calls
cannot affect north or lift 1, and disposing north cannot remove
Ruoholahti. Shaft/lobby samples and preserved physical stairs pass with
the flag off and on. Archive and static-mesh rails stay byte-identical;
the old brick, return, and canopy encroachments are removed only behind
their unchanged exterior. Station-specific lift cabin dimensions and
the public accessibility network are not independently certified.

## Exact combined receipts

- Build and typecheck, **168/168** exact component/ownership checks plus
  **26/26** stock/control checks, with no skips or failures. Run
  `sh qa/metro_joined_components.sh PRIVATE_PACK FORUM_STOCK_CITY ORDINARY_METRO_RC`.
  Archive marker:
  `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
  The inner scene, timetable and both Metro pieces were not rewritten.
- One ordinary keyboard/interaction representative for the revised lift
  with all combined pilots mounted:
  `python qa/metro_kalasatama_north_lift.py "$BASE" --quality 2 --joined-pilots`.
  1320px Chromium/Metal High with Optics. Original north A sidewalk, 3.667 cm
  inbound seam without a view change, empty call held the person stationary,
  then continuous 9.559 m rise with 654 poses, no position or view reset and
  largest sampled rise 3.00 cm. Actual native westbound H0026
  (`1100602`, direction 1, Tapiola next) reached in 14 waypoints.
- The browser recorded 2,507 native Stage draws with city actor groups and
  2,349 draws also nesting Metro actors, with zero extra Metro scene draws,
  default depth clears or JS/shader errors. Stage, city, scene, camera,
  roads, fleet, timetable, service identity and separation remained
  original from the sidewalk through the platform. The 40.15s advancing
  clock, game phase snapshots, and original-city view through the upper
  cabin glass rule out a detached interior. The known optional
  `vehicle-mark.json` request is the only absent asset. The lower call
  still is camera-dependent and is not a photo-match verdict.
- The north car's reverse trip, locks, save guards and descent heights
  were exercised with actual contact code on CPU; no extra hardware
  descent, south lift, retail stair, iPhone/Safari, or full metro release
  coverage is claimed. Compiled app SHA:
  `3fe717341ad20aafdbbed895ecbd50ca2c1d797f26d11d71b23ebe165e3cd50c`.
  Private artifacts: `.local/kala-north-lift-joint-high.{log,json}`,
  plus cabin, lobby and native platform captures in
  `.local/captures/kala-north-lift/`.
