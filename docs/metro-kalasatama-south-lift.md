# Kalasatama A: separate south lift to H0027

Private loopback only. The exact existing 16-station archive and
`?qa&kalasatama-street-a&kalasatama-south-lift` are required. The north
lift still uses its own switch. Neither car adds an entrance or authorizes
exterior B, REDI C/D, or the old raised gallery.

The [HSL indoor routing edit](https://www.openstreetmap.org/changeset/192127616)
and 12 December frozen OSM extract identify a distinct south lift
`n12618371529` at local u −22.582, v −2.821, serving levels 0 and 2.
Grade way `1362863886` runs from the existing southern A hall near
(−24.827, −10.594) along its west side to the shaft. Upper way
`1362863892` turns west at (−24.512, −2.851), then past (−24.550, −4.693)
to the existing south deck door (−24.574, −5.876). The
[City accessibility photographs](https://www.hel.fi/static/hkr/helsinkikaikille/koulutukset/esteeton_raideliikenne_.pdf#page=30)
support a glazed sliding car and metal framing, not these current cab
dimensions. The west-facing jamb, cabin and shelter are a scoped fit, not a
survey. The original grade (+3.741), eastbound platform (+13.30), and native
track/stop for H0027 remain exact. The
[26 November closure](https://kaupunkiliikenne.fi/kalasataman-metrokatko-2027/kalasataman-metroaseman-hermannin-rantatien-portaikkojen-valinen-yhdyskaytava-suljetaan-pysyvasti/)
still requires connecting between decks at ground.

The original REDI glazing plane at v≈−4.3 and +9.9 m return/soffit,
plus a strip of its outer slab at u −22.31 to −21.76, intersected the
mapped path and ascending shaft. The test first reproduces the actual
blocked glazing, then checks the same points with the narrow installed
opening. Its original outer brick face and upper glass/mullions remain,
as do the rail/sleeper triangles and color attributes after the slab range.
The hall ceiling (+7.19) and a stair turning land (+8.52) also crossed the
cab's travel inside the new enclosure: 25/25 sampled rays hit the ceiling
before the fix, and 20/25 hit the land. The ceiling/finish get a cut around
only the cab envelope, and the actual land ends before the west jamb while
retaining its normal stair turn and matching walk support. No global
terrain cut or collider removal is involved. The car uses the existing
physical action and vertical support; each car keeps its own state. The
original A doors share one scene-owned component.

Compile and typecheck passed. With both `RATIKKA_KALA_ARCHIVE` and
`RATIKKA_METRO_PRIVATE_PACK` pointing to the exact local archive root, the
north-lift, north, street-a and Itäkeskus/Kalasatama lift combination Node
suites pass **30/30**. The CPU journey walks along native contact into the
south car, tests the empty call, rises 9.559 m, reaches the existing H0027
and returns down to the same hall. It keeps walker identity, yaw/pitch and
XZ during the lift, has no opposite-door opening on the wrong level, and
rejects the upper-lobby save without its owning route. Geometry rays use
the retained REDI/deck and authored meshes, including 2 elevation samples
and a 25-point free shaft-volume grid (only the lift's own members are excluded). The exact
sidewalk tests check both existing physical A doors; both stair paths
also pass at 15/60 Hz with the lifts on.

Exact app source `3a6261c`, archive `94502ad0…`: a High, Metal Chromium
normal Explore round trip passed 28 walk marks from physical A South
`n1721173720` through the lift to the existing eastbound platform H0027
(stop `1100601`) and out onto the same pavement. It retained the Stage,
camera, city, roads, clock, fleet, timetable and Metro service. The
4,514 original Stage draws kept all street actor groups; no independent
scene draw or depth clear occurred. Both 9.559 m lift legs held exact XZ,
yaw and pitch over 654 frames each (at most 3.17 cm vertical step). The
street handoffs measured 3.67 cm in and 3.52 cm out, with zero angle/pitch
change; the clock advanced 72.3 s. The first capture armed during W-key
deceleration and was rejected. The rerun waits for actual stillness
before either lift request, not a relaxed measurement.

The ordinary journey regressions passed 26/26 on each archived real
8- and 10-station ordinary pack. A 3-station prototype is too short for
two tests that assume room before the terminus. The 16-station archive
is tested independently under its normal release decoder. This does
not qualify untouched exterior B/C/D or the closed gallery, nor does it
certify surveyed dimensions/finishes. Nothing was pushed or published.
