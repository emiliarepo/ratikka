# Kamppi east step-free candidate: KP-030-H / H72153

This is one local E↔M fitted car for the exact archived private world.
It is not a full terminal, a surveyed accessibility certification, or
a claim that all real lifts are working in the game.

## Evidence and eligibility

- The [operator and City][city] identify the east Metro lifts on E,
  between the commuter-terminal frontage and supermarket. [HSL October
  2026][hsl] locates the vertical connection by the commuter concourse,
  separate from the Gekko inclined bank and the two west health-centre
  shafts. The [Metro operator’s design manual, p. 13][wayfinding] uses
  Kamppi as its example of why the D step-free route, the opposite
  A–C step-free route and the stair/escalator route must stay separate.
  The [shopping centre][landowner] independently places the intercity
  escalators on the opposite side of E from the Metro's Gekko stairs.
  [The original designers][betoni] identify the Metro and K
  passenger spaces as separate levels. The [City accessibility
  inspection, appendix 6][accessibility], describes the **terminaaliin**
  pair as through-cars, dark landing tiles and a shared call box. The
  900 mm width in the separate **Metroasemalle** entry is not a measured
  width of the selected east door.
- The October 21, 2026 OSM public mapping edit identifies the car
  [H72153 / KP-030-H][osm] alongside [H72152 / KP-040-H][neighbor].
  It marks both M/K/E, not a parking level. Way w560472488 describes
  the same arrival side on E and M, and w1570494567 the separate K
  side. The [independent 2024 ride log and public stills][ride] show
  these exact labels, both steel doors around a central call pillar,
  and the 25-person/1,900 kg plate. It is not the escalator, mall shaft,
  parking shaft, real opposing K landing or the western lift. The
  latter does not fit the native island without more lower-room evidence.
- The geometry reuses the independently aligned Narinkka-axis fitting.
  East shaft E/M mapped centre is local (−91.42607, 21.13686); the
  adjacent inactive shaft centre is (−94.35404, 21.17378). The E path
  continues west from the thoroughfare shared with the existing D route,
  then turns toward the M/E side; it never walks down the Gekko bank.
  The marked K side is physically different and remains closed in this
  pilot. Cab and clear aperture dimensions are bounded fit estimates;
  none are represented as contractor measurements.
- The [transport engineering cross-section][madrid] gives E +9.80,
  K +3.50 and M −13.50 in the historic drawing datum, a 23.30 m E–M
  difference. The frozen game’s unchanged D/E floor and existing
  island are +10.335 and −15.00. The lift uses those actual playable
  levels; do not move the street, rails, or stair combs to align to a
  differently dated floor datum.
- The selected M landing is inside the unchanged native island, more
  than 5 m from any existing obstacle near the selected shaft centre.
  The fit rejects narrower or shifted decks; an individual fit must
  not move the cabin to a more convenient place just to pass.
- The two served doors open only at a real landing when the car is
  present and fully stopped; the floor physically moves with the rider.
  The actuation does not reposition their X/Z or view. The K rear
  remains locked/unadvertised; no occupancy, pathing or save can land
  there. Movie references, screenshots and privately archived data are
  not included as game assets.

## Private acceptance

Against frozen city `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`,
node tests pass both directions at 15 Hz and 60 Hz, preserving A–D,
rejecting the guard at K, the rear/jamb and the passive neighboring
shaft, and leaving a passenger outside when the central pier calls
an empty car. The frozen-city + existing Central/Kamppi suite passed
121/121, no skips; strict browser/tool build and typecheck passed.

The High-quality loopback browser test used ordinary Explore to enter
D from Narinkka pavement, walked the E-level hall, rode H72153 down,
stepped onto the existing platform, reboarded and rode up, and walked
out of the same D street door. The native simulation observer measured
25.335 m each way (1,291 down and 1,289 up advances, about 20.657 s
including door delays). Neither horizontal position nor view angle
changed during the rides. Street transition distances were 3.67 and
4.00 cm between adjacent rendered frames, with no forced rotation,
312 native street render samples, no hidden street actors and no depth
clears. Stage, City, scene, surface camera, fleet, roads and Metro
service were the same objects at all four checkpoints, with both
clocks synchronized and advancing 160.82 simulated seconds throughout.

