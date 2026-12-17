# Eastern Metro access: inactive game integration

Scope: Siilitie A/B and Itäkeskus A–D, on the private branch only. A 16-stop
service is not installed. Ordinary Metro and the exact local Tapiola preview
retain their archives and save slots. Herttoniemi’s separate measured studies,
and the render-only eastern alignment, are **not** accepted as a Metro pack.

## Player contract

- Explore on foot starts on the level of the selected real outside approach,
  facing its signed threshold. Physical crossing from the correct level is
  required to enter; there is no proximity teleport or skip. Street exit
  gives the same walker and camera back to the city after it has loaded the
  supported exit foot surface.
- Itäkeskus A and B use one measured transverse ticket hall. Choose the
  other boarding side only inside their overlapping real corridor; station
  and boardable side change without moving the walker. C reaches only the
  westbound island. D reaches only the eastbound island via the outer
  Tallinnanaukio entrance and the right turn to the actual inner Metro door.
  There is no direct C–D interchange or public use of the third track.
- Siilitie A uses its fitted moving stair lane. B calls an empty car to the
  caller without changing their pose, then permits a separate admitted ride.
  Doors are interlocked, lower doorway and upper doorway are perpendicular,
  and the ride preserves carried X/Z and view. There is no B stair shortcut.
- The separate checkpoint slot is tied to the exact pack. Saves record
  entrance, active side, leg and stable lift landing in addition to the
  player world pose. Do not write a connector save mid-ride or in a partly
  loaded handoff; reject unknown assets, a different deck and unsupported
  footing rather than choosing an approximate position.

## Honest activation boundary

Current `reviewedEastPin()` is empty. The private V2 service parser rejects the
existing drawing witnesses; the ordinary V1 parser cannot read V2. The temporary
render study deliberately uses a different asset extension and schema. An
east query on loopback falls back to the ordinary archive; no candidate
download, texture/model allocation, replacement, raised ground or new save
slot is needed. A source study cannot make the game advertise a new route.

An eventual activation requires a deliberately reviewed version of the
**service decoder and exact pack** and a corresponding frozen city receipt:
verified bytes for the manifest, protected scene tiles and Helmakuja; ordered
13 predecessor stations plus Herttoniemi/Siilitie/Itäkeskus; correct IDs,
directions, sides and actual platform handoffs. Any new floor datum or mesh
version must be re-measured, not fitted by skipping checks. Before publishing
anything, add the missing 24_-15 receipt when attaching Herttoniemi, verify
that asset's previously reviewed selective door/bore corrections together,
and pin any changed scene/path/traffic extras as well as tiles.

Only authority issued after those checks can select the Siilitie terrain
treatment or the replacement station shells. Keep the sole D triangle cut
in `bw6188896` and preserve the rest of the mall. Replace the exact outdated
A/B and C shell geometry rather than widening a city cut. Siilitie surface
only locally fits its footsteps and the 395 existing sampled elevations;
keep every affected tile edge identical. Separate shell replacement,
platform contact, public routing and actual service qualification.

## Checks

```sh
npm run build
npm run typecheck
node --test tests/metro-east-access.test.mjs
PYTHONPATH=. python qa/metro_east_connectors.py
python qa/metro_east_refusal.py
```

The connector check instantiates the authored native Three.js/station meshes
and regular controller movement. It checks both directions, the physical
empty call/occupied ride, level selection, door openings and threshold
identity. It is not a test of a synthetic 16-stop service. Refusal checks the
actual game's ordinary, east-requested, and Tapiola URLs against verified
12/13 predecessor assets, using desktop and 390px mobile viewports. Existing
Itäkeskus `qa/metro_itakeskus_street.py` and Siilitie
`qa/metro_siilitie_study.py` hold the independent terrain, old-mesh, fascia,
stairs, and lift-door physical blockers.

Before enabling a real pack, run the exact full game entry on desktop,
mobile 390px, actual browser input at 15/60 Hz and both quality tiers: failed
approach from below and each approved threshold and onward platform; both
Drive/Ride service directions with actual windows and all door clearances;
wait/board/alight and no invalid terminal boarding; M1/M2 dispatch at
Itäkeskus and validated Tapiola tails; Continue after Pause→Home and hard
reload at street, concourse and each stable lift landing. Compare eight-,
ten-, twelve- and exact thirteen-stop controls and old saves; inspect
walking-height screenshots, floor terrain, glazing and signed sightlines.
Until then the corridor is not technically or visually eligible to ship.

