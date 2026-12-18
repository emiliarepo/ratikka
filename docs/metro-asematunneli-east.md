# Rautatientori eastern Asematunneli
The [K2S/City existing floor plan, 30 September 2025](https://www.hel.fi/static/ksv/kaava/ak13011_selostus.pdf#page=97) shows two ways around the long, rounded retail island, a transverse railway-side passage, several perimeter shops, and rows of columns. PDF p. 98 is a proposed alternative: do not use it as present-day geometry. The modeled common basement uses the existing drawing’s plan proportions, an approximately area-derived scale, and a rotation aligned to the OSM east-belt axis, not a dimension or level survey. Its deck is the same nominal level as the west Asematunneli (−0.8 m in the game coordinate frame). The shape is not another instance of Kompassitaso.

| HSL | What the actual approach is | Verified anchors and limits |
|---|---|---|
| K | Railway station west pavilion, Elielinaukio/Asema-aukio flank | OSM n315285956; (−281.65, 4.255, −94.73) packed pavement to (−270.12, −0.8, −95.35) fitted K1 stair foot, OSM n315285957 |
| J | Internal descent from the railway station’s central hall | South-front street leaves n315279614/n315279616 at x −250.50/−242.70, z −97.80/−98.10 are **railway** doors, not direct Metro shafts. VR’s account of the [2017 staircase renewal](https://www.rakennuslehti.fi/2017/12/suomen-toiseksi-vanhimmat-rullaportaat-purettiin-helsingissa-porrasremontti-on-sumputtanut-rautatieaseman-liikennetta-jo-kaksi-kuukautta/) distinguishes its stairs/escalators from separate step-free routes. Internal hall and shared K1 attachment are modeled as a documented fit; exact surveyed sill heights and street joins not verified. |
| L | Railway station east pavilion, Rautatientori flank | OSM n189440704; (−212.51, 4.216, −98.32) packed pavement to (−226.70, −0.8, −97.47) fitted K1 stair foot, OSM n189440705. Independently authored opt-in path to the exact same K1 room. |

K and L are documented as two distinct 1967 pavilions in the [operator’s building history, printed p. 73](https://kaupunkiliikenne.fi/content/uploads/2026/01/RHS-Rautatientorin-metroasema_Arkbyroo2025_saavutettava_netti.pdf#page=73). The current [HSL map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf) labels all three approaches individually. Neither K nor L is mapped step-free; do not infer a direct elevator, access hours, or permanent closure. The western pavilion photograph shows a single escalator and wide stone stairs, dark posts, transparent side bays, ribbed canopy with narrow lamps and bilingual header. A [separate 2007 photograph of the eastern pavilion](https://commons.wikimedia.org/wiki/File:Asematunneli_access_Helsinki.jpg) shows the east wind lobby’s return glazing, leaf treatment and pink granite plinth. These are distinct entrances, not labels on two copies of a room. The L apron follows the steeper packed pavement: approximately 4.22 m at the glass sill and 4.06 m 0.6 m outward.

K and both routes around the same retail island pass an isolated rendered-geometry/collision replay at 15/60 Hz and return to the real modeled door without a transfer or camera reset. The adjoining pane, solid retail island and pavement above the tunnel are negative controls. L also walks to K and returns at 15/60 Hz through the same floor only when explicitly mounted. A K-only instance excludes the unbuilt L basement and keeps its wall. Neither neighboring packed railway station nor city geometry is removed by the narrow test terrain cuts.

**Previously isolated:** The authored stair and hall fixture preceded the separately qualified private browser pilots below. The existing upper A balcony is the verified approach to the platform; do not confuse it with the lower eastern Metro bank. The OSM east Metro bank descends (−259.71, −61.89) to (−271.46, −61.36); that lower comb is well east of the current compact prototype’s wall. Join physical passages and banks without a pose transfer, or keep the wall closed. Don’t promote a certified K-to-K1 fixture to a K-to-platform result.

For J, the [railway station’s current accessibility page](https://paarautatieasema.fi/info/esteettomyys) directs step-free Metro users outside to the separate Asema-aukio lift, not through J. Mark Smith’s [photographs of the railway hall](https://www.seat61.com/stations/helsinki.htm#main-hall) show the true internal stair/escalator well beside open circulation, with a bronze parapet inside the vaulted entrance hall. Approaching through the south arch is not equivalent to stepping directly into a Metro pavilion. J is now modeled as an opt-in **internal** stair/railway-hall fixture. It uses the vaulted room and bronze-well proportions from the photographs, the shared K1 corridor near n189441516, and the actual south arch alignment. Fitted interior endpoints are a bronze well head around (−246.65, 4.63, −106.87) and lower foot (−246.06, −0.8, −93.71), joining K1 without a reposition. These are game dimensions, not surveyed doorway measurements. The two railway leaves are a separate upper attachment; without the private J street binding the prototype closes both the exterior and far concourse faces. Ordinary walking from inside the J vestibule around the well, down to the exact K1 floor, to L and back passes at 15 and 60 Hz without an automatic camera turn. The absent-J case, bronze rail and blocked external face are independent negative controls. This historical indoor-only fixture had no automatic street handoff, full railway shell replacement, or operating J lift.

## Alternate upper path to the real A gallery (not the lower east bank)

The [operator survey, p. 76](https://kaupunkiliikenne.fi/content/uploads/2026/01/RHS-Rautatientorin-metroasema_Arkbyroo2025_saavutettava_netti.pdf#page=76) places the north A approach and the eastern Asematunneli on the same balcony level, with the gallery running around the atrium. [OSM way 18378910](https://www.openstreetmap.org/way/18378910) marks the actual continuous public upper route from n11766355977 (at the A stair) to n189440489 on the eastern approach, with `access=permissive`, `foot=yes` and both endpoints on level −1. This is evidence for that upper public corridor, not a guarantee of present door hours.

The fitted common upper band physically connects the existing A gallery at x −309.10 to the new K1 west seam around x −267.57, wholly on the balcony deck. The endpoint floor/shoulder joins are explicit. Both walls remain solid when the link is not mounted, and its contact does not reach the pavement or the lower Compass floor. An ordinary walker traverses A gallery → K1 → K’s real modeled entrance sill and back at 15/60 Hz with no position transfer; negative controls verify both closed caps and other levels. This is an opt-in isolated route test, not a public end-to-end street/platform game run. The separate east Compass stair/escalator to the lower level still needs fitting and must not be replaced with this route.

The local visual recheck replaced coplanar retail highlights with same-face pane divisions, biased the decorative terrazzo away from its physical floor, and enclosed exposed edges below the J stair well. No photo asset is embedded in the release.

## Packaged K-only pilot

On the exact non-publishable 16-station pack, opt into
`?qa&central-street&central-east-k` on loopback. K is the only new street
entry; neither the L pavilion, J railway vestibule, nor the documented
lower east bank is opened. This pilot joins K to the existing physical A
gallery at the same level. Other city geometry, the station facade and
the railway tracks are not replaced.

From the normal K forecourt, use the fixed stone stair lane beside the
real escalator. For a keyboard doorway proof or a full walk:

```sh
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --central-east-k --joint \
  --door n315285956 --require-depth --require-state --width 1320 --width 390
# Add for the full expected physical route:
# --waypoints qa/central-asematunneli-k-waypoints.json
```

The first packed walk reproduced an obstruction absent from the isolated
geometry fixture. An older 19 cm wall trim in the shared main-bank model
stopped ordinary returning motion at x≈−309.263 / z≈−73.354. With the K
balcony mounted, only the upper opening extends to the measured
intersection with that corridor. An exact blocked-step regression
checks both directions and verifies the lower Compass wall and farther
north wall remain solid. The water cut follows the dry K stair and K1
footprint. It does not remove water from the rest of the city; browser
checks fail on a shader error rather than interpreting a blank water
pass as success.

The corrected desktop walk completed all 39 waypoints from the street to
the −22 m platform and back out K, including the previously blocked
reverse balcony step. The exact surface separation object was retained;
500 nearby surface draws were observed without suppression, depth clear,
shader error or view jump. Maximum threshold step was about 3.71 cm.
A separate strict-GL 390 px keyboard test passed the two-way doorway
and actual stair. Cold Continue from the K stair restored the exact
saved position and heading/pitch. The final render-only rail cheek was
checked in an additional desktop doorway loop. The 390 px run is not a
touch, Safari or device performance certification.

## L and J follow-on, loopback only

`?qa&central-street&central-east-k&central-east-l` opts into the separately
documented Rautatientori-side L wind lobby, not an alternative exit marker
at K. The same actual K1 group and north balcony serve both approaches.
The rendered lower roof keeps the narrow slot dry. Only L's own slope
and rear well use the measured private tile elevations; there is no
global terrain adjustment, deleted building, or change to its sidewalks.
In the original packed walk the innermost sill and ground differed
about 10.5 cm. A transverse fit across the top stone treads reduced the
final 390 px keyboard threshold change to 3.79 cm inward and 1.85 cm
outward. The 43 ordinary checkpoints include the actual −22 m platform,
then a return to real street grade (about 4.00 m on the selected bit of
pavement, not the 4.216 m nominal centre of the sill). All 448 captured
street frames kept actor groups visible, with no main-depth clear,
automatic heading/pitch change, WebGL error, or separation replacement:

```sh
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --joint \
  --central-east-l --door n189440704 --width 390 --require-depth --require-state \
  --waypoints qa/central-asematunneli-l-waypoints.json
```

The additive flag `central-east-j` is distinct from the L flag and requires
K's upper balcony binding. It keeps J's one internal bronze well, dual
moving belts, and walkway around the parapet. The railway south arch’s
shared staged floor is entered through two documented *railway station*
leaves, not two more Metro entrances. Narrow visual cut-outs match those
same two leaves. All roof silhouettes, sculpture, fanlight, other
street doors, wings, archived building records, and nearby railway
platforms stay untouched. The room and the last shallow treads are
fitted to sources, not a new physical site survey. The Railway Station
operator lists the separate exterior lift for step-free Metro access;
this staged J does **not** operate or advertise one and does not simulate
entrance hours or the commercial concourse beyond this walk.

A ray through each opened wood bay tests both formerly opaque
landmark layers; rays through the central closed panel and exact upper
arch still hit. The outer station bounds are identical. The two
approaches share one J/K1 room and both walk to its actual stair and back
at 15/60 Hz in unit fixtures. In the ordinary desktop browser, J West
also walked from unmodified Kaivokatu paving into the south arch, around
the bronze parapet and into the one K1 concourse, then returned to the
same street. That shorter 18-waypoint loop retained the exact road,
timetable, fleet and separation objects as its clock advanced 55.59 s.
The jamb transitions measured 3.68 and 3.50 cm with zero automatic
heading/pitch change, and 412 sampled surface draws saw zero hidden
actor groups or main-frame depth clears. This proof stops in K1 and is
not yet a complete J platform round trip. The other real leaf has
rendered contact and ray verification, not that browser replay.
The separate photo-based stone, glazing and wayfinding polish uses
render-only geometry after the collision index is built. The tracked keyboard receipt runner supports both levels of proof:

```sh
python qa/metro_railway_hall.py "$LOCAL_ORIGIN" west --short --out private-captures
python qa/metro_railway_hall.py "$LOCAL_ORIGIN" east --out private-captures
```

No verified part of J or L changes the
separate lower east Metro bank or connects the alternative railway floor
to an invented corridor. All local captures use the private 16-station
archive, not a candidate for production. Physical touch, Safari, lift
access, street opening hours and the missing east-lower connector are
unverified.

## Native city renderer for the actual railway entrance pilot

Retaining the same city and traffic objects is insufficient by itself: the
previous renderer drew the walk in a separate perspective scene below street
sight. For the actual J south railway leaves, the narrowly scoped native
preview hangs the existing Central platform, bore, Metro vehicles, waiting
passengers and displays inside the regular city frame. The measured street
leaves, railway stairs, K1 corridor, upper A gallery and lower Compass bank
keep their existing geometry and contact. A behind-the-facade east lining
ends before the protected railway shell and the platform configuration
is not rebuilt. The historical direct lower east bank remains closed.

The admission query is loopback-only, after a real crossing and only with
both original railway leaves on their shared mounted group and contact.
It does not change K/L, Metro Ride, tram travel, normal published mode,
source city data, or a passage resumed separately from the street.
Do not treat this opt-in as production activation, evidence for a lift,
or verification of all Central architecture and street entries.

Use the archive-pinned private relay; the final fixture is never a public
release:

```sh
python -B qa/metro_railway_hall.py "$LOCAL_ORIGIN" west --joined-pilots \
    --native-depth --quality 2 --width 1320 --out private-captures
```

The gate checks actual native city rendering and original perspective,
including High optics depth, from outside through the real west leaf,
the upper and lower halls, and the original `−22 m` platform, then back
out to the original Kaivokatu sidewalk. It records counters and world
state at each physical milestone, but only the complete same-leaf walk
in both directions qualifies. An older state-only browser pass cannot
replace this test.

### Exact strict J west result

The desktop High 1320 px keyboard test passed on Apple M1 Max Metal.
It used the existing Central west J railway leaf (n315279614), K1 and the
upper A balcony, the original `−22 m` platform, then the very same J leaf
and original Kaivokatu pavement. There are 48 ordinary input milestones.
All 13,005 measured perspective draws were the original city Stage and
camera with the High optics depth target. In all 12,174 indoor draws the
original Central room was present in that same frame. There were no
foreign or separate Metro scene draws, original street actor suppression,
default depth clears, scene/logic resets, camera turns at the thresholds,
clock divergence, or browser errors. Observed seams were 3.682 cm inward
and 3.280 cm outward. The final exact public pavement point was
`(−250.473, +4.150, −95.702)`. The raw log begins with each durable
waypoint receipt and ends with the complete round-trip receipt.
Its SHA-256 is
`568c332de552b41361b96aa5082118efb11b675689a6a809810be3c08aa4d91c`.

The test is bound to archive
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`
and source runtime `3415c43f6db4dba8186f39c26279f1e3e3c0d1fb`.
It is a prototype result for the west J leaf, not the separate J east
threshold under strict depth, A/B walk, every door, touch, cold Continue,
visual design approval, staged production or a rollout.