The paired light-colored steel facade, central call plate, and yellow
sill are reference-backed approximations. The public corridor's shop
fronts, bus frontage and ceiling/material layout are simplified; this
is a route pass, not approval of photorealistic interiors. The second
car, western shafts, and historic K through-stop do not operate in this
candidate. It was not pushed or published.

[city]: https://www.sttinfo.fi/tiedote/70092746/kampin-metroaseman-lippuhallin-hissit-poistuvat-kaytosta-5-helmikuuta?lang=fi&publisherId=60577852
[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/Kamppi_1730x1180_01102026.pdf
[betoni]: https://betoni.com/wp-content/uploads/2015/10/BET0502_s48-57.pdf#page=3
[accessibility]: https://www.hel.fi/static/hki4all/alueelliset/Liikekeskusta_low.pdf#page=82
[osm]: https://www.openstreetmap.org/node/3044084671
[neighbor]: https://www.openstreetmap.org/node/14307369039
[ride]: https://www.youtube.com/watch?v=0PFBuo7Lxx8
[madrid]: https://crtm.es/media/ov4jdg02/promoteo_julio_2007.pdf#page=72
[wayfinding]: https://kaupunkiliikenne.fi/content/uploads/2024/05/Metron-staattinen-matkustajainformaatio-suunnitteluohje_www-1.pdf#page=30
[landowner]: https://www.kamppihelsinki.fi/en/arrival

## Independent native-depth gate (private experiment)

The physical H72153 donor above proves normal motion and correct E/M
door behavior but watches street render only. Below the narrowed D
street sightline it uses a legacy independent Metro perspective. It does
not certify native depth in E, during E↔M, or at the existing island.

The separate `kamppi-native-depth` flag is bound to the unchanged exact
archive, the true mounted H72153 and its D-origin walk. Existing west
A/B/C start logic, normal Ride/Continue, rails, stock, E/M geometry and
all closed K/other-car routes are unchanged. The exact Kamppi room and
live Metro assets are composed into the original Stage and restored to
their owners after drawing. There is no replacement perspective or
fallback independent render for that D-origin visit. The original sea
material at +.20 m excludes only the selected cabin's actual footprint
and the part of the original Gekko escalator air volume it intersects.
There is no cut of terrain contact, the west bank, the paired idle car,
the −15 island or K.

Before any acceptance, the ordinary D→E→H72153→M→D route must record
original Stage, optics depth, fleet visibility, clocks and actors in
each distinct phase. CPU ownership, stock and scope checks are not a
substitute for the browser or for viewing the cab, corridor and island
captures.

    python3 qa/metro_kamppi_east_lift.py http://127.0.0.1:PORT --native-depth --out .local/captures/kamppi-native

### Strict round-trip hardware receipt

The exact experimental source `3203455` passed the full ordinary
1320 px High Chromium/Metal D→E→H72153→M island→H72153→D pavement
round trip. On the unchanged 16-station archive, 10,212 perspective
draws all used the original Stage camera and depth. Of these, all
10,046 inside draws also included the borrowed original room and
Metro actors. Counts by phase: 82 starting street, 634 D threshold,
6,626 E hall, 1,057 down in the moving car, 513 M landing, 153 original
island, 1,063 up in the moving car, 84 returned street. No separate
Metro perspective, foreign main perspective, hidden original road
actor group, depth clear, emerge, identity/clock mismatch, or shader
or page errors. Both D seams were normal movement (3.700/3.558 cm,
zero yaw/pitch change). H72153 traveled 25.335 m in each direction
without horizontal or angular drift across 1,285/1,288 measured
simulation steps. The complete route retained 163.812 simulated seconds
of the original city clock and returned a little over 2 m outside
the actual D threshold.

The selected E hall still shows the signed route and opaque fitted
enclosure. The moving car capture straddles the +.20 m world sea plane
(foot +.273→+.146 m) without visible water or outdoors in the selected
view. The open M landing shows continuous tile and the original
platform with visible passengers. Narinkka return shows the original
pavement and outdoor city. This still does not prove passing-stock
visibility in that frame, rain/night, Safari/iPhone, north/west
lifts, K or accessibility certification, or any public deployment.
