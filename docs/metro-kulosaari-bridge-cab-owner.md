# Bridge rail between REDI and the old Kulosaari formation

This is a private source-only owner proof for the existing **Kulosaaren
metrosilta** (w731943690). It does not register a new menu option,
authorize a running-cab lease, replace original materials, change service,
approve an entrance or indicate release readiness. No terrain, track,
station, timetable or culling code changes. Original CityView supplies the
same two meshes under Crossings, the existing REDI meshes under Landmarks,
and the original adjoining Kulosaari cut meshes. There is no separate
bridge or cab scenery root supplied by this study.

| Direction | Exact nominal bridge chainage, m | Existing approached owner → next owner | Physical entry / exit rail switch offsets, mm (−.762m head / +.762m head) |
|---|---:|---|---|
| 0 | 14842.252155952412–15570.97027 | REDI → Kulosaari cut | −4/+5, −8/+9 |
| 1 | 5844.54628–6572.020267755598 | Kulosaari cut → REDI | +10/−9, −3/+4 |

The single inventory boundary is not a physical line across both heads:
railheads cross the skew a few millimetres apart. Keep both existing
owners for the exact bounded seam rather than add a mesh or select
another renderer. The M300's original 88.22 m consist can also span
both structural owners while its reference point is on one side. The
consist result expresses that co-ownership without moving either object.
The adjacent cut's longer route and the station are not qualified by this
bounded lookup.

The CPU-only helper checks the already-signed loopback city, both fitted
track arrays and the station data, original packed approaches, and four
exact corridor tiles. The actual Stage-mounted structural and near
parts are bound from their builders, not found by similar names. A
foreign scene, unmatched direction/run/sequence, altered packed tile,
copied input, doors away from a stop, another path or tail, moved
original, or duplicate original/near layer in either scene is rejected.
The returned scope is false for publication and browser optics and is
not used by the default router.

## Checks

- App 95d10f3ae1895d0f5f1e4f1cd036916be47078d7 and city
  331d761ffcb350e7c07fd8f819837e2dc692bde7dd775470e87f464905d84cb8
  supplied byte-checked inputs; production validator refused that private
  companion. Take normal Cab Practice departures from H0027 east and
  H0028 west with actual controls; each is run at 15 and 60 Hz and
  includes M1 and M2. The exact run and offset remain; no doors while
  moving. The test advances past the entire bridge with the normal
  Session and samples its original running-clock, fleet, static roots,
  and submitted M300 identities across the near/far REDI ranges.
- 11,646 quarter-metre rail-head probes, max fit error 1.05 mm; 3,208
  millimetre seam probes, no duplicated head or gap at the tested rail
  sampling tolerance. Original steel was at least 0.435 m above packed
  ground in 2,914 independent one-metre terrain probes. 34,956 lateral
  body-envelope probes against the three existing rail-owner meshes
  found no obstruction. Neither the static rays nor CPU draw callbacks
  constitute a browser, shader, scenery-wide or turnout proof. Existing
  separate Kulosaari ballast and REDI fixture findings are not cleared.
- Before any activation, recheck both moving seam pairs and the real
  near/far view in the single exact cumulative build under original
  Stage/HDR/depth and actual cab optics; keep current routing untouched
  until that and the rest of the corridor are qualified.

Run the optional archive test with a sealed local corridor supplied in
RATIKKA_MANUAL_BRIDGE_PACKAGE; it reads the existing pair and needs
no queried route, published artefact or second browser build. Normal
test packaging names it tests/metro-kulosaari-bridge-cab-owner.test.mjs.
