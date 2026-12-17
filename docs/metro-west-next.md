# West Metro expansion prep

The existing deployment and the default ten-station `--metro` build are unchanged. The commands below generate rail-only previews. On their own they do not prove the station models, surface connections or availability of a release. To test the combined [Keilaniemi](metro-keilaniemi.md) and [Aalto-yliopisto](metro-aalto-station.md) scenes, use the [separate corridor checks](metro-corridor-qa.md). Do not copy them into the deployed city before the street-to-platform and visual gates pass. Tapiola remains the next target after the two additional western stations.

## Run locally

Use the expanded city and the pinned inputs in [metro-sources.md](metro-sources.md). The optional builder and the audit do not overwrite the installed pack:

```sh
.venv/bin/python -m compiler.metro --west koivusaari
.venv/bin/python -m compiler.metro --west keilaniemi
.venv/bin/python -m compiler.metro --west aalto
.venv/bin/python -m qa.metro_tapiola
.venv/bin/python -m pytest -q tests/test_metro_further_west.py
npm run build
node --test tests/metro-further-west.test.mjs
```

All ten prior station IDs, trip IDs and original timetable timestamps remain unchanged when adding western calls. The old ten-stop pack remains byte-identical to its archived SHA-256 `b65439346ef02b6a25dea874063e8db73be4dc296565225b9de0f9e4d9a9b7e1`. Existing stops' track distances should change by one shared offset eastbound and not at all westbound; preserve the saved timetable hold, parked position and next stop across Continue. Scheduled post-fit minimum same-direction headway in both private prototypes is 120 s. A rail-only replay on the corrected 12-stop preview covers 528 Ride cases (including 4×) and 280 Drive cases at the supported 1× and 15/60 Hz, checks 3,838 scheduled trips and keeps delayed spacing at least 91.38 m (88.22 m train). Terrain tiles exist along both tracks except the already known submerged cell `-15_3`. All six new raw entrance anchors are open in the archived tile ground mask. The regular scene and street-approach validation still fails until the models and routes are built.

| Station (west to east) | HSL parent | Eastbound / westbound | OSM platforms | Platform level approximation |
| --- | --- | --- | --- | --- |
| Tapiola / Hagalund | 2000103 | 2211601/E0005 · 2211602/E0006 | 559493968 · 474426739 | −30 m |
| Aalto-yliopisto / Aalto-universitetet | 2000102 | 2222603/E0003 · 2222604/E0004 | 559493967 · 489547965 | −16.5 m, approximate |
| Keilaniemi / Kägeludden | 2000101 | 2222601/E0001 · 2222602/E0002 | 559493966 · 489569091 | −20 m |

