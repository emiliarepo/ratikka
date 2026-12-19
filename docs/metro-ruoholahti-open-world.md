# Ruoholahti: independently walkable A and B, one hall and bank

Private loopback candidate (`?qa&ruoholahti-street`) for the current verified
16-station fixture. The ordinary production site is not changed.

* [HSL 31 August 2026 wayfinding plan](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/ruoholahti_865x1180_31082026.pdf):
  A on Itämerenkatu returns at right angles into B on Itämerenkuja, with a
  single shared street-level ticket hall, three escalators and two lifts.
  The historic “one entrance” descriptions refer to the station’s one street
  block and shared vertical approach. The two currently labelled street doors
  are distinct. The [city's eastern-access feasibility decision](https://paatokset.hel.fi/en/node/16241)
  is not evidence of an open second platform-end entrance.
* [A n2399857026](https://www.openstreetmap.org/node/2399857026),
  [B n4734044267](https://www.openstreetmap.org/node/4734044267) and corridor
  [w35744451](https://www.openstreetmap.org/way/35744451) /
  [w480385814](https://www.openstreetmap.org/way/480385814) agree on the
  branching position and do not require the legacy 4.45 m B street offset.
  The one [mapped bank w35744435](https://www.openstreetmap.org/way/35744435)
  spans 59.0 m in plan. Its lower foot meets the exact packed landing; only
  a short comb apron feeds into the unchanged 124 m shared platform.
* The [April 2022 portico](https://commons.wikimedia.org/wiki/File:Ruoholahti_metro_station_entrance_April_2022.jpg),
  [September 2026 hall photograph](https://commons.wikimedia.org/wiki/File:Ticket_hall_at_Ruoholahti_metro_station_on_an_evening_in_September_2026.jpg),
  and [September 2023 gallery photograph](https://commons.wikimedia.org/wiki/File:Platform_area_at_Ruoholahti_metro_station_almost_empty_of_people_on_an_afternoon_in_September_2023.jpg)
  informed the wide recessed west façade, narrower B jamb, suspended metal
  ceiling grid, steel columns, low curved blue-framed platform galleries, and
  their cantilevered benches. The shaft uses original stepping patterns in
  the [maritime blue and white palette described by HAM](https://www.hamhelsinki.fi/veistos/ruoholahden-tilateos/),
  not a reproduction of Juhana Blomstedt's installation. No photos are bundled.

The doors have a small grade difference fitted to the existing street;
both genuinely belong to one mesh and one collision component. Only the
matched Itämerenkatu 14 building shell's intersecting lower wall and plinth
faces are trimmed. Upper floors, the packed boarding island, rail alignment,
and the established low curved vault/platform galleries remain unchanged.
The modeled floor/ceiling elevations are visual and physical game fits, not
surveyed architectural dimensions. Both street thresholds are step-free;
the two visible lift portals do not provide an accessible route to the
platform yet. WC and staff doors are not offered as passages.

## Verify

After build and typecheck, run `node --test tests/metro-ruoholahti-street.test.mjs`.
Point `RUOHOLAHTI_TILE` at the exact packed `-10_3.rc` to also exercise the
bounded shell revision and prove the original roof faces survive. With the
verified fixture on loopback, `qa/metro_ruoholahti_public.py BASE A` and
`qa/metro_ruoholahti_public.py BASE B --width 390 --quality 2` exercise the
actual sidewalks, shared bank, unchanged island, and opposite street exits
with ordinary Explore keyboard input. The narrow configuration is not a
physical touch/Safari device test. Each complete walk has 30 typed-waypoint
checks and crosses two real street thresholds, reaching the opposite sidewalk
via the packed platform without a camera snap or full depth clear. A rendered
headroom regression also checks that the first covered escalator section has
sufficient clearance but cannot show the road plane through its ceiling.

## Separately gated local lift pilot

Use `?qa&ruoholahti-street&ruoholahti-lifts` to exercise the two public lifts.
The first flag alone keeps the previous A/B build; the normal build is unchanged.

* The [current HSL cutaway](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/ruoholahti_865x1180_31082026.pdf)
  places the one paired vertical shaft block beside the upper escalators. Its
  opposite-side platform exit is on the far west end, on the eastbound-side
  walk over to the platform. It is not at the lower escalator landing.
* The [City operator decision](https://paatokset.hel.fi/en/node/17882) confirms
  both lifts go from that street-level ticket hall to the western platform
  area. It also distinguishes the unbuilt eastern exit and technical rooms.
  No access is modeled through staff rooms, the WC, or an imagined east exit.
* [Mapped shaft n1461895833](https://www.openstreetmap.org/node/1461895833)
  and separate [upper w132880863](https://www.openstreetmap.org/way/132880863)
  and [lower w300319779](https://www.openstreetmap.org/way/300319779) public ways
  give the pair’s plan datum and opposite approaches. The shaft datum is local
  EPSG:3879 x −1745.971/z 749.833; the lower way bends on the far side of the
  shaft via [n1461895829](https://www.openstreetmap.org/node/1461895829).
  The former decorative upper doors sat roughly 8 m west of that datum.
* Ground hall photo (September 2026, above) and a dated
  [ride record](https://www.youtube.com/watch?v=oQNnerjdbfs) support twin metal
  center-opening leaves, metal interior and car controls; the ride record
  does not establish contemporary dimensions or equipment service status.
  Controls number the two game cars by their physical order, not by an
  unverified manufacturer asset ID. The approximate 1.28 m opening and
  1.62 × 2.05 m cabin footprint are passenger-clear game fits, not measured
  specifications. Travel uses the route's existing floors −22 and +3.733 m,
  rather than moving the rail/deck to match the reported real 30 m depth.
  The model’s approximately 28 seconds including doors is a game timing fit
  informed by the map’s recorded duration, not a guarantee of actual speed.

Call using the separate landing controls. Walk through the opening when the
correct car has stopped; press its destination control from within the cabin.
Cabin motion preserves the person's XZ, bearing and pitch. A moving platform
isn't eligible for a fresh Continue, so the preceding stable saved position
stays intact. A saved stationary lower public vestibule requires its matching
local lift-enabled geometry. Nearby solid panels, wrong-side doors, the lift
with its cabin away, and the other car never admit a player for that car.

`node --test tests/metro-ruoholahti-{lifts,street}.test.mjs` exercises both cars
and both directions at Light/High with 15/60 Hz walking, variable lift frame
spacing, empty summon and physical portal negatives. Run
`qa/metro_ruoholahti_lifts.py BASE A` or `qa/metro_ruoholahti_lifts.py BASE B`
for ordinary keyboard/browser rounds through both lifts and the packed platform.

The desktop A run passed all 44 ordinary Explore checkpoints, both physical
street seams, both occupied vertical trips, and the walk onto the existing
eastbound gallery and around its bench. It returned to the same city at B
with no load screen, camera reset, application error, or explicit depth clear
at either street threshold. Reverse directions and empty calls passed the
CPU harness; no narrow/touch browser claim for the added lift rig.
