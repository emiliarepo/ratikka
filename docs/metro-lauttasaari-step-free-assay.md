# Lauttasaari step-free: one real Otavantie incline isolated for clearance

The verified `ceec20d` and combined `e9037366` donor have byte-identical
`src/metro/west/lauttasaari-street.ts`
(sha256 `7c67b777c9ee814c7e8c8db8461eb2bbf1fbb44db292d536c881c0b45930b529`).
This supplements [their same-world stair proof](metro-lauttasaari-open-world.md)
against immutable city revision 94502ad0. It neither registers a new door
nor changes the street portals, original terrain/collision, existing
stairs, platform, tracks, trains or other lifts. No browser exposure or
step-free gameplay pass is claimed.

## Actual public routes

The [HSL station diagram dated 10 August 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/lauttasaari_865x1180_10.8.2026.pdf)
shows two independent halls and a shared island. The
[station owner](https://www.lansimetro.fi/asemat/lauttasaari/) lists those
two street entrances, and [the accessibility page](https://www.lansimetro.fi/asemat/tietoa-asemista/asemien-esteettomyys/)
describes pairs of lifts corresponding to triples of escalators. One
car per group has emergency capabilities, not a distinct public door.
There is no evidence of a separate, direct **outdoor** lift pavilion on
either end. The two steel doors in the B glazing belong to the station.

| Public approach | Level sequence and actual cars |
| --- | --- |
| A · Gyldénintie 2a | Public pavilion street floor 0 → two **vertical** cars, `n4818173320` and `n4818183522`, to the intermediate −1 A ticket hall. Their projected axes are (−3848.048, 1209.874) and (−3846.238, 1210.201). Walk via `w489587028` or `w489587027` toward a separate pair of **inclined** cars `w489587022` and `w489587023`. These link −1 to the shared −2 island via separate platform-level connectors `w489587021` and `w489587020`. In plan both inclined tracks have about an 11 m run and each has roughly an 18 m flat connector. The as-built HSL levels and the small above/below same-XY vertical cars take precedence over the high-level 2009 project description of direct street-to-platform lifts. |
| B · Otavantie 9 / Kauppaneuvoksentie | The independently accessible street rotunda opens into B's ticket hall at street level 0 in HSL. The two **inclined** cars `w489587014` and `w489587015` descend directly to −2; their upper end is tagged −1 in the indoor OSM model because its reference is the adjacent, higher mall floor. There is no intermediate station stop inside either car trip. Parallel protected level connectors `w489587016` and `w489587017` lead to the original east platform lobby across `w1085763041`. |
| Lauttis mall | The upper west/east urban doors connect to the mall concourse above B via the independently mapped paths in the stair proof. This is **not** an additional station letter or the B incline itself. The [mall facilities page](https://lauttis.fi/fi/palvelut/) says there are accessible lifts between its floors, but does not locate a lift on our particular upper-to-B path or identify its controls. The [mall's published general hours](https://lauttis.fi/fi/missa/) are ordinarily 06:30–23:00 Mon–Sat and 09:00–23:00 Sun; neither exact mall-door schedule nor through-access outside those hours is established. Do not gate B's independent Metro street door on mall hours or silently enable a mall parking lift or `n14431253795`. |

The [30 October 2017 Länsimetro/CJN architectural signage drawings AR 1335_209 OPA](https://testbed.hel.fi/wp-content/uploads/2021/05/lauttasaaren-metroasema.pdf)
reproduce real door handedness and add an important vertical cross-check.
Sheet 1 labels A's upper pavilion +3.40 and shows the pair of cabin doors
opening into the west vestibule (on the right when entering). Sheet 3
labels the A ticket hall **−5.60**, explicitly distinguishes the vertical
cars from the lower pair of inclined cars and draws the bent connection
between them. The 9.00 m sheet-to-sheet storey difference is **6.18 m less**
than the verified gameplay A stair's 15.18 m rise; an absolute datum
shift cannot fix that. A step-free extension must repair that hall depth
and recheck both flights, not twist a real lift to meet −11.65. Do not
regress the presently playable foot access. Sheet 2 labels B +4.20 and
shows the head doors facing the main hall beside the three escalators;
the game uses +4.69 so the retained world pavement still meets the door.
The published PDF supplies sheets 1–3 of 7, not the missing platform-level
architectural section. The B fit below is therefore a measured game
envelope, not approval to override its depth or survey the lower door
frames from an inset.

The [architect's account](https://www.helinco.com/en/civic-identity/western-metro-lauttasaari-station)
confirms that the east rotunda's inclined lift and escalator shafts pass
under the street junction. The [operator's photo of the top B hall](https://www.lansimetro.fi/wp/wp-content/uploads/2024/01/lauttasaaren-esiintymispaikka.png)
shows the two side-by-side upper doorframes to the **right** of the
escalator bank facing into the same hall. [Its platform-facing B photo](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39589119641_f8b6a00784_o.jpg)
shows the separate long glazed landing corridor behind the shared lobby
front, not a lift door opening directly from the escalator toe. The blue
diagram volume and mapped walks constrain their opposite-end route, not
millimetre-scale sill/leaf set-backs. The [owner’s depth discussion](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/)
confirms a platform about 25 m below sea and 30 m below street. The
−25.00 m deck and +4.69 m street-linked B hall used here match the exact
game surfaces. The B cabin geometry is a game fit, not a calculated
building-survey elevation.

## Independent first fit: far-right B car

Station `1000118`, OSM `w489587015`, not the adjacent car
`w489587014`, A discharge, staff access or the mall. Order from ordinary
B street ingress:

1. Existing original Otavantie pavement and verified B doorway (packed exposed setts +4.734 m immediately outside; the existing bounded vestibule, not bare terrain, supplies the +4.69 m sill) →
   pocket in the same B hall via `w489587007` to n4818173295
   (−3642.5105, +4.69, 1120.1729) →
   1.815 m side approach `w489587009` →
   upper cabin estimate n4818173298 (−3644.2164, +4.69, 1120.7937).
2. The opposite-facing lower end, n4818173301, is at
   (−3677.9991, −25.00, 1131.7514). That is 35.515 m in plan,
   29.690 m down, about 46.29 m along the fitted incline. The top
   entry faces back up into the rotunda; the bottom opens the other
   way into the protected ramp-free walkway. Exact door widths,
   machinery angle and levels at the track end are not in the photos.
3. The distinct **level** `w489587017` extends 18.388 m to
   n4818173302 (−3695.2255, −25.00, 1138.1820), then the documented
   transverse lobby turns towards the held original B apron via
   n4818173300 (−3694.0265, −25.00, 1141.4710). Existing solid casing
   begins to obstruct at about (−3693.079, −24.69, 1143.306) on the
   body trace. A first reproducible supported stop on the unchanged
   apron is at (−3693.2024, −25.00, 1143.7251). Face ownership is the
   B station approach, not the apartment shell or an original rail.
4. A future build needs a real car-head cut and bounded joined lower
   pocket: current top flat floor supports the 1.815 m approach through
   the head but crosses the slope entrance (first tested hit near
   −3644.501, +4.69, 1121.160). The unmodeled distinct 18.388 m path
   has 0/185 floor samples at the correct height; adding a floor alone
   would still end in the lower casing. Patch only the exact owner
   apertures, seal the opening when the car is elsewhere, and keep
   the original B escalator going through the broad shared lobby.
   The indexed archive surface identifies the packed mall façade
   `b793163` above the head; retain it and pass the bounded
   existing B shell treatment, not a new open world mask.

The 5 cm CPU sweep reads both immutable running rail centre lines at
matching heights. Minimum distance from the tested B2 route to either
centre line is 5.5486 m. Reserving 1.24 m for the enclosing gallery,
half the 3.2 m M300 width and another 0.20 m leaves over 2.49 m; this is
a conservative geometric feasibility check, not a train/dispatch replay
nor a survey of the subgrade walls. A separate unmounted car fixture
checks two distinct facing planes, a rider's relative position during
actual X/Y/Z travel, no presentation from a wrong deck or jamb, empty
calls without rider assignment, doors sealed mid-run and reverse motion
at 15/30/60 Hz. The enclosure and stop timing are fit values only.

The HSL A approach falls behind a different wall: the two pavilion lift
nodes are supported upstairs in the authored stair build, but projected
lower −1 exits aren't in the existing hall surface. Do not share B's
mechanism or assume A can be reached by riding a single car. Preserve the
verified A walk and all unrelated lift paths while A receives its own fit.

```sh
npm run build && npm run typecheck
LAUTTA_LIFT_CITY=/path/to/94502ad0/city node --test \
  tests/metro-lauttasaari-lift-fit.test.mjs \
  tests/metro-lauttasaari-street.test.mjs
```

## Isolated far-right B runtime candidate (not a release)

The assay above describes the unchanged source geometry before mounting.
The successor uses an independent `w489587015` cabin and only its own
upper door/pocket, the lower `w489587017` bend and a bounded apron
opening. Existing foot lanes, A, mall portals, rail geometry, original
city and other owners are not changed. No historic A height is adjusted.
The private launcher requires `?qa&lauttasaari-street&lauttasaari-incline-b`
on loopback and the exact city revision above. Enter using normal
Explore on foot and the original B street door; use the car's ordinary
`E` prompt. It is not an additional street start, landing or portal.

The platform, both rail services and original outdoor game/traffic are
retained in one original Stage, with that Stage's depth. No fullscreen
Metro scene or fallback egress is allowed for this session. Rider
support adds one bounded signed carriage displacement per physical tick;
it does not set position to a floor, steer, or alter pitch. The sea
fragment cut is restricted to the inside of this dry inclined shaft
and does not touch sibling/adjacent world volumes. Only the coincident
shaft/landing doors open. Do not treat the cabin yaw, shape, fit
margins, or inferred lower floor as millimetre survey data.

The exact archived-geometry suite tests actual support and collision on
both directions (15, 30 and 60 Hz), including the original B walk and
same-level apron, and separately checks the cut at the centre, outside
the sides, above/below, and at both ends. Run the loopback-only
`qa/metro_lauttasaari_incline.py BASE --shots DIR` for ordinary browser
proof; it rejects changed scene/traffic/service identity, separate
perspective render, depth reset, suppressed outdoor actors, sudden
position or camera jumps, and an incomplete same-door street return.

The original rotunda still needs close photo matching. In the first
matched approach, daylight and outdoor geometry show around the moving
car's leaf/jamb at the sea-plane moment, even though the ride remains
supported. This is not acceptable visual closure. Before release, the
moving leaves need enclosed reveals and the shaft floor/soffit joints
need matched close views against the real `w489587015` landing. The
other B car, A lift sequence and mall step-free hours remain out of
scope regardless of this one candidate's technical result.

### Separate optical derivative

The matched runtime above is retained intact. At the near-sea moving
position (+0.094 m floor; +1.62 m eye), an independent 5 mm ray sweep of
its actual cabin mesh showed uncovered bands at lateral −725 to −680 mm,
0 mm, and +680 to +725 mm on *both* nominally closed ends. The two broad
side bands match the daylight in the capture. The optical derivative
adds fixed stainless reveals outside the existing clear opening, and
makes the opaque leaf edges overlap in projection at staggered depths.
The same mesh test now sees no direct light paths through the moving
panels, on either direction of travel. The upper and lower landings
still each open only their own signed end, and all archived foot/car
tests retain the same physical course and rail clearances. This is
mesh/CPU verification of the specific visible cause, not a second
browser pass or approval of the station's wider art.

### Strict first browser receipt and correction

The original exact browser candidate `6b248e0` made one complete ordinary
pavement → far-right car → original island → same car → same pavement
loop at High / Chrome Metal M1 Max. The retained Stage recorded 9,845
perspective frames with its rail/platform group, no separate rendering,
depth resets or hidden city actors, identical Metro and surface clocks
at the observer samples, no loading, and doorway steps of 0.03667 m
and 0.03517 m with zero involuntary yaw/pitch. Nonetheless, the run failed
and is *not* an end-to-end pass: the actual sea cut used a terrain-only
`worldPos` identifier, which failed real Three WebGL fragment compilation.
Its rAF samples also bounded screen display intervals, not simulation
steps, producing a 0.232 m aggregate in a delayed frame.

The follow-up uses `vSurface` from the real sea shader vertex stage's
model/world transform, retaining exactly the same bounded aperture.
The shader-assembly test requires the varying to exist before its
injected use and repairs no global/city tide mask. The updated observer
measures the carrier callback and pose per actual physics tick, checks
the expected signed motion at 1.6001 m/s and demands zero unintended
camera adjustments and almost-zero rider/mesh or tick-to-tick
residual. Use `--shaft-only` to test actual GL link, native depth and the
first sea-plane crossing from the true entrance, without redoing the
platform ride. A good short receipt does not retroactively turn that
failed first full run into a full exact pass.

Corrected source `1e6281a` passed the focused hardware check from
ordinary Explore through B to −0.700 m, crossing the actual +0.20 m
sea plane. Chromium/ANGLE Metal on M1 Max reported a linked sea program
with the exact `vSurface` clip and no shader or page errors. All 1,344
measured frames drew the original Stage and native underground group,
with no separate scene, depth clear, hidden actors, loading or clock
split. The 1,036 measured physical ticks (904 moving) peaked at 0.02026 m
per 16 ms. The measured rider residual and yaw/pitch changes were zero;
the carrier/mesh difference stayed below 5e−13 m. Matched views at and
below the sea-plane window show no water or outside light through the
cabin leaf/jambs. This does not validate the revised branch's entire
lower-return browser round trip, the B hall's overall appearance, the
other car, A accessibility or the mall.

### Full corrected route receipt (private; recorded after the focused witness)

The corrected `1e6281a` behavior passed one exact-archive full High /
Chromium Metal run using ordinary Explore, arrows, W and E, without
writing avatar pose. The trace went from the original Otavantie pavement
through the real B rotunda and this independent far-right car to the
unchanged −25 m native island, then back through that same car and out
the same public doorway onto the original paving. The in/out doorway
steps measured 3.67 cm and 3.08 cm with no yaw/pitch change. Original
Stage, city, scene, camera, timetable, fleet, roads, separation, and
Metro service objects were retained, with no scene fallback, loader,
depth clear, hidden-city actor frames, or clock gap across 9,821
original Stage and rail-group render calls.

The instrumented original sea shader linked with its exact bounded cut
during both passages. Visually inspected captures above and below the
sea-plane region showed no water or outside light in the cabin in
either direction. The 7,366 carrier ticks (6,845 moving) covered
+4.69 m to −25 m both ways, at most 2.560 cm in a 16 ms step; rider
residual, yaw and pitch were zero with mesh agreement below 5e−13 m.
The run emitted no shader or page errors and returned exit 0. The
failed original exact attempt is preserved separately (raw log SHA-256
`243502a4dc40bc301e04b5bbc66de43379993a24a3feb0c156486f94dec8ed8b`);
corrected complete trace SHA-256
`167dcaa413c6e9b18b9a6d07b61a6afc70c920b2274c3a3e11f0b452024575c6`.

This adds an observed movement mode at the existing B entrance, not
another public door. The plain protected landing and ticket-hall
appearance have not passed the station fidelity gate. Adjacent B car,
A lift groups, mall accessibility/hours, any combined build and
production remain outside this receipt.

### Private combined CPU intake

This independently verified far-right B approach is separately enabled
on the exact private aggregate with simultaneous Siilitie A/B. The B
owner is latched only from the original registered Otavantie B threshold
with a mounted carrier; A, old B stairs without the carrier, mall
entrances, unrelated stations, and a menu start do not acquire that
native render path. The existing Aalto, Hakaniemi, Kamppi, and Siilitie
modes keep their own renderer gates and roles.

The donor incline, stair/hall fixture, weather shader assembly, and
hardware harness were copied byte-for-byte. The combined guards show
that the existing B building cut, its original rendering triangles and
decoration predicate, ordinary Ground/road/rail fields, both shared
island joins, original doorway positions and station room planes do not
change. The donor adds exactly one ~1.19 × 2.02 m upper-pavilion
terrain-render polygon for the existing lift-head pocket; it does not
flatten a loaded floor or modify packed shell/terrain/city assets.
The independently bounded incline sea volume contributes one nested
`vSurface` fragment. Removing that block restores the previous composed
sea shader bytes. No adjacent cabin, exterior hall, far end, or global
water-plane cut was added.

The full physical Metal measurements above are the exact donor witness.
The combined overlay was checked against the exact frozen archive and
stock Metro suites without repeating its completed full hardware trip.
Only ordinary B-origin far-right use has that field receipt; separate
cross-access from the A stairs or trains, cold lift checkpoint recovery,
further aesthetic/accessibility work, and production are not qualified.

The aggregate passed 253 exact-archive checks and all 26 independent
old-stock checks, with zero skips or failures. Its stamped localhost
overlay also passed the read-only role/vendor preflight and all 560
static/literal-dynamic browser module imports.