The station owner [publishes approximate depth below sea level](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/). These numbers are references, not surveyed N2000 rail heights. Its rounded Aalto figure has been superseded for the **private** pack by the more specific evidence below. Use the existing M300 floor rise of 1.1 m from railhead. [Helsinki's 2010 geotechnical section, Figure 2.4](https://www.hel.fi/static/kv/Geo/Julkaisut/julkaisu94.pdf#page=19), cross-checked against the better-resolved [2011 reprint, pages 8–9](https://vuorimiesyhdistys.fi/wp-content/uploads/2019/09/Materia_2011-3.pdf#page=10), supports an approximate low point of −39 m between Keilaniemi and Koivusaari and −25 m between Aalto and Keilaniemi; do not make Aalto–Keilaniemi flat merely because the platform elevations match. Both directions use the same leg-relative height profile. Railhead samples are verified for grade and train/platform alignment, not verified against a construction survey. [Espoo's public 3D service](https://www.espoo.fi/fi/rajapintapalvelut) explicitly excludes underground infrastructure.

Source geometry is © OpenStreetMap contributors (ODbL); trip data is © HSL (CC BY 4.0). The simulator uses OSM axes for placement, HSL GTFS for stops and times and operator material as a reference. Reference imagery/maps do not ship.

## Aalto vertical placement

[ALA's labelled axonometric view][ax] uses +8.5 m for the B hall, −12 m for the B hallway, −0.5 m for the A hall, and −16.5 m for the platform. Read these as one coherent relative design, not as a geodetic survey. Neither the published axon nor [longitudinal station section][als] names the height datum. [Espoo's conversion example][fh] gives N2000 = N60 + 0.247 m; that is too small to explain the 3.5 m difference from the earlier round-number model. Do not select either datum from the apparent door alignment alone. The raw +8.795 m N2000 cell at B is 0.295 m above the +8.5 label, or 0.048 m above a hypothetical +8.747 m conversion. A is +6.684 m at the street entrance, not its lower hall. DEM cells at a facade are not threshold surveys.

Independent checks:

- The pinned OSM horizontal lower run at A (way 489547971) is 27.338 m. At a nominal 30° inclination, the ALA rise of 16 m requires 27.713 m of horizontal extent (0.375 m more than mapped); a −20 m floor leaving the A hall fixed would require 33.775 m (6.437 m more than mapped). Directly using the latter profile would imply a 35.5° long bank, incompatible with the public escalator [inclination design limits][kone] for that rise. B’s long upper bank (34.504 m projected, +8.5 to −12 m design) checks to roughly 30.7° on the mapped trace. These are footprint sanity checks, not installer geometry, and the shorter B bank includes landings.
- The [2011 reprint, page 8 / PDF page 10][profile] shows Otaniemi’s running line around −17.5 to −18 m in the earlier design. It does not label the datum and cannot give survey precision. ALA’s floor implies a −17.6 m simulated railhead; the earlier approximation would have −21.1 m and is less consistent with the profile. No Tapiola height change is inferred from this early overview.
- Sample the N2000 terrain above both 90 m berths at the center and ±1.6 m edges. In the 1 m terrain raster the minimum/median/maximum terrain is +7.851 / +9.247 / +11.776 m. The −16.5 m floor puts the median platform depth 25.747 m below grade, in line with Länsimetro’s roughly 25 m below ground; the −20 m approximation puts it at 29.247 m. Even moving the ALA-based floor up another 0.5 m leaves 21.251 m minimum M300 roof-to-ground margin at the berth. This measures surface elevation only, not the structural rock or cavern roof.

Use −16.5 m as the **provisional** Aalto platform placement and preserve the ALA relative rises; the independent checks justify replacing the earlier approximation, not an absolute datum claim. Keep the final apron and escalator treads editable until the street threshold / as-built levels are known. Keilaniemi and the ten-stop baseline are unchanged.

```sh
.venv/bin/python -m qa.metro_aalto_levels --terrain .local/sources/extent/helsinki/raw/terrain.tif
METRO_TERRAIN=.local/sources/extent/helsinki/raw/terrain.tif \
  .venv/bin/python -m pytest -q tests/test_metro_further_west.py
```

[ax]: https://ala.fi/wordpress/wp-content/uploads/2016/03/OTA_Aksonometria-2016_1_editoitu-1024x724.jpg
[als]: https://ala.fi/wordpress/wp-content/uploads/2016/03/LM-OTA_long-section_1_1000-1024x724.jpg
[fh]: https://admin.espoo.fi/sites/default/files/2021-08/Finnoon%20keskus%20441501%20Hoito-%20ja%20k%C3%A4ytt%C3%B6suunnitelma.pdf#page=13
[kone]: https://distributors.kone.com/en/Images/planning-guide-kone-escalators-and-autowalks_tcm90-19920.pdf#page=50
[profile]: https://vuorimiesyhdistys.fi/wp-content/uploads/2019/09/Materia_2011-3.pdf#page=10

## Station walk and visual review

- [Keilaniemi](https://www.lansimetro.fi/asemat/keilaniemi/) has A/B as the south/north buildings and F/G as underpass entries to the respective sides. A/F must share the southern lower approach and B/G the northern one, not four arbitrary stairs. Reconcile upper/lower flights on the linked HSL map and visually compare the metallic platform and tubular ceiling installation.
- [Aalto](https://www.lansimetro.fi/asemat/aalto-yliopisto/) has A at A Bloc and the campus and B at Tietotie 4; don't turn surrounding unlabelled doors into new exits. Compare the long rust-red folded surfaces, tilted glazing at A and the two separated upper landing compositions. Match the HSL map and the operator's street/platform references before recording the shots.
- [Tapiola's HSL map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf) has levels 2 / 1 / 0 / −1 / L / M. L is a long gallery above the island connecting the ticket-hall ends. West routes reach AINOA/Heikintori and bus bays 1–7; east routes reach G/H, Itätuulenkuja/Omnia and bays 10–11. B is level 2 from Sammonsilta, not an ordinary ground-level exit. C/D share the northern AINOA approach; the street plan also names F above the southwest platform route. Keep A–I and distinguish operator exit names from mapped entrances; never supply an unmodelled portal as a gameplay shortcut. Compare with [operator images](https://www.lansimetro.fi/asemat/tapiola/), the integrated lighting and acoustic domes and the artwork position.
- Development platforms and discrete staging landings prove only rail/geometry compatibility. They don't replace walkable halls, the actual escalator/lift route, mall/bus-terminal levels, or calibrated surface thresholds. Confirm with desktop, touch and dark runs, including outbound and inbound quick entry, traversal, transfer and re-entry.

## What is holding Tapiola

[Länsimetro’s first-phase as-built summary](https://www.lansimetro.fi/tietoa-meista/historia/nain-ykkosvaihe-rakentui/) gives a nominal 90 m island length and 12–16 m widths, with the Tapiola station view by APRT. The HKL/HSL cutaways independently confirm an island. The two mapped split platform polygons are only around 80 m long and their ends do not fit the M300 berth. The reproducible audit fits straight tracks within 0.17 m through plausible 90 m berths based on the joined polygon’s longitudinal location, but nominal door edges lie 8.09–8.17 m and 5.06–5.08 m beyond the mapped east and west polygons. A 90 m rail-constrained island measures 16.21–16.54 m wide, close to but not within the nominal operator dimensions. This is a useful candidate, not an as-built correction. The bedrock/ground QA samples only terrain height: the candidate has roof cover of at least 32.29 m at the berth under the approximate floor level. No surveyed clearance, cavern volume, basement cut or landing is inferred.

Confirm placement and spans from as-built sections or independent geometric references, then test the full car width, curvature, roof and all 24 direction-side M300 doors against actual edges plus the lifts/flights. A 90 m usable span gives about ±5 m to open the full bank of doors, not the generic ±12 m stop tolerance. The private runtime constrains the 90 m berth to keep every jamb on the platform; do not widen the platform to hide an error.

Per-trip HSL access, exact pinned service week:

| Service | Calls at Tapiola |
| --- | --- |
| M1 east | 976 through |
| M1 west | 1043 through |
| M2 east | 876 first-stop pick-up only; 67 through from farther west |
| M2 west | 876 last-stop drop-off only |

Show HSL destination separately from the simulator's playable endpoint. An M1 westbound train continues towards Kivenlahti in the feed, even when the game ends the ride at Tapiola. Source M2 first/last calls are not through calls; keep the real eastbound exceptions. The feed has no block ID, so do not equate any outbound departure with a specific inbound physical vehicle.

### The optional 13-station pack fails closed

The 90 m built length described by the operator is not in question. The two current OSM side polygons may be incomplete or mapped to only part of the platform. Projected along their respective axes, they cover 79.874 m / 79.889 m. Even if the berth can rotate arbitrarily and bend to the existing minimum game radius, the outline diameters force a residual of at least 4.559 m / 4.571 m somewhere along the pair of ends. Both exceed the normal 3.5 m source limit before measuring transverse error. The best-fit longitudinal translations of the independently fitted straight sides still leave 8.128 m / 5.069 m. Moving the stop by a few centimetres or treating an 80 m outline as a 90 m as-built edge does not solve it. Do not set an exceptional edge tolerance or place a shorter platform here.

The operator's [APRT comparison of Tapiola against the stadium](https://www.lansimetro.fi/wp/wp-content/uploads/2017/03/tapiola_vs_stadion.jpg) confirms massing but is a perspective rendered against an unrelated site, not a local map. The [JCDecaux Tapiola plan](https://www.jcdecaux.fi/hubfs/Kaupunkidigit%20-%20ESPOO/metroasematapiola.pdf) independently shows the two actual platform banks and the long adjacent gallery; it has no scale or coordinate controls. Architect-commissioned [2017 photographs](https://www.kuvio.com/projektit/tapiolan-metroasema) and the HSL map help verify finishes, forms and level topology without establishing projected platform edges. For the next acceptance attempt, obtain a public as-built (or publisher-authorized) plan with horizontal CRS or at least three registered deck-level landmarks, both boarding ends and a vertical datum. Then rerun the ordinary residual and both scene traversals. No external request has been sent.

The release path also needs evidence for the public entrance thresholds and per-trip access representation. The render fixture deliberately lists none: A and B intersect the generated shell, and open grade near G or H does not establish a correctly connected terminal/level-1 threshold. M1 through, M2 terminal/origin and occasional through M2 counts remain separate in the audit. They are **not** flattened into the v1 run format to force game support.

```sh
# Returns exit 2 with exact residuals on stderr and no bundle on stdout.
.venv/bin/python -m qa.metro_tapiola_fixture --require-runtime

# Offline architecture review only; never rename/copy this into web/city.
.venv/bin/python -m qa.metro_tapiola_fixture > .local/tapiola-ref/render-only.json
node --test tests/tapiola-interlocking.test.mjs
```

The optional artifact has an explicitly render-only schema and no game version, loaded services, collision/signal controls, map entries or Save/Continue. Both the raw artifact and grafting its entrance-less object into the 12-stop pack are rejected by the normal browser reader. Built consistently against its own hypotheses, the display berth gives both stopped M300s correct floor/gap in 144 jamb samples and puts both known lower stairs onto its own walk surface. This only certifies the isolated render alignment, not an actual playable station.

#### Independent endpoint-control check

- The pinned west and east lower escalator feet are n4683865933 and n4683865912 (ways 474426740 and 474426732). They are not independent from the disputed polygons: the west foot is literally a vertex of E0005's polygon, and the east foot a shared vertex of both. The measured projected separation is 79.864 m eastbound / 79.870 m westbound. Even granting both feet exactly, and a 90 m straight deck that contains them, the unknown two end insets can split the leftover 10.13 m anywhere. The candidate berth centre could be off by 5.078 m eastbound / 5.070 m westbound before transverse or measurement uncertainty. That alone exceeds the 5.04 m full-M300 door-centre envelope.
- The HSL current diagram and independent advertising layout support the **order and topology** of the banks. Measuring the former's visible projected deck and feet as if it were rectified would imply roughly 62–69 m between the feet for a 90 m deck, not the independently mapped ∼80 m. The advertising plan is visually closer: depending on whether the drawn bottom tread or apron is picked, it implies ∼77.5–85.5 m, and would place the deck centre about −1.03…+1.35 m from the candidate **if** drawn to scale. But its lower tread graphics are 252 and 253 pixels wide while the two mapped ways measure 14.062 m and 16.583 m, so a common scale is not validated. Neither diagram supplies projected control points or an uncertainty bound. These are comparison screens, not endpoints to import.
- The pinned HSL GTFS stops E0005 and E0006 are [type 0 passenger boarding points](https://gtfs.org/documentation/schedule/reference/#stopstxt), not front-cab markers, centre berths or platform endpoints. Their projected locations are 24.606 m / 25.144 m west of the candidate centres and 5.210 m / 3.530 m off the rails. The feed has no pathways table or separately geocoded boarding areas at Tapiola. The paired OSM stop-position nodes are 72.267 m / 12.739 m from those GTFS points. Even interpreting them as front-cab markers without evidence puts the implied train centres about 3.36 m and 6.74 m east of the candidate, so the two stop sources cannot certify the platform.

For the next attempt, identify the **track-facing start and end of usable boarding edge on each rail**, not the lower stairs alone, a point where the cave continues, a lift footprint or a stop symbol. Use a dated, dimensioned or georeferenced plan, or independently measured signed distances from identified bottom comb plates/landing thresholds to both tactile-edge ends. For an unregistered sheet use at least three unambiguous deck-level controls with one off-axis, and inspect scale/rotation and leftover residual before trusting it; target ≤1 m longitudinal registration uncertainty to leave room for the original 3.5 m source and 5.04 m door checks. Separately identify the stopping marker geometry (what reference point of an M300 it locates in each direction) and the rail/platform levels in N2000. Those endpoint controls were not found in the public sources checked. No outreach began, no public entrance or thirteenth station was enabled, and the renderer geometry remains a useful but non-playable design study.

```sh
.venv/bin/python -m qa.metro_tapiola_endpoints
```

### Tapiola vertical hypothesis (not a pack)

[Espoo/HKP's 2018 west-facing section, Appendix 1 page 2](https://espoo.oncloudos.com/kokous/2022722-27-152537.PDF#page=2) draws the metro chamber below labelled +12.8 and +1.0 floors. Calibrate only the visible floor strokes in the published drawing, not the presentation's stated sheet scale. Its +7.8 mid-level control falls inside the independent predicted range; [the adjacent HKP planning sections](https://admin.espoo.fi/sites/default/files/2021-04/Tapiolan%20keskus%20210430%20kaavaselostus%20KSL%2010.4.2019%20Ei%20saavutettava.pdf) also label +7.8 and +1.0 as separate floor levels. Neither drawing extracted here identifies national datum for its metro cut. [Espoo zoning rules for drawing 6315 / plan 920200](https://kartat.espoo.fi/documents/kaavamaaraykset/920200.pdf#page=2) explicitly use N60 and distinguish platform height from approximate **upper rail elevation bounds**; those rules are not the underlying height sheet or a survey.

The stroke bounds and possible 0.247 m datum difference put the floor near −23.89 m (wide range −26.27…−21.76 m), and the rail near −25.05 m. The ∼1.15 m central drawn separation is consistent with the in-game 1.10 m floor rise. The parking link appears around −21.48 m; it is not labelled HSL level L and cannot identify the clearance under the actual gallery or establish its floor. The [operator's rounded station figures](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/) say about 30 m below sea level and 35 m below ground; [the architect's earlier public description](https://aprt.fi/projects/lansimetro-tapiola-station/) says about 30 m below ground. These refer to different datums or grades and should not be averaged. More weight for a **private** −24 ±1 m hypothesis comes from the post-opening cross-section and the independent engineering longitudinal drawing's red line around −25 m at Tapiola. It does not settle actual national elevation or physical deck ends. The HSL current map and [its public Espoo wayfinding pilot](https://www.espoo.fi/en/news/2021/09/way-finder-guides-you-on-tapiola-metro-station) are topology references, not survey heights.

Paired OSM track distance from provisional Tapiola centres to Aalto is 1,685.54 m east / 1,692.47 m west. The early engineering trace puts the trough roughly 63–66% from Tapiola towards Aalto and its red line at about −32 m. Preserving both 90 m level platforms, the stock cubic profile applied to these uncertain inputs needs 35–43‰ peak grades, outside the existing 32‰ game limit. An analytical 50 m blend into and out of a constant grade shows feasibility throughout the sampled range (under 32‰), while a 60 m blend would narrowly exceed the limit in the worst cases. Neither blend is the installed profile. Both ends of the turnout branches can share a hypothetical fork elevation in the interval −26.19…−24.61 m with margin under the 10‰ screening grade and switch-height range inferred from the old chart. The NLS DEM covers the whole x/z move, with a conditional train-roof-to-surface margin of 24.95 m; that does not observe the rail, cavern roof, underground overbuild or gallery clearance. No City pack, route option, game save, public access or allowed grade was changed.

```sh
.venv/bin/python -m qa.metro_tapiola_levels \
  --terrain .local/sources/extent/helsinki/raw/terrain.tif \
  --pocket-terrain .local/sources/extent/raw/L4131H.tif
```

### Private turnback feasibility

Neither M2 route relation has the west beyond-platform main-line ways; M1 tails use ways 207528201 and 559401421. The reversal pocket is separate from the through alignment: westbound junction n3932104725 → spur w390061012 → n3932104734 → continue farther west on w390061013 towards dead end n3932104736 before reversing; the eastbound return goes via n3932104717 onto w207528201. The primary turnout distances are 161.82 m west / 190.93 m east from the provisional berth centres; the more distant **central fork** is 377.25 m / 380.04 m from those berths. Choose a provisional reversing marker 65 m beyond the fork. The centre-to-centre moves are 442.25 m / 445.04 m, the M300's rear clears the fork by 20.89 m and its nose is 189.79 m from the mapped dead end. The through tracks remain independent. [The municipality's track/signalling work summary](https://espoo.oncloudos.com/kokous/20251462-5-301996.PDF#page=13) confirms work at this turnaround, but does not publish as-built signal locations or operating rules.

The full four-car articulated footprint, not just track centreline, sets mutual exclusion:

| Replay stage | Candidate QA gate |
| --- | --- |
| Westbound berth → spur | Clear and hold the west main; stop at centre s=262 m, beyond the conservative west conflict strip ending at 258.38 m. |
| West staging → reversing marker | Claim the central pocket and wait for any returning train's centre to pass s=185 m on the east path. |
| Reversing marker → east staging | Stop, change cab for 35 simulation seconds, keep the same train identity, then move to s=140 m (east conflict strip starts at 151.30 m). |
| East staging → eastbound berth | Wait for east main to clear. After reaching the berth, allow 12 s for boarding before handoff; the main remains occupied until the current departure is explicitly clear. |

At ≤1 m sampling the candidate holds have 3.307 m minimum swept polygon clearance between an entering train and any returning pose, and 3.788 m between an incoming train beyond the hold and a return after fork release. Moving the west hold to 315 m or allowing east release at 155 m fails the whole-train check. This is a planar game clearance check, not a rail safety design. For timetable capacity the nominal moves take 31 + 25 + 22 + 34 s, plus the 35 s cab change and any hold. The private oracle pairs all 876 terminal arrivals with the 876 origins in chronological order; the pairing is a feasible fleet pattern, not observed train-block data. The 67 real M2 through calls do not use the pocket. The full pinned-week replay gives each through call a conservative ±60 s main occupancy window, keeps the east berth occupied through boarding and to 30 s after departure, and finds no conflicts or late scheduled departures. Separately, force the simulated M1 to stall and hold both branch approaches, exercise pause/Continue during motion, reverse at zero speed, and rehearse every published departure under the same game frame clamp. Duration/hold assumptions are not published speed limits or live signal timing.

```sh
.venv/bin/python -m qa.metro_tapiola_turnback > .local/tapiola-turnback-plan.json
npm run build
node qa/metro-tapiola-turnback.mjs .local/tapiola-turnback-plan.json
node --test tests/tapiola-interlocking.test.mjs
```

This prototype is **2D QA only**. It does not expose a thirteenth station, write a city pack or participate in normal game saves. The furthest mapped pocket is around local x=−8557 m, outside the rendered city. The compiled HRI raster covers the ordinary through leads; NLS elevation raster L4131H also covers the longer siding, but both are **surface** measurements. The published depth and early plan differ materially and do not resolve a railhead profile or platform ends. Verify two-direction berth span, absolute rail height, clearances and full walkable station levels before enabling any pocket or access. The ordinary 350 m rails cannot substitute for the reversal.

## Driving under a slow render loop

Drive is always 1×. The shared app clamps each frame to 0.33 seconds of simulation; 60 Hz internal physics steps reuse the same input sampled at that frame. A badly lagging 3.75 fps client can still send a *late* command even though physics is stable. The old rail stress harness used Drive at nominal 15 Hz with a 4× multiplier, effectively issuing a command every 0.2667 s. Four 90 m berth misses were reproducible at that command interval. For the first eastbound M1, the late-braking sequence stops 5.596 m beyond Keilaniemi's mark, outside the 5.04 m full-bank boarding envelope; the correct response is no doors or alighting, not to snap the train backwards. The sequence assumed advancing one more powered frame changes only position, not the extra braking distance from its speed. The new production-step test uses ordinary slower manual approach and covers M1/M2 in both directions, including exact 0.33 s frames and jitter with frames longer than the clamp. It also reproduces the legacy missed approach and verifies the door lock. No automatic intermediate stopping or new platform fudge was added.

## Deferred eastern path

[Herttoniemi clearance audit](metro-herttoniemi.md) remains open. City of Helsinki's [2009 proposal sections](https://www.hel.fi/hel2/ksv/liitteet/2009_kaavakuvat/herttoniemi_keskus_viitesuunnitelma.pdf#page=19) help analyse why the solid building models conflict, but they describe a proposal and are not an as-built N2000 rail reference. Preserve traffic and landings at Naurissalmi/Kipparlahti and derive the correct building openings or underpasses rather than raising stations or farming out a cosmetic overlap.

## Local, scheduled Tapiola authoring preview (separate from the production pack)

The stock exact platform fit above still fails; the flag does **not** retune the 3.5 m test.
A local authoring candidate can use the published 90 m deck, a declared near −24 m platform
hypothesis and the mapped adjacent tracks with bounded smoothing, independently checking
physical fit. It preserves the exact 12-stop comparison pack and leaves ordinary build,
city selection and gameplay untouched. It does not certify surveyed ends, an actual
turnback speed, HSL vehicle assignments or real signal locations.

The local preview adds the Aalto–Tapiola passenger leg to both timetable lines and renders
closed-door M2 movements on the separate mapped pocket, explicitly distinguishing through
runs from the real drop-off-only and boarding-only terminal calls. The simulated pairing
stays with the same four-car train through a full stop and cab change, reserves the main
track and fork, and checks opposing swept body clearances. The public timetable does not
publish vehicle blocks; this pairing is an operationally plausible simulation, not observed.
Manual driving and takeover are disabled for the private pack; arbitrary player holds
are not covered by its fixed-timetable interlocking. Existing ordinary Metro driving is
unchanged. No phantom entrance is added merely to populate the route picker.

Build the guarded pack out of the pinned 12-stop archive and source caches:

```sh
.venv/bin/python -m qa.metro_tapiola_drive --experimental tapiola-local-v1 \
  --output .local/tapiola-drive/metro-tapiola-preview.rc
.venv/bin/python -m qa.metro_tapiola_drive_audit \
  --pack .local/tapiola-drive/metro-tapiola-preview.rc \
  --terrain .local/sources/extent/helsinki/raw/terrain.tif \
  --pocket-terrain .local/sources/extent/raw/L4131H.tif
npm run build
node --test tests/tapiola-drive.test.mjs tests/tapiola-interlocking.test.mjs
.venv/bin/python qa/metro_tapiola_ride.py --pack .local/tapiola-drive/metro-tapiola-preview.rc
```

The browser QA mounts the alternative file only in its own local server session.
The preview reader requires a loopback host and `?metro-preview=tapiola`; it reads/writes
separate Continue storage and cannot replace the production city asset. The unchanged
browser parser rejects the preview payload under the normal city URL. The experiment is
not an application release or authorization to widen the supported pack list.

For the **H-only visible authoring build**, regenerate the municipal Helmakuja evidence
using the station-local `qa.metro_tapiola_helma_fixture` tool against the exact
reviewed city files, and add `--helmakuja-proof <reviewed-json>` plus
`--city <same-city-directory>` to the build. Only combine that pack with the
reversible H geometry/lift/walking implementation, not with a stock app.
The evidence retests all 301 widths and the occupied building envelope on the 30 m
level-1 deck; the verified threshold is physically above the underlying grade.
H access is limited to this route and its platform landing. Neither publicly
unverified A/B/G entrances nor an inferred street-level shortcut can be enabled.
The browser refuses H when its served city or matching tile age/hash differs.

### Cab practice is a separate private operating mode

Add `&metro-cab=practice` on the same local-only preview URL. Its route planner
exposes normal M1 and M2 Drive options and clearly says no depot movements. It
keeps the published passenger stops and live same-direction encounter/hold logic,
and checkpoints use a third, separate slot. Approaching Tapiola from Aalto ends
at the westbound passenger berth without boarding or opening doors for the player.
The eastbound cab starts at the correct departure berth. The stopping marker at
Aalto is still the driver's responsibility; overrunning it does not open doors.
Other passenger trains can queue behind a late player. They enter and leave the
outer tracks independently, as in the shared trunk simulation, not as the same
physically coupled M2 turnback service. The normal scheduled local preview still
uses the real mapped pocket; arbitrary delays have no proven dynamic pocket
authority algorithm and cannot turn the passenger cab through it.

```sh
npm run build
node --test tests/tapiola-drive.test.mjs
.venv/bin/python qa/metro_tapiola_cab.py --pack .local/tapiola-drive/metro-tapiola-preview.rc
.venv/bin/python qa/metro_tapiola_cab.py --pack .local/tapiola-drive/metro-tapiola-preview.rc --touch
```
