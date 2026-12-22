# RATIKKA development roadmap

## Active requests

- **Keep making it faster.** The first pass cut the menu wait at 25 Mbit/s from about 60 s to 23 s and frame work by about 40%. Continue with the [ranked list](performance.md#what-to-improve-next). The WebGPU and Rust studies found no gain worth a port yet. A [plain WebGPU replay of line 12](engines.md#experiment-a-plain-line-12-replay) could still test phones. See the [renderer choice](engines.md).

- **Raise High graphics.** The owner wants play on capable computers to feel like real life, with art-directed light and atmosphere. Keep the cost off Light and mobile settings. The first pass and the Ultra setting have [merged](progress.md). Next: street lamps in the centre, where the map data has none, then bare winter twigs, clouds with depth and raised cobbles.

- **Unify tram, Metro and train systems.** Prompts and the tram and train saloons are shared. Next, delete the separate Metro worlds and all of Cab Practice, which the owner never asked for, then share Metro boarding and driving. Keep mode-specific code only where behaviour genuinely differs.

- **Vary the base buildings.** Finish crossing roofs, ground-floor shops, schools, malls and industrial halls, and settle houses into slopes. Keep near and distant roofs identical and lower the memory of detached house areas on Light. Consider Espoo’s open 3D city model for roof shapes in a later bake.

- **Make big roads and rock look right.** The owner reported wobbly roads, highways drawn like neighbourhood streets and rock faces drawn as coarse blobs.

- **Release 2.3.0** once the second new city is in, with street lamps, bridge decks and the remaining shores.

- **Bake the second outer terrain city.** The first, with smooth ground around the 14 outer stations, is [live](progress.md). The next one adds bridge decks, shores, station banks, land cover, street lamps and packed roads. Recheck [Finnoo](issues.md#finnoo-street-access-and-river-crossing) on it. Publish when every check passes.

- Lower memory during real journeys on Mac and phones. Measure whole-process memory on hardware and reduce the time spent compressing local scenery at launch.

- Reduce frame drops during Mac tram and Metro drives. Check slow frames across first station approaches and outdoor transitions alongside retained memory. Keep the 3D menu and full desktop scenery.

- Keep the animated 3D bridge on phones. Verify repeated cold launches, first street journeys and returns on physical Safari after a reported reload near 80%. Continue reducing peak memory while keeping desktop startup parallel.

Updated 20 December 2026 against [2.0.1](../CHANGELOG.md). See [known issues](issues.md) for reproductions and [progress](progress.md) for completed work.

**Regional startup.** Reduce peak memory on phones and time to the menu on desktop. Stream distant scenery where possible. Measure first visits, returns and memory after leaving an area. Confirm the [reported iPhone crash](issues.md#visual-and-platform-work) on hardware.

**Western Metro and accessible journeys.** Verify the Kivenlahti bake and connect the new stations, including lift-only entrances. Keep the current bake safeguards. Further bake optimization is deferred.

**Eastern Metro.** Both branches run together on the [local regional candidate](metro-stations-east.md). Verify complete street-to-train walks and returns for each door, side-street views, dark M2 interiors and remaining photo gaps before opening the extension.

**Kivenlahti map bake.** Keep the candidate in a persistent isolated directory under `.local/`. Continue station modelling and visual checks during the guarded bake. Retain the working Matinkylä and public cities for comparison. Check seams and network integrity, then sample ordinary neighbourhoods and replay western lift journeys and Lines 6 and 9 before publication.

1. **Prevent flicker across the game.** Run the [depth checks](terrain.md) across ordinary stops, landmarks, vehicles and Metro entrances. Fix shared mesh builders first. Keep Central rails, both sides of the Elielinaukio 5 planters and REDI as regressions. Check grazing angles and shadow shimmer separately from depth ties.
2. **City geometry.** Improve every neighbourhood by default, including areas far from tracks. Use local building styles and survey evidence for automatic repairs. Prefer representative regressions to manual tile reviews. Check Keilaniemi street dips and [Helsinki Central and Postitalo](issues.md#terrain-and-building-support). Measure wall taper from ground to roof and distinguish genuine overhangs from bad foundations. Compare the expanded Matinkylä bake with the same paths and buildings before accepting automatic corrections. Trace false curves and raised ground through the source, compiler and packed tiles. Repair recurring causes automatically. Preserve real curves, slopes, entrances, passages and platform levels. Report ambiguous cases with the feature ID, tile, coordinates and evidence.
3. **Metro neighbourhoods.** Audit the streets around Tapiola, Aalto-yliopisto, Keilaniemi, Herttoniemi, Siilitie and Itäkeskus first. Compare all 16 stations with neighbouring tiles loaded. Check both street and platform levels, especially where paths cross bridges, buildings or other paths. Include ordinary blocks outside station entrances.
4. **Building variety.** Choose façades from recorded building use. Distinguish homes, offices, shops, public buildings and industrial halls at tram speed and on foot. Keep authored landmarks and a stable fallback for missing or conflicting data. Compare similar footprints with different uses and check that openings still fit.
5. **Citywide repairs.** Recount [foundation, path and surface defects](testing.md#comparing-two-packed-cities) on the pinned city. Prioritize broken journeys, unsupported buildings along lines 11, 12 and 13, then remaining surface overlaps and paving seams. Compare each repair with an unaffected example and a fresh build.
6. **Journey checks.** Check [Metro transfers and controls](issues.md#metro-section). Recheck the [Hakamäentie footways](issues.md#map-and-movement) after the bridge rebake. Protect Line 12 in both directions at 15 and 60 Hz.

**Working lifts at every Metro station.** Check [lift-only routes and controls](metro.md) first at Finnoo C and Soukka A/B. Verify every served floor with keyboard and touch, including transfers and the return to the street. Track gaps separately from escalator access.

**Metro expansion is underway.** Use the [full service patterns](metro.md) to check the western extension and both eastern branches. The local selector reaches [Kivenlahti](metro-stations-west.md). Qualify the first three stops through Matinkylä against the expanded city, then the remaining five. Check both tracks, through trips, Tapiola turnbacks, platform halls, lifts and street entrances before opening each section. The [I/P Ring Rail Line](#expansion-after-the-current-tram-network) is being built in parallel, starting with Helsinki–Pasila.

### Historical city audit

The 16 December HRI and LiDAR build predates the 16-station city and the paved-plant filter. Use these results to locate examples. Run `.venv/bin/python -m qa.city_quality CITY --json .local/city-quality.json` on the intended city before setting new targets.

| Check | Baseline (16 Dec 2026) | Previous (1.9.0) | Follow-up |
| --- | ---: | ---: | --- |
| Tile heightfield seams (`4,032` joins) | **0** | 0 | Keep at 0. |
| Prop grounding (`21,497` props) | **0** | — | Keep at 0 (no floating, buried, water, or in-building props). |
| Landmark anchors (`396` samples) | **0** | 0 | Keep at 0. |
| Opaque overlapping pairs (`12` landmarks) | **193** (`24.27 m²`) | 193 | All 193 pairs are on `redi`; 11 other landmarks are at 0. |
| Building foundations (`21,746` buildings) | **2,089** candidate / **808** unknown (`18,781` within 5 cm) | +341 newly supported, 1 new/worse (`b770041`) | Inspect `b770041` and the `31` severe floating/underwater buildings in `sanity.buildings` (worst: `b792319` in `0_-7` at 24.15 m, `b873091` in `-5_-17` at 14.66 m, `b874380` in `25_-15` at 12.84 m). |
| Walk/cycle path interruptions | **146** candidate / **1,382** unknown | 518 / 2,685 (-71.8% / -48.5%) | Clear remaining `146` candidate gaps (off-route footway/cycleway transitions). |
| Trapped green seam slivers | **8,669** (`1,043` tiles) | 88,652 (-90.2%) | Worst tiles: `5_-18` (212), `26_-17` (120), `24_0` (92). |
| Plants on paved cells (`sanity.plants`) | **2,568** | — | Recheck the filter for plants overlapping `ROAD`/`TRAM`/`CYCLE` cells (e.g. `-10_-10`, `-10_-11`). |
| Steep paved cells (`slope > 0.45`) | **1,508,347** | — | Audit steep paving vs authored stairs/ramps; add stair/ramp exemption to `qa/surface_sanity.py` so real slope defects stand out. |

### Automated city checks

The [whole-city comparison](testing.md#comparing-two-packed-cities) checks borders, measured supports, public passages, pavement interruptions, mesh ownership and competing model surfaces in one command. Use it on ordinary and off-route tiles and review new unknowns after a refresh.

The December follow-up pairs a review of everyday buildings with targeted work on malls, libraries, churches and other local landmarks. Use the same source and geometry rules across districts. The [city plan in PR 86](https://github.com/emiliarepo/ratikka/pull/86/changes) is a design reference.

- **Stock façades.** Vary window groups and ground floors by building use, age and street frontage. Test that complete openings fit inside the wall at setbacks, corners, sloped roofs and courtyards. Compare both tram directions, street views and distant views. Count lost openings as well as cut ones.
- **Stock terrain.** Keep measured surfaces and levels ahead of inferred paving or vegetation. Include negative controls for mixed streets, courtyards, parks and the line 12 terminus.
- **Bridge continuity.** The Laajasalo cycleway shifted sideways across an entire bridge. Check the centre, width, heading and level of each strip against both banks. Record a missing independent survey as unknown. Include the approach from each direction at 15 and 60 Hz.

Use repeatable checks for coverage across every playable tile. Spend manual review time on failures, representative journeys and places where a custom model makes a visible difference.

1. Extend the [packed network checks](rails.md) to compare the rendered surface, collision and walking levels with the rail bed, overhead equipment, platforms, door thresholds and bridge landings. Test both sides of tile seams and each level of stacked crossings.
2. Run the [street continuity checks](rails.md) and [foundation checks](terrain.md) together. Catch cut-off roads, footpaths and cycleways, unsupported walls and buried entrances. Apply the same rules to generated buildings and custom replacements.
3. Run changed tiles and neighbours on each edit and the full network before release. Report coverage, skipped cases and new failures by line and tile. Attach stable feature IDs, measured differences and a camera position. Fix recurring causes in the compiler or renderer and retain each confirmed example as a regression test.

### Open data for an ordinary playable city

Use [Helsinki Region Infoshare](https://hri.fi/fi/) to find regional datasets. Check each layer’s publisher, licence, survey date, coverage and vertical datum before a build uses it. Keep accepted manual edits and measured roofs. Treat gaps as unknown rather than inventing continuity.

1. **Traffic that feels local (wired on main, #315).** Helsinki's [road traffic volumes](https://avoindata.suomi.fi/data/dataset/liikennemaarat-helsingissa/resource/d0fc6072-0090-4c45-aa11-07e2385cf6f0) and [cyclist counts](https://avoindata.suomi.fi/data/fi/dataset/helsingin-pyorailijamaarat) are now wired into `sources/traffic/extract.py` and `tooling/sources/traffic/compile.mts` with gridlock-safe `[0.55, 1.35]` demand bounds. Follow up by fetching the optional `.local/sources/hri/volumes/*.json` count-station tables and replaying constrained junctions if widening demand further.
2. **Walkable levels and entrances.** Use [Service Map accessibility data](https://kaupunkialustana.hel.fi/ohjeet-2/tpr-rajapinnat/) and the city's [outdoor accessibility routes](https://www.hel.fi/fi/uutiset/ulkoreittien-esteettomyystiedot-entista-paremmin-saatavilla) to identify public routes, entrances and steps. Join them to surveyed heights only where the level is supported. First prove a stop-to-door journey at Messukeskus–East Tripla without false hills or paths crossing a deck. Then check Kruunusillat, keeping rail, walking and cycling, and lower surfaces separate.
3. **Vegetation and pavement beyond the tracks.** Use the [HSY land-cover integration](surveys.md#regional-samples) to verify continuous canopy, low vegetation and paved context beyond the municipal tree inventory. Land cover does not establish individual tree positions, prop locations or lane edges.

### Art direction for generated streets

- **Jagged edges on automatically generated roads.** The current smoothing pass still leaves sawtooth or scalloped asphalt edges against paving and grass in areas without hand-authored corrections. Fix the automatic pipeline rather than patching isolated streets. Preserve manually refined areas and check ordinary straight roads, bends and intersections at street level, including across tile boundaries.

- Make ordinary blocks look intentional before adding hero assets. Build on the stock façade rules above: roof silhouettes, window groupings and distinct ground floors should reflect building age, use and frontage. A Pasila office slab and a Vallila apartment block should read differently even at tram speed. Keep the detailed trams and approved landmark work.
- Make the pavement readable at a glance: continuous kerbs, planted strips and canopy, and props placed on the surfaces they belong to. Prefer coherent shapes and material contrasts to noisy detail or one-off overlays.
- **Everyday street detail.** Add a little litter where it would naturally collect: a paper cup near a stop bin, a wrapper in a gutter or wet leaves against a kerb. Keep it sparse and varied by street use and season. Place it on the correct surface without cluttering rails, platforms, accessible paths or the view from the cab. Check ordinary streets on foot as well as from a moving tram.
- **City wildlife.** Check the 17 species in the [wildlife checks](progress.md#metro-and-wildlife-19-december-local-branch) with full traffic on phone hardware. Look for animals in closed spaces, on active vehicle paths or at unloaded tile edges.
- Give winter light a clear palette: cooler shade, warmer stops and lit windows, calmer colours in the distance. Preserve signal, kerb and rail legibility in every lighting preset. Don't rely on a retro filter to disguise terrain or geometry errors.
- Judge the baseline on unretouched blocks, starting near Messukeskus. Compare moving cab and on-foot views in daylight and at winter dusk, across a tile boundary and a change of level. A result that only looks good at a showcase landmark does not pass.

### Priority defects and acceptance tests

- **Avoid gridlock across the network.** Use the [traffic replay](traffic.md) on different service days and times. Give vehicles room to leave a crossing before they enter. Keep a tram's claim during a genuine restart, release it when parked and retain physical clearance in both states. Diagnose chains of waiting cars, cycles and passengers missing their booked tram. Exercise the same cases without emergency recovery. Use timestamps and IDs only to reproduce failures. Require the same behaviour on other schedules.

- **Traffic verification.** Extend `qa/verify_traffic_protocol.py` beyond the covered reservation cycles. Check crossing leases, downstream clearance and bounded dwell with live cars, cyclists and trams.
- **Overnight jam-detection harness (`qa/jam_watch.py`).** Run `.venv/bin/python qa/jam_watch.py --hours 8 --rates 15,60 --no-recovery` overnight to sweep network scenarios across routes, days, times, and rates, logging every run to `.local/qa/jam-watch.jsonl` and deduplicated jam reproducers to `.local/qa/jam-watch-summary.json`.
- **Rare winter track obstruction.** Try an optional driving scenario where a car parked too close to the rails blocks the tram’s swept path. Let the driver stop short, report the blockage and resume once it clears, rather than driving through or pushing the car. Test early visibility, braking on low adhesion, queue recovery and a clear-track control so ordinary parked cars don’t trigger the event.
- **Shared termini.** [The revised timetable](service.md) on main lets vehicles switch between 11 and 13 at Maistraatintori and between 6 and 8 at Arabianranta. Retain the 18:16 weekday and Saturday 07:30 depot checks. Distinguish useful open-door waits from queues. Inspect remaining closed-door holds, especially at H0238 and H0239.
- **Floating buildings and diagonal cuts.** Check [foundations and template buildings](issues.md#terrain-and-building-support) across the entire network, including lines 11 and 13. Detailed scenery still needs the same checks.
- **Broken street geometry.** Turn the [continuity plan](rails.md) into automated tests of the finished city, including roads, footpaths, cycleways, kerbs, crossings and bridge ends.

For each confirmed defect, retain a small example that fails before repair and passes afterwards. Report untested areas, intentional exceptions and new suspects separately. Use the same tests on hand-built and imported geometry.

### Scenery review across all lines

1. **Eastern line 12.** Start at Yliskylän keskusta. Ride west through Yliskylänkulma, Reiherintie, Gunillankallio and Hopealaakso to Kruunuvuori, then return. Check the changes of level, street edges and ordinary apartment blocks as closely as the major crossings.
2. **Lines 2 and 3.** Retain the [Messukeskus, eastern Tripla and floating building reports](issues.md#terrain-and-building-support). Revisit the Olympia cycleway and the approaches through Kallio.
3. **Every remaining corridor.** Use the [route table](#regular-routes-and-scenery) to cover all 32 tram directions on the expanded build, including the weekend branches and a fresh check of 11 and 13. Reuse shared terrain fixes, then review each approach independently.

Use Koirasaaret and the line 13 street work as references. Automate coverage of every stop and the stretches between stops. Sample cab, passenger and pavement views in both directions. Inspect flagged locations and high-impact views by hand. Keep before and after evidence. Track untested tiles separately, including side streets and areas beyond the tracks.

**Longer term.** Grow an [independently editable Helsinki](rails.md) block by block. Preserve authored streets and buildings across data refreshes, even if they eventually replace most of the original imports.

## Release priorities

- **X54 clearance on city routes.** The X54 is already available on lines 4 and 5. Repeat the [clearance checks](service.md) against each new city bake, including walking approaches, moving cab views and lower frame rates. Review 5T independently.

- **Water and shade in motion.** The [shoreline and sunlight changes](graphics.md) merged in #229. On the next release verify moving reflections, street shadows and fine detail on both light and high settings. Retest on a phone. Record frame times separately from the visual comparison.
- **Sunny streets.** [Daylight](graphics.md), [layered trees](graphics.md#trees) and [High street materials](terrain.md) are on main. Improve distant shade, tree transitions and ground contact at midday. Preserve warm sunsets and compare the same moving views for GPU time and memory on Light and High. Keep Godot and Rust comparisons for a later session.
- **AAA-level graphics.** Aim for film-quality lighting, believable materials, detailed trees and grounded contact shadows in motion. Capture the same cab, street and window views by day, rain, sunset and night. Measure shimmer, frame times and memory against the previous release, including a lower-tier phone. Keep demanding effects optional. Compare renderers on these same shots.
- **Artic X34 regression checks.** Retest the alternative front-door landing at Hietalahdentori and [mixed-fleet identity](service.md) after the next city rebuild.
- **Score and audio follow-up.** Extend the [shipped score](sound.md#music) with additional weather and late-shift moods without repeating pieces or crowding out announcements. Verify touch unlock, pause, independent levels and streaming memory on phones.
- **Encounters.** Keep the current rotation stable while watched, and give new date-limited events at least a full month.
- **Retire Beta labels per service.** Check the whole ride both ways at normal and low simulation rates, including applicable weekdays or weekends, boarding, turning, interchange, and side streets. Resolve severe terrain faults and stalls, verify menu and map labels together, and record any remaining minor gaps. A completed building alone does not qualify a service.

## Regular routes and scenery

**Playable** means both directions work in the main game. **Beta** marks a playable first pass. Check both directions after each terrain rebuild. H and N services remain map references. **Lighter** describes the building work on a new street. It still needs usable terrain, continuous rails, mapped buildings, collision checks and the major landmarks seen from the tram. A shared section inherits the earlier line’s improvements. The survey covers the regular central network. A route on the map alone does not count as a finished journey.

| Service | Termini in the working timetable | Play and building coverage |
| --- | --- | --- |
| 1 weekdays | Telakkakatu – Pohjolanaukio | [Playable](service.md). Lighter along Telakkakatu and Käpylä. |
| 1T weekends | Länsiterminaali 2 – Pohjolanaukio | [Playable](service.md). Lighter on the west harbour arm and Ruoholahti canal. |
| 2 | Olympiaterminaali – Messukeskus | Playable. Olympia Terminal, Old Market Hall, Cathedral and Stockmann are modelled. Verify the western shopping streets, turns, Pasila approach and the exhibition grounds. |
| 3 | Olympiaterminaali – Kuusitie | Playable. Eira Hospital, Kallio Church, Kallio Library, Kallio street cuts and the southern quays have dedicated work. Lighter in Alppila and around Kuusitie. Linked service with 2. |
| 4 | Merisotilaantori – Saunalahdentie | [Playable](track-evidence.md#lines-4-and-10). Lighter on Katajanokka and in Munkkiniemi. [Paciuksenkatu](track-evidence.md#lines-4-and-10) has separate surfaces for the bay crossing and lower walking and cycling route. Shares Musiikkitalo, Oodi and the Opera with 10. |
| 5 weekdays | Tahitinkatu – Katajanokan terminaali | [Both directions passed](service.md), including the bridge views. Lighter in Jätkäsaari and near the ferry terminal. |
| 5T weekends | Länsiterminaali 2 – Katajanokan terminaali | [Weekend trips and four transfers passed](service.md). The 07:30 depot start also clears. Check other shared terminal departures with 7 and 9. |
| 6 | Eiranranta – Arabianranta | [Playable](service.md). Inherits central and Hakaniemi work. Paavalinkirkko marks the climb towards Arabia. Check the [new factory and mall](landmark-evidence.md#arabia-from-lines-6-and-8) as trees change season. Lighter along the south waterfront and Hämeentie. |
| 7 | Länsiterminaali 2 – Meilahden sairaala | [Weekday and weekend rides passed](service.md), including turns to 9. Lighter in Meilahti and the harbour. |
| 8 | Ruusulankatu – Arabianranta | [Service and street checks passed](service.md). The Opera and Paavalinkirkko are modelled. The [Arabia factory and mall](landmark-evidence.md#arabia-from-lines-6-and-8) mark the northern approach. Lighter around Töölö. Verify the depot turn, railway clearance and the separate tram levels at Hämeentie. |
| 9 | Länsiterminaali 2 – Ilmalantori | [Playable](line-9-review.md). Shares the central station neighbourhood and Pasila. [Ilmalantori](rails.md) now carries the terminal loop on the plaza level. Both water towers and the stairs to the waterworks are built. The harbour approaches and the station side of Ilmala still have a lighter building pass. |
| 10 | Tarkk’ampujankatu – Korppaanmäki | [Playable](track-evidence.md#lines-4-and-10). Lighter on the outer northwestern streets. The [Töölö terrain repairs](rails.md) cover seven cells shared with other lines. Shares the Mannerheimintie landmarks with 4. Check the [Tilkanvierto passage and Korppaanmäentie crossing](track-evidence.md#lines-4-and-10) from both levels. |
| 11 | Koirasaaret – Maistraatintori | Playable. Detailed Koirasaaret terminal, Haakoninlahdenpuisto and Hopealaakso. Check floating buildings at the Kruunuvuorensilta landing shared with 12 and on the northern corridor shared with 13. Remaining construction parcels are lighter. |
| 12 | Rautatientori – Yliskylän keskusta | Playable. Detailed central landmarks and bay crossings. **Priority scenery gap** east of Kruunuvuori. Keep the [church](landmark-evidence.md#laajasalo-church-from-line-12), [mall](landmark-evidence.md#saari-at-yliskylän-keskusta) and [balconies](landmark-evidence.md#gunillankallio-apartment-fronts-on-line-12) in both directions of the Yliskylä review. |
| 13 | Nihti – Maistraatintori | Playable. Detailed Sompasaari, REDI, Junatie, Verkkosaari, Vallilanlaakso, Pasila and Tripla. Follow up on Bryga, portal seams, planting and blank walls. |
| 15 | Itäkeskus – Keilaniemi | Playable. Check Huopalahti, [the northern and western landmarks](rails.md), [Aalto](landmark-evidence.md#otaniemi-campus-on-line-15), both termini and paths to the street. |

West Terminal 2, Parliament House, Karhupuisto, [Finlandia Hall](landmark-evidence.md#finlandia-hall-from-the-tram) and [Kamppi shopping centre](landmark-evidence.md#kampin-keskus) are integrated. The [five civic landmarks](landmark-evidence.md#five-landmarks-along-the-inner-network) cover Oodi, Musiikkitalo, the Opera, Kallio Library and Paavalinkirkko on the Vallila approach. The [landmark backlog by line](landmarks.md) includes Kiasma, the National Museum, Messukeskus and the Arabia factory. Check actual tram views before assigning further work.

- **Tram 15, Itäkeskus – Keilaniemi.** Ride the [X54 through both end changes](service.md). Revisit the [station approaches](rails.md), the bridge paths and [nearby buildings](rails.md). Check both the tram window and street. Six narrow platforms have no full shelter. Verify where pedestrians can reach the shared paths and short stairs.

## Journey menus and remaining checks

Retain the existing journey picker and original opening view. [Title, Pause, theme and release-history checks](interface.md#title-and-pause) cover desktop and emulated touch. Verify touch and focus behaviour on physical phones and controller hardware. Keep the in-game “What’s new” and generated changelog in sync and in English.

## Graphics and trees

- **Walking and performance.** [Movement and the follow camera](controls.md) and [mesh retirement](performance.md#when-the-graphics-context-is-lost) merged in #231. Check starting, braking, turning, stairs and boarding on keyboard, touch and controller.
- **Sky and cloud motion.** Replace the back-and-forth cloud jiggle with a coherent sky: cloud layers should drift continuously with the wind, evolve without obvious loops or resets, and stay stable as the camera moves. Keep day/night and weather transitions coherent with scene lighting. Verify in time-lapse and from a moving cab on High and phone presets.
- **Underground graphics.** Compare an approaching train, lit platforms and signage from each side. Check dark tunnel approaches and daylight exits on Light and High. Keep distant stations and outdoor scenery out of memory when they cannot be seen.

**Priority 1.** Make the visual improvement apparent from a moving tram. Target stable shadows and fine detail, light and shade under vehicles and bridges, convincing glass and lit interiors, varied ground materials, winter snow cover, wet streets and water reflections. Compare the current game with proposed improvements in [matched moving scenes](engines.md#next-graphics-comparison). Keep expensive effects on High. Measure frame pacing and memory on lower settings too.

- **Test tree transitions.** Follow the same row of trees from a passenger window, walk around one, then fly above it in Bird mode. Check summer and leafless views for visible X shapes, edge-on gaps, sudden jumps in size or colour, drifting shadows and flicker. Repeat on a phone preset with the same tree positions and route.

## Remaining checks by feature

| Feature | Check |
| --- | --- |
| [Map coverage](issues.md#map-and-movement) | Check holes, shorelines, deep water and walkable bridge pins in both themes. |
| [Track continuity](terrain.md) | Inspect new points in motion and retain the Kaivokatu close camera. |
| [Grades](rails.md) | Check Pengerkatu, Siltavuorenranta and Abraham Wetterin tie against source and grade. |
| [Level crossings](terrain.md#crossings-and-stairs) | Audit ambiguous endpoints and [zebra crossings](terrain.md#crossings-and-stairs). |
| [Wall collision](buildings.md) | Check custom landmarks, underpasses and the 19 platform walks at [Central](landmark-evidence.md#elielinaukio-5). |
| [Frame pacing](buildings.md) | Repeat accelerated street-life replays at normal speed and inspect stalls during turns. |
| [Boarding](vehicles.md) | Smooth seat and cab transitions. Verify [gamepad controls](controls.md#gamepad) on hardware. |
| [Traffic](service.md) | Check final duties, queues behind slow trams and opposing cars on curves at Finkensilta. |
| [Depot runs](../tooling/tests/depot-runs.test.mts) | Extend coverage to the remaining mapped legs. Follow vehicle identity and displayed service through each handoff. |
| [Bird mode](controls.md#bird-mode) | Check collision around ornaments and orbit response over roofs. |
| [Graphics](renderers.md) | Refine steep wet roads, articulated glazing and vehicle grounding. |
| [Desktop previews](desktop.md) | Add signing and Intel Mac support if players ask for them. |

## Order of work, agreed 22 December 2026

The owner agreed to this order. Driver shifts, the current Helsinki start, winter, photo mode and ticket inspectors from the earlier list are done.

1. **Release 2.3.0** with the flicker fix, the second new city and a fix for the iPhone crash.
2. **Repository cleanup.** Follow the [cleanup plan](cleanup-plan.md), which answers [the layout request](#later-projects). Run nothing else large beside it.
3. **Faster start.** Combine the roughly 890 script requests before the menu. The new city already shrinks the first download.
4. **Road bridges.** Recount the main-road bridge sections without a deck on the new city, then close the gaps. Join the side roads that stop short at the interchanges near (−7200, −4400), (−16800, −5600) and (2000, −13200).
5. **Smooth approach to Metro stations.** Started on 22 December. Build deep platforms in slices.

Then, or alongside when they touch no shared files:

- **More variety in events and encounters.** Add new kinds, not only new props at more stops, with summer scenes and scenes at the newer Metro and Ring Rail stations and their neighbourhoods. The owner likes deadpan, absurd comedy like the ticket inspectors.
- **Clouds and winter trees on High and Ultra.** Give clouds depth and steady drift, and give bare trees fine twigs. Wait for the flicker fix, which changes the same files.
- **The next graphics push, in the broad sense.** On 22 December the owner named [Bike Around NYC](https://bikearoundnyc.com) as looking amazing at certain points. Compared with it, our streets lack depth at eye height more than they lack effects. Prove one ordinary Helsinki corner first, in daylight and after dark, and compare moving views before spreading each part over the whole city by rule. The [plan](graphics-push.md) picks the corner and proposes a different order: light and colour, then shop rooms, ground and density, with modelled façade details later. The first reading was:
  1. **Street level.** Shopfronts with visible lit rooms, doors and thresholds. Windows set into the wall, with sills and cornices.
  2. **Ground.** Asphalt patches, cracks, worn paint, kerb stones, manholes, leaves and raised cobbles.
  3. **Light and colour.** Sun warmer than shade, light bouncing off sunlit walls, distance haze, and a dusk that isn't grey. Calmer greens and yellows.
  4. **People and cars.** Natural proportions, clothes, faces and walking for the nearest ones, and car paint that reflects the street.
  5. **Small things.** Plants, bicycles, signs and bins where they belong.

  High and Ultra get the full look. Light and phones keep their memory limits.
- **A drivable Banaani night shift.** Suggested to the owner, who has not decided.

Later, not now: **buses** and the **Suomenlinna ferry**.

## Longer-term gameplay

- **Physical season and weather effects.** Build on the four independent seasonal presets. Check road treatment, snow depth, visible breath and ambient sound alongside seasonal adhesion. Check twilight and underpass legibility in each.
- **Older Helsinki rolling stock.** Expand beyond the Artic family. Research the Valmet articulated generations, low-floor rebuilds and historic two-axle cars. Give each its correct profile, paint, doors, cab, wheelbase, motor character, period route board, operating constraints and compatible routes. Keep operator liveries and archive photography documented.
- **Every seat should work.** Allow the player to sit at either driving desk and choose any passenger seat, including those in the articulated sections. Derive camera anchors from the same seat placements as the mesh. Keep sightlines correct through curves and let players stand up, change seats, board and leave through open doors.
- **First and third person.** Bring both perspectives to walking and to tram travel where appropriate. Preserve heading and seat selection when switching. Keep the third-person camera clear of walls and overhead wires and show the player's own character on foot.
- **Control feel.** Tune braking, throttle response, looking, walking and camera transitions with people using keyboards, trackpads, mice, gamepads and touchscreens. Test low and variable frame rates, latency and small movements. Include separate sensitivity controls, inversion, remapping and reduced motion.
- Expand car and pedestrian routing into full persistent journeys and boarding groups. Derive signalling, actual speed zones and intersection behaviour from verified infrastructure.
- Review historic landmarks from street level and model missing entrances and storefronts.
- The expanded game has [ten original scenes](events.md#working-on-encounters), [three in Kamppi](events.md#kamppi-at-simonkatu), [18 seasonal and neighbourhood encounters](events.md#original-winter-installations) and two later groups of 17 and 16. Keep adding batches of 15–20. Revisit quiet intervals and hold each choice steady while watched. Make seasonal events available throughout the selected season or for at least a month.
- **Local conversations.** Expand voiced coverage beyond the [current pack](sound.md#street-voices). Keep captions and the synthetic voice disclosure, and compare volume from the street and behind glass.
- [Six vessels](traffic.md) follow surveyed water and pass beneath the bridges. Next check shoreline activity and the movement of passengers at real landings.

## Launch trailer

### Full network trailer

Finish track geometry and station access, verify the full I/P loop and Metro, then release. Start trailer production after release. Seasonal events and encounters can follow the trailer and do not block release. Make a fast-paced 60–120 second trailer with the best available in-game graphics. Aim for 90 seconds and show as many distinct builds and playable features as viewers can follow.

Open on an Sm5 cab powering out of Helsinki. Match cuts on closing doors, passing trains and station lights to move between tram driving, Metro platforms and the airport loop. Follow a passenger through a transfer, a lift-only entrance and a street crossing. Intercut landmarks, neighbourhoods, detailed interiors and wide city views. Give the most distinctive spaces, including Finnoo’s rock gallery, a moment to breathe. Build the rhythm around an original score, door chimes, traction sounds and tram bells. End with a wide network reveal and a readable play address.

### Original launch film

[Yli veden](../cinema/README.md) is the 58-second launch film. Its first four seconds show the game’s Artic X54 in a Blender Cycles depot with ray-traced light and reflections. The rest uses the High WebGL renderer at 24 frames per second with choreographed camera and vehicle movement. The edit includes the playable network, the three trams, boarding and exploration, and credits with the public game address. The score and sound effects are original. Keep rendered media out of the game download and source repository.

### Expanded city and metro films

- **Expanded city.** [West to Espoo](../cinema/espoo/README.md) runs 84 seconds. The 1080p and 720p files were delivered privately. Rebuild the directed gameplay takes and soundtrack from the release before changing the edit. The latest local mix uses the replacement bilingual call.
- **Metro.** [Into daylight](../cinema/metro/README.md) runs 96 seconds. The film follows an eastbound M300 from Rautatientori to Kalasatama. The 1080p and 720p files were delivered privately. The combined cut uses fresh metro footage.
- Review a contact sheet first, then the whole cut with sound. Check legible captions, flicker, audio levels, credits and the play URL on a phone. Keep the original trailer available. Keep masters, raw captures and exports outside Git.

### Seasonal encounters around the network

Add events and encounters at the new Metro and Ring Rail stations and in their surrounding neighbourhoods. Build on the Tapulikaupunki spruce and regional winter light art. Spread new scenes beyond existing displays such as Stockmann. Verify the location against local photographs, check views from the station and street, keep walking routes clear and confirm the landmark disappears outside its season.

## Later projects

- **Street detail.** Revisit the reusable [shopfronts](buildings.md), ordinary façades, planting, winter ground treatment and vehicle contact shadows. Check existing work against the current city before rebuilding anything. Reserve bespoke entrances for visible sites.
- **Waterfront.** Add vessel movements and passenger activity around the quays.
- **Special services.** Retain rare SpåraKOFF appearances in ordinary service. Keep the optional two-car [summer circuit](surveys.md#spårakoff-circuit) as a later idea with staggered departures and a separate game timetable. Keep H and N services off the playable list.

- **Simplify the repository layout (owner request, 22 December 2026).** The owner finds there are too many top-level folders. This comes next after 2.3.0. The shared-code, traffic and lamp work has merged. The second city bake and the flicker fix still have to land, because they change the same files. Start no other large change to `src/` until the moves are done. The owner approved the [cleanup plan](cleanup-plan.md) the same day. Each move is one script-made pull request with no behaviour changes, and `src/` moves in one go.
  - Drop the `tooling/` and `browser-tooling/` mirrors by keeping each TypeScript tool beside the code it serves. They are still compiled, so the minimum Node version stays.
  - Move `types/` under `tests/`, join `score/` and `cinema/` as `media/`, and move `sources/` under `compiler/`.
  - Keep `functions/` at the root, where Cloudflare Pages looks for it.
  - Group the 68 `src/` folders by area, and split everyday checks from one-off investigations in `qa/`.

## Expansion after the current tram network

- **Complete the Metro.** Extend the current Tapiola to Itäkeskus corridor west to Kivenlahti and east to both Vuosaari and Mellunmäki. Check M1 and M2 service patterns, branch selection, turnbacks, street access and transfers in both directions. Verify the track profile and structures before opening each section.
- **I/P Ring Rail Line.** Add both directions from Helsinki Central via Pasila, the airport and the two approaches through Tikkurila and Huopalahti. Start with track and platform coverage, timetable data and interchange walks. Check a full circuit each way, including the underground airport section. Keep the existing [parked trains](commuter-rail.md#sm5) clear of active tracks.

**Regional city coverage.** Bake both eastern Metro branches and the full Ring Rail alignment with a comfortable exploration margin. The regional preset targets at least 1.5 km beyond the tracks. Check the packed city and retain the previous bake. Keep I/P private until the complete loop is playable in both directions.

- Ring Rail station identity remains a release priority. Match HSL layouts and current photo references, including Puistola’s replacement glazing and the red brick Tapulikaupunki shops. Finish shop entrances, fascia, platform furniture and accessible street links. Compare neighbourhood material distributions after the next regional source assembly.
