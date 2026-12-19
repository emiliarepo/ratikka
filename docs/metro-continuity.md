# Open-world Metro passage acceptance

A player walks from an ordinary street position into a station, boards a
train, walks out at another station and continues on the street. Crossing a
door, reaching a stair or entering a different lighting zone is not a scene
change. The player retains world position, view and motion; no interaction
button is required unless the actual object calls for one, such as a lift.

## One geometry, one contact surface

- A station has permanent world-space doors, landings, floors and blockers.
  Both approaches use the same portal and stair meshes. Remove the legacy
  stand-in before integrating the replacement; a wider overlay trigger still
  pops and can draw through a wall.
- Use normal render occlusion. A view through a doorway must show the exact
  landing and escalators that the walker steps on. The terrain cut, building
  opening and depth rules are local to the authored portal, not an instruction
  to erase the street or platform depth.
- Use the normal on-foot input integrator with physical support and obstacle
  queries. A moving belt adds world-space velocity only. Turning, strafing,
  reversing and changing your mind must work without the path steering the
  view or choosing an exit. Separately stream the real visible neighbourhood
  early enough for the walk to continue; prepare its vehicle assets as well.
- Give solid walls and stair railings physical collision. Every arrow to an
  exit must lead somewhere. Unmodeled doors should look closed, not like open
  ways out blocked by an invisible limit. Do not mark a decorative staircase
  as playable or imply step-free access where the lift is not working.
- Use HSL diagrams for topology and the operator's photographs for enclosure,
  proportions and materials. Approximate plans and public lane axes are not
  measured as-built wall positions.

## Rautatientori qualification fixture

