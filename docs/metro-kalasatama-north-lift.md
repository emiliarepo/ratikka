# Kalasatama A: a first real north lift

Private QA only, with both `kalasatama-street-a` and
`kalasatama-north-lift` on loopback and the reviewed 16-station city
archive beginning `94502ad0`. No replacement city pack or change to the
stair-only default. This is one step-free modeled route, not accessibility
signoff for the whole station or a real-world live lift availability feed.

## What the real layout supports

- The [7 November 2026 HSL station plan](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kalasatama_865x1180_07112026.pdf)
  shows stairs and a lift at the Hermannin rantatie station building,
  separately from the lifts next to the C/D stations in REDI.
  [HSL's 18 November indoor routing edit](https://www.openstreetmap.org/changeset/192127616)
  is more useful than the pictograms for the two separate shafts and the
  route between them. From the real A street hall each branch reaches a
  two-stop lift marked levels 0 and 2. The north lift is
  [n12618371531](https://www.openstreetmap.org/node/12618371531), with
  [level-0 aisle](https://www.openstreetmap.org/way/1362863887) and
  [level-2 aisle](https://www.openstreetmap.org/way/1362863896) connected
  to [north deck door](https://www.openstreetmap.org/node/12618371547).
  Each approach enters from west in the station's rotated frame; there
  is no reverse/through-car entrance or intermediate level. On the
  physical deck this is westbound H0026. The separately mapped south
  lift [n12618371529](https://www.openstreetmap.org/node/12618371529)
  has its own [0](https://www.openstreetmap.org/way/1362863886) and
  [2](https://www.openstreetmap.org/way/1362863892) approaches to H0027;
  it is **not** playable in this pilot. For that future fit, the mapped
  south shaft is at (u −22.582, v −2.821). The outer upper approach
  turns west past (−24.512, −2.851), then toward the separate deck
  door (−24.574, −5.876). Keep that route beside, rather than over,
  the south stair's treads and preserve its independent H0027 heading.
- Helsinki's [rail accessibility study, p. 30](https://www.hel.fi/static/hkr/helsinkikaikille/koulutukset/esteeton_raideliikenne_.pdf#page=30)
  shows an original Kalasatama lift with glazed sliding leaves in a
  full-height metal mullion system, a stainless threshold, call plate by
  the frame, glazed car enclosure and overhead directional sign. The
  [City wayfinding study, p. 15](https://www.hel.fi/static/hki4all/esteettomyyslinjaukset/liite1_241115.pdf#page=15)
  also shows tactile markings and a dark tiled hall at the lift. The
  photos do not identify north versus south, nor verify the contemporary
  finish or measured cab dimensions. The local render uses that visible
  station family, not a copy of Ruoholahti's solid through-car.
- The [23 November 2026 operator notice](https://kaupunkiliikenne.fi/kalasataman-metrokatko-2027/kalasataman-metroaseman-hermannin-rantatien-portaikkojen-valinen-yhdyskaytava-suljetaan-pysyvasti/)
  and [HSL's 24 November closed-access mapping](https://www.openstreetmap.org/changeset/192400309)
  supersede the old elevated connection. Only street level connects the
  two banks. Exterior B remains unverified, separate Hermannin
  crosswalk closure is unchanged, and neither REDI route is included.

## Fit and support

The exact EPSG:3879 projection puts the north lift node at local
**u −23.684 / v −23.388** (world x 1724.099, z −1970.063).
The two west aisle bends are about u −24.705 (grade) and −24.452 (deck);
the real deck door is u −24.451 / v −20.552. Fit the leaf at u −24.30,
keeping a small clear shoulder between the stair landing and glass
wall. The modeled shaft center is displaced 0.164m east of the source
point; nominal cabin depth 1.56m, leaf opening 1.16m and ride time 8.6s
are gameplay fits, not documented as-built specifications. The car
serves game ground +3.741m and the exact native deck +13.300m. Both
landings have the controls and active parts on their real sides; the
closed old gallery gets no call, standable floor, or override.

Board and disembark physically. The same native city, view, traffic and
Metro timetable keep running; the cabin supplies only vertical motion
to a genuinely enclosed rider. The landing and car leaves share one
cycle and shut before movement; calling an empty car never moves the
walker. Save/Continue is supported in the fixed lobby but never on the
moving cabin or an elevator threshold with unsafe restoration. No real
auditory chime recording, detailed equipment ID or finish claim.

## Checks

- `npm run build && npm run typecheck`
- `RATIKKA_KALA_ARCHIVE=/path/to/reviewed/archive node --test tests/metro-kalasatama-{north-lift,north,street-a}.test.mjs`:
  both physical directions through the lift in the ordinary journey
  contact model, actual platform direction, native static mesh raycasts
  through closed and opened doors, unchanged packed seams and closed
  level one. Lift motion uses smooth and irregular CPU tick intervals.
  Both retained stair routes are also checked with the lift both off and on.
  Whole Metro CPU suite including the final shaft-volume check: 263
  passed, 70 optional fixture skips, zero failures.
- `python qa/metro_kalasatama_north_lift.py http://127.0.0.1:PORT`
  for a single ordinary Explore hardware witness from the A north
  sidewalk to H0026, including empty call and occupied upward ride
  (not a second repetitive manual descent).

The browser run passed on private `1b6203a`, Chromium / ANGLE Metal
(Apple M1 Max), 1320×820 on High graphics. Ordinary Explore from the A
north pavement reached 14 keyboard checkpoints, called the empty car
without moving the walker, rode up on 654 sampled poses, and reached
the native H0026 westbound boarding edge with a scheduled Tapiola train.
The whole 9.559m ascent was continuous (largest sampled rise 3.0cm),
with no camera angle/pitch change or horizontal position reset. The
street threshold moved 3.67cm with no view jump. All 2,491 sampled
native Stage draws retained the surface actors; 2,334 also drew the
nested Metro actors. No separate Metro scene, explicit depth clear,
reload, or JS/shader error. The only absent optional request was
`vehicle-mark.json`. The browser descent was not repeated; CPU contact
tests cover it.

The browser stills exposed a geometry issue that centre-line footsteps
didn't: the old 2.4m-thick REDI pavilion brick reached right into the
glazed cabin at street level. The nearby brick return and an overhead
lip also intruded. The final private fit retracts just those small
sections, only with the actual north lift mounted. A shaft-volume
raycast first reproduces the intrusions in the original mesh, then
checks all heights and a vertical grid in the corrected mesh. The
original exterior face and packed rail positions/indices are unchanged.
This visual-only wall fit came after the browser ride. The earlier
station ground/cab screenshots are not current visual evidence.
