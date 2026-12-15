# Etelä lines 5 and 7

Local CPU prototype, December 14, 2026. Open 5 first, then optionally 7.
The integration lead owns grading, speeds, service control, scenery and release.
No full bake, street render, moving vehicle or lower-frame-rate check here.

## Compiler contract

Append `vitoset.routes(service, include7=False)` after 2/3. Pass the same
option to `vitoset.turns(table, include7=False)`, which updates its argument
and returns it. Each ungraded alignment has 65 m of incoming rail and 45 m
of outgoing rail. Apply `vitolaiturit.correct(key, code, side, station, lead)`
once in Alignment after clipped projection, before rounding. Use
`vitolaiturit.PLATFORMS` ahead of generic layout fitting for these keys.
All movements are forward, with the old car's doors on the right.

Keep prior routes first. At H0602 the 2/3 rendering of the common edge
passes the 1.255 m clearance rule. Generating it first from 7's slightly
different resampling can fail against w369526074. The requested order
passes both with 5 alone and with 5 and 7. The ten-route fixture checks
widths and rail positions within 25 mm for 18 shared boarding points.
The 2/3 and 11/13 tables own their dimensions and corrections. Line 12
has no common stop codes with 5 or 7. H0308 is the opposite edge of the
Hakaniemi island also used by H0251, not the same boarding point.

## HSL calls and forward turns

| Key | From | To | Passenger calls | Matched trips Dec 14–20 |
|---|---|---|---:|---:|
| 5-0 | H0345 Tahitinkatu | H0420 Katajanokan term. | 17 | 490 |
| 5-1 | H0420 Katajanokan term. | H0345 Tahitinkatu | 18 | 490 |
| 7-0 | H0239 Länsiterminaali 2 | H0131 Meilahden sairaala | 30 | 690 |
| 7-1 | H0131 Meilahden sairaala | H0238 Länsiterminaali 2 | 29 | 690 |

Both directions of 5 use Ruoholahti. Matched trips run Monday to Friday on
5 and every day on 7. Use the actual service date. Each 7-1 trip retains
29 arrivals and departures. In standalone operation the controller needs
an empty movement to the geometric 30th marker, H0239. No HSL trip or
passenger stop has been added. Time that movement from its own speed
limits. It spans 1,252.584 m between stations 11,232.268 and 12,484.852
including lead. The 15 one-way OSM ways in `vitoset.LOOP` run around
Tahitinkatu. Their shared vertices determine the cuts. The connector
uses the matched rail cubic smoothing rule with a 22 cm displacement cap.
Bind both passes through the at-grade diamond at local x −1973.274,
z 1919.686, stations 11,641.219 and 12,039.901 on 7-1. Also reconcile
the common stretches with 5. A nearest-point lookup on the whole route
can choose the wrong visit at the diamond.

For a future 9 duty set `include7=True, through9=True` on both functions
and supply matched 9-0 and 9-1. This replaces the connector with 7-1 to
9-0 at H0238 and 9-1 to 7-0 at H0239. The 7 approaches borrow the adjacent
9 geometry. Line 9's own alignments, its opposite turn and scheduling are
still required. The source trips file lacks block_id. These are geometric
possibilities, not evidence that a specific car works a particular duty.

## Platform evidence and open checks

The 59 additions in `vitolaiturit._EDGES` give OSM way, Helsinki YLRE part,
rear and front limits from the projected HSL coordinate, and model width
in metres. Positive is forward. Measure local EPSG:3879 vertices along
the directed rail. For open ways use the municipal pedestrian band,
excluding kerb strips where separate. On broad pavements retain only the
boarding strip. Shorten near crossings, curves and turnouts. H0312 uses
66 m of the longer Sörnäinen strip to clear adjacent rail. The existing
layout trim still applies. H0231 is 1.45 m wide. Use narrow furniture
rules. The 18 shared stops reuse the existing tables.

Zero OSM way means the tram stop node establishes the side. H0824,
H0409, H0411 and H0452 use municipal pavement. H0345 has only OSM node
n11542351174 and no matching YLRE pedestrian strip. Its original 32 × 2.3 m band
is provisional. H0131 has an 11.3 m mapped outline w1098209152 (−8.6 to
+2.7 m). The model extends it to 28 m for all five doors, beyond surveyed
evidence. H0820 uses YLRE kerb 501199 beyond the short OSM island.
Check all three sites on the ground before treating full-door boarding
as verified. The estimates describe the simulator geometry only.

Run `python -m pytest -q tests/test_vitoset.py` with the Etelä extracts and
the ten-route paths.rc. All 13 tests passed locally. The tests check
source side, crossing centres, stationary Valmet walls and ten jambs
at each visit, sampled handoffs within 2 cm and 0.5 degrees over ±30 m,
and every matched trip array. They do not measure moving sweeps or
establish real-world accessibility. Run both directions at street level,
including bridge ends, junctions and pedestrian approaches, before release.

See [source inventory](sources.md) and [the 2/3 evidence](kolmonen.md)
for attribution and the matching SHA-256 digests of rails/routes.json,
rails/tracks.geojson, hsl/lines.json, etela/osm/features.jsonl and
etela/helsinki/normalized/streets.geojson. The HSL schedule.json digest is
`c2f3aba423341eb1086383c79cf1133fdac77d74209d30f203f61ad86d02c2b7`.

## Long trams on 4 and 5, local candidate on 15 December

