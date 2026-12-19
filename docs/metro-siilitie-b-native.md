# Siilitie B: lower lift and the original upper hall

This is a **private, exact-pack, route-owned pilot**. Only explicitly requested
loopback `?qa&siilitie-b-same-world` on city `94502ad0` can start it.
The existing signed A stair-bank pilot is separate. Normal builds do not
open this test route. No migration, packaging change, or production
receipt is asserted.

## What exists at the station

- [Current HSL map, February 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/siilitie_865x1180_02_2026.pdf)
  marks two public entries. B is the separate step-free entrance at the
  bike passage beneath the Metro deck; A is the three-escalator route.
  Both reach the same upper glazed hall and island. There is no public
  intermediate level in the lift and no invented second platform.
- [2010 City agenda, HMT architecture sheets](https://www.hel.fi/static/helsinki/paatosasiakirjat/Kvsto2010/Esityslista17/liitteet/Aseman_muutostyon_arkkitehtisuunnitelmat.pdf#page=2)
  situate the B shaft on the bike-passage-facing end of the lower block
  (+5.800) and its upper opening perpendicular into the hall (+12.950,
  PDF page 4). The [11 February 2011 revised proposal, sheets 17–18](https://www.hel.fi/static/helsinki/paatosasiakirjat/Kvsto2011/Esityslista11/liitteet/Aseman_luonnokset.pdf#page=3)
  confirms the arrangement: the ground-level door faces the 80-space
  bike bay and the +12.950 hall-level lift opens sideways from the same
  shaft by the control office. The +8.400 technical floor is not a
  passenger stop. Do not copy the revised proposal's unbuilt solar roof.
- [2013 project's architect's underpass photograph](https://www.arco.fi/wp-content/uploads/2022/07/1199-siilitie-2-1254x1254.jpg)
  confirms the recess in the right-hand gabion wall when viewed inward
  from the road-facing side, the overhead deck and adjacent bicycle
  racks. [City record after completion](https://www.hel.fi/static/rakvv/julkaisut/Rakentamisen_Ruusu_2012-2016.pdf#page=44)
  explicitly confirms lift from the bicycle area to platform level and
  gives the constructed material vocabulary. It does not provide a
  current lift manufacturer/survey; this test is not a certification of
  exact door trim, cab width/headroom or new station art.

## Fit and ownership

The public key is `n13070295133`. The stock point (local s=9.238) is
inside the lower recess, between the outer sign/jamb and lift. The
rendered outer jamb/sign plane is at s=10.450, about 1.212 m outboard
of the point, and existing moving lower lift leaves are near s=9.048.
These are three different physical surfaces. In the existing station
axes, the lower landing faces local +s (toward the bike bay/A end);
the upper opens toward local +z into the existing hall. Do not add a
straight-through door beyond the shaft. The closest tested upper jamb
is offset 7.5 cm from the cabin centre; the body ray rejects the jamb
edge even while the correct door is fully open.

The archived B ground floor +6.090 and original upper floor +13.255
are close to +6.105 and +13.255 if the City's old Helsinki NN datum
uses the [documented +0.305 N2000 transform](https://kartta.hel.fi/avoindata/dokumentit/N2000_NN_korkeudet_Helsingissa.pdf). The fitted stroke is 7.165 m
versus the proposal's 7.150 m; this is not an as-built survey. Use the
unchanged authored car/ray contact, occupied floor and two single-level
openings, not a height snap. The packed ground initially marks the B
recess blocked; existing, bounded CityView terrain/paving and building
replacement already provide the open frame. No terrain, roads, rail,
station art, lift materials, car levels, or A belt mesh are modified.

Exact CPU checks pin the archive, Metro, path, traffic and both tile
files. In both directions at 15/60 Hz, ordinary city Ground can reach
the physical recess and return past the bicycle area's side apron.
Both real moving thresholds accept body-clear paths only at the ready
floor and refuse wrong-floor, jamb and inactive/empty shaft crossings.
Eighteen bidirectional rays through the original shaft found no slab
or other station mesh across the cabin body’s vertical travel. Empty
calls do not raise a caller; occupied travel preserves X/Z and
view and lands on its already-existing floor. The car's nearest packed
rail centreline remains at least 3.200 m horizontally clear from the
shaft wall at adjacent samples; the opposite track is 6.577 m away.
The platform/rail art fit and signposts are original. This is not a
new rolling-clearance certification. The native return requires a
forward, physical doorway crossing and compatible original city ground
before control can return to the surface session.

B's temporary local slot keeps the last supported ordinary city checkpoint outside the shaft while
inside the pilot. Cold Continue from the B lift, hall or island is not
implemented and shall not silently restore an isolated scene. B to A
exit switching and other device/graphics tiers are outside this focused
pilot. Nonpilot behavior is untouched.

## Exact High Chromium check

The matched overlay ran the existing archive and built Stage/client/B
modules, with byte checks on the HTML stamps, city files and both
vendored Three.js files. A fresh build without vendoring stopped at the
title and did not reach gameplay. After restoring the dependency the
single actual ordinary Explore check passed all 27 waypoints. It walked
from normal city sidewalk under the bridge, crossed the actual B frame,
entered the open lower doors, rode up, exited the perpendicular upper
doors, walked the original shared island, and returned through the same
car, lower frame and sidewalk. Real held keyboard/arrow/E events drove
movement; the observer did not start or move the player programmatically.

All 3,745/3,745 gameplay frames rendered the same original Stage,
station atlas and High HDR depth texture, including 2,794 frames with
native Metro actors. All monitored scene, camera, walking session, road
room, fleet, timetable and service identities and clock continuity were
retained. No loading, alternate scene, legacy depth clears, resets, page
errors or WebGL errors occurred. Both logical walker handoffs were at the
same signed B frame, with 3.67 cm steps and zero change in view. The
physically occupied car raised/lowered 7.165 m from +6.090 to +13.255
with exact X/Z and view retention across 694 upward and 695 downward
occupied samples, opening only the destination landing after movement.
The browser exited successfully.

The lower car screenshot still shows a small green strip at the floor.
Independent exact-data probing of the original fitted 1 m terrain found
it about 1.07 cm above the tray at the cabin centre and up to 8.95 cm at
the rear edge (2,520 interior samples). The existing static terrain fit
was designed for the side recess and stops short of the whole fixed
shaft. This is a source-visible finish defect, not a failing floor in
the walk check; keep **finish acceptance** separate. The narrow next fix
is to remove terrain from precisely that owned cabin footprint without
shifting the tray, sidewalks, rails, roads, B threshold, A route or
wider terrain. The glazed upper hall and shared island (with a native M300
in the view) remain untouched. No wider deployment or release receipt.

```sh
npm run prepare # compile and vendor Three.js for the loopback browser
SIILI_CITY=/path/to/exact/city node --test tests/metro-siilitie-native-b.test.mjs \
  tests/metro-siilitie-native-a.test.mjs tests/metro-siili-lift.test.mjs
python qa/metro_siilitie_b_native.py http://127.0.0.1:PORT
```