## Art-to-rail contact, not a gameplay sign-off

Two separately frozen rail-study files can be used by the offline alignment
test: the original `c65b97d…` and the new approach-only refit `a6a3c12…`.
Their active M1/M2 berth records agree. Neither file is a playable pack.

The old Siilitie platform sketched near-parallel faces while the actual fit
needed a slight angle change and lateral alignment; Itäkeskus's faces had
opposite fixed lateral errors. The world-frame transforms and east/west
left/right labels were checked using the real open articulated M300, not a
track polyline or assumed train centre. The floor levels already agree
within 5 mm. Herttoniemi's stopped contact was already right, but the
approach footprint ends at all three stations needed a separate moving
check.

The optional study applies the measured boarding lines only to floor skin,
fascia and edge marks. It checks where the actual four-car bogie-centred
envelope passes the near ends, pulls back only the rail-facing edge that
intrudes and blends it into the same slab. Heights, stairs, landings,
columns, walls, roof, street portals, raw terrain and train geometry do
not move. Away from the evidence-backed boarding lines, the end-face shape
is a fitted game detail, not a survey result.

At each quality and on both M1/M2 directions, native open-door jamb checks
on the original study measured:

| Station | Stock signed gap | Fitted |
| --- | ---: | ---: |
| Herttoniemi | 79.7–80.5 mm | 79.7–80.5 mm |
| Siilitie | 0.39–1.61 m | 79.7–81.3 mm |
| Itäkeskus | −0.70 to −0.53 m eastbound; 1.50–1.65 m westbound | 79.7–80.5 mm |

A negative gap means an overlap with the car, not a visual perspective
difference. Native stationary proof counts 288 jambs **per quality**;
walking results prove only the explicitly marked station connectors.
A separate rolling probe samples both actual car sides against built
station meshes near berths; on the original witness, independent .55m
steps with .217m phase gave 232,896 side contacts each tier: 12,150
overlapping probes before and zero after. At Itäkeskus the window ends at
the limit of the real exported approach, not at invented track beyond it.

```sh
PYTHONPATH=. python qa/metro_east_dock_art.py PATH_TO_EXACT_STUDY --compare --sweep --step .55 --phase .217
PYTHONPATH=. python qa/metro_east_connectors.py --rail-study PATH_TO_EXACT_STUDY
PYTHONPATH=. python qa/metro_hertsi_study.py --rail-study PATH_TO_EXACT_STUDY
```

Herttoniemi now has a guarded atlas adapter with the ordinary Ground
resolver at the true above-ground door, not a fictional duplicate
pavement plane. The components cross the approved local raw tile and
the real A/B/C1/C2 rooms in both directions at 15/60 Hz and 1320/390 px.
The body samples may straddle the two surfaces only inside the
aperture, at the same measured level. Only verified station fits may
claim the 18 direction-specific paths. The combined 24_-15 receipt,
the final sealed service payload and the exact 16 playable pack remain
activation prerequisites. Optional lifts are not claimed here.

Repeat these checks when those assets qualify:
```sh
PYTHONPATH=. python qa/metro_hertsi_access_seam.py VERIFIED_HERTSI_TILE EXACT_RAIL_STUDY
python qa/metro_east_live.py EXACT_PRIVATE_CITY EXPECTED_EXACT_METRO_SHA
```

The latter exits immediately if the game only launches ordinary Metro
or if the city/rail witness and active art do not agree. It plans actual
M1/M2 rides from the game menu, waits for real passenger door windows
through the corridor, and compares the active train and world pose
across Pause→Home→Continue and a renderer reload. It has not been run
against 16 service; the older exact 8/12→13 migration remains separate.
Full actual end-door boarding on exact service cannot be replaced by the
station ray or seam checks.

The guarded V2 reader checks N2000 station levels, the actual right/left
Itäkeskus boarding faces, exact one-sided entrances, the common passenger
stops, contiguous physical corridor classifications, and line-specific
non-public tunnel leadouts separately. The app must have the verified
drawing witness and the compiled rails must match it near the real berths.
New visible rail and sleeper meshes follow the compiled common tapes,
not those non-public tails. The preserved Kulosaari renderer keeps its
existing cut and bridge through the physical seam; its new continuation
does not draw a competing set of rails through the same tiles. A cover
label governs the camera's lighting, not a fictional new roof. The private
stage also rejects taking a through-tail pose as the player's train body.