The [HSL station plan](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat)
shows the platform, Kompassitaso, Asematunneli and street as distinct
connected levels. The [operator's photo of Kompassitaso](https://kaupunkiliikenne.fi/content/uploads/2026/06/Rautatientorin-metroaseman-kompassitaso-ja-liukuportaat_netti.jpg)
shows the four escalators behind the readers, low-coffered ceiling, and
separate side banks. The relevant OSM main inclined ways are 1113147176 and
1113147178. Their averaged end points place the straight physical run at
roughly 38 metres in plan, using the existing game deck heights. The old
35-metre model begins in the wrong place and bends around to recover the
platform coordinates. The new standalone bank uses a single moving mesh and
the same support curve for contact. The hall, platform opening, and side
routes must be fitted to it before replacing the live station.

For each modeled approach, test outward and inward from normal player
height at 15 and 60 Hz. Include walking off-centre, looking left or right
while moving, turning back halfway, stepping onto a belt and releasing
input, and exiting straight from a cold start. Capture paired frames before
and after the actual contact boundary and check that the same mesh stays
visible at a fixed camera pose. Check footing and body reach at both combs,
including edges and on narrow touch layouts. Repeat after Continue on a
compatible save. A scripted centre-line walk and a detached picture do not
qualify the station. Test both Street and Platform transfers and preserve
the exact stair/route identities used by saved journeys.

Apply the same checks to every station; do not copy Central's doorway,
ceiling or wall shapes to other stations. Keep existing service and valid
saves. Validate the final paired client and city asset before publishing.

### Central acceptance: map fidelity and cold Continue

- Qualify entrance A on Asema-aukio first, from its real pavement. The modeled
  Kaivopiha route is an approach to B, not the public B door on Kaivokatu.
  Test and label the two separately; a precise transfer to the former cannot
  qualify the latter. Use the existing four-bank layout, not the renovation
  render.
- Stop off-centre on the main stairs and at a separate spot inside
  Kompassitaso. Save from the game, fully reload and use the real Continue
  button. Check level, lateral offset, bearing and pitch; then walk in both
  directions. Repeat at a western station once converted, alongside an
  eastern lift control, a historical platform save and an independent
  Cab Practice save. A current walk save must be a validated station segment,
  not just the same nearest platform. Earlier checkpoints must not be
  overwritten if a segment can no longer be loaded.
- `qa/metro_kompass_walk.py <local-app> --require-reload` guards the
  old-access route at both points and deliberately fails if Continue restores
  the last platform checkpoint. Adapt the fixture to the shared geometry
  when it lands, not the game to pass a test of the legacy route.

### Local platform-to-Kompassitaso integration

The loopback-only browser fixture is available with `?qa&central-bank`.
The actual platform and physical bank render in the same scene throughout
a walk into Kompassitaso. The old platform stand-in is omitted for the
fixture. The opening is cut in the station room material only, never on a
train or by clearing the display depth. The hall and shaft are on the same
contact mesh and the ordinary walker uses that mesh for ground and body
checks. The portal and supporting ribs are a first photo-based fit, not
final station artwork. Street approaches are not connected in this fixture.

Run `qa/metro_central_bank_local.py <loopback-app> <capture-directory>` against
a privately paired 16-station package. After seeding a position on the
existing platform near the entrance, it sends ordinary keyboard input,
walks both directions, turns back on the same bank, passes the reader line,
walks across the hall, and checks that no separate render layer replaces
the stairs. It checks the actual Continue action in the middle of the
stairs and again in the hall. The checkpoint carries a topology revision,
is rejected if the proof geometry is not active, and verifies the stored
pose against the loaded floor before use. Do not copy the QA switch or the
provisional hall to another station. This check is not a full Asema-aukio
street-to-platform acceptance test.

### Square-side landing in the same scene

The loopback fixture now includes the square-side stair, in the same
coordinate system and render scene as the main escalators and hall.
It follows mapped way 193449883 up to the Asematunneli level. Its treads
drive the walker floor query directly; the stair width and levels are
provisional. A bounded opening in the mezzanine and coffered ceiling
gives it headroom. There is a solid barrier at the far end of the upper
landing: the separate upper flight to the street is **not** connected.

The browser replay now extends the platform-to-hall proof up the
square-side stair and back, and checks cold Continue at the upper
landing as well as the main stairs and lower hall. The replay still
begins near the platform, not on the street. At the final street join,
test the actual open door and a solid neighboring panel. The existing
street prop has opaque backing even behind its glazing; opening only a
terrain cut will not reveal the staircase.

### A street-world witness after the street geometry passes

A doorway can keep the correct geometry and still reset the world around
it. Stage currently hides the fleet, street life and signals when it
renders outside from inside Metro. Legacy egress then calls the normal
journey start, which constructs fresh tram separation state rather than
resuming the suspended one. Merely making those groups visible would
show stale actors unless they also advance under the right clock.

`qa/metro_kompass_walk.py <loopback-app> --surface-witness` records those
render flags at a legacy Central exit and whether the same separation
state survives. It is a diagnostic, not a passing street-world test.
Once the real Asema-aukio route qualifies on foot, replay a single
tram → walk → Metro → walk → tram journey without visiting the menu.
At a place with a genuine line of sight to Kaivokatu, use the same
scheduled surface tram as a witness on both sides of the doorway.
Check its visible movement against the live timetable and check that
the player's parked tram survives if the journey supports a parked
tram. Do not bend the station layout to make an otherwise blocked
street view, or require all distant surface actors to render underground.

### Central A’s actual street pilot (loopback only)

The `?qa&central-street` pilot uses Central A from the ordinary Explore
planner, not the Metro menu or a Skip. It registers one physical bronze
pavilion and its open middle leaves, the original-world pavement, the
upper escalators and stone stair, the gallery, and both lower banks.
The old opaque packed A pavilion is replaced, not the adjacent station
building. Cuts are bounded to the authored void; no screen-wide depth
clear or near-plane jump is used at the doorway. Support for the city
walker only extends across the real threshold overlap, and the adjacent
glass is physical. The ordinary surface scene, lens, session and vehicle
queues render across that threshold.

The first complete route exposed an upper gallery slab blocking the first
downhill tread. The private mesh was corrected. Cross-checking the
conservation survey and the mapped incline directions also exposed a
larger error: the west side banks descend east, while the initial A
fixture descended west. The corrected geometry follows the real axis.
The 23-waypoint desktop Chromium route starts on the square, reaches
the platform at −22 m and returns to the square, with zero measured
depth resets and zero bearing or pitch jumps at the threshold. During
the separate short-route parked witness an actual Line 3 X34 was parked,
left, and boarded again through normal controls; the route, vehicle,
track position and traffic separation survived. These tests are not a
scheduled moving tram sightline, a physical phone test, or a full save
reload receipt.

The actual B doorway is separate from the Kaivopiha map approach. Enable
`&central-kaivotalo` only with the verified loopback city pairing. Walk from
the packed pavement through both turns of the recessed arcade before
descending. The new arcade opens only the lower fragments of the exact
Kaivotalo shell; its source face IDs, existing roof repairs, other
buildings and outer walls are retained. The corrected B browser route also
reached the real platform and returned through B's door. Neither branch
qualifies the rest of the station exits. The privately compared hall art
adds the documented storefronts, floor tiling and stone cladding without
participating in floor or body contact. The as-built geometry and current
finishes remain approximate.

Use the reviewed local app and city bundle and run:

```sh
python qa/metro_street_threshold.py <loopback-app> --preview \
  --require-depth --require-state --waypoints qa/central-a-waypoints.json
python qa/metro_street_threshold.py <loopback-app> --preview --kaivotalo \
  --door n2261292458 --approach qa/central-b-approach.json \
  --waypoints qa/central-b-waypoints.json --require-depth --require-state
python qa/metro_street_panel_local.py <loopback-app>
python qa/metro_street_parked_local.py <loopback-app>
python qa/metro_street_resume_local.py <loopback-app>
```

### O: the actual Kaivokatu tram island

O uses the city’s real tram-island apron, separate from the HSL/OSM
entrance marker on the lower landing. The third loopback-only flag
`&central-tram-island` adds O and opens the actual west balcony links to
A and B together. Its tight terrain cut opens the stair well, not the
boarding edge, tracks or station building. A normal surface walker cannot
cross the parapet into the void.

At the tested 12:00 approach, the same scheduled Line 7 vehicle was still
in unobstructed screen rays immediately before and after the crossing.
It advanced 7.47 m over 1.353 game seconds without a redraw that hid the
actors; the exact vehicle/run identity and surface separation were
retained. The complete desktop walk recorded 31 milestones from the
tram island to the −22 m platform and back. On that run the same tram
advanced 7.61 m across the seam with no depth clears or camera jumps.
A full reload and the normal Continue action separately restored the
saved positions and camera angles on A and O's physical upper stairs.
The tram witness is not a claim about actors at locations with no view
of the street, or about persisting the live surface actors across a
reload. Other O–Forum links are not open in this pilot.

```sh
python qa/metro_street_threshold.py <loopback-app> --preview --tram-island \
  --door n1003278927 --require-depth --require-state --require-tram --width 1320 \
  --waypoints qa/central-o-waypoints.json
```

### Adding a public door

A registered door has its own stable ID, station, public label, real
pavement start (if different from its threshold), outward bearing,
supported walkable width, physical obstruction mesh and continuous
interior join. Use source-backed positions; a letter or nearby generated
shell is not proof of an entrance. The registry mounts the same
geometry on both sides, only transfers when a real movement crosses
the doorway plane at the supported level, and refuses ambiguous
ownership. A physical door can supplement the old packed station list.
A same-letter historical approach stays a separate map pin unless the
replacement identifies it explicitly. An unmodeled entrance does not
gain a pin because it appears on a reference map. Central is the only
station wired to this registry in this fixture.

### Central + Koivusaari paired private run

The same unpublished application overlay can register Central's A, real
Kaivokatu B and tram-island O alongside Koivusaari's Sotkatie A. It uses
the unchanged 16-station city archive whose release manifest SHA-256 is
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The release tags in the archived HTML identify the original fixture
packaging, not a production release of these overlaid local JavaScript
changes. There is no updated route asset or publication here.

Render and collision ownership follow the active station ID. A single
browser entered Central, returned to the ordinary menu, selected
Koivusaari and walked into its covered shaft. Its contact could not
claim a point in Central's corridor, and the actual covered-room draw
used only Koivusaari's physical access mesh. The paired desktop
regressions also walked Koivusaari's 22 milestones (−30 m platform and
back) and Central O's 31 milestones (−22 m and back), with the same
moving scheduled tram witness at O. A mixed-station save/pose is refused
rather than treated as a legacy platform spawn.

```sh
python qa/metro_shared_station_scope.py <loopback-app>
python qa/metro_koivusaari_public.py <loopback-app> --joint
python qa/metro_street_threshold.py <loopback-app> --preview --tram-island --joint \
  --door n1003278927 --require-depth --require-state --require-tram --width 1320 \
  --waypoints qa/central-o-waypoints.json
python qa/metro_street_parked_local.py <loopback-app> --joint
```

The registry matches the archived 38 packed thresholds against a much
larger public-door inventory. This test series does not qualify every
entrance, real step-free lifts, actual touch input, or physical phones.