The owner saw an X54 on 4 and asked about 5. [Raitio’s fleet
record](https://www.raitio.org/metro/helsinki/kalusto/kloy-moottorivaunut-630-652/)
shows both, including 648 on 5. This establishes examples of service.
It gives no frequency or basis for assigning 5T. Keep Valmet on both lines.
For acceptance, check the swept body, all five doors, both jambs of each
door, clear walking space, crossing offsets and forward handoffs in both
directions. The following measurements come from a local 1.2 candidate
with a focused paths refresh. They do not establish public release status
or accessibility in Helsinki.

### Reproduce

Run `python qa/long_trams.py web/city > .local/long.json` against the
packed city. The default reads the optional flatLength from each platform.
Before integration, add `--target` to simulate 30.40 m of level boarding
on 4/5 where the ordinary 2.30 m ramps would encroach. Use
`python -m pytest -q tests/test_{long_trams,vitoset,nelonen,viikonloppu,ysi}.py`
with the central OSM and rail caches. Use `python qa/long_tram_views.py`
for nine matching WebGL views. The local renders used the existing client
and car assignment, before integration of the shorter ramps.

The 34 m car has five chords and a 30.216 m outer jamb span. The shorter
car uses three 6.4 m truck chords with end overhangs. The survey iterates
3D chord lengths as the client does, samples both body outlines every
0.5 m and at the markers, and projects the jambs onto packed platform
segments. The walking check fits a 0.32 m radius disc at each door and
sweeps a 0.64 m strip along the island, accounting for narrow stop posts
and packed wall polygons. It cannot certify moving crowds, furniture,
adjacent trams, continuously swept curves or street-to-platform step
heights. Crossing checks use mapped centres with a 1.5 m buffer beyond
the car ends. There is little spare stopping tolerance at short edges.

| Path | Markers | Minimum X54 flat margin (m) | Maximum jamb gap (m) |
| --- | ---: | ---: | ---: |
| 4-0 | 22 | 0.087 | 0.266 |
| 4-1 | 24 | 0.091 | 0.298 |
| 5-0 | 17 | 0.091 | 0.239 |
| 5-1 | 18 | 0.092 | 0.249 |

4-1 includes the empty connector to H0421 after its 23 passenger calls.
The 81 markers yielded 405 landing discs per vehicle and no blocked strip.
Forward joins over ±30 m differ by less than 1 mm in 3D. The X54 sweep
cleared all platform polygons. Its four line 4 wall hits are plan projections
of the lower Baana and Paciuksenkatu passage sides under the running decks
(ylitys and nelonen). The wall index lacks height. Recheck the deck and
ground separately if those structures change.

### Source limits and changed markers

Distances in the table are metres relative to the prior compiled marker.
The edge tables retain OSM way and municipal YLRE part IDs. Trim the raised
boarding strip at bends, keeping the surrounding mapped paving.

| Stop | Shift | Reason |
| --- | ---: | --- |
| H0414 | +3.55 | Rear bend on 48594 |
| H0291 | −2.00 | Curves at both ends of 501941 |
| H0290 | −4.35 | Opposite bends on 501938 |
| H0424 | +1.20 | Rear bend on 96411 |
| H0409 | +0.80 | Rear bend shared by 4 and 5 |
| H0231 | −4.50 | Front bend on 440033 |
| H0232 | −4.30 | Extend rear 8.6 m along 440013 and pavement 47946 |
| H0119 | −0.10 | Front crossing n313908062 |
| H0120 | +0.35 | Rear crossing n269688445, front continues 0.6 m on 56296 |
| H0823 | −1.85 | Front crossing n1861896835, rear follows 499120 and 499119 |
| H0411 | −0.45 | Valmet swing ahead, w37931148 behind, width 2.15 m inside 48532 |
| H0345 | 0 | Asphalt footways w1288327751 and w1289110713 support both approach ends |

At Simonkatu w1443867608 alone gave 27.39 m and three X54 landings.
The municipal strips support a 36 m model, with the original forward end.
The rear lamp still occupies part of the wider pavement. The passenger
camera shows the shelter and a seat edge. The Tahitinkatu 35 m estimate
still lacks a surveyed island outline. Its street view shows a narrow
approach and sparse grass. The new Ruoholahden villat and Tahitinkatu
ramps peak at 13.9% and 12.8% including rail slope. At Kauppiaankatu the
old rear corner overlapped b740147 by 0.075 m². Narrowing the back edge
clears the building in the same camera. Its short 0.8 m ramp still peaks
at 38%. The crossing behind and Valmet swing ahead leave little room.
A gentler connection needs a lateral pavement transition with matched
ground and walk heights. Avoid extending the kerb into either conflict.

The existing Valmet sweep still flags H0408, H0413, H0417, H0420 and
H0425 on 4/5. These are moving plan overlaps at unchanged edges. Check
actual sill and ramp heights before treating them as collisions. All
5T and 10 Valmet calls retain five discs and clear strips. Line 10 still
has ramp jamb warnings at H0143, H0148 and H0140. The CLI also reports
both directions of 7 and 9 sharing the changed islands. Keep their
unrelated warnings separate from the 4/5 result.

For a quick local geometry comparison, clone the candidate, regenerate
the affected calls on 4, 5, 5T, 7 and 9, then rebuild each shared island
once on its original owner track. Interpolate the packed XYZ and normalized
horizontal tangent at the layout sampling interval and replace the
island points, marker, width, limits and flatLength together. Preserve
unchanged rails and heights. A paths-only comparison leaves tile furniture,
traffic and other derived data stale. Use the normal compiler for release.
