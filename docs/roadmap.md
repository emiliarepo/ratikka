# RATIKKA development roadmap

## Active requests • 15 December 2026

### Ordered next-up queue (16 December 2026)

1. **Seasonal physics & living atmosphere (3 — landed on main).** Added `railAdhesion(season, weather)` in `src/core/drive.ts` (dry summer/spring `1.0`, winter frost `0.88`, rain `0.84`, autumn *lehtikeli* `0.74`, winter snow `0.72`) with `cab.slip` wheel-slip telemetry and decisive magnetic emergency braking, plus dynamic `seasonalWind(season, weather, time)` driving `floraWind`, sea chop, and precipitation slant in `src/view/stage.ts`.
2. **Whole-city QA defect sweep (2).** Drive down the 16 Dec 2026 HRI + 1 m LiDAR baseline below: trim the `2,568` plants on paved cells (`sanity.plants`), fix the `31` severe floating/underwater buildings (`sanity.buildings`, starting with `b792319`, `b873091`, `b874380`) plus `b770041`, clear the `193` overlapping opaque pairs on `redi`, and reduce the remaining `146` path-gap candidates and `8,669` green seam slivers.
3. **Thorough formal traffic verification — Round 3 (in progress).** `qa/verify_traffic_protocol.py` now proves 0 deadlocks across ring-capacity pairs, 3-way `'exit'` cycles, exhaustive N-actor (`N = 2..4`) mixed `'body'/'capacity' + 'exit'` cycles, and two-tram `opposed()` draining deadlocks (`src/traffic/index.ts`). Next: run an overnight 8-hour `qa/jam_watch.py --hours 8 --rates 15,60 --no-recovery` sweep and re-run the full Line 9 acceptance matrix to graduate Line 9 out of Beta.
4. **Automatic loop turnarounds & depot runs (verified on main, `tests/depot-runs.test.mjs` 5/5).** Kuusitie (`3-0 → 3-1`), Olympia (`2-1 → 3-0`, `3-1 → 2-0`), Jätkäsaari (`7-1 → 9-0`, `9-1 → 7-0`), `3 → 3H → H` depot HUD transitions, and all 30 compiled route directions verified on the promoted HRI city.
5. **Helsinki Shift scorecard (6 — landed on main).** Added `ShiftTracker` (`src/core/shift.ts`) wired into `Session` and `journey()` (`src/ui/guidance.ts`), silently tracking stop discipline, braking smoothness, speed-limit adherence, and low-adhesion wheel slip and surfacing a 1-line summary at the terminus (`<served>/<total> stops · Smoothness <n>% (<grade>)`). **Line-end scorecard (1.11.1).** The terminus now shows a card with grade, stats and a continue button that names the next duty (loop, line change, or cab and direction change) via `Session.continuation()`.

This is the project backlog. Start here after any handoff. **In progress** means a change is being built or tested. **Verified** entries link to checks or describe what a player can actually use on the main branch. Released versions are listed separately in the [changelog](../CHANGELOG.md).

