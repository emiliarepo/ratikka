# Development log

## 2026-12-22

- Published city `b0512421…` with smooth ground around the 14 outer Metro stations (#584, #595). 7,933 of 18,298 tiles changed and the total grew by 57 MB. The regional selector passed on it with the merged client: 30 stations, 92 gates, line 12 both ways, 90 checkpoints. The release check passes against the live site, and the public menu opened in Chromium without errors. Physical phones are unchecked.
- Cars, vans, lorries and buses drive on roads across the region (#583), with half as many cars again on tram streets on desktop (#586). See [regional traffic](region-traffic.md) and its [open faults](issues.md#traffic-on-every-road).
- The client suite passes with city data on GitHub: 2,210 pass, none fail, 180 skipped (#590). A passenger who stays aboard at the last Metro stop walks out after three minutes. The Ice Hall front is in the city.
- The uploader survives a dropped connection (#591).

- Replaced 424 notes in `docs/` with a small set of current guides, listed in the [index](README.md). Finished studies, pilots and review logs are gone from the tree and remain in Git. Their sources, hashes, open defects and reasons moved into the guides. CI now fails on a dead relative link in any tracked Markdown file (`python3 qa/check_links.py`). No game code changed.

- High graphics pass merged in #534, #539, #544 and #556: filmic light with bounced colour, long low-sun shadows, sun glare, rain and wipers on the cab glass, motion blur and weathered walls. Ultra followed in #552, #561 and #569 as a fourth scenery setting with sharper shadows and mirrors, real grass and windows that mirror the live street. The owner accepts 15 to 20 fps on an M1 Max for Ultra. Everything is gated to High or Ultra. See [optics](graphics.md#how-the-light-works).
- Ultra GPU time with every effect, M1 Max, Chromium at 2880 × 1800 with other work on the GPU, lower-quartile frames: noon cab 43 ms, rainy night street 54 ms. Repeat with `python3 -m qa.immersion CITY NAMES --quality 3` for pictures and add `--motion` for shimmer. Physical Windows and Linux graphics cards, and Ultra's memory use, remain unmeasured.

- Reworked the 14 Metro stations outside Tapiola–Itäkeskus in the client: lift halls, corridors, floor guides, entrance buildings and their street approaches (among #533–#554). The combined build passes 30 station rooms, 92 gates, 21 western crossings, line 12 in both directions and 90 saved checkpoints with `qa.regional_selector CITY --rooms --legacy` on the pinned city. Ground, bank and road bridge fixes wait for the next bake.
- One [action prompt](interface.md#title-and-pause) now serves trams, Metro, trains and walking (#550), and the pages behind the menu are shorter (#555). Trams and commuter trains share one saloon for seats, doors, walking and cameras (#559). Metro boarding and driving are still separate.
- Rebuilt the main menu around a journey dock (#562). Rendered at seven sizes from 320 × 568 to 1920 × 1080 without overlap.
- Plain suburban buildings have local types, pitched roofs, balconies and stairwells (#560, #564). Register years and cladding (#565) need a bake to show. Detached house areas use 5.03 MB of shells per 25 tiles on Light, up from 3.19 MB.
- Fixed eight client tests that had gone stale after deliberate changes in December, and removed the CI skip list that hid them (#563).
- [Desktop builds](desktop.md), the [release flow](../.agents/skills/release/SKILL.md), a new icon and an update button are merged (#546, #557, #558). The Windows and Linux builds have not been started on real machines, and the update button has not run against a real release.

## 2026-12-21

- Added [desktop previews](desktop.md) for macOS, Windows and Linux from the published site and pinned city, replacing the separate AppKit wrapper. The invisible Apple silicon run passed: title with 18,298 tiles, line 12 cab in both directions, pause, credits and blocked network access. Releases are now tags on `main` prepared from [pending notes](../changes/README.md) by the [release skill](../.agents/skills/release/SKILL.md). The Windows and Linux downloads have not been started.

- Expanded the Finnoo backlog to cover the lift hall, through-car access and floor guide. Recorded minimal action prompts and shared transit systems as game-wide requirements. No gameplay changes or new verification in this entry.

- Logged the [Finnoo entrance and river report](issues.md#finnoo-street-access-and-river-crossing) and the requested expansion-wide checks. Reproduction and fixes deferred at the owner’s request.

- Regional desktop memory follow-up against 3a2087e4. Page the skyline and tree data on desktop and stream validated pedestrian loops into the index during startup. The title still renders the bridge and street life. Five alternating runs per build on pinned V3 in Chromium at 1440 × 900 gave median sampled peak JS heap plus backing storage of 1,427 → 1,116 MiB and post-GC menu usage of 994 → 862 MiB. Menu readiness took 8.05 → 9.65 s. These launch measurements preceded the final change to share one decoded buffer per page on desktop and touch. They exclude native Blob storage, GPU allocations and process overhead.
- Run `.venv/bin/python -m qa.driving_frames PACKAGE --long` with the regional package. Before the final client started moving, post-GC memory measured 942 MiB on Line 12 and 882 MiB on M1, down from 1,092 and 1,022 in the previous cab run. Over 174 m and 819 m, respectively, the longest callback gaps were 22.7 and 22.3 ms. One run per route does not establish a frame rate guarantee. Check eviction, return, mixed skyline lengths and pedestrian decoding with `node --test tests/{horizon,skyline-residency,walkers}.test.mjs`.

- Mac cab hitch follow-up against 425a03ba. Run `.venv/bin/python -m qa.driving_frames PACKAGE --long` on regional V3. The old 320 callbacks ended before Line 12 drove above a Metro train at frame 803. CPU sampling found train and passenger creation followed by first-use shader setup. Street views now skip non-player trains more than 15 m below the eye and over 310 m inside both tunnel ends. The timetable continues. Special paths, platform cameras and Metro drives keep their models.
- Chromium on M1 Max at 1440 × 900, 1,250 callbacks per cab. In paired instrumented 174 m drives, frame 803 spent 107.4 → 10.5 ms in the game handler. Longest Line 12 callback gap fell from 107.6 to 24.2 ms. A second revised drive peaked at 24.7 ms. The two runs cannot establish a network-wide rate. M1 over 819 m still had a roughly 30 ms maximum, with 5 → 1 intervals over 24 ms on that pair.
- The tunnel builder reuses alternating track cross sections and computes nearest portal distance without allocating arrays per vertex. After one warm-up pair, five alternating Node runs through geometry20 bore chunks 30–59 took a median 1,109.3 ms (1,106.2–1,118.9) before and 274.5 ms (273.1–278.4) after. All 60 sampled mesh attribute and index buffers matched by combined digest. This isolates construction time, excluding GPU uploads.

- Mac driving performance, local comparison against e26cd23b. Desktop streams Metro platforms and bores, limits decoded plus pending street tiles to eight, and indexes distant scenery by neighbourhood. Static world roots avoid forcing transform updates. Shared entrance animations resume from the game clock within 800 m of any associated door.
- Two runs per build on pinned V3, Chromium 1440 × 900 on M1 Max, 320 browser callbacks at 1/30 simulation steps per cab. Reproduce with `.venv/bin/python -m qa.driving_frames PACKAGE`. After collection, JS heap plus backing storage fell from 1159–1161 to 1094–1100 MiB on Line 12 and 1082–1083 to 1022 MiB on M1. Median handler time fell from 9.4–9.5 to 8.6–9.0 ms and 5.6 to 5.2 ms respectively. Callback p95 remained around 18–19 ms. The two tram maxima fell from 29–30 to 20–21 ms, too few samples to establish long-drive stability. Native and GPU memory, Safari and first visits along entire lines remain unmeasured.
- Desktop V3 passed 30 room checks, 92 gates, 21 western crossings, Line 12 cab starts in both directions at 15/60 Hz and 90 legacy checkpoints. Tile fixtures now include the landmark and horizon hooks used in normal city preparation.

- Local mobile streaming keeps the 3D bridge menu. The verified V3 horizon still downloads as one file. Its skyline and tree records become 359 local compressed pages (44.11 MiB of payload measured in Node), with two concurrent readers. Terrain heights remain available. Tripla, campus, city landmarks, Jokeri sites, Redi balconies and five more western Metro stations now build visual detail by proximity. Collision, lift state, the Redi shell and geometry used by entrance checks remain available.
- Five alternating Chromium touch launches per version against 1d317646 on pinned V3 (390 × 844, same CDP method below) gave median sampled peak 995.42 → 791.99 MiB and retained 573.95 → 461.00 MiB. Menu time rose from 6.730 to 7.998 s. Blob storage can sit outside CDP accounting. Physical iPhone, native and GPU memory and first-visit frame time remain unmeasured.
- Recheck with the horizon, Redi and Espoonlahti tests, qa.regional_rooms, qa.regional_legacy and qa.metro_west_regional in touch mode. All 30 rooms, 92 gates, 90 checkpoints and 42 western trips passed. Pasila → Kalasatama → Otaniemi → centre → east → Pasila rebuilt Tripla with the original five meshes. The Hakaniemi Graniitti ja kupari geometry hash mismatch also reproduced on 1d317646.

- Local mobile Metro panels keep repeated coordinates, indices, UVs and lighting in compact form until first access. First use restores the original typed array and releases its compact copy. This does not evict visited rooms. The bridge menu stays in 3D.
- Five alternating pinned V3 Chromium touch launches per version (390 × 844, fresh browser, baseline 40398bd1) sampled JS heap plus backing storage every 25 ms plus protocol overhead through menu readiness. Median sampled peak fell from 1031.18 MiB (1022.58–1036.28) to 1002.75 MiB (995.22–1004.32). After 900 ms and forced collection, retained storage fell from 618.39 MiB (618.35–618.43) to 573.98 MiB (573.91–574.17). Median menu time rose from 5.989 s (5.979–6.009) to 6.472 s (6.449–6.539). All 855 packed arrays compared byte for byte in a separate forced-read run. These figures exclude native and GPU memory. Physical Safari remains unverified.
- Run the station lighting and cold Metro tests in tests/ilma.test.mjs, then use qa.regional_rooms and qa.regional_legacy with the pinned city in touch mode to verify first visits and checkpoints.

- Mobile map streaming (#520) and Helsinki Central façade streaming (#522) merged. The next local touch build stores static Metro vertex lighting as half floats to retain highlights above white. Three alternating pairs of 390 × 844 Chromium starts on pinned regional V3 measured 425.6–425.7 MiB before and 400.7–400.9 MiB after in CDP backing storage at the menu after collection. Check with qa.regional_startup --touch and qa.regional_rooms.check_rooms. All 30 rooms, 92 gates and 21 western crossings passed, as did Line 12 both ways at 15 and 60 Hz. Physical Safari memory remains unknown. Four existing ground subdivision tests in ilma still fail with the lighting change removed.

- The local touch map reads plain or gzipped regional `kartta.rc` in batches and builds the same paths and labels. Hiding the map cancels the request and releases the atlas, so reopening rebuilds it. A failed request leaves routes and stops visible without loading the 15,937 × 11,905 fallback. Desktop keeps the full JSON reader and image fallback. Run `node --test tests/kartasto.test.mjs tests/rc.test.mjs tests/map-boundary.test.mjs` after building.
- In five alternating Chromium runs per version, the isolated 390 × 844 touch atlas at (0, 0), scale 0.02 and drawing DPR 2 went from a median sampled high of 236.1 MiB (235.8–237.0) to 13.9 MiB (13.3–13.9) for JS heap plus backing storage. Polling CDP every 25 ms until refresh can miss peaks and excludes native and GPU allocations. Median time to refresh rose from 1.90 to 2.17 seconds. Screenshots matched byte for byte at scales 0.02, 0.12, 0.5 and 1.2 with 812 places and 19,943 street labels.
- Desktop WebKit in a touch viewport opened Ride along from the regional 3D menu, kept the route on a forced HTTP 503 and restored geography on reopening. Neither the error nor the successful loads requested `map.webp`. Both Line 12 directions ran at 15 and 60 Hz without WebGL errors or failed tiles. Physical iPhone verification remains open.

- Local touch builds load the Helsinki Central façades 48 m before the existing 2,260 m visibility limit and release them 192 m beyond it. Ground probes can still load the station before a jump. Static landmark normals and colours use packed buffers. On the pinned regional Chromium touch client, landmark geometry fell from 104.9 to 85.9 MiB at the title and from 124.4 to 116.5 MiB at the Line 12 Rautatientori start. These counts cover unique geometry buffers in the scene. Check retirement, return and platform collisions with `node --test tests/kiikari.test.mjs tests/terminus-landmark.test.mjs` after building with a local city.

- Local work gives the three rotating outdoor raves Phase Garden-inspired sets through the existing effects mixer. After building, run `node --test tests/hetki-setpieces.test.mjs` for meadow and schedule checks and `.venv/bin/python -m qa.audio` for Chromium stereo playback at 15 and 60 updates per second. The browser check feeds cues directly to the mixer. An in-city listening pass remains open.

- Local regional V3 touch startup keeps the live bridge. The first surface journey or Metro street preparation loads roads and walking loops. Until then the title omits regional road traffic and pedestrian loops. Desktop keeps parallel requests. Touch startup also streams the horizon, bounds tile work and defers detailed Metro geometry on light settings.
- Compare three Chromium launches per revision with `python -m qa.regional_startup STAGE --web DIST --touch`. Against #514, retained JS heap after collection fell from 345 to 226–227 MiB and backing storage from 461 to 445 MiB. Highest sampled heap readings went from 1,148–1,162 to 1,067–1,148 MiB. Sampling at progress changes misses shorter peaks. None of these counters measure phone process memory. The reported Safari reload around 80% remains unconfirmed on this build.
- Add `--journeys` to check one request per network across Line 12 and I/P starts. One local run measured 2.28 s for the first Line 12 start including street setup. Desktop WebKit in a touch viewport rendered the animated title and started all four directions without GL errors. Check first-journey latency on device.

## 2026-12-13

- Eastern Metro track streaming on touch devices. Local Chromium runs on pinned V3 with qa.regional_startup --touch showed 510 MiB of backing storage at the menu on #513 and 461 MiB with streaming. The highest sampled reading fell from 1262–1266 to 1148–1162 MiB, but the 45% reading rose. A separate forced collection before traffic.rc left 343–344 MiB of JS heap on both builds. These counters do not measure physical iPhone memory. The touch replay passed 50 eastern journeys, 30 Metro rooms and 90 legacy checkpoints. First-visit frame time remains unmeasured.

- Local regional streaming checks on 21 December covered all 52 Ring Rail calls, 30 Metro rooms and 90 legacy checkpoints. With the same pinned V3 city, two Chromium touch launches per version retained 432–433 MiB JS heap and 581 MiB backing storage after GC on #512, versus 345 and 510 MiB with station eviction, packed traffic and nearby walking loops. These are browser counters. The reported iPhone crash between 45% and 72% still needs physical-device verification. Run qa.regional_selector with --ring --rooms --legacy. Check first-visit latency separately.
- Local startup pass removes speculative scenery and whole-scene shader warmup. Touch clients decode road and pedestrian networks sequentially after WebGL setup. Run qa.regional_startup with the pinned regional package and --touch to verify request order. Chromium heap samples cannot establish iOS stability.

- Isolated the previous game locally. Ran Node, track, scenery and Metal-backed browser baselines. Captured a long city frame and a non-finite live mesh.
- Acquired the HSL service week, municipal ground model, streets, trees, water and building data. Matched 5,669 building meshes. Catalogued bridge plans and unresolved dimensions.
- Chose a renderer-independent city pipeline. Next priority is matching the track graph and reconciling levels, land, transport, buildings and trees in one spatial model.
- Verified 53 continuous physical routes against OSM topology. Cached the 2 m and 10 m national models and two more island engineering sheets. Decoded three individually identifiable textured landmarks. The terminal reference point at H0342 needs the inbound tail to cover its full platform.
- Compiled the full 8,064 × 3,648 m line 12 area. The first complete RC v1 bake yielded 689 cells (40.25 MB), 8,460 buildings, 24 distinct islands, 1,691 runs and 1,262 matching cell boundaries. Serving both directions includes 25 platform visits. A physical clearance check shortened a ramp at Hopealaakso.
- Imported the same gzip files into Godot 4.8 on Metal. Repeatable stationary frames proved the data contract. The native viewer has provisional materials and synchronous updates.
- Acquired 103 aerial check tiles, kept outside the simulator pending rights review, and sampled Espoo, HSY and Väylä layers for future corridors.
- Verified both X54 door sides, saloon, signage, stops, procedural forest kit, Paanu and synthesized audio in a WebGL 2 test scene. Tested the AppKit wrapper independently with a local WebKit fixture. The app still needs end-to-end testing against the live game.
- Made an independently playable simulation core with timetable interpolation and fixed-timestep traction, and staged it in the city. The first combined 1440 × 900 Metal WebGL captures show real decks, line-specific X54 liveries, traffic, stop displays and waiting passengers. Reproduce isolated city views with `python qa/stage.py` and vehicle views with `python qa/stock.py`. The latter exercised stations, curves, both cab and passenger positions and the bridge wires. These are inspection views. Full-session tests are still needed.
- The art review caught visible stairs between surface classes, over-saturated brick, blank distant façades and hard-edged tree crowns. Revised the foliage and added street furniture. Contact lighting, distant silhouettes, ground continuity and traffic paths remain priorities.
- Restored the Vuorikatu entrance, paired walkable stairs and Kaisa House from the station address, mapped stairs, height samples and photographs. Added a water-crossing pass outside the driven rails, including Hiekkasilta. The new pass uses both bank approaches, passable deck surfaces and the real lane partition where available.
- Baked sub-metre edges, exterior occlusion, distant surveyed roof meshes and crowns. Added measured façade colour estimates, geolocated central shops, Ympyrätalo, balcony and granite detail, weather-driven cab wipers and live instruments. Remaining seams and inferred geometries need inspection across more camera angles.
- Linked the title, stops, interactive map, save and recovery, seasons, day selection, real Helsinki time, snow, rain, three travel roles and accessible settings. The title mark and app artwork are route neutral. Refined the physical cab and 68 passenger seats. The opening HUD now leaves the driving display clear.
- Completed the first desktop and emulated touch journey checks at 1440 × 900, 390 × 844 and 844 × 390. The packaged WebKit title and journey tests passed with the real local city and captured the driver's view. The camera inspector supports per-layer visibility, occupancy, height and running envelope views. Native gameplay timings, physical phone checks and real-time trip profiling remain separate tasks.
- Replaced three generic or photographed structures in the opening view, restored bus bay furniture and verified the complete static map offer. The web edition uses a dedicated staging checkout. Local vehicle graphics, working datasets and photographic checks are excluded.
- Preserved the completed creative consultation in private local notes. Future encounters will be developed as discoveries, with broad windows and short scenes. Keep story details out of changelogs.
- Released the [new web edition](https://ratikka-helsinki.emialis.chatgpt.site/) from the work in PR 8. The anonymous journey check passed. All 699 installed files matched the database offer. The previous deployment remains untouched.
- Rebuilt Hakaniemi and the [line 12 approaches](terrain.md), reconnected the turnout at Kaivokatu, moved three conflicting supports, protected both railheads at the zoo and Pitkäsilta, and brought waterfront piers into the walkable city. All 70 rail contacts and 1,328 primary approach samples passed. The wider city still has 170 high crossfall samples. Switched the local server to persistent loopback connections after dropped imports in a cold launch.
- Integrated click-to-look, calibrated walking, cab switching and the searchable live map. The turnback compiler preserves the entire Yliskylä diagonal. The timed fleet links 1,646 of 1,691 weekly services. A driver can start the return trip without moving the tram or changing the clock. Fixed the standalone stop prints and desk panel conflicts. Measured full-route [warmup](performance.md#shaders) on both directions at 60 m/s.

## 14 December 2026

- Updated the mock vehicle in the ride-jump regression. Added a silent vehicle change case, reran both directions and verified all 43 Node tests.
- Integrated [sunset and sea](graphics.md), more atmospheric shade, leaf transmission, [reflected streets and glass](graphics.md#reflections), [depth effects and local lamps](graphics.md#how-the-light-works). The web game and the Mac build now share the effects.
- [Compared](renderers.md) actual moving WebGL, Rust and Godot frames with the same sun, camera and geometry. The owner selected Three.js and WebGL 2 for production. Return to Rust for a concrete future graphics need. Keep separate [Windows and Linux packaging](desktop.md) possible.
- Composed the 7 min 42 s score and integrated it with real audio-time scheduling, optional in-game music and an interactive title soundtrack. Validated decoding, mixer levels, pause and mute across Chromium, WebKit and simulated touch.
- Moved line and destination controls out of the map corner and into a persistent selector with a network directory. Checked desktop, portrait and landscape. Pointer release now opens pause. P resumes as well as pauses. WebKit exercised the drag fallback.
- Released the score, new graphics, persistent line selector, GitHub link and unmuted startup in public version 3. Verified anonymous play and all 700 files of the database download.
- Combined the crossing, building, yard-adjacent grade, curb, bridge, catenary and wall passes in 689 cells. All 1,262 seams, both strict ride sweeps, the seven repaired municipal shells, and 75 Koirasaarentie pavement samples passed. Verified 100 short moving deck frames, 12 skerry sweeps and the playable build in three desktop and touch layouts. The junction audit still flags several places for review.

## 2026-12-14
- Replaced all photographic landmarks. Added the National Theatre and Aleksis Kivi, Saarinen station, four glass vaults, terminal signs and clocks, seven stationary Sm5 units, platform travellers, the Elielinaukio bus terminal and custom Elielinaukio 5 façades. Connected the forecourt to all 19 platforms in both 15 and 60 step walking checks. Full city bake, desktop and touch journeys, signed Mac journey, 87 Node and 104 Python tests passed.
- Integrated the walkable X54 aisle and seat interactions, Bird mode and standard gamepad controls. Connected road traffic and walking circuits to the same compiled city, with four local encounters and six boats. Replayed both directions at 10, 15 and 60 Hz to fix a conflict when entering a crossing from rest. Fixed a rapid pointer recapture race after changing camera. Added reproducible [street and tram cameras](../qa/postcards.py).

## 14 December 2026

- Added [line 13](rails.md) in both directions. The city now covers Nihti, Sompasaari, Kalasatama, Vallilanlaakso, Pasila and Maistraatintori with grade-separated tram and pedestrian crossings.
- Added shared platforms and rail ownership, protected diamonds, deferred admission at occupied starting platforms and a physical Nihti loop. The boarding and schedule audit checks 2,621 trips across both lines.
- Extended the railway to Pasila, including the upper platform bridge, station entrance, commuter paths and road traffic. The new views are available in the routebook camera script.
- Moved the simulation core, city tile loader, movement, seat coordinates, line directory, soundtrack and vehicle sound to [strict TypeScript](architecture.md#types-and-the-build). Checked service continuity across 2,621 scheduled trips and all 47 boarding areas on 12 and 13.
- Open the [line directory](interface.md) from the destination field, filter by stop or line, and see playable services first. [Touch layout](interface.md) keeps the controls clear of the cab and lets the map sheet fold away.
- [Streamed signs and rail geometry](performance.md#when-the-graphics-context-is-lost), reduced retained memory at boarding, and tested six forced WebGL interruptions during the title, passenger ride and pause. The iPhone Air reload itself remains unconfirmed in desktop testing.
- Rebuilt Pasila’s [western streets](landmark-evidence.md#esterinportti-and-kronqvistinkuja), [station skyline](landmark-evidence.md#the-node-and-pasila-station-forecourt) and [East Pasila walking decks](bridges.md) on line 13. The upper pedestrian bridges now have their own stairs and ramps. Access from the bridge to the west plaza and the two lanes under the construction site both have walking checks.

- Added the [Valmet MLNRV II](vehicles.md#valmet) to Drive and Ride along on compatible forward loops. Its five doorways, stairs, 49 seats, single cab, sounds and handoffs follow the same vehicle throughout a journey. The illustrated planner keeps a separate number for each car type. Checked the picker in four layouts, cab controls in motion and scheduled services at 15 and 60 Hz. The X54 remains the default.

## Koirasaaret to Pasila

Line 11 joins 12 at Hopealaakso, crosses the bay and turns north at Nihti to share the Pasila corridor with 13. The full week has 3,413 journeys and 3,309 linked movements. Both ends have forward loops. The planner offers the Artic X54 and the Valmet MLNRV II. The new port and park include walking routes to both platforms. Elevations and worksite details on the unfinished waterfront remain estimates.

Tested all six directions on desktop, portrait and landscape, including taking control and boarding. The service test covered 80 platform visits. A parked road vehicle from the title scene could prevent a fresh departure at Koirasaaret. Newly started journeys now seed road traffic around the initial tram positions. Returning to a saved position during play preserves active traffic. Run the [street traffic checks](traffic.md) when changing following distance, actor retention or shared junctions.

The three-line build uses one physical set of rail supports at the joins. The [Hopealaakso lights](commuter-rail.md) are an advisory simulation. The [elevated road and metro approaches](roadmap.md) at Kalasatama still need work. Physical phone performance is unverified.

## Journey HUD

Replaced stacked instructions with a [single stop sign and contextual actions](interface.md#prompts-and-signs) across the playable roles. Both browser engines passed all 87 stop visits at six touch sizes. Verified all six directions in Drive and Ride in desktop, portrait and landscape layouts.

## Kalasatama streets

The mall now has a glazed arcade, entrances and a more detailed metro station. [Leonkatu](landmark-evidence.md#kalasatama-street-level-and-leonkatu) passes under the elevated structures at street level. The [Junatie road deck](track-evidence.md#junatie-and-kulosaarensilta) and [metro viaducts](bridges.md) continue across both sides of REDI. These structures remain part of the scenery. The playable vehicles are trams.

On the local [Bryga branch](landmark-evidence.md#redi-and-kalasatama), rebuilt the planted deck, separated the two glass portals and aligned retail cladding with the copper below. Kept the improved tower glazing and crowns. Compared the eastern approach from Bird and the Kalasatamankatu return at street level. Both tram directions passed the 15 Hz clearance checks. Publication is pending integration.

## Along lines 11 and 13

Rebuilt the [Sompasaari waterfront](landmark-evidence.md#nihti-sompasaari-and-junonkatu), [Verkkosaari streets](track-evidence.md#tukkutorinkuja-to-kyläsaari) and [Vallilanlaakso green corridor](track-evidence.md#vallilanlaakso-from-nylanderinpuisto-to-velodromi). The combined 1,071-tile build passed the rail and service checks, including all 3,413 trips, 3,309 duty handovers, 80 platform visits and 1,994 tile joins. Checked both driving and riding across all six directions on desktop and two phone layouts. Remaining approximations include the construction plots, occasional gaps in pavement detail and the shape of the tunnel banks.

## 14 December 2026 · Northern encounters and street rails

Added three [encounters](events.md#working-on-encounters) on line 13 and the [street rail finish](rails.md) for the existing corridors. The [route table](roadmap.md#regular-routes-and-scenery) distinguishes completed, locally built and lighter building coverage. The [event library](events.md) keeps the remaining ideas separate from the seven running scenes.

## 14 December 2026 · Rolling stock in strict TypeScript

Migrated both tram renderers, including the cab controls, running gear, saloon, glazing, materials and articulation. Removed six temporary declarations. The build, contract checks and 348 tests passed. Compared 56 rendered scene descriptions against the previous client at both detail levels, including the four vehicle finishes, animated gear and interior state.

## 14 December 2026 · Through service on 2 and 3

The shared build now carries five lines in both directions. The normal data fetch includes the southern sources. Both directions of 2 and 3 use the single-ended Valmet with five doors. The timetable handles non-passenger running between the Kuusitie berths and through service at Olympia Terminal. The city has 1,461 cells. Network and headway checks passed, and the timetable replay checked 6,237 weekly trips, 6,023 handoffs and 162 platform visits at 15 and 60 Hz. All ten directions opened in Drive and Ride on desktop.

Replaced six generic or distant façades with Helsinki Cathedral, Kallio Church, Stockmann, Eira Hospital, Olympia Terminal and the Old Market Hall. Added the stepped quay and forecourt, Pasila deck joins, Kallio street cuts, compact boarding furniture and support beneath sloping blocks. [Scenery coverage](roadmap.md#regular-routes-and-scenery) records the remaining lighter streets. Shoulder slopes, some short kerb ends, route traffic and physical phone performance need further review.

A local [Kuusitie terrain pass](track-evidence.md#kuusitie-to-the-turn-at-nordenskiöldinkatu) restores both grass-paver reservations and their crossings, adds the mapped street and platform edges, and grades the transfer path. A 14-cell partial bake passed walking checks on all six islands. The wider grid reproduced the same street details.

## 14 December 2026 · Doors and crowds

[Passenger exchange](traffic.md) now uses the active car's door positions, step heights and platform side. The boarding area clears before passengers enter. Street, vehicle and station crowds also share a reversible costume setting for the current page. Ordinary clothing is the default.

## Kallio and Mannerheimintie · 14 December

- Integrated the [Karhupuisto park](landmark-evidence.md#karhupuisto-from-line-3) at H0255 and H0256. The four tiles keep their original tracks, elevations and markings. Both directions use the same seven walking paths.
- Added [Parliament House](landmark-evidence.md#eduskuntatalo-on-arkadianmäki) to the landmark layer, with all three stair flights available on foot and the generic building suppressed in both street and skyline views.

## 14 December 2026 · Central network

- The [central build](rebuilding.md) covers 30 directions. The first joint timetable simulation checked 16,987 trips. The Kaari terrain build emitted 2,171 cells. H and N are map references. This build excludes line 15.
- Integrated [Kamppi shopping centre](landmark-evidence.md#kampin-keskus), [Finlandia Hall](landmark-evidence.md#finlandia-hall-from-the-tram), the REDI roof, towers and elevated road traffic, the [Olympia](track-evidence.md#olympiaranta-the-two-levels-at-m1) cycleway connections and [Töölö corridor repairs](rails.md). The seven western and northern tiles remove 363 steep paved squares without adding new ones. All 27 neighbouring height and material edges match.
- At Junatie, the surveyed upper deck outline extended beyond both bearings, but the surface triangulation stopped short. The new end strips carry the road and tramway to the ends of the same outline. The lower street keeps its previous grade.
- [SpåraKOFF](vehicles.md#spårakoff) can appear on a regular duty. Number 175 has two working doors and a 24-seat saloon. The timetable is a game interpretation.

## 14 December 2026 · Yli veden

- Recorded the [launch film](../cinema/README.md) using the released 30-direction game. Four seconds of Cycles lighting precede 22 in-game shots. The final decode passed for 1,392 frames at 1920 × 1080 and 24 fps with 58 seconds of stereo audio. The measured mix is −14.0 LUFS integrated and −3.3 dBTP. Rendered video is delivered separately.
- Recorded the [landmark requests](landmarks.md) for all regular lines and both weekend variants. Oodi and Musiikkitalo are candidates for a later scenery pass. No buildings changed in the film work.

## 14 December 2026 · Loading the expanded city

- Streamed terrain and the touch skyline, overhead lines and platform bases.
  [Mobile measurements](performance.md#when-the-graphics-context-is-lost) cover
  the title, lines 10 and 13, a return to the menu and repeat journeys.
  Physical iPhone launch reliability remains open.

## 14 December 2026 · Paving and camera movement

- Reconnected both ends of the [Kumpulanpuro cycleway](track-evidence.md#vallilanlaakso-layered-crossings).
  Checked both directions over the brook in the full city.
- Improved exterior depth precision, kept the interior near plane, and
  replaced the station clock tower's separate masonry strips with filtered
  joints. [Motion regression](../cinema/stability.py) covers the station and
  cathedral. Re-recorded both shots and the cycleway with 4K sampling.

## 14 December · City landmarks

- Added [Oodi, Musiikkitalo, the Opera, Kallio Library and Paavalinkirkko](landmark-evidence.md#five-landmarks-along-the-inner-network). The last two give lines 3, 6, 8 and 9 distinctive buildings outside the central square. Updated the [future list](landmarks.md).
- Verified 16 WebGL views and both geometry tiers. Checked the altered collision outlines against eight packed tiles and drove both directions of line 12 at 8×. Some views still pass behind trees or window posts.
- Next requests are a shared correction for rooftop structures, especially Mikonkatu, and better street and cycleway continuity on the new lines.

## 14 December · Ordinary roofs

- The five civic landmarks reached main in PR #51. [Mikonkatu](buildings.md) now has a shared upper-wall classification and standing-seam finish. Verified 24 matched views, 19 focused tests and both directions of line 12 at 8×. Some angular survey ridges remain.

## 14 December · Western crossings and Ilmala

- [Four line 4 and 10 crossings](track-evidence.md#lines-4-and-10) carry mapped pavement and cycling surfaces. The Paciuksenkatu passage is dry, and the Tilkanvierto road, lanes and footways run beneath both the tram bridge and senior housing link.
- [Line 9](rails.md) stays on the raised square at Ilmalantori. Its two brick water towers, walkable stairs and platform guard replace the generic appearance of the works and the exposed drop at H0622.
- Rebuilt 2,171 cells and the traffic, pedestrian, service and map data. Verified 16,987 trips, 16,303 handoffs and 590 platform visits at 15 and 60 Hz. The network audit retains 21 existing turn, yaw and articulation flags across lines 5T, 7, 8 and 9. The two line 9 peak vertical gaps fell from 121 to 72 mm and 118 to 94 mm. Remaining concerns include narrow kerb seams and angular banks behind the square.

## 14 December · Olympia dwell, Havis Amanda and building stability

- Restored [the final approaches of lines 2 and 3](service.md) and moved recovery time to the platform. Checked 16,987 trips, 16,303 handoffs, 590 boarding visits and 155 focused tests.
- Protected the articulated swing at tight bends before cars enter. Both full 17:32 passenger replays from Messukeskus (15 and 60 Hz) reached Olympiaterminaali without a road hold, contact or nearby vehicle loss across 624,836 observations. The line 3 control through Karhupuisto also cleared at 15 Hz.
- Improved [building depth precision](terrain.md). Checked seven moving views and the live renderer on all quality tiers, including rain and snow. Physical iPhone performance remains open.
- Added modest custom landmarks, automatic loop and depot runs, and the low-floor city Artic to the [roadmap](roadmap.md).

## 14 December · Next development priorities

- [PR #55](https://github.com/emiliarepo/ratikka/pull/55) reached main and the public site in version 17. All seven changed modules matched the package. Mobile WebKit started rides on 2 and 3. Physical iPhone performance remains open.
- [Backlog update](roadmap.md#scenery-review-across-all-lines) only. Prioritise finishing TypeScript, checking for broken streets and paths, and reviewing every line to the standard of 11 and 13, starting at Yliskylä. Queue Kamppi encounters and a new graphics comparison including Godot and Rust. Production remains on Three.js.

## 14 December · Verification backlog

- Confirmed a visible gap at Koirasaarentie 43 and overlapping colours at the Valmet desk. Ran the [depth diagnostic](terrain.md) across 13 views and its synthetic control. The 37 focused Node tests and 14 Python tests passed.
- Queued renderer-wide flicker work, building support and diagonal checks, traffic replacement and tests for abrupt street endings in the [roadmap](roadmap.md#priority-defects-and-acceptance-tests). QA and documentation only. No gameplay or site change.

## RATIKKA 1.0.0

On 14 December 2026 the owner designated the current public game **1.0.0**. It covers lines 1–13 and weekend services 1T and 5T. The corresponding ChatGPT Sites deployment is revision 17. Site revision numbers are tracked separately from game versions.

The [changelog](../CHANGELOG.md) starts with this edition. The [pause-menu ride planner](roadmap.md#journey-menus-and-remaining-checks) remains on the backlog.

## 14 December · Priorities after 1.0.0

- Prioritise [automated checks across the playable city](roadmap.md#automated-city-checks), a [substantial graphics upgrade with better 3D trees](roadmap.md#graphics-and-trees) and [wider custom model coverage](landmarks.md#custom-3d-coverage). Use manual review for flagged defects and key views.
- Restored [later projects](roadmap.md#later-projects) and queued [line 15 and the metro](roadmap.md#expansion-after-the-current-tram-network) after the existing tram network is in good shape. This backlog update leaves the playable network unchanged.

## 14 December 2026 · Checked local build tooling

Moved the local HTTP server and offline Three.js copy command to strict TypeScript. The generated Node entrypoints keep their existing paths. A city-free CLI test checks the served response and copied files, not private helpers. Moved the coplanar-triangle audit and its fixtures to the same checked tooling build. The REDI overlap test still calls the emitted audit.

### Standalone QA resolver migration

The network and headway audits still load standalone web exports through the same module hook. The hook now builds from strict TypeScript, with a Node subprocess regression for loading the web modules and keeping the Three.js mapping inside the selected bundle. No game or deployment change.

### Landmark replacement ownership

The close and skyline replacement filters now agree on one owner per packed building ID. The retired skyline claims for Kallio Church and the Cathedral no longer reuse the IDs of their active models. A test checks the full registry and protects replacement filtering across neighboring tiles without changing the collision input.

### Messukeskus entrance in the street scene

Registered the [southern entrance treatment](landmark-evidence.md#messukeskus-southern-front) for nearby views around line 2. It retires with the existing landmark lifecycle, leaves the municipal hall and pedestrian surfaces in place, and selects the lower mesh on mobile. No coverage claim for the other exhibition hall sides, and no deployment.

### Kiasma in the street scene

Activated the [Kiasma exterior](landmark-evidence.md#kiasma) with one renderer owner for its existing survey shell. The new zinc and glass treatment keeps the curved silhouette and the packed walking geometry. Future compilations protect shared façade coverage at the same replacement ID. No deployment.

### Coastcheck CLI migration

The walking and bridge approach diagnostic now builds from strict TypeScript. Existing commands keep their paths and output. A subprocess test uses the compiled collision module and a tiny packed city to exercise a continuous seam and a missing neighbor.

### Speed counterfactual CLI migration

The offline speed-report reader and running-time comparison now build from strict TypeScript. The emitted CLI still uses the game route and running chart modules and never modifies packed route data.

### Static panel ownership · local worktree

Repaired the Valmet controller and desk overlap in the shared mesh builders without moving either surface. Added indexed coverage tests and matched cab and Kallio views. The [local results and limits](terrain.md) cover selected static batches. Separate draws and other city geometry remain open. No city bake or public release.

## 2026-12-15

- Main through #205 includes the standalone tooling fix, [1.0.0 release history](../CHANGELOG.md), [asphalt footways](terrain.md), [height inference](buildings.md), [Gunillankallio approaches](bridges.md), [panel ownership](terrain.md), [station and Cathedral details](graphics.md), [Saari](landmark-evidence.md#saari-at-yliskylän-keskusta), the [National Museum](landmark-evidence.md#national-museum-of-finland-from-mannerheimintie) and [Koirasaarentie 19 and 21](landmark-evidence.md#gunillankallio-apartment-fronts-on-line-12). Browser and tooling scripts now build from TypeScript. Public deployment is a separate step.
- Local rebuild with the early land-cover and shared-wall passes validated 2,171 tiles and 4,032 joins. The packed tops of all 226 inferred buildings matched the proposed heights. The field checks at Gunillankallio found eight continuous approaches. The other 28 profiles lack independent ownership and remain unjudged.
- Local [path audit](terrain.md) covers the whole city, including 843 candidate or ambiguous interruptions more than 150 m from transit. The [Olympia approach](terrain.md) now connects to the mapped cycle lane and sidewalk in a focused replay. Recheck the combined build before release.
- The initial eastern Tripla pier study missed the continuous street wall visible from Ratapihantie. Replace the study with a screened base, retain the two footpaths and walking levels under Opastinsilta, and compare a matched street view and both tram approaches.

### 1.1.0 release candidate

On main, #206 extended the pavement scan to ordinary tiles, recovered mapped green areas and adjusted the west paths at Olympia. #207 narrowed script ignores to generated outputs and checked source visibility. The line 12 source evidence and the remaining unjudged bridge ends are recorded above.

The [release queue](roadmap.md#release-priorities) includes a separate city Artic X34, greater music variety and AAA-level graphics as a target. Seasonal encounters use the player's chosen season or at least one full month. Keep Beta until each route passes its journey and street checks. Group related work and publish tested releases with dated in-game notes.

### Pasila and the wider city

Main includes the release history and package metadata for 1.1.0 in #208. The public edition stays separate until the new city has passed packaging and a journey check.

- #209 replaces the open pier study at Tripla with the [Ratapihantie frontage](landmark-evidence.md#bespoke-building-supports) and glazed [Opastinsilta walks](track-evidence.md#through-crossings-on-lines-2-and-3). The reference view shows a continuous patterned wall, circular openings and the recessed office bay. At street height, the corner remains more open than in the photograph. The tested Tripla and Ateneum lamp faces now have [one visible surface each](terrain.md).
- #210 corrects six [diagonal wall fans](buildings.md) and fits [complete openings](terrain.md) to visible walls across ordinary blocks. A replay of 2,171 cells admitted 1,524,496 openings with zero clipped panes. The [packed audit](buildings.md) now rejects skyline and nearby geometry with incompatible coordinate widths. Subpixel motion and collapsed fragments remain separate checks.
- Groups of related work should share one investigation, implementation and set of cameras. For example, take 15–20 related encounters through the same checks as a single batch. Keep a second person available to check the integrated result.
- The [Kamppi performances and 18 new encounters](events.md), [Laajasalo Church](landmark-evidence.md#laajasalo-church-from-line-12) and [Arabia landmarks](landmark-evidence.md#arabia-from-lines-6-and-8) landed on main in #211. The winter scenes follow the season chosen for the ride. Check them in daylight, in darkness, and after leaving winter. The expanded scene list is separate from the 1.1.0 package.

- Published **[RATIKKA 1.1.0](https://ratikka.emialis.chatgpt.site)** as Site revision 18. The public city has 2,171 tiles, 30 directions and 16,987 scheduled trips. Its [release notes](../CHANGELOG.md) come from the same data as the title screen. Desktop and portrait packaging checks each started a journey. The network scan reproduced 21 sharp joins already present in 1.0.0.
- #212 added [two flights of stairs at Messukeskus](terrain.md#crossings-and-stairs), [island foundations](landmark-evidence.md#kruunuvuorensilta-island-landing) and stricter packed bridge and roof checks to main. The release build is in progress. A synthetic stair near protected paving exposed a limit in material sampling. Check all affected terrain triangles before enabling further flights.
- The owner asked for device-aware dark mode with a manual override. The [appearance check](../qa/appearance.py) follows device changes on a cached map, checks a saved override after reload and changes modes during a line 12 ride.
- Prioritise traffic deadlocks and clear daytime graphics alongside import quality. Measure the effect on frame time and memory in the existing WebGL client. Keep other engine comparisons for a later session.

### Local service checks for 5 and 5T

- The [journey replay](service.md) passed in both directions at 15 and 60 Hz with live road traffic. Delayed trams can recover surplus dwell while the doors are open. The Saturday inbound 5T peak rose to 234.52 seconds at 60 Hz. Road queues remain variable.
- The [West Harbour planner](service.md) keeps the 07:51 5T ahead of the 07:57 line 9 on the common approach. The 5T now leaves 25 seconds after its published time. The 7 waits at H0821 before merging. The service calendar also keeps the H0420 and H0285 layovers at the berth.
- Both [Kampintori curves](service.md) passed the turn limit on a local fixture. No new city bake, public release or label change. Recheck the fitted grades, shared paths and remaining street views on the integration build.

### Central city preparation • 15 December

- Main now follows the device theme by default. #213 added Light and Dark overrides and checks for map redraw, live markers and recovery controls.
- #214 made the [5 and 5T timetable changes](service.md) and [bounded curve repairs](rails.md) on 7, 8 and 9. Repeat the checks against freshly fitted terrain and before removing any Beta label.
- #215 extended [mapped stair handling](terrain.md#crossings-and-stairs) to six more flights. Incremental refresh now removes a tile’s last flight when its source disappears. The [partial floor survey](buildings.md) and #216 [irregular floor repairs](terrain.md) preserve entrances and visible passages. Their local replay counts overlap.
- #217 brought [clear daylight](graphics.md) on High and [layered foliage](graphics.md#trees) to the browser. The integrated Low and High bay pairs differed by 1.103 and 1.098 mean RGB levels between simulation cadences. GPU measurements used the same five fixed views and one context at a time.
- The owner put graphics beyond landmarks near the top of the queue, with traffic first. Keep the [current assignments and priorities](roadmap.md#active-requests) ahead of the metro. Commuter rail stays out of scope. The menu redesign is in progress.
- The [public edition](https://ratikka.emialis.chatgpt.site) is still 1.1.0. Line 15 is in a separate local import with two full-length HSL service patterns. It has yet to pass stop, bridge and journey checks.
- Confirmed the owner's [X54 observations on 4 and 5](roadmap.md#release-priorities) in the vehicle register. The cities built so far use the short-platform fleet on both. Testing eligibility requires door, ramp and body checks, including at the shared Kampintori approach.
- The first [whole-city comparison](testing.md#comparing-two-packed-cities) ran on 1.1.0 and the intermediate city rebuilt from 66e780b. It checked 4,032 terrain joins, 21,746 buildings, 396 Tripla samples and the pavement and overlap inventories. It reports hidden edges separately from newly grounded walls.

- On main, #218 [repaired competing model surfaces](buildings.md) to reduce visible depth conflicts at the station portal, theatre stage wall, REDI towers and Valmet gangways. Matched 15 and 60 Hz pans include both line 12 directions. The dashboard and theatre square still show sensitive pixels.

### 1.2.0 release candidate • 15 December

- #219 combined the [city comparisons](testing.md#comparing-two-packed-cities). Both regression cases from review now fail on the old check and pass on the revised one. A previously measurable wall cannot lose ground samples silently, and a difference of exactly 1 cm respects packed precision.
- #220 added [High paving and ground shading](terrain.md). #221 added [Pause trip planning, five loading prints and three live title cameras](interface.md#title-and-pause). The theme follows the device by default and remains independent of the simulated light.
- The release uses the verified 66e780b central city. Its 2,171 tiles include the first two Messukeskus staircase flights, the island foundations and the revised building surfaces. The complete [network report](rails.md) matches 1.1.0 at all 1,462,848 samples, including the same 21 turn failures on 5T, 7, 8 and 9. They remain in Beta. The later ramp, grade and stock foundation changes are in a separate build.
- The release combines the [21 additional encounters](events.md), Ratapihantie frontage and Opastinsilta with the Arabia sites, Laajasalo Church, the updated model surfaces, whole windows, brighter clear skies and revised foliage. The title history test passed in six viewports. No line 15, new rolling stock or experimental road controller is included.

### RATIKKA 1.2.0

- Merged #222 and published [RATIKKA 1.2.0](https://ratikka.emialis.chatgpt.site) as Site revision 19. The [release notes](../CHANGELOG.md) match the title screen. All 2,528 public files matched the tested package. The desktop and portrait runs downloaded and verified the city and finished the trip, boarding, driving, walking, map and Continue checks. No physical phone was used.
- The release city uses the 2,171 cells described above. All 30 directions produced the same network report as 1.1.0, including 21 outstanding curves. The broader rebuild, X34, X54 eligibility on 4 and 5, new controller and line 15 remain outside this public edition.
- Refreshed the [Ratapihantie](landmark-evidence.md#bespoke-building-supports) moving cameras after the shared capture routine changed. The capture now supplies the seat, pace, duration and simulation rate as data. Both line 2 directions travel 4 m over 0.4 seconds at both rates. Four paired cameras agreed to within 0.14 mean colour levels per channel on the 1.2.0 city. From close range the façade perforations remain pronounced and the window pillar partly hides the street.
- Replayed 26 cab and street cameras at Sompasaari on both desktop and narrow settings. The narrow run now passes the actual Light quality setting. Rechecked the line 12 High paving views with the same shared routine.

### 1.3.0 public edition • 15 December

- [The public game](https://ratikka.emiliarepo.dev) now has a custom domain on the same ChatGPT Site. Revision 19 shipped 1.2.0. Revision 20 shipped 1.3.0 from #225, including the camera checks in #223 and four new [original pieces](sound.md#music) in #224.
- The published central build contains 2,171 cells, 4,032 shared borders and 16,987 runs. The unchanged network check passed 1,462,848 samples across all 30 directions. The 21 previous curve failures are clear, including the two [Kampintori joins](rails.md). The report still has 189 warnings to review.
- The [citywide comparison](testing.md#comparing-two-packed-cities) against the 1.2.0 city moved 282 buildings into ground-contact tolerance. It reported no new foundation candidates, new path candidates or lost ground samples. There are still 2,133 building candidates, 447 path candidates and 688 unresolved path measurements. The [landing review](terrain.md) accepted ten approaches and left 28 unjudged.
- Six new [stair flights](terrain.md#crossings-and-stairs) are ready. The smaller city shows eight of the 17 new [encounters](events.md). The other nine need line 15. The candidate passed the six release-history viewports and all 27 appearance checks.
- The separate line 15 build has 3,632 cells and 18,827 runs. All 340 door landings passed the first packed check. The initial build still missed the network grade limit and rail clearance on both switches. Hold publication until the corrected city passes.
- The owner asked to start the [metro](roadmap.md#expansion-after-the-current-tram-network) with one dedicated worker as soon as line 15 is complete. Begin with one train type, central stations and room for platform encounters. Add stations and liveries later. Commuter rail stays out of scope.

### Phone memory changes on main in #227 • 15 December

- Compared the 30- and 32-direction cities on the extended client. Streamed RC files, compacted the pedestrian index and released hidden map canvases. [Measurements and reproduction](performance.md#when-the-graphics-context-is-lost) include reload, boarding, station restarts and line 12 transfers. Physical iPhone behaviour remains open. This work has not shipped.

### Link previews and island inspection • 15 December

- The owner requested an illustrated preview in messaging apps. The 1.3.1 candidate adds the original line 12 postcard. Check the [public metadata and artwork](web-edition.md) after deployment.
- Investigate the line 13 bend near Vallilan siirtolapuutarha against the measured track and road. Compare both directions before changing either.
- The owner flagged broken pavement and possible buried surfaces on Korkeasaari. Inspect the island from above, compare the city layer to a complete tram view and check similar surface conflicts across the grid. Preserve intentional underpasses.

- Local [water and sunlight comparison](graphics.md) against 86a855b. Reusing the mirror depth reduced the difference from a fresh reflection by 35–66% across three frozen camera moves. Both line 12 directions matched at 15 and 60 simulation steps per second. The two opaque depth masks match the baseline and median draw counts stayed level in four paired Metal views. This is branch work only.

### 15 December 2026 · Local speech packaging

- Installed 178 stop announcements and 17 encounter lines from private copies. Added [revision checks and a local install procedure](sound.md#street-voices). Clean builds can omit speech. No publication or new synthesis in this step.

### Public version and work on main • 15 December

- [1.3.1](../CHANGELOG.md) shipped as Site revision 21. The custom domain and ChatGPT address both returned the expected page metadata and the same 1,200 × 630 postcard. Messaging clients may cache older results.
- [Shoreline reflections and sunlight](graphics.md) merged in #229. The [X34 and mixed fleet](vehicles.md#x34) merged in #230. The installed city decides whether 4 and 5 can use the X54. The short ramp at Kauppiaankatu remains steep. [Walking controls](controls.md) and [renderer memory](performance.md#when-the-graphics-context-is-lost) merged in #231. A long journey on physical Safari remains unverified.
- Reconciled the backlog against remote main and its history. The owner asked for more varied return visits, spoken encounters with captions, bilingual stop announcements, a richer Aalto campus and further improvements to ordinary streets. See the [current order](roadmap.md#active-requests) and [known issues](issues.md). Start the metro after line 15’s release checks. Continue graphics and performance work in parallel.
- Refreshed the repository introduction and [contributor instructions](../AGENTS.md). Checked suggested stops against the 30-direction city and corrected the default profile in the rebuild guide. The public game, repository and work in progress have distinct coverage.

### Local Vallilanraitio import • 15 December

- Reproduced the reported line 13 curve mismatch in 1.3.0 and repaired the inferred ground finish. [Measurements and replay](track-evidence.md#vallilanlaakso-from-nylanderinpuisto-to-velodromi) cover both directions of 11 and 13, with paired line 13 WebGL views. Full city regeneration and public release remain pending.

- Local [playable map coverage](interface.md#the-map) on the 2,171-cell and 3,632-cell cities. Both rendered contours agreed with Ground at 5,046 sample centres each. Checked the line 15 journey selector, live services, bilingual termini and all four endpoint codes. Desktop and touch Chromium passed the gap and hidden-canvas checks. Line 12 rides in both directions agreed at 15 and 60 simulation steps per second over 30 seconds. The phone overview still crowds live markers near termini. Physical phones and WebKit remain unchecked. No public release.

### Source changes since 1.3.1 • 15 December

- [Walking controls](controls.md) and [renderer memory](performance.md#when-the-graphics-context-is-lost) merged in #231. The measured savings concern mesh buffers in desktop WebKit. A long journey on a physical phone remains unverified.
- #232 seats ordinary objects on the rendered [terrain triangles](terrain.md) and checks [pedestrian surface ownership](terrain.md) before lowering a bridge edge. Three vertices at Santasilta passed the stricter replay. All proposals at Väylänsuu were withheld.
- #233 corrects the [Vallilanlaakso tram reservation](track-evidence.md#vallilanlaakso-from-nylanderinpuisto-to-velodromi) and bounds stray fallback paving on grass track, including Korkeasaari. The rail alignment is unchanged. The expanded city is rebuilding locally.
- Early work on #226 exposed two issues. The [traffic tests](traffic.md) found road conflicts and separate terminal scheduling problems. Keep the two diagnoses separate. The [film plan](roadmap.md#expanded-city-and-metro-films) keeps the tram journey and the later metro film separate.
- Local flora work reduces the abrupt change in birch crown width on line 13 and stabilizes distant trees during pans. See the [rolling daylight comparison](graphics.md#trees) for the matched line 12 and 13 cameras, refresh measurements and remaining branch and shadow changes. No public update.

### Expanded tram network • 15 December 2026

- #237 adds [line 15](rails.md#line-15), 34 stops each way and 1,840 weekly through trips. The expanded source package uses 1 m and 2 m terrain. New [Aalto](landmark-evidence.md#otaniemi-campus-on-line-15) buildings and [neighbouring landmarks](rails.md) share the installed city. The first corrected 3,632-cell build passed 1,756,958 network samples with 185 warnings. A later source check removed two underground garages from the surface inventory and added two fitted stair flights at Huopalahti. Repeat the checks on the final city.
- #238 changed [platform bookings and start slots](service.md). The weekday line 11 that queued behind 13 at 18:16 now opens at Maistraatintori just after 18:14. Incoming trams can take the next free departure on the shared loop. The working timetable is a simulation based on HSL trips.
- #239 reuses prepared shore geometry while planting tiles. Six sample tiles retained identical bytes. #240 lifts generated sills clear of uphill ground and improves tree transitions and paving. The matched frame intervals remained near 16.7 ms. Some Light GPU measurements worsened and need further investigation.
- #241 adds [16 encounters](events.md), a changing selection on return trips and [local speech](sound.md#when-speech-plays). All 694 calls in the expanded path inventory match bilingual announcement labels. The 17 voiced encounters use fictional dialogue in Finnish, English and Swedish. The recordings are AI-generated with Supertone Supertonic 3. Desktop Chromium, phone emulation and WebKit played samples at both simulation rates. Physical phone and native-speaker checks remain open.
- [The traffic rewrite](https://github.com/emiliarepo/ratikka/pull/226) landed on main. The 30-second alarm no longer lets a tram creep into a blocked crossing. The [expanded city checks](traffic.md) covered four complete line 15 rides, including the return through Viikki where a stopped bus previously clipped all five sections of the tram.
- The final 3,632-tile city passed 1,756,958 network samples with 185 warnings and zero failures. All 68 line 15 calls passed boarding at 15 and 60 Hz. The service audit counted 18,827 trips and 17,986 through movements. The 360 [line 15 gallery](../qa/jokeri_gallery.py) views covered the four district landmarks, nine street encounters and all four map edges. Distant scenery is sparse at the edges. Rebuilt [Korkeasaari and Vallilanlaakso views](../qa/release_views.py) include the rails, lateral paving and an overhead comparison.
- #242 and #243 shipped as [RATIKKA 1.4.0](https://ratikka.emiliarepo.dev/), Site revision 22. The first upload exceeded 256 MiB. The [lossless web grid](city.md) saved 97,298,272 bytes across 3,632 tiles. The game decoded all 135,288,368 height samples identically. The data download matched all 3,645 city files and the package contained 4,210 files. Desktop and portrait journeys passed. Both public addresses served the release, the preview artwork, the traffic controller, the Aalto landmark and its bilingual announcement after cache renewal.
- [West to Espoo](../cinema/espoo/README.md) follows line 15 over 84 seconds. Both local film sizes passed frame and sound checks. The films remain outside Git and the Site.
- The five-station metro is still local. Stepping off a manual train used to make it or a neighbouring train jump backwards. The new handoff kept positions continuous in 320 driving cases across both the three- and five-station builds. All 256 sampled passenger journeys passed.

### Acceptance after 1.4.0 • 15 December 2026

- #244 records the [West to Espoo cut](../cinema/espoo/README.md). #245 reduces redundant terrain uploads and fits [additional windows](terrain.md) on sloping walls. #246 restores the [Olympia](landmark-evidence.md#olympiaterminaali-at-the-23-handoff) forecourt barriers without closing the path below the elevated deck.
- The [5, 5T and 7 checks](service.md) and [line 8 review](service.md) covered 24 rides, 498 calls and 24 transfers. The selector and map remove Beta from those four services in the next build. [Line 9](line-9-review.md) still stopped on four of eight full rides. Its label stays.
- #248 landed on main. A local F replay of [stock entrance thresholds](buildings.md) screened 53,100 synthetic entrances across 3,632 tiles. The detailed atlas lifted 104 shallow sills on 70 measured buildings, including 76 bays over 192 m from every tram route. All 19 opening and roof tests passed. Compared 34 paired Light and High views, including line 12 both ways at 15 and 60 Hz. Deep burial at Korkeasaari and Laajasalo remains for review. No bake or publication.
- #248 also removes duplicate surfaces at [Nihti](terrain.md) and [Tripla](graphics.md). #249 fixes a [shop label crash](performance.md) during long journeys. The headless test covers 97 consecutive shops, including graphics restoration and an unload check.

### First metro journeys • 15 December 2026

- [The five-station client](metro.md) joins Ruoholahti to Hakaniemi, with M1 and M2 services, an M300 cab and saloon, ten street transfers, live boards, passenger movement, platform performances and bilingual calls. The station levels and train details include estimates.
- [Both timetable builds](metro.md) passed 320 sampled drives and 256 passenger rides after the dispatcher correction. Independent delayed handoffs retained at least 91.30 m between sampled train centres. The first implementation let a delayed train fall back onto the next service.
- Checked all ten entrance round trips on Chromium and phone-sized WebKit. All 160 camera pairs matched at 15 and 60 Hz. The initial public 1.4.0 edition had trams only.
- Tested the five real station calls with speech, captions, manual doors and a live mute change at 15 and 60 Hz. Muting now stops an active announcement and its caption. Unmuting skips calls that have already passed. The [sound comparison](sound.md) follows Kamppi to Rautatientori as the playable section grows.
- Checked the [shop sign fix](performance.md) with 97 successive shops, 81 visible together, a graphics restart and a return to the same street. Tested the [Nihti](terrain.md) and [Tripla](graphics.md) surface repairs and the [entrance check](buildings.md) against the expanded city. These changes are on main.

- #250 reached main and the public edition as [1.5.0](../CHANGELOG.md). Both public addresses matched the packaged five-station build. Starting a metro journey preserves the previous street save. Returning to the title and choosing Continue restores that journey.

### East to Kalasatama • 15 December 2026

- The local seven-station build adds [Sörnäinen](metro-stations-east.md), [Kalasatama](metro-stations-east.md) and [two detailed Hämeentie façades](landmark-evidence.md#two-façades-on-hämeentie). The M300 leaves the tunnel, crosses the viaduct and opens its right-hand doors at REDI. The station has a separate platform for the return train. The scenery beyond the platforms uses the same streamed tiles as the street. Active street traffic stays with the suspended street journey.
- All 3,838 dated trips loaded. The local service audit passed 264 passenger journeys and 296 driving cases. [Client tests](metro.md) covered 17 entrances, transfers, the return camera and seven announcement pairs. The [view checks](metro.md) compared 232 stop and travel views plus 730 moving views through the tunnel mouths. These are local results. No physical phone timing was taken.

### Entrance and wall checks • 15 December 2026

- #251 reached main. The [foundation replay](terrain.md) added 179 panels on 111 buildings in 89 cells. The nearest parking area or retaining wall remained 97 cm away. Testing the whole interior of a closed parking way left the packed replay unchanged. A full rebuild is separate from the public 1.6.0 package.
- The [crossing audit](terrain.md) checked 17,432 connected approaches. Municipal cover supported a non-paved surface at 240 of 241 gap midpoints. The 227 leads are for investigation. The importer leaves the surveyed cover in place.
- #252 reached main. The release rehearsal caught clipped controls on all five Sörnäinen links on a 390 px screen. Grouping the exits separately from the train action kept the full 17-link replay within bounds at 320 × 568.
- #253 reached main and the [public edition](https://ratikka.emiliarepo.dev/) as 1.6.0. All 17 street links passed on desktop, short and tall phones, landscape and the packaged WebKit phone test. All 38 file comparisons across the two public addresses matched the release package.

### Into daylight • 15 December 2026

- #254 brought the film sources and verification scripts to main. Both video exports remain local.

- [Into daylight](../cinema/metro/README.md) follows the M300 from Rautatientori to Kalasatama, including an 11-second cab view out of the tunnel. Both private exports have 2,880 frames at 30 fps. The audio mixes Holvikäytävä, the game's train sounds and the AI-generated Kalasatama / Fiskehamnen announcement.
- Both files passed a full decode, frame and audio checks. The measured level was −16 LUFS and the peak was −1.7 dBFS. The station call matched the installed recording with a correlation of 0.973. A native-speaker review and playback on a physical phone remain open. The repository contains the capture and editing tools only.

### Across the water to Kulosaari • 15 December 2026

- The local eight-station candidate adds the [eastern crossing](metro-stations-east.md), a [lined underpass](rails.md) and a [covered island platform](landmark-evidence.md#kulosaari-island-and-station). The [survey east of Kulosaari](metro-stations-east.md) found three building floors across the tracks. The eastern terminus stays at Kulosaari until the approaches can be verified.
- The [service replay](metro.md) passed 308 passenger trips and 340 driving cases. The three original downtown departure times stayed fixed on all 3,838 trips. At Kalasatama, T waits on the current side and R transfers to the other platform.
- The [map replay](metro.md) and street transfers passed all 18 entrances. The 268 view pairs, 730 western portal pairs and 830 underpass pairs matched at 15 and 60 Hz. The new AI-generated Kulosaari / Brändö call leaves all 200 earlier recordings intact.

### Replacement voices and trailer mixes, on main

- Changed 17 encounter lines and all 184 existing announcements to Piper. The western extension adds two bilingual calls. The decoder and packaging checks accepted 383 platform codes and 203 recordings. The older speech pack remains separate. See [voice sources](sound.md#street-voices) and the [announcement checks](sound.md#stop-announcements).
- Removed the former introductory notice and the three corresponding sentences in past player changelogs. Rebuilt [West to Espoo](../cinema/espoo/README.md) and [Into daylight](../cinema/metro/README.md) with the replacement calls. Both local resolutions of each cut passed the full decode, frame and audio checks. Native-speaker review remains open. No film files are in the repository.

### Metro on the normal map, 15 December

- Integrated Koivusaari and Lauttasaari on main. The ten-station fixture passed 396 passenger trips and 428 driving cases. [West extension](metro-stations-west.md) describes the fitted track and the estimated depths.
- The [shared face rule](buildings.md) now covers station rooms, landmark kits and tram boxes. The street mesh replay covered all 3,632 tiles. The station name occupies the painted band directly. Thin edges can still shimmer in motion.
- The candidate puts M1 and M2 in the regular line selector. [Map checks](metro.md) cover the first and last platforms, walking starts on the bridge, and sea pins. The cab shows speed and limit on the instruments. The line diagram shows the route, your position and the stop times. The desktop, phone, short and landscape layouts have separate replays.
- At this stage the site served 1.6.0 with seven stations. The replacement audio and UI were awaiting publication. The two remixed trailers remain local.

### Walkable station approaches and stable map labels, 15 December

- #261 put M1 and M2 in the regular map and the journey selector on main. The labels show the built section. The yellow Beta pills belong in the picker. The shoreline and Kruunuvuorensilta passed the land, deck and open-water checks in both themes.
- A zoom sweep on line 10 reproduced label motion of up to 534 screen pixels. [The replay](../qa/map_badges.py) measured zero geographic drift over 27 zoom frames for each direction of all 18 selectable lines after anchoring the numbers to the route geometry.
- The [walks](metro.md) connect 21 doors to ten stations through 23 fitted approaches. Both walking rates passed through the front door and back. The initial preview exposed a black panel at the Rautatientori landing. The updated view clips the station at the doorway. All 23 approaches were inspected at ten distances. Shared halls remain approximate.
- A separate traffic trial reached all 216 calls but failed two of eight road checks. Its controller stays out of the web edition. Line 9 remains in Beta.
- #262 combined the two earlier trailers. The shorter replacement requires the current station walk, platform geometry and cab. Keep the two original films and all new media local. Publish only the game on the existing Site.

### RATIKKA 1.8.0, 15 December

- #263 merged the entrance walks, the landing correction, the picker pills and the stable map labels. The last walk replay of the assembled game passed all 21 doors at both rates, including the new obstruction test. All 98 focused checks passed without skips.
- The release history panel passed in six desktop and phone layouts. The Sites package contains the game only. Keep the 117-second trailer and both earlier exports on local storage.
- #264 and #265 reached main. The 117-second [combined film](../cinema/journey/README.md) uses fresh station footage. Both local exports passed full decoding at 3,510 frames each. Only source and instructions entered Git.
- Published the game as Sites revision 25. The desktop replay matched all 3,646 downloadable files, and the WebKit phone replay checked all 21 exits at 60 Hz. Both public addresses served the checked metro pack, landing renderer, speech and release history.

### RATIKKA 1.8.1, 15 December

- The owner chose to ship the tested traffic controller unchanged. The eight line 9 runs reached 216 of 216 stops, up from 154. Six passed the full road checks. A car and cyclist blocked each other on both Monday outbound runs, so line 9 stays in Beta.
- The five compiled controller modules matched the trial byte for byte. Road lanes, timetable and paths matched. Only the traffic pack's city metadata differed. Both release history tests passed.

### Planting variety (local, unmerged)

- Nine tree kinds replace four. `tree_kind` maps Acer, Quercus, Sorbus, Salix, Prunus and Malus to maple, oak, rowan, willow and cherry. Birch, linden, pine and spruce keep their fallbacks. Horizon crowns map the new kinds onto the four existing classes, so packed crown payloads keep their format. `understory` is unchanged and stays on the clearance-checked planting grid.
- The client seeds crown width, depth, height and hue per tree, so tiles with only the old four species already vary. Spring blossom, crimson maple, golden birch, frosted conifers and dormant undergrowth recolour instances in place. Draw calls stay one per species at LOD 0.
- Verify: `npm run build && npm run typecheck`, `node --test tests/flora-variety.test.mjs tests/terrain-safety.test.mjs tests/flora.test.mjs`, `pytest -q tests/test_flora_species.py`. The pinned flora snapshot hash changed with the new atlas and colours. Camera checks on line 12 (cab, foot, flight, 15 and 60 Hz) are still to do. Habitat mixes for undergrowth come from the seed, not compiled land use.

### RATIKKA 1.10.0, 16 December

- Promoted the clean HRI + 1 m LiDAR city bake (`.local/city-hri` → `web/city`) with HSY 2024 land cover, nine seasonal tree species, 238 maritime marks, sliver heal (-90.2% to 8,669), 1.67 m walk/cycle gap closure (-71.8% path candidates to 146), red bridge cycleway aprons, +341 newly grounded buildings, 0 heightfield seams, and 0 prop-grounding defects. Recorded the full QA baseline and remaining defect targets in `docs/roadmap.md`.
- Shipped manual M300 metro driving without intermediate auto-stops, tram-matching controls/minimal HUD, photo-accurate M300 cab desk (#312), Metro session save/resume (#313), three new soundtrack moods (`rain`, `frost`, `harbour`, #314), and HRI road/cyclist traffic volumes (#315).
- Completed High-tier graphics and performance passes (#305–#311 and 1.10.0 optics/shadow pass): sea mirror culling, flora metadata packing (32× smaller V8 heap), sky/far early-outs in `optics` `smooth`/`composite`, PBR streets/puddles, 3D parallax interiors, standing-seam metal roofs, softer shadows, and Baltic aerial depth. Prepared release `1.10.0` in `package.json`, `src/ui/releases.ts`, and `CHANGELOG.md`.

### RATIKKA 1.11.0 public edition, 16 December

- Packaged main commit `d6b5b3748ad5819f9cc112dd8dccb0638e522a44`. The packed elevation check matched all 2,171 tiles and 80,867,579 height samples. The local and live `qa/web_edition.py` checks passed, matching 2,185 static payload entries.
- Published the game to the canonical `ratikka` Site as revision 33. No-cookie requests to the public root and its Open Graph image returned 200. The served 651,008-byte PNG matched `web/identity/ratikka-helsinki.png` byte for byte.

### RATIKKA 1.11.1 public edition, 16 December

- Packaged main commit `483dda1cb9e51749d36d084548d075dd282db130`. The packed elevation check matched all 2,171 tiles and 80,867,579 height samples. Local and live `qa/web_edition.py` checks passed. The downloadable city archive matched all 2,185 staged city files byte for byte.
- Published the game to the canonical `ratikka` Site as revision 34. No-cookie requests to the public root and Open Graph image returned 200. The served 651,008-byte PNG matched `web/identity/ratikka-helsinki.png` byte for byte.

### RATIKKA 1.11.2 public edition, 16 December

- Packaged main commit `3c8d5538fa954abfa575533dd441fa3002b4c313`. The packed elevation check matched all 2,171 tiles and 80,867,579 height samples. Local and live `qa/web_edition.py` checks passed, matching all 2,185 static payload entries and completing the interactive journey.
- Revision 34 had already shipped 1.11.1. Published 1.11.2 to the same canonical `ratikka` Site as revision 35. No-cookie requests to the public root and Open Graph image returned 200. The served 651,008-byte PNG matched `web/identity/ratikka-helsinki.png` byte for byte.

### RATIKKA 1.12.2, 16 December

- Upgraded on-foot walking and running physics (`src/core/stride.ts`, `src/ui/controls.ts`): raised brisk walking (`1.76 → 2.2 m/s`), jogging (`4.67 → 5.6 m/s`), and keyboard turning (`1.72 → 2.0 rad/s`) with smoother start, braking and reversal response (`18 / 26 / 38`).
- Added stride-synced first-person head bobbing (`src/view/bob.ts`) wired into street walking (`Lens.walk`), tram aisle walking (`Lens.train`), and metro platform/passage walking (`src/metro/world.ts`), with vertical bounce, lateral weight shift, subtle heel-strike pitch nod, gentle strafe horizon roll, idle breathing and sprint FOV kick, completely disabled under Reduced Motion.
- Polished walking and running character animations (`src/life/people.ts`, `src/life/index.ts`) with hip bounce, torso counter-rotation, run forward lean, expressive arm/elbow swing and ankle articulation, and raised the avatar teleport reset threshold so full sprint speed no longer resets gait phase. Verified with 60 Node tests (including new `tests/walk-bob.test.mjs`) and a Metal WebGL 2 live walk check at 15 and 60 Hz with zero console errors.
- Audited Hakaniemi–Nihti overhead views and existing base-map QA (`city_quality.py`, `network.mjs`, `ajot.mjs`, 54 compiler/QA pytest checks): harmonized bridge deck shading (`src/bridges/finish.ts`) and cycleway/walkway swatches (`src/bridges/profile.ts`) with street terrain (adding snow coverage, warm asphalt tint, aggregate contrast, rain reflectivity and sunlit Fresnel) and constrained fallback zebra stripes (`src/view/street.ts`) against kerb twisting.
- Completed a ~20%+ performance pass (`src/view/terrain.ts`, `src/view/city.ts`, `src/view/track.ts`, `src/view/fleet.ts`, `src/decks/index.ts`, `src/optics/`, `src/view/stage.ts`), cutting High frame time from `4.97 → 3.88 ms` (`-21.9%`, draw calls `751 → 557`) and Light frame time by ~20% with zero console/WebGL errors.

### RATIKKA 1.12.3, 16 December

- Upgraded off-route and distant city visuals (`src/view/terrain.ts`, `src/view/distant.ts`): added coarse-tile kerb gutter AO and sidewalk lip highlights, steep-cliff granite bedrock exposure, coastal shoreline granite blending, seasonal distant horizon terrain tinting, and distant skyline roof-cornice AO, street-level plinth grounding, and sky-tinted roofs (#346, #347).
- Added automated QA and compiler autofixes (`qa/abutment_audit.py`, `qa/shader_perf_gate.py`, `tooling/tests/bridge-material-parity.test.mts`, `compiler/space.py` `heal_orphan_specks()` & `sanitize_props()`, `compiler/crossings.py` shoreline abutment notch fill, and speech lockfile verification in `tests/test_audio_integrity.py`, #345–#347). Prepared release `1.12.3` in `package.json`, `src/ui/releases.ts`, and `CHANGELOG.md`.

### RATIKKA 1.12.4, 16 December

- Completed a cross-device performance pass (`src/view/city.ts`, `src/view/terrain.ts`, `src/view/street.ts`, `src/life/people.ts`, `src/optics/index.ts`, `src/view/stage.ts`, `src/view/fleet.ts`): paced horizon streaming & pre-warmed nearby cells during load, eliminated per-frame `Matrix4` allocations in `people.ts`, paced Light/Mobile pedestrian+car simulation & GPU uploads to 30 Hz, switched mobile terrain to single-patch tiles, added distance culling for heavy landmarks, trimmed High optics scale (`2.5`) & taps (`6/9`), and relaxed shadow/reflection strides (`768×768` Mobile Light shadows).
- Measured in Metal WebGL 2 (line 12 Hakaniemi, 0 console/shader errors): Desktop High `6.53 → 3.72 ms` (`-43.0%`, P95 `8.3 → 5.3 ms`), Mobile Balanced `3.19 → 2.24 ms` (`-29.8%`, P95 `6.0 → 4.7 ms`), Mobile Light `2.77 → 2.08 ms` (`-24.9%`), Desktop Light `2.99 → 2.77 ms` (draw calls `361 → 318`). Prepared release `1.12.4` in `package.json`, `src/ui/releases.ts`, and `CHANGELOG.md`.

### RATIKKA 1.12.5 visual fixes, 17 December

- In a matched 1.12 km Line 6 ride, the stable foliage blend eliminated all 104 tree group replacements observed while near tiles stayed at the same detail level. Replayed in Metal WebGL; no iPhone hardware measurement.
- Replaced the folded [Hämeentie 52 survey shell](landmark-evidence.md#kurvi-hämeentie-52) in both near and skyline rendering. Compared the same Line 6 camera against the old shell and verified that the live R2 tile matches the guarded input. Added a compiler regression for the severe fold that escaped the previous footprint threshold, and included it in CI. No city repack is required for this repair.
- Included the moving-tram glazing, wet-reflection and interior texture stability changes from #356. The existing moving X34 glass replay peaked at 10.58/255 after integration.
- Gave clouds a continuous phase based on accumulated wind, independent of the wrapping sea timer. The gust replay advances at 15, 30 and 60 Hz without reversing.

### Korkeasaari tram shelters, local verification

- Modelled the paired green roof bays, glazed wind screens, timber seating, leaning rail and warm ceiling strips at H0872 and H0873. The centre passage stays open. The stop pole, printed timetable, live departure display and compiled platform edges use the existing data.
- Checked Line 12 in both directions in Chromium with Metal WebGL 2 at 960 × 540. Reproduce the cab view 34 m before the stop and Walk 9 m before it at a right offset of 1.98 m, looking 0.39 radians right of the track. Used noon at 15 Hz and 22:46:40 at 60 Hz.
- Ran `node qa/corridor_review.mjs web/city 12-0 12-1`. All five X54 door landings per platform, the walk between them and both ramp exits passed at each rate. H0872 exits onto kerb surfaces and H0873 onto granite and asphalt pavement. These are simulated walking checks. The shelter meshes do not add collision volumes.
- `python3 qa/kit.py` checks both codes against a same-width ordinary stop, the centre passage, lamp response and departure updates. No city rebuild or publication.
- Both ends of each platform now use 8.5 m ramps. Walking and rendering share the same profile. The packed-city check in `node --test tests/pysakki.test.mjs` covers the paving joins and door landings. Enter via the ends. The raised side kerbs and 9 cm step up to the X54 floor remain.

### Metro and wildlife, 19 December, local branch

- The Metro shares the street world and driving controls with trams. The station work spans Tapiola to Itäkeskus. It includes ticket halls, lift and escalator routes, platform layouts, bilingual signs and service-clock departures. The train fleet includes M100, M200 and M300 stock.
- In focused browser runs, walked in, boarded, drove, resumed in motion and walked back outside in both directions between Aalto-yliopisto and Keilaniemi (M100), Ruoholahti and Kamppi (M200), and Helsingin yliopisto and Hakaniemi (M300). Also drove from Aalto-yliopisto to Tapiola, reversed through the pocket siding, walked to the opposite cab and returned to the starting street. The tram regression used an X54 on a short synthetic track.
- Checked all 48 [Metro encounters](events.md#metro-halls-and-platforms) at both detail levels. Rendered the last ten at Kamppi and Sörnäinen. The wildlife renderer shares one pose calculation with the model previews. At summer noon the same 47 tiles produced 1,625 animals, up from 756. Flight and landing checks ran at 15 and 60 Hz.
- Before a release, verify startup and Continue with the matching `metro-world.rc` and complete city. Check every street approach with neighbouring buildings loaded and run line 12 both ways at 15 and 60 Hz. The Keilaniemi A and F tests also need `paths.rc` and `tiles/{-35_-5,-35_-4,-35_-3,-35_-2,-34_-2,-33_-4,-33_-3,-33_-2}.rc` for the shared walls and surrounding streets.
- The [Herttoniemi formation](metro-stations-east.md) still needs a publication decision. The existing city pin and release checks are unchanged from the integration branch. No release or city build was made.

### City geometry and flicker review, 20 December

- The owner prioritised automatic flicker prevention, real building uses and geometry around the expanded Metro. Added the remaining Metro branches and I/P Ring Rail Line to the [roadmap](roadmap.md#expansion-after-the-current-tram-network). Track slow startup separately from the phone memory fixes in 2.0.1.
- [Rail changes](https://github.com/emiliarepo/ratikka/pull/369) merged. Track 1 sleeper bleed-through fell from 62 of 170 moving-view samples to zero. Street rail shimmer decreased at grazing angles. Bridge profiles stayed unchanged.
- [Shared surface checks](https://github.com/emiliarepo/ratikka/pull/370) removed 7,151 exact triangle pairs in the local Elielinaukio 5 model. In the rear planter pan, the 60 Hz mean fell from 175.4 to 0.4 depth-sensitive pixels. The two Line 12 directions covered 25 stop views. Korkeasaari peaked at 24 pixels. This is a review candidate.
- [Neighbourhood QA](https://github.com/emiliarepo/ratikka/pull/371) used the pinned 3,632-tile city. All 266 inspected terrain borders matched within tolerance. Five building candidates and six neighbours outside the manifest remain in [issues](issues.md#metro-section). The Postitalo and Central surveys need more evidence. No automatic straightening or ground levelling was applied.
- The [building-use pass](https://github.com/emiliarepo/ratikka/pull/372) covers garages, workshops, heating plants and daycare centres. The compiler changes to façades and paving need a new city bake. The checks above used local builds and do not establish public deployment.
- Five fresh local Chromium runs on an M1 Max at 1280×720 with the pinned city and client `aeeddbe6` gave a median 9.27 seconds to 100% and a 4.31-second median longest frame gap after reveal. One profile attributed 3.43 seconds to building tunnel sections. Repeat with release metadata because `?qa` bypasses entrance checks. These timings do not measure hosted or phone performance.

### Metro extension service patterns, 20 December

The first expansion step covers all eight remaining western stations and both three-station eastern branches. The [service inventory](metro.md) reproduced all 3,838 dated trips in the pinned city's existing corridor, including platform order, times and destinations. New track grades, entrances and city tiles still need verification before passengers can use the extensions.

### Western Metro bore, 20 December

The first street frame after Keilaniemi uploaded 3,234 buffers in one profiled draw. The enclosed ride now submits the street into a one-pixel scissor every twelfth frame before drawing the tunnel. This uses the normal render target and leaves the street shadows and postprocessing off during warmup.

To check the transition, ride Monday's eastbound M2 from Keilaniemi at 08:08 in cab view through Koivusaari arrival. Record every animation frame, including the tunnel and 08:11:18 approach, at 1× and 4×. In one local Chromium run per speed on an M1 Max at 1280×720 with the pinned city, peak gaps fell from 183.4 to 83.3 ms at 1× and from 416.6 to 66.7 ms at 4×. Lazy tunnel construction alone peaked at 83.5 and 66.7 ms. The fixed 4× ride averaged 110 draws per enclosed frame against 939 with lazy construction alone. These checks cover one desktop and route.

### Full-city audit after the shared surface repair, 20 December

The merged client at `188d0d44` passed the build, typecheck and [city audit](testing.md#comparing-two-packed-cities) against the pinned 3,632-tile city. All 6,812 seams and 396 Tripla support and clearance samples passed. The audit flagged 2,524 wall candidates and 336 path candidates for review. These counts do not establish defects or improvement over an earlier city. There was no comparison report.

### Aalto roof and startup checks, 20 December

[The Aalto roof repair](https://github.com/emiliarepo/ratikka/pull/376) merged. In software WebGL with a pale background, all four views across both tracks and both platform ends showed zero gap pixels after the repair. Train clearance remained open through 4.84 m above rail.

The owner prioritised overall performance before further expansion. In five alternating local Chromium runs per build, [on-demand bore construction](https://github.com/emiliarepo/ratikka/pull/378) reduced the median longest title frame gap from 4.52 to 1.05 seconds. Metro launch to the fourth interactive frame took 2.74 seconds versus 2.69 previously. These results isolate tunnel construction. Measure the combined release separately.

### Metro animation during tram trips, 20 December

Local Line 12 cab checks counted escalator instance writes over five frames after two seconds of driving from stop index 3 at noon. With the same 3,632-tile city and Metro metadata, both 15 and 60 Hz gave 8,218 writes per frame on `fecb0c47` and 7,729 with the eastern hall guard on `192f2aba`. Skipping off-camera treads reduced that to 414 on 12-0 and 5,454 on 12-1. Keilaniemi stayed inside the 12-1 camera frustum. Reflection redraws and walking still update all portal treads. These CPU counts exclude rendering and do not establish a frame-rate gain.

Run the mapped bank and eastern rooms tests to compare the first visible tread positions with an unconditional update at the same clock.

### Isolated tram extras, 20 December

The local [isolated extras command](rebuilding.md#refresh-a-separate-tram-bake) stages the standard compilers against a separate bake. Run `python -m pytest -q tests/test_isolated_extras.py tests/test_rebuild.py` to check protected paths, failed builds and manifest order. Small fixtures also exercised atlas relief and the compiled traffic and walking tools. The expanded city still needs a full run after baking.

## 2026-12-20 — Western Metro journeys

The owner flagged early and late cross-branch trips. Checked the HSL trip labels and [ran the western selector locally](metro-stations-west.md) with the archived city. Boarded Monday's 22:03 M2 at Matinkylä and started the 21:47 M1 from Tapiola in the cab. The local extension retains Tapiola turnbacks. Street access and release pairing remain open.

## 2026-12-20 — Bake memory on a 32 GB Mac

The Matinkylä run reached a 102.8 GiB peak physical footprint before tile output. Preserve full survey detail while reducing temporary geometry. For an isolated raster check, load the 111,612 classified municipal street shapes in their original order in a fresh process, then paint the 9,985 by 19,585 grid. Batches of 8,192 reduced peak footprint from 1,050,641,680 to 614,040,560 bytes. Both byte grids had SHA-256 `e9ff38b79d4f3b3b82264afe7c09c08a0eb686d863b4cdc9c258487a99d9ace7`. Source parsing peaked higher in both runs. Full-bake savings remain unmeasured.

## 2026-12-20 — Kivenlahti offline rail

Prepared the [five-stop extension](metro-stations-west.md) in both directions. Verified the terminal continuations, 240 door jambs and all six HSL patterns locally. The six focused tests passed with the pinned inputs. The Matinkylä rebuild matched the supplied JSON byte for byte. Platform levels come from the 2012 design and still need as-built confirmation. No selector change, city bake or public release.

## 2026-12-20 — Automatic client deployments

Separated the deployed client commit from the immutable city's producer so client-only merges can deploy automatically. The [web edition checks](web-edition.md) verify both identities. New V2 uploads still require the producer checkout and approval receipt. Local policy change only.

## 2026-12-20 — Matinkylä terrain and walker staging

The local bake produced 4,685 tiles. At Postitalo the projected area of tilted walls fell from 24.103 m² to zero. The [Keilaniemi audit](issues.md#map-and-movement) found three excursions above 15 cm, down from six within the same radius. The path samples changed from 7,382 to 7,405. These are local packed results.

The retry preserved all three walker file hashes. Network checks passed in 32 directions. Duty checks covered 18,827 trips and 17,986 handoffs. The city audit checked 8,883 terrain seams and 396 anchors. All 330 additional building candidates and 22 new pavement candidates fall on new tiles. Fourteen previously mapped buildings have new or larger measured foundation gaps.

### Matinkylä loopback ride

The [local terrain check](metro-stations-west.md) ran on Metal-backed Chromium with the 4,685-tile bake. The 21:47 M1 kept the same run through Tapiola, Urheilupuisto, Niittykumpu and Matinkylä. Tile `-60_5` supplied a terrain mesh with a ground elevation of 8.78 m N2000 at the train’s coordinates. The archive alone still opened with 3,632 tiles. This check covers train service and terrain loading. The western street connections and public release pairing remain open.

The first extras run wrote the pedestrian network to the checkout's scratch cache because the walker compiler followed a directory symlink. Stage a copy of the compiler so its default output stays in the temporary tree. Run `.venv/bin/python -m pytest -q tests/test_isolated_extras.py` to check cache isolation on both failure and success.

### Comparing foundation gaps

Run `python -m qa.support_delta OLD_CITY OLD_REPORT NEW_CITY NEW_REPORT` with the two [city quality reports](testing.md#comparing-two-packed-cities). The replay samples both terrains under each version of the walls. It rejects a report from a different map.

Of the 14 new or larger gaps on shared tiles, eight had different surveyed wall edges and four had higher extrusion bases. Terrain alone explained two increases, 0.63 cm at `bw110001929` and 1.88 cm at `bw322040223`. At Urho Kekkosen katu 2 the finer survey exposed an 11 cm gap over unchanged ground. The replay does not establish whether the wall or ground needs correction.

### Niittykumpu ticket hall

The [A and C routes](metro-stations-west.md) passed eight standalone tests with the expanded local city. The checks cover both walking directions at 15 and 60 Hz, lift and escalator clearance and the two outside walking points. The mall walls still block the mapped doors. Intermediate heights are estimates. B needs a verified underpass grade before it opens.

### Offline Metro neighbourhoods

Run `python -m qa.metro_neighbourhoods CITY --supplement /tmp/matinkyla21.json --west-access /tmp/west-access.json --trunk .local/geometry20/metro.rc` after generating the [western door inventory](metro-stations-west.md). Without the inventory, the supplement supplies only platform centres. The audit reads all tiles from CITY. Reference entrances never count as installed. Check `tileCoverageComplete` for the requested rings and `withoutEntrancePoints` for stations checked only at the platform.

The local matin-fixed21 audit checked 19 stations, 49 entrance points and 227 tiles. Only Itäkeskus lacked neighbours. Tiles `39_-23`, `39_-24` and `39_-25` fell outside the manifest. Five buildings need review across Keilaniemi, Hakaniemi and Kalasatama. The city also lacked metro.rc, so the installed Metro check failed independently.

### Downhill walls on extruded homes

The compiler now checks residential footprints from OpenStreetMap against the terrain triangles along the entire wall. Where the default 1.6 m foundation falls short by 2–160 cm, it extends the bottom of the prism below the lowest sample. The roof and façade datum stay fixed. Protected approaches, water and mapped elevated parts are excluded. Refresh the extent inputs to retain clearance tags from the raw building records.

A local replay used the Matinkylä terrain, source footprints and simplified crossing and water checks. Of 258 repaired homes with byte-matched original meshes and complete audit samples, 161 were over 1 km from a tram route. Software WebGL comparisons covered bw17921248 and bw19832004. The next full bake must confirm the count with all exclusions active. Run `python -m pytest -q tests/test_perustus.py` and compare the [packed city reports](testing.md#comparing-two-packed-cities).

## 2026-12-20 — iPhone startup

The owner still saw a crash near 26% after #406. The public site served `869b5f36` at the initial check and `3f7e9046` at the next check. Both have the same client source and city pin. Wireless Safari inspection of the RATIKKA tab showed memory pressure. The exit reason remains unknown.

On coarse pointers, Metro sign panels now paint at full resolution before their first draw. In local WebKit with an iPhone viewport and the pinned city, canvases requesting a context by 45% represented 835 MiB before and 394 MiB after, counting each canvas once at width × height × four bytes. This estimates pixel storage, not process memory. Verify cold and warm starts on the [public site](https://ratikka.emiliarepo.dev/) without QA flags, then a menu action, Metro departure, signs on approach and Continue.

### Matinkylä west ticket hall

The [D and E route module](metro-stations-west.md) passed six checks on the expanded local map, including both walking directions at 15 and 60 Hz and the two outside walking points. The intermediate floor heights are estimates. Both approaches cross a packed building footprint. A seventh check verifies the local facade openings, retained walls and upper landing clearances on both packed tiles. Lift controls and an integrated walkthrough remain open.

### Isolated terrain repairs beyond tram routes

The compiler checks remote footways, trails, cycleways and service roads for abrupt reversals without grading the entire path. It leaves sustained slopes and sections near buildings, tracks, bridges and steps alone. Run `python -m pytest -q tests/test_streets.py tests/test_street_relief.py`.

A local replay applied terrain differences to the packed Matinkylä map using simplified rail constraints. The eastern sample went from 30 flagged excursions to 26 and the western sample from 14 to 12. Neither sample added flags or seam differences. Repeat the [street relief audit](issues.md#map-and-movement) after a full bake to check the rest of the city.

### Urheilupuisto A/B · local only

Connected the western island end to two working lifts, three escalators and the A/B street doors on the pinned expanded terrain. [Replay instructions and measured thresholds](metro-stations-west.md). The first keyboard replay exposed a blocked boarding action after re-entering from Explore. The local room now returns to the through timetable while public street receivers retain their own controls.

On Metal-backed Chromium, 15 and 60 Hz input replays stepped off westbound, crossed each street threshold both ways, rode one lift down and the other up, and boarded eastbound in the saloon. The separate through-service check retained one M1 from Tapiola to Matinkylä. No bake, public activation or deployment. The model still needs independent landing measurements, plaza and façade work, and reverse cab inspections.

### Niittykumpu mall openings · local only

Fitted A and C to the [Niitty mall](metro-stations-west.md) in matin-fixed21. The packed checks passed for all four collision copies, both street approaches and the neighbouring wall faces. SwiftShader views exposed a gap at C and sea across the upper bank. Rechecked both after lining the jambs and masking the sea. The shared stage and journeys remain unchanged. B still lacks an underpass grade.

### Matinkylä D/E · expanded loopback only

Connected the western island screen, three banks, both lift pairs and the two fitted street approaches to the local through service. The [D/E replay](metro-stations-west.md) passed at 15 and 60 Hz input steps in Chromium on Apple M1 Max Metal. Each run alighted westbound, crossed both doors into Explore and back, rode all four cars and boarded an eastbound train in the saloon. The Urheilupuisto A/B replay also passed at 60 Hz.

Eight Matinkylä checks passed with matin-fixed21. The grass and trees near the street doors need comparison with exterior references. Landing heights remain estimates. No bake or public activation.

### Niittykumpu A/C · expanded loopback only

Connected the Niitty mall to the local M1 journey. The [A/C replay](metro-stations-west.md) passed at 15 and 60 Hz input steps in Chromium on Apple M1 Max Metal. Both runs left a westbound train, crossed A and C into Explore and back, used all four lift cars and all three escalator banks, then boarded eastbound. The return walk uses the crossway in front of the escalator screen.

The shared stage applies the fitted openings and trim, pavement and sea cuts, and clips the island ceiling around the turn, shafts and banks. B stays closed pending an underpass grade. The mall still has generic exterior finishes. Landing heights and reverse cab clearances need independent checks. No bake or public activation.

### Expanded tram acceptance

On matin-fixed21, [Line 6](service.md) served all 176 calls but left two road users blocked on Saturday inbound at both rates. [Line 9](line-9-review.md) passed 216 calls and four connector checks. Both retain Beta status pending the remaining checks.

### Line 9 walking and sign review

The [expanded-city walkthrough](line-9-review.md#visual-and-pedestrian-review-on-matin-fixed21) reached all 54 boarding points and repeated all eight transfers. Seven walking lines needed a sidestep. The static signs at H0622 and H0238 show the wrong direction for Line 9. The ground below Ilmalantori needs a separate check from the nearly level platform. Beta stays in place.

### Western cab clearance

The [expanded station sweep](metro-stations-west.md) found no cab intersections or uncovered roof samples at 5,046 positions across both tracks at Urheilupuisto, Niittykumpu and Matinkylä. The Niittykumpu escalator turn passed. These CPU checks leave rendered reverse cab inspection open.

### Paired road bridges above Ilmalanrinne

The compiler now fits paired beam decks from the municipal survey before blending in lower MML ground. It requires a mapped intermediate rail crossing, a ground road and a measured height difference. On the local Hakamäentie subset, maximum one-metre steps on w38325505, w1069057028 and w25361757 fell from 53, 69 and 61 cm to 6, 7 and 11 cm respectively. The plaza wall stayed unchanged. Repeat the [terrain sections](../qa/terrain_sections.py) on the next full bake and inspect the short footway ends and intermediate rails. No published terrain change.

### Finnoo M–V vestibule

Checked the [isolated west vestibule](metro-stations-west.md) with its three escalators and two lifts in Chromium WebGL. The first uphill view exposed a coincident corridor wall. Moving the backing 5 cm behind the incline removed the bands at the same camera pose. The street links and playable journey remain open work.

### Kaitaa A access in isolation

The northeast platform opening accepts the ticket hall, two escalators and two through lifts in local tests. The public platform stays closed. Walking and clearance checks cover 15 and 60 Hz. In Chromium WebGL at 800 × 450, reversing mesh order changed 81 pixels by over 50 channel levels at the lower lift sign. Projecting the panel beyond the door frame cleared all six sampled views. Recheck from local (1, 1.63, −3) relative to platform height toward (10, 1.5, −3) with a 70° vertical field of view. Heights remain provisional and the street connection is pending.

### Expanded city through Matinkylä, 20 December 2026

Local `matin40` used compiler `71a23b42`, the 16-line profile, offline extent
`--tiles -63 -39 40 13` and isolated extras. The SHA-256 of `city.json` is
`ec99cdce941eac2fc3e56ea8db886646a88bff750aa0dd641c71c0875ed319c3`.
The bake took 3,303 seconds before extras. The highest logged process group
RSS was 9.05 GiB at 20-second intervals. The two-second guard never observed
more than 23 GiB. Sampling can miss transient peaks.

Compiler validation counted 4,732 cells, 8,972 joins and 53,663 buildings.
The duty check covered 656 platform visits, 18,827 trips and 17,986 handoffs.
Using the Matinkylä supplement, west access inventory and geometry20 trunk,
`qa.metro_neighbourhoods` covered 19 stations, 230 tiles and 332 seams.
All three missing Itäkeskus tiles are present. Five building findings
remain. The audit still exits 2 because the Metro is not installed.

For Line 9, run `python -m qa.terrain_sections CITY GEODATA/osm/features.jsonl
w38325505 w1069057028 w25361757`. Maximum longitudinal ground steps on
Ilmalanrinne fell from 53, 69 and 61 cm to 6, 8 and 11 cm respectively.
Recheck the deck edges in the client before changing the Beta label.

All 32 directions passed the network audit. The standard city quality
comparison against `matin-fixed21` passed with 396 anchors, no lost ground
samples and no new path candidates. Of the previously flagged buildings,
282 now meet the foundation tolerance. Strict review remains open for
two added candidates (`bw19728582`, `bw296439551`) and Aleksis Kiven katu 3
(`b748293`). Its maximum gap changed from 56.08 to 61.40 cm at a different
sample location with the same base height. Compare both points before
attributing the change to terrain.

### Western journeys on the 4,732-tile bake

The [local replay](metro-stations-west.md) accepts the exact
matin40 manifest alongside matin-fixed21. A one-byte change was rejected.
Chromium on Apple M1 Max Metal completed all four M1 calls from Tapiola to
Matinkylä on one train. The terminal tile `-60_5` loaded at 8.78 m N2000.
Urheilupuisto A/B, Niittykumpu A/C and Matinkylä D/E passed at 15 and 60 Hz.
Both Matinkylä returns boarded the M2 scheduled at 22:03 on 14 December,
matching the pinned HSL trip from Kivenlahti to Mellunmäki. All 26 focused
tests passed. The trunk still comes from a separate archive in local QA.

### Matinkylä candidate checks before publication

Build the [western supplement](metro-stations-west.md) and client first.
Choose a new directory outside the source cities and use the inventory digest
printed by the first command in place of SHA256.

```sh
.venv/bin/python -m scripts.stage_matinkyla .local /tmp/matinkyla21.json .local/candidate40
node qa/metro-matinkyla-guards.mjs .local .local/candidate40 SHA256
```

The first offline candidate failed the audit with exit 1. In nine protected
tiles, 9,306 terrain samples changed. The trench at (7102, −4396) measures
569 cm against 570 cm. The Itäkeskus D facade moved to tile 39_-25.
Herttoniemi A and B blocked all twelve walks, while C1 and C2 passed all
twelve. All six fitted western street handoffs cleared collision checks,
but the three new stations still need packed entrances. The candidate uses
a separate archived trunk and cannot be published as a city release.

### Finnoo Meritie and western sign checks

The isolated Finnoo west model now reaches Meritie A and B via escalators,
an inclined lift and two local lifts. Levels are estimates and street access
is pending. All 12 focused tests passed. Run
`python qa/metro_sign_depth.py /tmp/kivenlahti21.json` with the generated
western supplement after building. SwiftShader checked 164 sign faces
across five island halls and two separate access models without a depth
conflict. This does not cover overlaps between the separate models.

### Herttoniemi on the compact candidate

Repeat the staging command with `--fit-hertsi` and a new output directory.
Use the resulting digest in the same audit. Only `city/tiles/24_-15.rc`
changed among 4,759 hashed files. All 24 Herttoniemi walks passed, including
the twelve previously blocked at A/B. The original command still reproduces
the closed shell. The overall audit still exits 1 for other open checks.
This verifies collision and packed geometry. A visual replay remains open.

### Itäkeskus on the Herttoniemi candidate

After building the client and staging with `--fit-hertsi`, run
`node qa/metro-matinkyla-itis.mjs .local CANDIDATE` on the fitted directory.
The report keeps the packed source comparisons and applies the four
Itäkeskus tiles in memory for entrance probes. The command exits 1 while
the three western stations lack packed entrances.

The mall opening on 39_-25 retains its sill and lintel after a 9 cm shell
shift. At sample 4050 on 36_-23 the new source is 569 cm and the target
remains 527 cm. All 1,030 trench targets matched. The minimum M300 clearance
was 8.79 cm across 3,508,446 samples. All 24 Herttoniemi walks passed.
These CPU checks leave visual verification and public activation open.

### Kivenlahti A · local opt-in connection

Connected the [isolated A room](../src/metro/kivenlahti/README.md) to the
east ALA screen on request. The west end stays closed. The build and all
11 ALA, Kivenlahti and Soukka CPU tests passed, including clearance on both
escalator banks and through both lifts at 15 and 60 Hz. The L4131E pixel
at the door sits 59 cm above the design hall floor. Street fitting, client
views and activation remain open.

### Finnoo Meritie approach clearance

Checked the [A and B approaches](metro-stations-west.md)
in isolated WebGL and walked both ways at 15 and 60 Hz. Raised A’s canopy
forks and replaced B’s protruding braces with straight framing. The expanded
ground raster cannot establish finished plaza heights. Both street joins
remain provisional and outside public routing.

### Finnoo C lift change, local only

Connected the isolated Finnoonsilta entrance to V with four separately
callable lifts. Finnish and Swedish signs guide the change to the M pair
and the return to C. All three street crossings and the eight C round trips
passed at 15 and 60 Hz. Chromium WebGL 2 rendered 48 call and ride endpoints
without GL errors. See the [camera checks and inferred levels](metro-stations-west.md).
The public selector, city and shared controls are unchanged.

### Shared lift threshold flicker

The landing sill and cabin floor overlapped at the same height over an
87 mm strip. The metal top now sits 8 mm above the floor. Walking heights
and door motion stay unchanged. The original test covered 23 stops on ten
Tapiola cars. With geometry20 loaded, all 23 sampled thresholds were clear.
In isolated SwiftShader views, reversing cabin draw order at seven camera
positions per car changed 1,010 red-channel samples before and seven after
from inside, and 130 before and zero after from outside. This check covers
vertical cars built by createLiftCar. Inclined lifts use separate meshes.

The reported door-side flicker reproduced with the old flush sill. Reversing
cabin draw order in SwiftShader changed pixels in the overlap at Helmakuja
and Gyldénintie. With the existing 8 mm rise, the centre strip stayed stable
at all 21 lateral eye positions per car. These were isolated upper landing
views, not full station walkthroughs.

After building, run `node --test tests/metro-lift-sills.test.mjs`. It checks
the exposed cabin floor, the overlap and the outer sill on the installed
vertical lifts at all 23 Tapiola stops and four Lauttasaari stops.

### Tapiola AINOA · local public-city orbit repair

Reproduced the reported exposed stairs, lift and holes on geometry20 with
the release metadata and no QA flag. In flight, look north from
(−7963, 29, −486), pitch −0.392 radians, vertical FOV 48°. Above 25 m
the room vanished while the street meshes and terrain cuts remained.
The shell and street group now stay together while a station tile is
loaded. The [exterior](metro-station-references.md#tapiola--hagalund--ainoa-exterior)
follows the existing floor polygons and leaves the door and lift paths intact.

The public fixture walked all nine entrances both ways. Line 12 rendered
both ways at 15 and 60 Hz simulation steps. Changing the room’s opaque
depth comparison flagged 3 pixels at the reported angle, 7 at 23 m and
1 in the reverse view at 40 m. All three restored frames matched. The
older H archive and manual handoff fixtures were unavailable. No public
deployment or city rebuild.

### Tapiola west plaza and retail frontage · local Geometry 20

Grounded the hanging passage under F and I with display windows and a
stone base. Granite courses replace unclassified grass around the stairs.
The street obstacle follows the upper footprint. Existing slopes, mapped
paving and door routes stay in place. See the [exterior photos](metro-station-references.md#tapiola--hagalund--ainoa-exterior).

Replayed the orbit above and the street view at (−7953.745, 9.7, −508),
yaw 0, pitch −0.06, FOV 66°. Switching opaque station depth comparison
from less-or-equal to less changed zero pixels there and at the southwest
approach, four at 29 m, three at 23 m and zero in the 40 m reverse.
Restored frames matched. The low bus roof still projects into the plaza.
Line 12 ran both directions at 15 and 60 Hz without WebGL errors.
With RATIKKA_GEOMETRY_DIR pointing to geometry20, the public walking and
architecture suites passed all nine tests, including the shop boundary,
street approaches, both halls and island return. No bake or deployment.

### Tapiola · AINOA interior walks, local geometry20

The owner flagged abrupt turns in the shopping corridors. The level 1 west,
north and south aisles now meet at a common junction. The Sammon landing
branches off the west aisle. The south approach passes the escalator to bays
10 and 11 without the former series of right angles.

The [HSL map of 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf)
sets the station levels and exits. Compare [AINOA's floor map](https://www.ainoatapiola.fi/pohjakartta)
with its [exit plans](https://websites.cdn.hyperin.com/documents/d/ainoa-1/uloskaynnit-png?download=true)
and [lift guide](https://www.ainoatapiola.fi/ainoan-opasteet-ovat-uudistuneet).
Sarc + Sigge show the [junction](https://sarcsigge.fi/wp-content/uploads/2024/02/01_vaaka-1024x683.jpg),
[long shopfront aisle](https://sarcsigge.fi/wp-content/uploads/2024/02/AINOA-Janne-Lainea-55-1024x683.jpg)
and [escalator opening](https://sarcsigge.fi/wp-content/uploads/2024/02/03_vaaka-1024x683.jpg).
The aisle widths, bends and junction positions are estimates fitted to the
game's doors, banks and building shells. The plans establish connections
without surveyed interior coordinates.

After building, set `RATIKKA_GEOMETRY_DIR` to geometry20 and run
`node --test tests/metro-tapiola-public.test.mjs`. All nine street walks
returned at 15 and 60 Hz. The H lift, L hall and east platform lift also
worked in both directions. Eye-height rays cleared the north and south
aisles on centre and 1.6 m to either side. These CPU checks leave client
views and the exact positions of the shopfronts open.

### Kivenlahti terrain and local station journeys

The 6,508-tile bake passed compiler validation, network checks and the
18,827-trip duty check. Local Kivenlahti QA accepts its pinned manifest.
In Metal WebGL at 15 and 60 Hz, passengers left M1 at Kaitaa and Soukka,
rode the lifts, returned to the platform and boarded again. Soukka included
both the V–C inclined lift and the A–B transfer. Outdoor handoffs remain
closed. The public city and release checks are unchanged.

### Neighbourhood finishes and isolated survey errors

The owner wants playable streets and locally recognisable buildings away from
routes. The compiler now compares the Helsinki survey with MML before fitting
structures. It repairs isolated one-vertex and 2 × 2 deviations only when a
quiet surrounding ring agrees with MML. A local replay of 16 windows of
512 × 512 samples changed 24 vertices. Larger defects still need separate
evidence, particularly at stacked crossings.

Mapped schools and industrial buildings can use the existing campus and works
finishes. Dated 1950–1998 apartment blocks with three or more floors can use
the postwar window and balcony treatment. For registry apartments missing a
finish, require unanimous brick evidence from at least three multistorey homes
within 150 m, ten years and one floor. Only the original records vote. In a
local sample of 5,838 multistorey homes, this matched 352 of 362 known finishes
where it voted and filled five blanks. It is an estimate.

Run `.venv/bin/python -m pytest -q tests/test_streets.py tests/test_building_heights.py`
for the survey pit, ridges, disputed heights, matching skyline and unchanged
shells. The local checks cover compiler output. A new bake and client inspection
are pending.

### Kivenlahti A on the local QA ride

The local Kivenlahti ride now mounts [A](../src/metro/kivenlahti/README.md)
after Espoonlahti. The west end and street remain closed. At 15 and 60 Hz
the CPU checks covered both lifts, both escalator banks and a return to the
next M1 on a synthetic timetable. The unmapped platform kept its east screen
closed. The previous temporary bake was lost. Client views, the actual
terminal timetable and the packed plaza still need verification.

### Finnoo local street checks

The [Finnoo QA ride](metro-stations-west.md)
keeps the V opening on the guide beside the extra rock recess. A, B and C
open together after both approach tiles pass the fit checks. Chromium
returned to M1 in both directions at 15 and 60 Hz from the closed archive
threshold and from all three entrances with test terrain.

On kiven92 the C approach fell 18 cm over 3 m, closing all three doors.
The local fit now follows the falling setts. Two sloping paths reach
native ground and terrain and water no longer cross the C lobby or
Meritie escalators. The [packed checks](metro-stations-west.md)
cover all nine lifts, both M1 sides, return boarding, street saves and
line 12 controls. A uses the exterior stair or the indoor lift to B for
onward travel. Public activation and the city bake are unchanged.

### Ring Rail local work, 20 December

The owner requested playable I and P trains starting between Helsinki and
Pasila. The [offline compiler](sources.md#ring-rail) reads the complete
directional tracks and service week. Run `python -m pytest -q tests/test_ring_rail.py`
after extraction. Both directions have 26 calls including two visits to Pasila.
The extract alone adds no playable territory.

### Niittykumpu on the local western ride

The [station replay](metro-stations-west.md)
covers A and C, the B passage, three escalator banks, all four lift cars
and both M1 cabs. The Apple M1 Max Metal client on matin40 completed the
westbound arrival, both street round trips and eastbound boarding at 15 and
60 Hz with both the Matinkylä and Kivenlahti supplements. The line 12
baseline used both directions at both rates. The M300
clearance sweep sampled 841 positions per track. The street captures exposed
historic arches on the mall and an exterior skirt crossing the B ceiling.
The local fit now uses glazed bays and keeps the covers above the passage.

The B street approaches remain closed in the game. The municipal cross
section shows the covered ramp width but leaves its floor profile unresolved.
The fitted hall datum keeps pedestrians below the intact road. Check the
replacement terrain independently when its bake is complete. Nothing was
activated, merged or deployed.

### Line 6 leaves Beta locally

The [Saturday replays and street checks](service.md)
passed on geometry20 at 15 and 60 Hz. The client aligns the old H0807
berth with 1T. Both cities passed the door and crossing checks. The
selector and map now list Line 6 without a badge. No city files changed.

### Matinkylä through journeys on matin40

Connected [Iso Omena and A–C](metro-stations-west.md) to the same local M1 journey as D and E. A follows the covered path beneath Suomenlahdentie. B uses the upper mall landing and C follows the terminal. The facade cuts are tied to the packed Iso Omena owner. The first client views showed tunnel lining across one lift and the outside cladding inside the mall. Moved the cars and bank, added pedestrian clearance checks, lined the door returns and reviewed both cab starts.

On matin40 the fixed-step checks and Chromium replay covered all five exits by lifts and escalators in both directions at 15 and 60 Hz. The separate keyboard checks crossed A–E and the western terminus replay boarded an M2. The covered grade at A and the landing heights remain fitted estimates. No public selector, release or packed city changed.

### Line 9 leaves Beta locally

The [Saturday queue, platform and directory checks](line-9-review.md#line-9-leaves-beta)
passed on geometry20. The corridor scanner now includes Pasilansilta
when checking rail support and platform exits. Hakamäentie footway
repairs still need a full city check.

### Line 1 leaves Beta locally

Both [weekday rides](service.md) passed at 15 and
60 Hz on geometry20, including both turns, boarding and transfers.
The drive selector and Explore map retain the weekday calendar.

### Line 1T leaves Beta locally

The [Saturday journeys](service.md) passed at
15 and 60 Hz on geometry20. The same vehicle continued between 1T and
5T in both directions. The selector and map retain the weekend calendar.

### Local Ring Rail journeys and Ilmala shelters

The local Helsinki–Pasila overlay now uses the shared selector, departure
clock, driving and riding sessions, four articulated bodies, moving doors,
platform transfers and saves. All four train starts and both directions
of line 12 passed [the WebGL departure check](../qa/ring_rail.py).
The owner asked for closer Sm5 modelling, particularly the driving desk
and saloon. Compare both cabs and passenger spaces against photographs.

Rebuilt the Sm5 desk from the two [Leppävaara cab views](commuter-rail.md#sm5).
The client identified all seven mouse targets. Clicking the doors twice
opened and closed them. Dragging the right controller moved the train.

The [Sm5 passenger interior](commuter-rail.md#sm5) now has offset
2+3 seating, raised floors with three steps, luggage racks, glazed
partitions, handrails, a curved WC enclosure and working next-stop signs.
Inspected the low deck, steps, accessible bay, windows and cab partition
in WebGL. The 81 session, interior and clearance tests include walking the
length of the train at 15 and 60 Hz and approaching all 12 door openings.

The [optional local extension](commuter-rail.md#sm5)
adds Ilmala and Käpylä. I and P use independent platform slots at shared
station codes. The 08:06 I reached Käpylä at 08:13 in the chart after
removing a false 22-second wait for the other track. Three compiler and
six focused client tests passed. WebGL checks covered the four origins
and restored all eight intermediate and final calls. All six door
landings per visit were on platforms. The street connections, terrain
cuts and overhead structures remain unresolved. No public release.

The line directory lists all four local Sm5 journeys. Reversing an I
journey selects P on the same arm and vice versa. Search for Sm5 in
Drive, choose Helsinki to Käpylä and reverse to start from Käpylä.
The shared client passed this menu check and 72 door landings across
12 calls. The seat picker now places all 202 seats in the same banks
as the model. The two-seat rows leave room for the accessible bay.

The Sm5 vestibules now have working passenger information screens,
ceiling indicators that alternate the Finnish and Swedish stop names,
and modelled ticket readers. Check the aisle before Pasila. The screen
should show Pasila and Böle together, and the sign above switches every
four game seconds. The reader and accessible WC are scenery. The
instrument and screen layouts use original drawings based on the
[Sm5 references](sources.md). Local client only.

Ilmala's two platform halves now share the canopy and keep both stair
openings. In the local north build, walk southeast beside track 3
and return along track 4. Check for clear doorways, solid columns
and benches, and no warning stripe along the island centre. Inspected
both ways in WebGL. The two stair openings still lack landings,
handrails and through access, and the adjacent road deck and terrain
need work. The platform wait prompt now identifies a train.

### Local M1 journeys to Vuosaari

The [eastern M1 branch](metro-stations-east.md) uses dated trips from Itäkeskus through Puotila and Rastila to Vuosaari. The local client covers eight entrances and return boarding at 15 and 60 Hz. The station notes record the HSL diagrams and transfer bays. Through service in the shared selector, full street connections, surveyed levels and the west lift count at Rastila still need verification.

### Eastern M2 station journeys

The [local M2 branch](metro-stations-east.md) adds Myllypuro, Kontula and Mellunmäki with seven entrances, six lifts and 1,906 dated trips. The optional scenery adds 48 cells beside the archived city. Myllypuro B stays closed. Through service in the shared selector, terminal reversal and onward street access remain open work.

### Ring Rail platform departures and tram connections

Waiting on a Ring Rail platform now uses both the station code and
platform number. Station-wide timetable queries still include every
platform. The local browser check walked to all eight departure
positions in the north build, waited and boarded the expected service.
It also checked the intermediate and final stops in both directions.

The owner identified the outdated Oulunkylä reference by the absence
of tram 15. Retrieved HSL's [current station diagrams](ring-stations.md)
and checked the six local layouts against them. At Oulunkylä, compare
tram platforms 11 and 12 with H0727 and H0726. The more distant
21/22 labels conflict with the current feed's 1/2 for Oulunkylän keskusta.

The outer local overlay reaches Oulunkylä and Huopalahti. Initial WebGL
checks found four low landings at Ilmala. Ear clipping spanned a vertical
curve. The compiler now writes constrained platform triangles shared by
walking and rendering. At Ilmala all doors measured 55 cm above rail.
The six-station client passed 12 walk/wait/board starts and 96 landings.
The compiler tests check the packed deck height at each outer door.
The interchanges and remaining loop are incomplete. No deployment.

Oulunkylä and Huopalahti now show tram 15 on the Sm5 information
screens and in the map's station menu. Select the rail stop, open
“At this station” and choose 15 to Keilaniemi. The real client
selected H0727 and H0745 respectively, both platform 11. The map
moves its selection to the connecting stop. It does not imply a
continuous pedestrian route. The lower passages still need modelling.

### Lines 4 and 10 leave Beta locally

Both [western tram routes](track-evidence.md#lines-4-and-10)
passed the geometry20 ride, transfer, road and street checks at 15 and
60 Hz. The drive selector and Explore map agree. The transfer probe
allows the doors to finish opening at H0403. Two cyclists approaching
the Korppaanmäki bend now keep a stable order and pass without contact.

### Regional source grid

The [regional preset](sources.md#regional-metro-and-ring-rail-bake) covers 20,584 candidate tiles. The isolated terrain assembly filled all 780,337,152 padded raster pixels from municipal and national surveys. Run `python -m pytest -q tests/test_extent.py` to check bounds, source priority and changed-sheet rejection. This is a local source check. It does not establish packed city or public route availability.

The local bake produced 18,298 cells and passed validation across 35,448 joins.
The network and duty checks covered 18,827 weekly tram trips at 15 and 60 Hz.
The isolated extras step exceeded the default Node heap. It completed with
`NODE_OPTIONS=--max-old-space-size=12288`. Check the Vuosaari bridge over
the omitted sea cell `47_-22` before accepting the Metro overlay.

### Offline regional Metro staging

After building the client, point `REGION` at the prepared regional city,
`ARCHIVE` at geometry20 and `ROUTES` at the directory containing the four
track supplements. Use a fresh output directory for each run.

```sh
.venv/bin/python -m scripts.stage_regional "$REGION" "$ARCHIVE" "$ROUTES" .local/regional-atlas --atlas "$TRAM_ATLAS"
node qa/metro-regional-guards.mjs .local/regional-atlas "$ARCHIVE"
.venv/bin/python -m pytest -q tests/test_stage_regional.py tests/test_stage_matinkyla.py
```

Omit `--atlas` to reproduce the original map. The expanded atlas retains
the same 363 tram platforms. Only `city/kartta.rc` differs between the two
18,328-file inventories. Keep the four JSON supplements beside `city/`
and `trunk/`. Load the verified archive with `archivedTrunk()` and apply
`fitEastTile` once to each hydrated regional tile using that trunk.
The archive supplies the service and fit instructions. Stream all scenery
from the regional city. Neither candidate has a city release marker.

All 18,298 grids round-tripped before fitting. Staging restored Herttoniemi
A/B and moved the single Itäkeskus mall shell back from 39_-25 to 38_-25
after checking all 1,335 vertices. It restored 54 interior source heights
by at most 2 cm so the original trench edit still applies. The nine guard
tiles retain 11,237 height differences from geometry20. Both local audits
matched every adjacent edge after fitting, all 1,030 trench targets, the
rendered mall triangles and all 38 entrance heights across 16 stations.
All 24 Herttoniemi walks passed. Network QA used unpacked equivalents of
the compact tiles and passed 32 directions. Duty QA used the regional
service sidecar separately and passed 656 platform visits and 18,827 trips
at 15 and 60 Hz. Visual checks, extension entrances and the Vuosaari sea
crossing remain separate integration work.

### Kivenlahti terminal and inbound bore

The [Monday replay](../src/metro/kivenlahti/README.md#terminal-replay)
uses the archived trunk and both western supplements. It covers the M1
arrival, lift return and opposite-side boarding at 15 and 60 Hz. A local
Metal client descent exposed tunnel lining inside the lower down lane.
The bore now clears the stair wall in the CPU replay.

Kivenlahti A now connects to the local western ride when its terrain and
building checks pass. The reader columns have collision, signs face both
ways and the closed west end has a glazed screen. Reviewed the HSL map
and the [station photos](../src/metro/kivenlahti/README.md#reference-views).
The screen framing, ceiling pattern and sill height remain estimates.

In the local Metal client, checked both cab directions, the island, both
through lifts, both escalator banks and boarding M1 1225. Replayed Line 12
both ways at 15 and 60 Hz. A smoke tile with empty transport layers exposed
hills through the window bays. Extended pavement and terrain clearance
across the canopy, then walked out and back with W. The fixture used a
local test override for the missing cell. The full kiven92 shell, adjacent
streets and plaza seams still need a clean run. Public admission is unchanged.

### Kivenlahti A on the packed plaza

The [local replay](../src/metro/kivenlahti/README.md#local-qa-ride)
now uses kiven92 and both verified supplements without tile overrides.
The old fit expected a ten-corner building. The packed hall has eight
corners, and the separate canopy blocked the entrance down to ground
level. The local fit opens the underside and replaces the apartment
windows with a stepped station roof. The eight adjacent tiles pass
through unchanged. The public selector and city files are unchanged.

Chromium 160 on Metal at 1050 × 650 ran Monday M1 from Espoonlahti at
15 and 60 Hz simulation steps. At each rate, both lifts travelled up and
down, both banks carried passengers through −1 and W crossed A in both
directions. At 19 m from the glass the walker stood on unblocked native
pavement at +10.12 m. The lift-only and combined journeys boarded eastbound
runs 1210 and 1218. Reviewed the plaza from both sides, the lift approaches,
both island ends and cab views entering and leaving the terminal. Line 12
ran five control frames each way at both rates.

The roof setback, guide strips and sill levels remain estimates. Rough
terrain remains beside the outer wings. No onward bus transfer was tested.
The broader packed replay also found no registered A–C doors at Finnoo.
All eight Finnoo street journeys failed the same way on unmodified
d137f60b. The Kivenlahti fit leaves those doors alone.

### Soukka local street checks, 20 December 2026

The [Soukka round trip](metro-stations-west.md)
passed on kiven92 at 15 and 60 Hz in both directions. The local western
client fits A, B and both C openings, including the covered B plaza.
Fixed a lost contact at the stair turn. The elevated water feature beyond
A still needs a compiler check. No public activation or city bake.

### Western Metro on the compact regional city, 20 December 2026

The local Kivenlahti ride now joins the eight western stations to
regional terrain. Rechecked the HSL diagrams and photo references for
[Kaitaa](metro-stations-west.md) and [Espoonlahti](metro-stations-west.md).
The map catalogue loaded only its app shell, so the linked PDF revisions
could not be confirmed as the latest. Kaitaa A and Espoonlahti B, C and D
use measured approaches. Espoonlahti A still lacks the raised deck.
E and F remain bus connections without surveyed thresholds.

Run `python -m qa.metro_west_regional /path/to/regional` after building.
On compact manifest `6b5df094c907f405d2bf5bf4c29225c9fbc599d4e13f5ab346c726d5a14ac780`,
38 scheduled M1 journeys passed on Metal WebGL 2 at 15 and 60 Hz. Each
left a train, took lifts to native ground and returned to a later train.
Both directions ran at through stations. Kivenlahti arrivals crossed to
the departure side. Repeated all 12 Espoonlahti journeys after clearing
terrain through the B and D corridors. Line 12 cab poses matched at both
rates in each direction.

Coverage samples one exit per station except Espoonlahti. Cab images
cover arrivals. Full driving runs, every alternative doorway, the steep
B approach and dark platform ends at Niittykumpu and Kaitaa still need
review. The local ride uses the archived trunk and two western supplements.
Only the compact city passed the eastern shell and trench checks.
The raw regional bake failed four Itäkeskus guards. No public activation.

### Eastern Metro through journeys on geometry20

The [local browser check](metro-stations-east.md) passed 16 complete
19-stop journeys between Tapiola and each eastern terminal. Ride and
Drive kept the same dated working across Itäkeskus in both directions
at 15 and 60 Hz. Both roles resumed after reload. At each rate the
station checks covered 13 platform lift round trips and 10 door boarding
and alighting cases. Line 12 passed a short cab smoke check in both
directions at both rates. The M2 ground extension needed its own horizon
to avoid a WebGL texture error. Each branch runs separately. Regional
terrain, street round trips and transfers between branches remain open.
No change to the public edition.

## 2026-12-20 — Eastern Metro on the compact regional city

Both branches now run in one local selector. The 3,838 dated workings
include 876 Tapiola returns and 87 westbound M1 trips from Mellunmäki.
The [regional checks](metro-stations-east.md) cover changes in both
directions between M1 and M2 at Itäkeskus and restoration on each route.
The tests passed at 15 and 60 Hz with 19 calls per branch from Tapiola.
With Kivenlahti attached, M1 made 27 calls and M2 retained 19.

The regional client hydrates the city's own nine guarded tiles before the
archived access fit. The raw regional build disagreed with four Itäkeskus
sources. The compact candidate passed the same checks. Cleared turf from
the rail approaches and removed the duplicate paved deck across the
missing 47_-22 sea cell. Cab and saloon views cover both directions.
Checked 15 thresholds, 13 lift banks, 10 boarding and alighting cases
and short Line 12 controls. Complete walks through each station and some
photo evidence remain open. No public release or city bake changed.

### Private regional preview with all three networks

The local combined city uses the expanded atlas and Ring Rail overlay. Run
`python -m qa.metro_east_through --candidate "$PRIVATE_PREVIEW" --west kivenlahti`
and repeat with `--audit "$OUT"` for the bridge. Both branches passed in both
roles and directions at 15 and 60 Hz. Line 12 and Sm5 I/P starts passed,
followed by a reload and M1 ride from Kaitaa. The combined station inventory
is longer than either route, so the QA picker matches physical station names.
Station street access and architecture still need review before publication.

### Puistola daylight and regional façades · private build

The new roof over tracks 3 and 4 uses paired blue posts and estimated pane spacing. The brick paving has no coloured pattern. Each fragment samples the pane between it and the sun and filters only direct diffuse light. Check the regional I/P overlay with roof w58530742 at (5025.7, −11798), facing 3.36 radians with pitch 0.16. Compare summer clear noon and 16:00 with overcast noon and midnight. The bands should move and then vanish. The approximation covers the platform, leaving trains and nearby ground outside this effect.

The two Tapuliaukio blocks have preliminary brick retail finishes. Mapped material and wall colour ingestion and bounded harbour styling require a new source assembly and bake. Run tests/test_building_heights.py and tests/test_extent.py. No public activation.

## 2026-12-21

Regional railway scenery request, local equipment pass. The initial 1,488-line preview produced 1,934 gantries, 3,053 messenger spans and 414 scenic signals. Rebuild equipment after track grade changes. With temporary client wiring, drive 12, I and P in both directions at 15 and 60 Hz. Inspect the cab at Puistola and 255 m after the stop in each rail direction. Both approaches showed trusses and droppers clear of the track. Station and bridge exclusions leave gaps. No full regional visual survey or public activation.

### Regional railway integration · local only, 21 December 2026

Run `.venv/bin/python -m compiler.regional_rail HELSINKI_PBF PASSENGER_CITY NEW_DIRECTORY/paths.rc --beds` with the regional I/P city and an empty destination. Overlay its paths and changed tiles on a separate copy of the input. Preserve the regional atlas, Metro supplements and passenger timetable. Rebuild from the passenger city for each pass.

The local preview adds 1,091 scenic sections, six Ilmala depot shells, 1,938 gantries, 3,070 overhead spans and 414 unlit signal models. Cross sections show four tracks at Puistola, Tapanila and Hiekkaharju and six at Tikkurila. All 1,456 neighbour comparisons around fitted terrain agreed. The 3.5% scenic grade limit is a modelling choice. These tracks do not introduce new drivable services.

Integrated the Tapanila, Tikkurila, Hiekkaharju, Myyrmäki, Louhela and Martinlaakso access changes. Check both Ring Rail directions with the real client on the combined overlay. Inspect secondary entrances, depot wall collisions, bridge clearances and remaining gaps in overhead equipment before release. Finish the stations and tracks first, release the verified network, then make the trailer. Seasonal encounters follow separately.

Combined WebGL checks passed both Line 12 starts at 15 and 60 Hz and the I/P boarding, door and alighting sweep in both directions. The Puistola platform view shows the parallel tracks. Tikkurila still has grass through ballast, and the Ilmala approach at x −1370, z −4210 shows rock through a track underneath the road bridge. Recheck these with the local regional overlay after correcting the grade separation. Keep I/P private.

### Ilmala and Tikkurila track beds · local correction

The regional overlay now cuts high ground under mapped auxiliary tracks and the four Dixi platform tracks. It leaves lower road voids intact. The corrected overlay regenerated 389 tiles with 1,546 matching shared-edge comparisons. Repeated compilation produced identical tile bytes.

In the combined client, recheck Ilmala from (−1370, 37, −4210), bearing 0.7 and pitch −0.5, and alight from I at Tikkurila. The rock and grass no longer cover the rails in these views. The edge of the Ilmala cutting remains angular. Both Line 12 starts passed at 15 and 60 Hz. The packed airport join check now counts passenger endpoints separately from scenic sidings. Regenerate the December route fixture before testing to use Tikkurila track 205.

### Puistola platform · regional preview

Added four glazed windbreaks with paired timber seats based on the supplied platform photograph. Bay positions and dimensions are estimates. The shared edge between tracks 3 and 4 no longer draws a yellow stripe through the seats. Canopy lighting remains sun-dependent.

In the combined local build, start I and P at Puistola, check the platform from (5025.7, −11798) facing 3.84 radians, then alight and reboard both services. Both 100 m boarding lanes passed contact checks every 10 cm at 3.1 m from the roof centre. Both Line 12 directions started at 15 and 60 Hz. Street access remains separate work.

### 21 December 2026 — private regional station integration

Integrated the Dixi concourse, both Tikkurila underpasses and the Hiekkaharju and Tapanila exits. Added both Puistola approaches and paired through lifts. The first client capture showed a solid baked wall across the doors despite passing walking tests. The replacement entrance now suppresses that shell. The regional replay covered both train directions and eleven independent lifts at 15 and 60 Hz. Both Puistola boarding lanes passed clearance checks. Onward bus transfers and street approaches remain open work. No release change.

### West Vantaa on the private regional build

Integrated Myyrmäki escalators and north ramps, Louhela and Martinlaakso
access. All 12 station replays passed with the timetable held during walks.
Filtered plants at the new entrances and ramp edges, then inspected both
Louhela signs and the Myyrmäki west ramp in WebGL. The earlier full I/P
boarding replay passed both directions before these west Vantaa updates.


### Lentoasema and Aviapolis · local regional candidate

Connected both ends of each island to the street, including the terminal
travel centre. The [airport station checks](ring-stations.md#lentoasema-and-aviapolis)
cover scheduled I and P alighting and boarding, escalators and lifts at
15 and 60 Hz. All 16 round trips passed, along with both Line 12 starts,
40 lift rides and 48 belt checks. Recheck the pavilion and hall joins and
the estimated dimensions against field evidence. No activation, city bake
or public release.


## 2026-12-21 · Northern Helsinki commuter walks, local branch

The owner requested train-to-street journeys on I and P at Käpylä,
Oulunkylä, Pukinmäki and Malmi. The local client adds station roofs,
seating, signs, stairs, underpasses, bridge decks and nine through lifts.
Oulunkylä retains its existing tenth lift and tram 15 connection.

Run `python -m qa.north_main_access PATH_TO_FIXED` against the combined
regional city. All eight door-to-exit return walks reached the expected
height and reboarded. The ten cars travelled both ways at 15 and 60 Hz.
Both line 12 directions passed drive and ride starts at both rates in
WebGL 2. Both rail services reached tram stops H0726 and H0727 and returned.
The close views exposed two solid Käpylä shells and open terrain beside
Oulunkylä’s ramp. The client now replaces the city registry shells and
lines the ramp with retaining walls.

See [station evidence and limits](ring-stations.md#northern-helsinki-passenger-checks-21-december-2026).
Malmi uses bridge entrances in place of mall interiors and fixed steps
for the escalator. The public edition and city data have not changed.


### 21 December 2026 — northern Ring Rail passenger journeys

Connected both ends of Vantaankoski, Vehkala and Leinelä and all three
Kivistö entrances on the private regional build. The first client views
showed a wall across Leinelä and the walking replay caught a blocked
approach at Vehkala. Replaced the overlapping shells and moved canopy
supports clear of the stairways.

The [station replay](ring-stations.md#northern-station-replay) passed
line 12 drive and ride in both directions and all 36 I and P entrance
checks at 15 and 60 Hz. It exercised 13 lift cars and six escalators.
The replay keeps the train at the stop during the walk. Street geometry
outside the checked landings, onward bus transfers and architectural
details without matching photographs remain open. Local work only.

### Regional data package, 21 December 2026

The [offline V3 preflight](web-edition.md#check-the-regional-candidate-offline)
verified 18,329 objects for the unified Sm5, tram and Metro candidate.
The client decoded all 18,298 compact tiles. Local checks rejected changes
to the service, a western supplement, the archived Metro, an archived guard
tile and two regional tiles. The Pages Function resolved every inventory
path against a local bucket fixture. Live routing and western entrance
walks remain separate checks. No upload, pin change or deployment occurred.

The combined client passed 36 northern Vantaa journeys after correcting
a solid baked wall under the Vehkala shelter. A local server using the
release revision in HTML and no QA flags showed I, P, M1 and M2 in the
same selector and launched M1 at Kivenlahti. Public deployment, legacy
street exits and save compatibility still need verification.

## 2026-12-21

### Western I and P passenger journeys

Local work on Huopalahti, Pohjois-Haaga, Kannelmäki and Malminkartano
connects the train doors to the [station walks](ring-stations.md#western-branch-walks).
The regional city remains unchanged. Four through lifts serve the two
Pohjois-Haaga platforms and two Huopalahti crossings. Kannelmäki keeps
the station bridge closed. Both Malminkartano portals have pedestrian
approaches and a stone surround.

Run `python -m qa.haaga PATH_TO_FIXED --output /tmp/haaga-views` from
the project environment. Inspect the west office wall at Pohjois-Haaga,
the Sitratie detour, both rock portals and the four outer stair and ramp
ends at Huopalahti. The first local pass exposed a solid shelter across
the platforms, an office wall in the walk and open terrain beside the
stairs. The revised walks use the mapped shelter outlines, stop before
the office and have retaining walls. The current facade details and
street grades remain approximate.

The WebGL run on the fixed regional city passed 28 round trips,
48 Sm5 door landings and eight reboardings. Line 12 started in both
directions in drive and ride modes at 15 and 60 Hz. These are local
checks. They do not establish wheelchair access or tram boarding.

### 21 December 2026 · Helsinki and Pasila, local I/P client

Connected both Helsinki banks across the terminal and added the passenger
passage with stairs and four lifts. At Pasila all six islands now reach
Tripla by stairs and lift and the northern crossing by ramp. Kept the
tram bridge and opened two routes through the existing frontage. Raised
the Central passage above water and moved two flights clear of the edge
markings. The [journey check and evidence](ring-stations.md#helsinki-and-pasila)
cover 16 scheduled train-to-street returns at 15 and 60 Hz and four Line
12 cab starts. The prepared city passed 27 focused client tests without
skips. Pasila lift positions and passage heights are estimates. No city
bake, activation or public release.

### Unified Ring Rail integration, 21 December 2026

On the 18,298-cell regional fixture, `qa.haaga` passed 28 round trips
and eight reboardings. The subsequent I/P replay checked waiting,
boarding, door landings and alighting in both directions. After merging
Central and Pasila, `qa.helsinki_pasila` passed 16 scheduled journeys
including all ten lifts. The combined station and landmark suite passed
27 checks without skips. Pasila's hall still has sparse furnishings.
These checks do not certify every step-free transfer.

`python -m qa.regional_selector STAGE` exercised the normal menu and cold
Continue at Kivenlahti on a local copy of the packaged site with the V3
city pin. That check preceded the last six station integrations. Repeat
it after restoring legacy Metro street access and before deployment.
No release pins changed.

## 2026-12-21

Integrated the legacy street rooms locally on the pinned regional V3
candidate. The archived V2 inventory authenticates the trunk and its room
recipes. Regional paths, meshes and terrain still come from the V3 inventory.
Prepare Kulosaari before extending the routes so the shared station keeps
its grade. Limit horizon cuts to the visible patch to keep the combined
shader manageable. Reviewed the [HSL index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat)
and [Tapiola diagram dated 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf)
for the two regional shell identities. No station layout changed.

Run `python -m qa.regional_selector STAGE` for the public picker and
M1 Continue at Kivenlahti. Add `--rooms` for a separate instrumented
client run. All 30 stations had walks. The street handler entered and
returned through 92 trunk and eastern gates and 20 western gates across
eight rooms. These are synthetic threshold steps, not complete walks from
trains. Both line 12 directions rendered five cab frames at each of 15 and
60 Hz without WebGL or streaming errors. A local loader probe admitted V2
and rejected a wrong producer, a modified inventory and six corrupted files.
The optional metro-kulosaari fixture failed the existing terminal landing
comparison. Full visual inspections, older save migration and deployment
remain unverified. No upload or activation occurred.

### Kontula shopping centre approach on the unified regional client

The B hall replay previously turned at the plane of the glazing. The side doors now block movement at the jambs and windows. Approach the opening two metres inside the hall, then cross on its centreline. Run qa.regional_east_passengers against the staged V3 directory and inspect KontulaB-hall.jpg in both directions. The local Metal rerun passed at 15 and 60 Hz. Five branch tests passed and two optional surroundings fixtures were absent. This checks the bridge approach, not the onward shopping centre interior.
### Legacy Metro saves and Kulosaari passenger checks

On the local regional candidate, Continue now checks the V2 trunk slot
when the combined network has no current save. It keeps the old slot
intact. Assigning stock by the original line order before splitting the
branches restored ten rejected westbound checkpoints in the initial
60-case test.

After building, run `python -m qa.regional_selector STAGE --legacy`.
The WebGL client resumed 90 generated V2 checkpoints across Ride, moving
Ride and Drive. It also loaded an Itäkeskus trip through Continue and
saved it with the regional origin. The test uses the archived timetable
and current room contacts. It does not cover every historical walking
pose, hold or turnback. An exploratory probe without room contacts
rejected default walks at Ruoholahti and Kulosaari in both directions.
A separate run loaded the full V2 geometry20 city in the current client.
All 30 Ride saves and 30 walks captured immediately after alighting
restored on V3, including both directions at those stations. The V2
server reported a missing vehicle-mark.json during capture. The regional
restore completed without page errors. The public selector also resumed
M1 at Kivenlahti after a reload.

An M2 rider had an available landing at each of the 16 trunk stations
in both directions at 15 and 60 Hz. At Kulosaari the passenger left the
train, took the lift down, crossed A to the street, returned by lift,
boarded another train and alighted at Kalasatama. Other stations still
need complete street walks. See the [10 August 2026 HSL plan](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kulosaari_865x1180_10.8.2026.pdf)
and [entrance and hall photos](metro-stations-east.md).
No station layout changed.

The optional island archive reproduced the terminal landing failure on
657e2d6f. The test counted Hakaniemi D as a platform entrance during the
December market-hall restriction. The corrected test checks the IDs and
landings of the open entrances. All seven service tests passed with
`METRO_FILE` set to the island archive. Use the original `geometry20`
for the authenticated Kulosaari walking tests. Regional terrain has
different hashes. No release or deployment changed.

### Unified regional release checks

Run `python -m qa.regional_selector STAGE --ring` after building. The pinned regional browser session uses the normal release loader with Metro present and starts both directions of tram 12 and Sm5 lines I and P. The scheduled stop replay passed for all 26 calls per direction, checking six door landings at each arrival and reboarding at intermediate stops. This is a sequence of station starts, not a continuous drive.

After integrating the raised Solmutori approach, all 16 Espoonlahti A–D trips passed with `python -m qa.metro_west_regional STAGE --stations 10`. The separate `--rooms` selector check found 30 Metro stations, 92 trunk and eastern crossings and 21 western crossings. These are local results. The routing prerequisite deployed separately while the public edition retained its old city pin.

### Sm5 passenger and seat flicker

Replayed the trailer shots locally at 1920 × 1080 and 30 fps. For the aisle, start on I 13 seconds after departure from Pukinmäki and pan the bearing from 3.00 to 3.29 radians over three seconds. For the window seat, start on P 20 seconds after departure from Kannelmäki. Both runs use the first service from Helsinki at or after noon.

The street shadow map retains earlier poses between redraws. Seated fleet passengers now receive shadows without casting their previous poses onto themselves. Street actors keep their existing shadow settings. The Sm5 seat sides now follow the cushion and backrest contours separately. A ray above the cushion previously hit two overlapping faces and now clears both seat orientations. Checked both 91-frame shots and line 12 in both directions at 15 and 60 Hz. The original film is unchanged.

### M200 fleet numbers at Aalto-yliopisto

At 0:29 in the trailer, the top of 208 flickers as the camera moves. The side number shared the roof trim's plane. Lowered the M200 side numbers by 8 cm and fitted the cab numbers between the grille and headlight panel. Local ray tests failed before the fix and now clear both sides and cab faces at both detail levels on M100, M200 and M300. Verified the replacement moving shot in both local MP4 exports.

### Moving tram shadows and map zoom

Trackside and Following views showed the moving tram receiving its previous pose's shadow. Both views now refresh the shadow map when the train changes position. This adds shadow draws during motion. GPU cost remains unmeasured.

Run `python -m qa.temporal_flicker` with a prepared web build. The local regional city passed in Chromium at 960 × 540. The check compares the rear title shot and both Line 12 directions at 15 and 60 Hz with fresh renders at the same pose. It also forces a stale shadow for one frame. The Line 12 base map returned pixel-for-pixel after keyboard and wheel zoom. The check excludes live map markers, touch gestures and other routes.

### Regional flicker prevention, local

The 36 fleet views exposed another overlap between the classic cab floor and curved nose. Insetting the floor reduced the largest affected patch from 32 pixels to 3. Keep the independent geometry tests because a single frame can miss coplanar digits. The regional sampler generated 77,771 cameras for 18,298 tiles. Only a sample was rendered. Follow the [release checks](web-edition.md#check-flicker-before-release) for repeatable off-route, fleet and map comparisons.

### Regional loading on phones and desktop, local

The owner reported another phone crash around 28% and slower Mac startup. Station builders now discard scratch arrays after upload into geometry buffers. Collision probes retain static mesh transforms and membership but defer the triangle grid to first contact. The panel overlap test sweeps along the less crowded axis and preserves subtraction order. Railway spans and airport tunnel sections use the track approach and eviction distances. Other station meshes still build at startup.

Compared packaged d35e85c3 and 29a6550d with the same pinned regional V3 files on M1 Max Chromium, localhost, fresh browser per run, no QA flags. Sample the loader percentage with MutationObserver, then collect garbage through CDP after the loader hides and read Runtime.getHeapUsage. One profiled pair per viewport gave these indicative results.

| View | Time to 100% | Retained JS heap | Backing storage |
| --- | --- | --- | --- |
| 390 × 844 touch | 10.31 → 8.42 s | 1095 → 553 MiB | 654 → 604 MiB |
| 1280 × 800 | 12.00 → 10.20 s | 1208 → 597 MiB | 775 → 720 MiB |

Touch performance.memory at 45% fell from 1912 to 1461 MiB, but reached 1729 MiB at 100%. These samples do not establish peak process or GPU memory. Physical iPhone verification and first-contact latency measurements remain open. After building, run `node --test tests/panels.test.mjs tests/rata.test.mjs` for lazy collision, panel coverage and disposal on repeated approaches. Exercise the packed client with `python -m qa.regional_selector STAGE --web DIST --ring --rooms`.

## 2026-12-21 — Regional startup memory after #511

The owner still saw an iPhone crash after 36%. The first local pass defers rail clearance boxes and sign painting until needed and releases the copied horizon. These reductions mainly affect later loading. The mobile renderer starts between 36% and 40%.

Run `python -m qa.regional_startup STAGE --web DIST --touch` against the pinned regional package, then omit `--touch` for desktop. In one Chromium touch pair, retained JS after collection dropped from 551 to 434 MiB, backing storage from 604 to 581 MiB and live canvas area from 137 to 100 million pixels. Do not sum those counters. Two desktop starts per build measured 10.2/10.2 seconds before and 13.7/9.8 after. The first run overlapped other checks so no speedup is established.

Both Ring Rail directions, 30 Metro rooms, 92 trunk/eastern gates, 21 western gates, both Line 12 controls and the traffic protocol passed locally. A standalone rail fixture was absent. Physical iPhone startup remains unverified.

The combined pass also defers Metro station artwork and departure displays. At 36%, the touch probe went from 174 to 107 MiB of live canvas pixel capacity, and at the menu from 523 to 287 MiB (four bytes per pixel, not resident memory). Desktop first-draw artwork reduced the same 36% estimate from 650 to 129 MiB. Two local desktop starts with deferred artwork took 8.86 and 9.40 seconds versus 9.61 and 9.81 with eager artwork. Small samples and background load limit timing conclusions.

The desktop software-canvas comparison matched all 626 texture samples. The separate touch comparison matched 624 samples in software but nine hashes differed under default acceleration. The final desktop build passed the regional room checks, both Line 12 directions and all 90 legacy checkpoints. Nine Vuosaari tests passed with the staged supplement. First-visit latency and the physical iPhone crash remain open.

### Static depth checks and Metro clearances

Compare transformed triangles directly across batches and instances. CI exercises panel and escalator geometry. Local regional V3 scans covered all 30 platform volumes and 240 fixed views. Tapiola lift signs now have one owner. Urheilupuisto and Finnoo passages clear the westbound tunnel. Rechecking those three stations flagged eight changed Urheilupuisto pairs on the reshaped floor and ceiling at wall joins. Review those contacts separately from visible cab clearance.

After a build, run `PYTHONPATH=.:qa python3 -m qa.regional_depth "$V3" --web "$DIST" --out .local/before` and repeat against the updated package with `--out .local/after --baseline .local/before`. New pairs fail comparison even when total counts fall. Use identical station order. Use `--render` separately to inspect depth sensitivity. The scan omits transparent, depth-offset and skinned surfaces, Metro cars and moving treads. Hidden joins can trigger it. City layers, shadow motion and distant precision need separate checks.

### Winter lights on the regional city

Local winter WebGL checks at 19:00 showed the Tapulikaupunki tree on mapped grass island 43365328 and three original light works on packed meadows. The owner photograph guided the tree silhouette and steady warm lighting. Dimensions are estimates. Stockmann stays unchanged. Line 12 starts passed both ways at 15 and 60 Hz. The regional test checks dusk, missing ground, distance and return. The encounter suite passed 21 tests and reproduced three baseline failures at Tide, H0833 and the legacy pose hash.

### City gatherings

Added a rotating all-season programme with twelve acts at sixteen regional lawns, including outdoor raves inspired by the owner's winter photo. Session seeds keep the same evening programme through midnight. Equipment uses shared parts allocated on first approach. No physical barriers. In Chromium WebGL, inspected all acts and sites with fixed seeds, moving an Ilmala site off the railway after visual review. Trees may partially obscure views. Line 12 starts passed in both directions at 15 and 60 Hz. Run node --test tests/hetki-setpieces.test.mjs after building for schedule, terrain rejection and return checks.

Replaced the quiet synthesized rave cues with recordings of Helios, Switchyard and Orchid from Phase Garden. Run python -m qa.audio for stereo placement, playback level, mute and source cleanup at 15 and 60 Hz.