- **Metro controls and HUD (verified on main, #312/#313).** Manual M300 driving without intermediate platform auto-stopping, tram-matching keybinds and minimal HUD, photo-accurate M300 cab desk, and Metro session save/resume are merged on main. Remaining work: test manual braking, overshoot/recovery, doors, terminus safety, and switching between Drive, Ride and Walk on physical gamepad and touch (320 px portrait and short landscape).
- **Metro acceptance.** Recheck all street-to-platform routes, moving escalator carry, smooth camera height, turning back, boarding and alternate exits at 15 and 60 Hz. Keep accessible shortcuts optional. Verify readable station labels and map controls in both themes from desktop through 320 px.
- **Korkeasaari tram stops.** Recreate the distinctive real-world Line 12 stops at Korkeasaari, including their shelter architecture, lighting, signage and platform details. Use current plans or photos as reference. Check both directions from the cab and on foot, including step-free access, door alignment and how the platforms meet the surrounding paths.
- **Map acceptance.** Keep bridge decks continuous, selectable and walkable over open water. Recheck land, deck and deep-water pins in both themes and both Line 12 directions.
- **Traffic acceptance.** Replay Line 9 and protect Line 12 at both rates. Verify completed trips, vehicle clearance and road progress independently.
- **Shared geometry checks.** Extend the station depth and text checks to other stations, city tiles, landmarks and vehicles. Look for overlapping surfaces and legibility from moving, oblique viewpoints.

**City import.** Every ordinary tile should get the same [geometry checks](#automated-city-checks), including places people walk to away from tram lines. Repair clear cases automatically. Keep uncertain geometry intact and return the source, location, level and reason for review. Test negative coordinates, missing neighbours, contradictory elevations, malformed footprints and pedestrian passages. Make quick local rebuilds produce the same result as a fresh city. Keep ignored paths limited to generated files, caches, private inputs and protected data. Verify the ignore rules in a clean checkout.

**Live.** [RATIKKA 1.9.0](../CHANGELOG.md) includes the ten-station [Metro Beta](metro.md), with station-specific halls and 21 street entrances. Tram lines 5, 5T, 7 and 8 have graduated from Beta; keep Line 9 in Beta pending its [acceptance replays](line-9-review.md).

**In parallel.** Address the [terminus queues](issues.md#map-and-movement), pedestrian controls, memory pressure on Safari and [graphics in motion](#graphics-and-trees). Verify the shared network at 15 and 60 Hz. Keep release checks for each Beta line independent. Preserve a clear entry point to the game on GitHub, with the postcard, Play link, suggested rides, current coverage, About text and project topics.

**Metro expansion.** The [eastern section](metro-kulosaari.md) crosses the water to Kulosaari. An extension to [Herttoniemi](metro-herttoniemi.md) needs evidence for the rail profile and the openings below three buildings. Commuter trains remain outside scope.

### Whole-city QA baseline (16 December 2026 HRI + 1 m LiDAR bake)

Promoted `.local/city-hri` → `web/city` (high-pass 1 m LiDAR DEM, HSY 2024 land cover, 9-species flora, 238 maritime marks, sliver heal, 1.67 m walk/cycle gap closure, bridge cycleway aprons, HRI road/cyclist traffic volumes). Strict audit (`python -m qa.city_quality --strict`) baseline for follow-up fixes:

| Check | Baseline (16 Dec 2026) | Previous (1.9.0) | Actionable targets for future agents |
| --- | ---: | ---: | --- |
| Tile heightfield seams (`4,032` joins) | **0** | 0 | Keep at 0. |
| Prop grounding (`21,497` props) | **0** | — | Keep at 0 (no floating, buried, water, or in-building props). |
| Landmark anchors (`396` samples) | **0** | 0 | Keep at 0. |
| Opaque overlapping pairs (`12` landmarks) | **193** (`24.27 m²`) | 193 | All 193 pairs are on `redi`; 11 other landmarks are at 0. |
| Building foundations (`21,746` buildings) | **2,089** candidate / **808** unknown (`18,781` within 5 cm) | +341 newly supported, 1 new/worse (`b770041`) | Inspect `b770041` and the `31` severe floating/underwater buildings in `sanity.buildings` (worst: `b792319` in `0_-7` at 24.15 m, `b873091` in `-5_-17` at 14.66 m, `b874380` in `25_-15` at 12.84 m). |
| Walk/cycle path interruptions | **146** candidate / **1,382** unknown | 518 / 2,685 (-71.8% / -48.5%) | Clear remaining `146` candidate gaps (off-route footway/cycleway transitions). |
| Trapped green seam slivers | **8,669** (`1,043` tiles) | 88,652 (-90.2%) | Worst tiles: `5_-18` (212), `26_-17` (120), `24_0` (92). |
| Plants on paved cells (`sanity.plants`) | **2,568** | — | Trim inferred understory/plants overlapping `ROAD`/`TRAM`/`CYCLE` cells (e.g. `-10_-10`, `-10_-11`). |
| Steep paved cells (`slope > 0.45`) | **1,508,347** | — | Audit steep paving vs authored stairs/ramps; add stair/ramp exemption to `qa/surface_sanity.py` so real slope defects stand out. |

### Automated city checks

The [whole-city comparison](city-quality.md) checks borders, measured supports, public passages, pavement interruptions, mesh ownership and competing model surfaces in one command. Use it on ordinary and off-route tiles and review new unknowns after a refresh.

The December follow-up pairs a review of everyday buildings with targeted work on malls, libraries, churches and other local landmarks. Use the same source and geometry rules across districts. The [city plan in PR 86](https://github.com/emiliarepo/ratikka/pull/86/changes) is a design reference.

- **Stock façades.** Vary window groups and ground floors by building use, age and street frontage. Test that complete openings fit inside the wall at setbacks, corners, sloped roofs and courtyards. Compare both tram directions, street views and distant views. Count lost openings as well as cut ones.
- **Stock terrain.** Keep measured surfaces and levels ahead of inferred paving or vegetation. Include negative controls for mixed streets, courtyards, parks and the line 12 terminus.
- **Bridge continuity.** The Laajasalo cycleway shifted sideways across an entire bridge. Check the centre, width, heading and level of each strip against both banks. Record a missing independent survey as unknown. Include the approach from each direction at 15 and 60 Hz.
- **Flicker.** Resolve competing opaque faces in shared geometry builders and the compiled city. Check identical, partial and reversed surfaces, doors, recesses and tile boundaries. Measure rendering order sensitivity separately from edge shimmer during motion.

Use repeatable checks for coverage across every playable tile. Spend manual review time on failures, representative journeys and places where a custom model makes a visible difference.

1. Extend the [packed network checks](network-gate.md) to compare the rendered surface, collision and walking levels with the rail bed, overhead equipment, platforms, door thresholds and bridge landings. Test both sides of tile seams and each level of stacked crossings.
2. Run the [street continuity checks](junctions.md#network-continuity-backlog) and [foundation checks](perustus.md) together. Catch cut-off roads, footpaths and cycleways, unsupported walls and buried entrances. Apply the same rules to generated buildings and custom replacements.
3. Run changed tiles and neighbours on each edit and the full network before release. Report coverage, skipped cases and new failures by line and tile. Attach stable feature IDs, measured differences and a camera position. Fix recurring causes in the compiler or renderer and retain each confirmed example as a regression test.

### Open data for an ordinary playable city

Use [Helsinki Region Infoshare](https://hri.fi/fi/) to find regional datasets. Check each layer’s publisher, licence, survey date, coverage and vertical datum before a build uses it. Keep accepted manual edits and measured roofs. Treat gaps as unknown rather than inventing continuity.

1. **Traffic that feels local (wired on main, #315).** Helsinki's [road traffic volumes](https://avoindata.suomi.fi/data/dataset/liikennemaarat-helsingissa/resource/d0fc6072-0090-4c45-aa11-07e2385cf6f0) and [cyclist counts](https://avoindata.suomi.fi/data/fi/dataset/helsingin-pyorailijamaarat) are now wired into `sources/traffic/extract.py` and `tooling/sources/traffic/compile.mts` with gridlock-safe `[0.55, 1.35]` demand bounds. Follow up by fetching the optional `.local/sources/hri/volumes/*.json` count-station tables and replaying constrained junctions if widening demand further.
2. **Walkable levels and entrances.** Use [Service Map accessibility data](https://kaupunkialustana.hel.fi/ohjeet-2/tpr-rajapinnat/) and the city's [outdoor accessibility routes](https://www.hel.fi/fi/uutiset/ulkoreittien-esteettomyystiedot-entista-paremmin-saatavilla) to identify public routes, entrances and steps. Join them to surveyed heights only where the level is supported. First prove a stop-to-door journey at Messukeskus–East Tripla without false hills or paths crossing a deck. Then check Kruunusillat, keeping rail, walking and cycling, and lower surfaces separate.
3. **Vegetation and pavement beyond the tracks.** Rebuild the city with the [HSY land-cover integration](region.md), then verify continuous canopy, low vegetation and paved context beyond the municipal tree inventory. Land cover does not establish individual tree positions, prop locations or lane edges.

### Art direction for generated streets

- **Jagged edges on automatically generated roads.** The current smoothing pass still leaves sawtooth or scalloped asphalt edges against paving and grass in areas without hand-authored corrections. Fix the automatic pipeline rather than patching isolated streets. Preserve manually refined areas and check ordinary straight roads, bends and intersections at street level, including across tile boundaries.

- Make ordinary blocks look intentional before adding hero assets. Build on the stock façade rules above: roof silhouettes, window groupings and distinct ground floors should reflect building age, use and frontage. A Pasila office slab and a Vallila apartment block should read differently even at tram speed. Keep the detailed trams and approved landmark work.
- Make the pavement readable at a glance: continuous kerbs, planted strips and canopy, and props placed on the surfaces they belong to. Prefer coherent shapes and material contrasts to noisy detail or one-off overlays.
- **Everyday street detail.** Add a little litter where it would naturally collect: a paper cup near a stop bin, a wrapper in a gutter or wet leaves against a kerb. Keep it sparse and varied by street use and season. Place it on the correct surface without cluttering rails, platforms, accessible paths or the view from the cab. Check ordinary streets on foot as well as from a moving tram.
- **City wildlife.** Add pigeons and small birds around squares and parks, gulls along the waterfront, and occasional ducks or other animals where the habitat fits. Give them simple behaviour such as foraging, perching or scattering as a tram approaches. Keep animals out of closed spaces and active vehicle paths, and check that busy scenes still run smoothly on phone presets.
- Give winter light a clear palette: cooler shade, warmer stops and lit windows, calmer colours in the distance. Preserve signal, kerb and rail legibility in every lighting preset. Don't rely on a retro filter to disguise terrain or geometry errors.
- Judge the baseline on unretouched blocks, starting near Messukeskus. Compare moving cab and on-foot views in daylight and at winter dusk, across a tile boundary and a change of level. A result that only looks good at a showcase landmark does not pass.

### Priority defects and acceptance tests

- **Avoid gridlock across the network.** Use the [traffic replay](traffic.md#traffic-rewrite-backlog) on different service days and times. Give vehicles room to leave a crossing before they enter. Keep a tram's claim during a genuine restart, release it when parked and retain physical clearance in both states. Diagnose chains of waiting cars, cycles and passengers missing their booked tram. Exercise the same cases without emergency recovery. Use timestamps and IDs only to reproduce failures. Require the same behaviour on other schedules.
- **Formal verification of traffic deadlock-freedom (next).** Model the road/tram reservation protocol (`src/traffic/index.ts`, `clearance.ts`, `receiving.ts`, `turning.ts`) formally to prove (or find counterexamples for) absence of indefinite wait-for cycles (`car ↔ cycle ↔ tram`) under both 15 Hz and 60 Hz steps without emergency recovery. Key properties: (1) acyclic wait-for graph across crossing leases + `receivingPrefix` + `trapsPair`, (2) bounded dwell for any tram with a clear downstream rail, (3) no mutual wake-trap between unleased approaches.
- **Overnight jam-detection harness (`qa/jam_watch.py`).** Run `.venv/bin/python qa/jam_watch.py --hours 8 --rates 15,60 --no-recovery` overnight to sweep network scenarios across routes, days, times, and rates, logging every run to `.local/qa/jam-watch.jsonl` and deduplicated jam reproducers to `.local/qa/jam-watch-summary.json`.
- **Streamlined publishing (`scripts/push_site.py`).** `scripts/package_site.py` now derives the soundtrack list dynamically from `score/render.py`, and `scripts/push_site.py` batches `.local/sites/helsinki` commits under 40 MiB to stay below the 64 MiB ChatGPT Sites per-push limit.
- **Rare winter track obstruction.** Try an optional driving scenario where a car parked too close to the rails blocks the tram’s swept path. Let the driver stop short, report the blockage and resume once it clears, rather than driving through or pushing the car. Test early visibility, braking on low adhesion, queue recovery and a clear-track control so ordinary parked cars don’t trigger the event.
- **Shared termini.** [The revised timetable](start-slots.md) on main lets vehicles switch between 11 and 13 at Maistraatintori and between 6 and 8 at Arabianranta. Retain the 18:16 weekday and Saturday 07:30 depot checks. Distinguish useful open-door waits from queues. Inspect remaining closed-door holds, especially at H0238 and H0239.
- **Flicker across the game.** Tackle shared causes in the renderer, materials and mesh generators. Keep the [Valmet desk and city views](solid.md#visible-depth-ties) as regression cases across graphics settings.
- **Floating buildings and diagonal cuts.** Check [foundations and template buildings](issues.md#terrain-and-building-support) across the entire network, including lines 11 and 13. Detailed scenery still needs the same checks.
- **Broken street geometry.** Turn the [continuity plan](junctions.md#network-continuity-backlog) into automated tests of the finished city, including roads, footpaths, cycleways, kerbs, crossings and bridge ends.

For each confirmed defect, retain a small example that fails before repair and passes afterwards. Report untested areas, intentional exceptions and new suspects separately. Use the same tests on hand-built and imported geometry.

### Scenery review across all lines

1. **Eastern line 12.** Start at Yliskylän keskusta. Ride west through Yliskylänkulma, Reiherintie, Gunillankallio and Hopealaakso to Kruunuvuori, then return. Check the changes of level, street edges and ordinary apartment blocks as closely as the major crossings.
2. **Lines 2 and 3.** Retain the [Messukeskus, eastern Tripla and floating building reports](issues.md#terrain-and-building-support). Revisit the Olympia cycleway and the approaches through Kallio.
3. **Every remaining corridor.** Use the [route table](#regular-routes-and-scenery) to cover all 32 tram directions on the expanded build, including the weekend branches and a fresh check of 11 and 13. Reuse shared terrain fixes, then review each approach independently.

Use Koirasaaret and the line 13 street work as references. Automate coverage of every stop and the stretches between stops. Sample cab, passenger and pavement views in both directions. Inspect flagged locations and high-impact views by hand. Keep before and after evidence. Track untested tiles separately, including side streets and areas beyond the tracks.

**Longer term.** Grow an [independently editable Helsinki](junctions.md#a-city-we-can-keep-editing) block by block. Preserve authored streets and buildings across data refreshes, even if they eventually replace most of the original imports.

## Release priorities

- **X54 clearance on city routes.** The X54 is already available on lines 4 and 5. Repeat the [clearance checks](vitoset.md) against each new city bake, including walking approaches, moving cab views and lower frame rates. Review 5T independently.

- **Water and shade in motion.** The [shoreline and sunlight changes](baltic.md) merged in #229. On the next release verify moving reflections, street shadows and fine detail on both light and high settings. Retest on a phone. Record frame times separately from the visual comparison.
- **Sunny streets.** [Daylight](daylight.md), [layered trees](flora.md) and [High street materials](ground-materials.md) are on main. Improve distant shade, tree transitions and ground contact at midday. Preserve warm sunsets and compare the same moving views for GPU time and memory on Light and High. Keep Godot and Rust comparisons for a later session.
- **AAA-level graphics.** Aim for film-quality lighting, believable materials, detailed trees and grounded contact shadows in motion. Capture the same cab, street and window views by day, rain, sunset and night. Measure shimmer, frame times and memory against the previous release, including a lower-tier phone. Keep demanding effects optional. Compare renderers on these same shots.
- **Artic X34 regression checks.** Retest the alternative front-door landing at Hietalahdentori and [mixed-fleet identity](fleet-acceptance.md) after the next city rebuild.
- **Score and audio follow-up.** Extend the [shipped score](score.md) with additional weather and late-shift moods without repeating pieces or crowding out announcements. Verify touch unlock, pause, independent levels and streaming memory on phones.
- **Encounters.** Keep the current rotation stable while watched, and give new date-limited events at least a full month.
- **Frequent public releases.** Group related sites and encounters into practical batches. Update the title history, package version and changelog for every new public edition and verify the existing canonical Site. Maintain a separate record of work still in review.
- **Retire Beta labels per service.** Check the whole ride both ways at normal and low simulation rates, including applicable weekdays or weekends, boarding, turning, interchange, and side streets. Resolve severe terrain faults and stalls, verify menu and map labels together, and record any remaining minor gaps. A completed building alone does not qualify a service.

## Regular routes and scenery

**Playable** means both directions work in the main game. **Beta** marks a playable first pass. Check both directions after each terrain rebuild. H and N services remain map references. Line 15 requires the [expanded city](#expansion-after-the-current-tram-network). **Lighter** describes the building work on a new street. It still needs usable terrain, continuous rails, mapped buildings, collision checks and the major landmarks seen from the tram. A shared section inherits the earlier line’s improvements. The survey covers the regular central network. A route on the map alone does not count as a finished journey.

| Service | Termini in the working timetable | Play and building coverage |
| --- | --- | --- |
| 1 weekdays | Telakkakatu – Pohjolanaukio | Beta. Lighter along Telakkakatu and Käpylä. Check railway underpasses, Wallininkatu and the curved Pohjolanaukio platform. |
| 1T weekends | Länsiterminaali 2 – Pohjolanaukio | Beta. Lighter on the west harbour arm and Ruoholahti canal. Check the through working with 5T. |
| 2 | Olympiaterminaali – Messukeskus | Playable. Olympia Terminal, Old Market Hall, Cathedral and Stockmann are modelled. Verify the western shopping streets, turns, Pasila approach and the exhibition grounds. |
| 3 | Olympiaterminaali – Kuusitie | Playable. Eira Hospital, Kallio Church, Kallio Library, Kallio street cuts and the southern quays have dedicated work. Lighter in Alppila and around Kuusitie. Linked service with 2. |
| 4 | Merisotilaantori – Saunalahdentie | Beta. Lighter on Katajanokka and in Munkkiniemi. [Paciuksenkatu](nelonen.md) has separate surfaces for the bay crossing and lower walking and cycling route. Shares Musiikkitalo, Oodi and the Opera with 10. |
| 5 weekdays | Tahitinkatu – Katajanokan terminaali | [Both directions passed](full-replays.md), including the bridge views. Lighter in Jätkäsaari and near the ferry terminal. |
| 5T weekends | Länsiterminaali 2 – Katajanokan terminaali | [Weekend trips and four transfers passed](full-replays.md). The 07:30 depot start also clears. Check other shared terminal departures with 7 and 9. |
| 6 | Eiranranta – Arabianranta | Beta. Inherits central and Hakaniemi work. Paavalinkirkko marks the climb towards Arabia. Check the [new factory and mall](arabianranta.md) as trees change season. Lighter along the south waterfront and Hämeentie. |
| 7 | Länsiterminaali 2 – Meilahden sairaala | [Weekday and weekend rides passed](full-replays.md), including turns to 9. Lighter in Meilahti and the harbour. |
| 8 | Ruusulankatu – Arabianranta | [Service and street checks passed](line-8-review.md). The Opera and Paavalinkirkko are modelled. The [Arabia factory and mall](arabianranta.md) mark the northern approach. Lighter around Töölö. Verify the depot turn, railway clearance and the separate tram levels at Hämeentie. |
| 9 | Länsiterminaali 2 – Ilmalantori | Beta. [Four full rides stalled](line-9-review.md) in the expanded city. Shares the central station neighbourhood and Pasila. [Ilmalantori](ysi.md) now carries the terminal loop on the plaza level. Both water towers and the stairs to the waterworks are built. The harbour approaches and the station side of Ilmala still have a lighter building pass. |
| 10 | Tarkk’ampujankatu – Korppaanmäki | Beta. Lighter on the outer northwestern streets. The [Töölö terrain repairs](luode.md) cover seven cells shared with other lines. Shares the Mannerheimintie landmarks with 4. Check the [Tilkanvierto passage and Korppaanmäentie crossing](nelonen.md) from both levels. |
| 11 | Koirasaaret – Maistraatintori | Playable. Detailed Koirasaaret terminal, Haakoninlahdenpuisto and Hopealaakso. Check floating buildings at the Kruunuvuorensilta landing shared with 12 and on the northern corridor shared with 13. Remaining construction parcels are lighter. |
| 12 | Rautatientori – Yliskylän keskusta | Playable. Detailed central landmarks and bay crossings. **Priority scenery gap** east of Kruunuvuori. Keep the [church](laajasalo.md), [mall](saari.md) and [balconies](reiheri.md) in both directions of the Yliskylä review. |
| 13 | Nihti – Maistraatintori | Playable. Detailed Sompasaari, REDI, Junatie, Verkkosaari, Vallilanlaakso, Pasila and Tripla. Follow up on Bryga, portal seams, planting and blank walls. |
| 15 | Itäkeskus – Keilaniemi | Playable. Check Huopalahti, [the northern and western landmarks](jokeri-sites.md), [Aalto](aalto.md), both termini and paths to the street. |

West Terminal 2, Parliament House, Karhupuisto, [Finlandia Hall](finlandia.md) and [Kamppi shopping centre](kamppi.md) are integrated. The [five civic landmarks](civic.md) cover Oodi, Musiikkitalo, the Opera, Kallio Library and Paavalinkirkko on the Vallila approach. The [landmark backlog by line](landmarks.md) includes Kiasma, the National Museum, Messukeskus and the Arabia factory. Check actual tram views before assigning further work.

## Journey menus and remaining checks

Retain the existing journey picker and original opening view. [Title, Pause, theme and release-history checks](menu.md) cover desktop and emulated touch. Verify touch and focus behaviour on physical phones and controller hardware. Keep the in-game “What’s new” and generated changelog in sync and in English.


## Release queue

1. The [central network](central.md) is live with 13 numbered lines and both weekend variants. Keep weekday and weekend choices under test. H and N services stay off the playable list.
2. Ship scenery changes in reviewable increments. Preserve the checks at elevated roads and the curved Käpylä platform.
3. Exercise the single-list selector, transfers and saved trips. Investigate sustained iPhone memory, stability and readability on hardware. Track each 30-second road stall on the [new controller](traffic-controller.md). Keep the tram behind the obstruction throughout a stall.
4. Preserve delivered changes to the rail finish, seat cameras, boarding, High lighting, phone memory, the original 39 central encounters and the hidden costume mode. Keep the [trailer](#launch-trailer) reproducible from the game.
5. Preserve the [winter walk](events.md#original-winter-installations) and rare [SpåraKOFF](sparakoff.md) appearances in release checks. Keep [later projects](#later-projects) visible alongside the release queue.
6. Measure [graphics improvements](#graphics-and-trees) alongside each city repair. Check browser and phone performance before publishing.

## Graphics and trees

- **Walking and performance.** [Movement and the follow camera](walking.md) and [mesh retirement](memory.md) merged in #231. Check starting, braking, turning, stairs and boarding on keyboard, touch and controller. Revisit Pasila on a long Safari ride. Track actual memory growth separately from the size of retained meshes.
- **Sky and cloud motion.** Replace the back-and-forth cloud jiggle with a coherent sky: cloud layers should drift continuously with the wind, evolve without obvious loops or resets, and stay stable as the camera moves. Keep day/night and weather transitions coherent with scene lighting. Verify in time-lapse and from a moving cab on High and phone presets.
- **Underground graphics.** Compare an approaching train, lit platforms and signage from each side. Check dark tunnel approaches and daylight exits on Light and High. Keep distant stations and outdoor scenery out of memory when they cannot be seen.

**Priority 1.** Make the visual improvement apparent from a moving tram. Target stable shadows and fine detail, light and shade under vehicles and bridges, convincing glass and lit interiors, varied ground materials, winter snow cover, wet streets and water reflections. Compare the current game with proposed improvements in [matched moving scenes](engines.md#next-graphics-comparison). Keep expensive effects on High. Measure frame pacing and memory on lower settings too.

- **Test tree transitions.** Follow the same row of trees from a passenger window, walk around one, then fly above it in Bird mode. Check summer and leafless views for visible X shapes, edge-on gaps, sudden jumps in size or colour, drifting shadows and flicker. Repeat on a phone preset with the same tree positions and route.

## Feature checks

| Priority | Feature | State and acceptance check |
| --- | --- | --- |
| 1 | Phone stability | [Reduced retained resources](memory.md) and verified graphics recovery and a 5.75 km line 13 ride in desktop emulation. Recheck on iPhone Air, including backgrounding, thermal load and reloads. |
| 1 | One model of the city | In progress. Resolve disagreements in the compiler. Every tram, walking query, landmark and traffic path must agree with the drawn surface. Keep repeatable tests for failures reported in play. |
| 1 | Lines 13 and 11 | [Line 13 is playable](northbound.md). Line 11 links [Koirasaaret](niemi.md) and [Haakoninlahdenpuisto](haakon.md) to both [Pasila approaches](esteri.md) and the [elevated footways](kansi-approaches.md). The Koirasaaret loop and both directions are playable. Prioritise the elevated approaches and street level around REDI. |
| 1 | Everyday streets | Treat whole blocks as the baseline for each new line. Check street gradients, pavement and crossing continuity, rock cuts, house foundations and shopfront depth from the cab, passenger window and pavement. Sweep the entire corridor, including the gaps between stops. |
| 1 | Exact playable map coverage | The map already uses compiled cells to gate pins and clip reference routes. Make the walkable boundary visible and verify it against player access, particularly holes, shorelines and decks, on desktop and phones. |
| 1 | Track continuity | [Verified branch contacts and mathematical sweeps](landings.md). Inspect every new point in motion and retain the Kaivokatu close camera. |
| 1 | Street gradients and bridges | [Resolved four junctions](ajotie.md) in addition to the [Hakaniemi rebuild](landings.md). Recheck Pengerkatu, Siltavuorenranta and Abraham Wetterin tie against source and grade. |
| 1 | Level crossings | [Paved the rail crossings](railcross.md), corrected over 1,000 [zebras](suojatie.md), and verified the [Koirasaarentie example](leikkaus.md) at 75 points. Audit the remaining ambiguous endpoints. |
| 1 | Pavement and wall collision | [Corrected Kaisaniemi ground](kaisa.md) and [constrained walkers against façade polygons](walls.md). Check each custom landmark and underpass against this model. |
| 1 | Helsinki Central | [Verified Elielinaukio 5 and all 19 platform routes](eliel.md), [station](asema.md), [theatre](teatteri.md), [commuter sets](lahijuna.md), [passengers](matkustajat.md), [wayfinding](raide.md) and [bus terminal](bussikatos.md). The scenic railway continues to Pasila. Moving train services remain future work. Check walking transitions when the yard expands. |
| 1 | Moving details | [Stop signs and cab keys](stability.md) and the [pylon skerry](pylon.md) have motion regressions. Add sweeps across water, streets and the rail yard to catch other depth conflicts. |
| 1 | Surface stability | [Deck materials and self-shadowing](deckpaint.md) and [duplicate building faces](solid.md) corrected. Inspect horizontal bases and partial intersections in motion. |
| 1 | Frame pacing | [Shader warmup](warm.md) fixed the biggest stalls. [High quality with street life](neighbours.md) showed two isolated gaps over 50 ms in accelerated replays. Repeat at realistic speed. Prioritise iPhone Air graphics and performance together. Check resolution, thermal behaviour and loading under Safari on real hardware. |
| 1 | Natural movement | [Verified mouse capture, fallback dragging and touch](controls.md). The [cab desk](desk.md) also operates by pointer. [Gamepad support](gamepad.md) needs a physical controller trial. Continue tuning camera clearance and interior movement. |
| 1 | Stay aboard | [Verified walking through the doors, the saloon and cab takeover](interior.md). Keep the seat plan optional. Smooth the transitions into and out of a seat. |
| 1 | Persistent traffic | [Verified line 12 terminal continuity](duties.md), [moving traffic and real boarding groups](neighbours.md). Address the 45 final duties and long road queues. |
| 1 | Opposing trams | Keep every distinct car visible through curves, including Finkensilta. Model queues behind a parked or slow tram in simulation. |
| 2 | Bird mode | [Verified flight, orbit and return](lento.md) on desktop and emulated touch. Refine low-altitude collision around ornaments and the orbit response above roofs. |
| Later | Windows and Linux | [Keep the portable packaging path](desktop.md). Target OS playtests are outside the current release plan. |
| 1 | Street and path continuity | Extend the [junction audit](junctions.md#network-continuity-backlog) across every route. Find abrupt ends, missing strips and disconnected crossings in the baked surfaces. Keep repeatable tests for confirmed defects. Check [mast placement](contact.md), traffic, street furniture and overhead wires at the same sites. |
| 2 | Remaining depot and turnaround coverage | Extend the implemented [loop and depot behaviour](../tooling/tests/depot-runs.test.mts) beyond tested duties. Verify mapped depot legs, displayed service and vehicle identity on other routes, from aboard and the pavement. Keep H and N off the playable list. |
| 2 | Planting variety in a rebuilt city | Species, seeded crown variation and seasonal tinting are integrated on main. Bake the new inventory and check street beds, meadows, shores and courtyards in motion. Preserve sightlines, platform clearance and phone frame pacing. |
| 1 | Light and materials | [Compared](renderers.md) contact shading, sun haze, moving reflections, wet paving, dusk water and crown lighting. Refine steep wet roads, articulated glazing and vehicle grounding. |
| 2 | Finnish visual identity | Keep the approved pantograph wordmark, menu composition and illustrated loading sequence. Keep app and web icons independent of any one route. Use measured landmarks with restrained, stylised materials. Preserve the uncluttered physical driving desk. |
| 1 | Graphics comparison | [Reopen both native options](engines.md#next-graphics-comparison) against the current game. Compare motion quality, lighting, materials, stability, frame pacing, memory and the cost of retaining web and mobile play. |
| 2 | Portable clients | Keep deterministic simulation and compiled city data independent of Three.js. Verify both the HTML game and standalone Mac bundle. Maintain the native Godot Metal probe and the browser build on phones. |

## Already in the first public build

- Drive, ride or walk the line 12 corridor, operate doors, ring the bell, switch cameras, explore the live map, choose time and season and resume a saved session. Line 12 was the first playable corridor.
- The city X54 has a white cab, round green side transition and yellow roof accent.
- The University metro entrance and stairs, Hiekkasilta at Nihti, the station square kiosk and shelters and the stylised Ateneum replace earlier gaps. Recheck the surrounding grades and crossings as terrain changes.
- The [public edition](https://ratikka.emialis.chatgpt.site/) uses the original address. The longer ratikka-helsinki address forwards players and credits links here. Publish game updates only to the canonical site. Retain the earlier build and the ignored source archive for recovery.

## Owner requests • 13 December 2026

- **Physical season and weather effects.** Build on the four independent seasonal presets. Improve road treatment, snow depth, adhesion, visible breath and ambient sound. Check twilight and underpass legibility in each.
- **Older Helsinki rolling stock.** Expand beyond the Artic family. Research the Valmet articulated generations, low-floor rebuilds and historic two-axle cars. Give each its correct profile, paint, doors, cab, wheelbase, motor character, period route board, operating constraints and compatible routes. Keep operator liveries and archive photography documented.
- **Every seat should work.** Allow the player to sit at either driving desk and choose any passenger seat, including those in the articulated sections. Derive camera anchors from the same seat placements as the mesh. Keep sightlines correct through curves and let players stand up, change seats, board and leave through open doors.
- **First and third person.** Bring both perspectives to walking and to tram travel where appropriate. Preserve heading and seat selection when switching. Keep the third-person camera clear of walls and overhead wires and show the player's own character on foot.
- **Control feel.** Tune braking, throttle response, looking, walking and camera transitions with people using keyboards, trackpads, mice, gamepads and touchscreens. Test low and variable frame rates, latency and small movements. Include separate sensitivity controls, inversion, remapping and reduced motion.

## Beyond the first corridor

- Verify the same level model and tile audit on every additional tram corridor.
- Record longer Metal runs, tune prefetch and mobile budgets and compare equivalent views with the Godot and Rust prototypes. Keep file contracts and deterministic movement fixtures portable.
- Expand car and pedestrian routing into full persistent journeys and boarding groups. Derive signalling, actual speed zones and intersection behaviour from verified infrastructure.
- Review historic landmarks from street level and model missing entrances and storefronts.
- The expanded game has [ten original scenes](hetki.md), [three in Kamppi](events.md#kamppi-at-simonkatu), [18 seasonal and neighbourhood encounters](events.md#original-winter-installations) and two later groups of 17 and 16. Keep adding batches of 15–20. Revisit quiet intervals and hold each choice steady while watched. Make seasonal events available throughout the selected season or for at least a month.
- **Local conversations.** Expand voiced coverage beyond the [current pack](voices.md). Keep captions and the synthetic voice disclosure, and compare volume from the street and behind glass.
- **Next-stop announcements.** Restore missing [bilingual PA](announcements.md) coverage: 1.9.0's voice inventory dropped recordings for 88 stop codes served in 1.8.4. Compare the packed index to actual service stop codes and check pronunciation, vehicle changes, saved rides and mute. For trams, use a natural-sounding female PA voice with clear Finnish and Swedish pronunciation and a convincing onboard-speaker sound. Play the call on approach to the upcoming stop rather than immediately after leaving the previous one. Let the full bilingual call finish before arrival on both short and long stop spacings; check for repeats after reversing or resuming a saved ride.
- [Six vessels](marine.md) follow surveyed water and pass beneath the bridges. Next check shoreline activity and the movement of passengers at real landings.

## Launch trailer

[Yli veden](../cinema/README.md) is the 58-second launch film. Its first four seconds show the game’s Artic X54 in a Blender Cycles depot with ray-traced light and reflections. The rest uses the High WebGL renderer at 24 frames per second with choreographed camera and vehicle movement. The edit includes the playable network, the three trams, boarding and exploration, and credits with the public game address. The score and sound effects are original. Keep rendered media out of the game download and source repository.

### Expanded city and metro films

- **Expanded city.** [West to Espoo](../cinema/espoo/README.md) runs 84 seconds. The 1080p and 720p files were delivered privately. Rebuild the directed gameplay takes and soundtrack from the release before changing the edit. The latest local mix uses the replacement bilingual call.
- **Metro.** [Into daylight](../cinema/metro/README.md) runs 96 seconds. The film follows an eastbound M300 from Rautatientori to Kalasatama. The 1080p and 720p files were delivered privately. The combined cut uses fresh metro footage.
- Review a contact sheet first, then the whole cut with sound. Check legible captions, flicker, audio levels, credits and the play URL on a phone. Keep the original trailer available. Keep masters, raw captures and exports outside Git.

## Later projects

- **Street detail.** Revisit the reusable [shopfronts](streetfront.md), ordinary façades, planting, winter ground treatment and vehicle contact shadows. Check existing work against the current city before rebuilding anything. Reserve bespoke entrances for visible sites.
- **Waterfront.** Add vessel movements and passenger activity around the quays.
- **Commuter rail, deferred.** Keep the [parked trains](lahijuna.md) at Helsinki Central. Train service and station boarding remain future ideas.
- **Special services.** Retain rare SpåraKOFF appearances in ordinary service. Keep the optional two-car [summer circuit](pubirata.md) as a later idea with staggered departures and a separate game timetable. Keep H and N services off the playable list.

## Expansion after the current tram network

**On the public site.** The expanded tile importer now covers Helsinki and Espoo. The [source inventory](extent.md) records the elevation and building data. The [release checks](traffic-controller.md#expanded-city-checks) cover 32 directions, all 68 calls and both end changes on line 15. Preserve the checks for each new city build.

- **Tram 15, Itäkeskus – Keilaniemi.** Ride the [X54 through both end changes](jokeri-service.md). Revisit the [station approaches](jokeri-walk.md), the bridge paths and [nearby buildings](jokeri-neighbours.md). Check both the tram window and street. Six narrow platforms have no full shelter. Verify where pedestrians can reach the shared paths and short stairs.
- **First metro section.** The [first five stations](metro.md) opened between Ruoholahti and Hakaniemi in 1.5.0. Check all platform transfers, cab handoffs, through rides and last-stop instructions on each extension. The [platform performances](events.md#metro-platforms) vary by visit.
- **Later metro expansion.** Add stations, liveries and the remaining branches after that section works. Reuse the checks for tunnel portals, elevated approaches, station circulation, train clearances, signalling and service patterns.
