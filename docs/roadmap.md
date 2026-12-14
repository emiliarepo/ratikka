# RATIKKA development roadmap

## Active requests • 14 December 2026

This is the project backlog. Start here after any handoff. **In progress** means a change is being built or tested. **Verified** entries link to checks or describe what a player can actually use on the main branch. Site releases are listed separately in [progress](progress.md).

## Regular routes

The reference week is 14–20 December 2026. A route on the map has a matched path, but it still needs usable terrain, stops, traffic and a service day before a player can board it. Keep this table complete when planning the next release.

| Line | Terminals for the reference service | Progress and next step |
| --- | --- | --- |
| 1 | Telakkakatu – Pohjolanaukio | Extend the northern terrain and check the Käpylä loop. |
| 2 | Olympiaterminaali – Messukeskus | First terrain build. Fit the Pasila turnout, platform approaches and 2/3 handoffs. |
| 3 | Olympiaterminaali – Kuusitie | First terrain build. Review Kallio grades, Karjalankatu and the Kuusitie connection. |
| 4 | Merisotilaantori – Saunalahdentie | Reuse Katajanokka, then extend the northwest and check the Munkkiniemi bridges. |
| 5 | Tahitinkatu – Katajanokan terminaali | Both directions mapped inside the southern survey. Fit Crusellinsilta, the canal and short platforms. Check weekday availability. |
| 6 | Eiranranta – Arabianranta | Extend Arabianranta and verify the waterfront and southern terminus. |
| 7 | Länsiterminaali 2 – Meilahden sairaala | Survey the western port, shared station deck and the connection with 9. |
| 8 | Ruusulankatu – Arabianranta | Share Arabianranta with 6, check westward branches and through service. |
| 9 | Länsiterminaali 2 – Ilmalantori | Fit the port handoff with 7 and extend the northern terminal. |
| 10 | Tarkk’ampujankatu – Korppaanmäki | Extend the northwest beyond the shared Mannerheimintie tracks. |
| 11 | Koirasaaret – Maistraatintori | Playable. Check shared road traffic, queues and shoreline terrain as the city grows. |
| 12 | Rautatientori – Yliskylän keskusta | Playable. Keep the two-ended Artic, working terminal reversals and bridge runs. |
| 13 | Nihti – Maistraatintori | Playable. Improve residential streets, REDI, Junatie, Vallilanlaakso and long phone rides. |
| 15 | Itäkeskus – Keilaniemi | Separate cross-city expansion through Helsinki and Espoo. Survey tunnel, bridges, light rail platforms and turquoise cars. |

Keep short workings, depot and lettered variants visible in the atlas. Review their actual service and physical continuity individually. The current directory includes 1T, 5T, 9N and H variants. Keep the separate two-car SpåraKOFF service on the list.

## Release order

1. Prioritise a dependable trip through ordinary streets. Align rails, roads, terrain and stop surfaces. Ground buildings, keep major landmarks recognisable, and check collision, clipping and phone stability. Reuse shared façades and verified entrances. Bespoke shop interiors can wait.
2. Keep shipping small playable increments to GitHub and the public site. Use the same line selector for all playable services. Mention rough edges in release notes. Do not add a preview badge. Check entry, travel, exit and return to menu before sharing.
3. Extend strict TypeScript across the client in tested batches, including scenery, controls, map, renderer and developer tools. Keep the browser, Sites and Mac clients on the same game.
4. Continue passenger movement, seasonal vegetation, sound, events, **furry mode** and mobile usability alongside corridor work. Try restrained daylight and shadow improvements when there is capacity. Compare moving cameras, title, low settings and sunset before adopting them.
5. Produce the launch trailer after the outstanding tram and city features. Playable metro stays optional.

| Priority | Feature | State and acceptance check |
| --- | --- | --- |
| 1 | Playable Valmet | Choose the [MLNRV II](valmet.md) on lines 11 and 13. Checked both forward loops, single cab, five doors, 49 seats and platform boarding. Keep line 12 double-ended. Verify the same tests with each additional loop service. |
| 1 | Phone stability | [Reduced retained resources](memory.md) and verified graphics recovery and a 5.75 km line 13 ride in desktop emulation. Recheck on iPhone Air, including backgrounding, thermal load and reloads. |
| 1 | One model of the city | In progress. Resolve disagreements in the compiler. Every tram, walking query, landmark and traffic path must agree with the drawn surface. Keep repeatable tests for failures reported in play. |
| 1 | Lines 13 and 11 | [Line 13 is playable](northbound.md). Line 11 links [Koirasaaret](niemi.md) and [Haakoninlahdenpuisto](haakon.md) to both [Pasila approaches](esteri.md) and the [elevated footways](kansi-approaches.md). The Koirasaaret loop and both directions are playable. Prioritise the elevated approaches and street level around REDI. |
| 1 | Everyday streets | Treat whole blocks as the baseline for each new line. Check street gradients, pavement and crossing continuity, rock cuts, house foundations and shopfront depth from the cab, passenger window and pavement. Sweep the entire corridor, including the gaps between stops. |
| 1 | Map line selection | [One searchable directory](linjat.md) for the full destination button and All lines, with playable lines first. Check shared stops, network previews and live journeys. |
| 1 | Track continuity | [Verified branch contacts and mathematical sweeps](landings.md). Inspect every new point in motion and retain the Kaivokatu close camera. |
| 1 | Street gradients and bridges | [Resolved four junctions](ajotie.md) in addition to the [Hakaniemi rebuild](landings.md). Recheck Pengerkatu, Siltavuorenranta and Abraham Wetterin tie against source and grade. |
| 1 | Level crossings | [Paved the rail crossings](railcross.md), corrected over 1,000 [zebras](suojatie.md), and verified the [Koirasaarentie example](leikkaus.md) at 75 points. Audit the remaining ambiguous endpoints. |
| 1 | Pavement and wall collision | [Corrected Kaisaniemi ground](kaisa.md) and [constrained walkers against façade polygons](walls.md). Check each custom landmark and underpass against this model. |
| 1 | Helsinki Central | [Verified Elielinaukio 5 and all 19 platform routes](eliel.md), [station](asema.md), [theatre](teatteri.md), [commuter sets](lahijuna.md), [passengers](matkustajat.md), [wayfinding](raide.md) and [bus terminal](bussikatos.md). Extend heavy rail north from the 500 m cut to Pasila. Check walking transitions when the yard expands. |
| 1 | Moving details | [Stop signs and cab keys](stability.md) and the [pylon skerry](pylon.md) have motion regressions. Add sweeps across water, streets and the rail yard to catch other depth conflicts. |
| 1 | Surface stability | [Deck materials and self-shadowing](deckpaint.md) and [duplicate building faces](solid.md) corrected. Inspect horizontal bases and partial intersections in motion. |
| 1 | Frame pacing | [Shader warmup](warm.md) fixed the biggest stalls. [High quality with street life](neighbours.md) showed two isolated gaps over 50 ms in accelerated replays. Repeat at realistic speed. Prioritise iPhone Air graphics and performance together. Check resolution, thermal behaviour and loading under Safari on real hardware. |
| 1 | In-game HUD | [Drive, Ride, Walk and Bird](hud.md) share compact tools and contextual prompts. Checked desktop, narrow portrait and short landscape layouts. Keep the main menu and poster art. |
| 2 | Furry mode | Original partial and full costume models are in testing. Connect the reversible keyboard-only toggle to the player and crowds, check seats and reboarding, and keep the shortcut private. |
| 1 | Natural movement | [Verified mouse capture, fallback dragging and touch](controls.md). The [cab desk](desk.md) also operates by pointer. [Gamepad support](gamepad.md) needs a physical controller trial. Continue tuning camera clearance and interior movement. |
| 1 | Stay aboard | [Verified walking through the doors, the saloon and cab takeover](interior.md). Keep the seat plan optional. Smooth the transitions into and out of a seat. |
| 1 | Persistent traffic | [Verified line 12 terminal continuity](duties.md), [moving traffic and real boarding groups](neighbours.md). Address the 45 final duties and long road queues. |
| 1 | Jump to a stop or a tram | [Verified the finder](finder.md) on desktop, portrait and landscape. Extend ride coverage with each new operating corridor. |
| 1 | Original soundtrack | [Four original pieces](score.md) verified in desktop, touch and WebKit playback tests. Leave room for urban ambience, pause cleanly and give the player independent volume controls. |
| 1 | Opposing trams | Keep every distinct car visible through curves, including Finkensilta. Model queues behind a parked or slow tram in simulation. |
| 1 | Strict TypeScript | [In progress](types.md). The core simulation, tile loading, audio and selector now use TypeScript. Migrate remaining rendering, controls, UI, tools and tests in checked increments. Keep generated output out of source, validate external data and forbid any. Keep the web, desktop and Sites editions in step. |
| 2 | Bird mode | [Verified flight, orbit and return](lento.md) on desktop and emulated touch. Refine low-altitude collision around ornaments and the orbit response above roofs. |
| Later | Windows and Linux | [Keep the portable packaging path](desktop.md). Target OS playtests are outside the current release plan. |
| 2 | Map consistency audit | Re-run the [junction audit](junctions.md) on every expanded corridor. [Mast placement](contact.md) uses pavement and clearance data. Check traffic, street furniture, overhead wires and both sides of crossings together. |
| 2 | Turnback patterns | For later corridors, keep the line through a turning loop. Support a timed change of route on through workings at Jätkäsaari and on lines 2 and 3. Use believable duties without requiring exact fleet assignments. Keep a useful path to the depot when in service geography permits it. |
| 2 | Flowers, plants and trees | Broaden Helsinki’s planting palette. Vary tree species, age, silhouette and undergrowth. Give street beds, park meadows, rocky shores and courtyards distinct mixes of flowering plants and grasses. Check seasonal colour and motion from the cab, on foot and in flight. Preserve sightlines, platform clearance and phone frame pacing. |
| Later | Christmas at Stockmann | Once the centre is ready, add an original moving display to the shop window, with a small shifting crowd. Leave through space on the pavement and test from both the tram and street. Run it for several weeks around Christmas. |
| Later | New Year light festival | After central landmarks and streets are finished, create original light art at a handful of public sites inspired by the atmosphere of Lux Helsinki. Give spectators space to gather safely and watch from the tram. Use a generous window around New Year. Do not copy existing installations. |
| Later | Light and materials | [Compared](renderers.md) contact shading, sun haze, moving reflections, wet paving, dusk water and crown lighting. Refine steep wet roads, articulated glazing and vehicle grounding. |
| 2 | Finnish visual identity | Keep the approved pantograph wordmark, menu composition and illustrated loading sequence. Keep app and web icons independent of any one route. Use measured landmarks with restrained, stylised materials. Preserve the uncluttered physical driving desk. |
| 2 | Native rendering experiments | [Decision recorded](engines.md). Stay on Three.js and WebGL 2. Park Rust and Godot. Revisit Rust when a concrete visual improvement warrants repeating the same camera and performance tests. |
| 2 | Portable clients | Keep deterministic simulation and compiled city data independent of Three.js. Verify both the HTML game and standalone Mac bundle. Maintain the native Godot Metal probe and the browser build on phones. |

## Already in the first public build

- Drive, ride or walk the line 12 corridor, operate doors, ring the bell, switch cameras, explore the live map, choose time and season and resume a saved session. Line 12 was the first playable corridor.
- The city X54 has a white cab, round green side transition and yellow roof accent. The model also supports a turquoise line 15 finish.
- The University metro entrance and stairs, Hiekkasilta at Nihti, the station square kiosk and shelters and the stylised Ateneum replace earlier gaps. Recheck the surrounding grades and crossings as terrain changes.
- The [public edition](https://ratikka-helsinki.emialis.chatgpt.site/) is independent of the earlier game. Keep both the earlier build and the ignored source archive intact.

## Owner requests • 13 December 2026

- **Four seasons, independent of the clock.** Offer spring thaw, midsummer, ruska and snow as selectable modes at any time of day. Change tree cover, ground, water, sky, daylight duration, road treatment, visible breath, ambient sound and adhesion coherently. Check twilight and underpass legibility in each. Initial colour and vegetation changes are a starting point.
- **Older Helsinki rolling stock.** Expand beyond the Artic family. Research the Valmet articulated generations, low-floor rebuilds and historic two-axle cars. Give each its correct profile, paint, doors, cab, wheelbase, motor character, period route board, operating constraints and compatible routes. Keep operator liveries and archive photography documented.
- **SpåraKOFF.** Give the red pub tram a bar saloon and multiple plausible summer circuits. Start with two staggered cars citywide and frequent departures. Treat the service as a game timetable, separate from HSL. Verify the turn at each terminus, real boarding areas, branding and the single-ended cab. [Route evidence](pubirata.md).
- **Every seat should work.** Allow the player to sit at either driving desk and choose any passenger seat, including those in the articulated sections. Derive camera anchors from the same seat placements as the mesh. Keep sightlines correct through curves and let players stand up, change seats, board and leave through open doors.
- **First and third person.** Bring both perspectives to walking and to tram travel where appropriate. Preserve heading and seat selection when switching. Keep the third-person camera clear of walls and overhead wires and show the player's own character on foot.
- **Control feel.** Tune braking, throttle response, looking, walking and camera transitions with people using keyboards, trackpads, mice, gamepads and touchscreens. Test low and variable frame rates, latency and small movements. Include separate sensitivity controls, inversion, remapping and reduced motion.
- **Optional fursuit cheat.** A hidden, reversible physical-keyboard combination dresses both the player and NPCs in varied original furry costumes. Mix full suits with partials wearing everyday clothes and character heads, paws and tails. Retain the option across camera switches and check seated poses, doors, cab sightlines and the third-person player. Keep everyday Helsinki as the default. Do not list the combination in menus, control hints or the public guide. No touch equivalent is required.

## Beyond the first corridor

- Use the same physical graph, level model and tile audit on Sörnäinen, Kalasatama, Pasila, the central railway underpasses, Maari, Otaniemi, Leppävaara and line 15's tunnel. Publish the exact driveable area on the map.
- Record longer Metal runs, tune prefetch and mobile budgets and compare equivalent views with the Godot prototype. Keep file contracts and deterministic movement fixtures portable.
- Expand car and pedestrian routing into full persistent journeys and boarding groups. Derive signalling, actual speed zones and intersection behaviour from verified infrastructure.
- Review historic landmarks from street level and model missing entrances and storefronts.
- [Four neighbourhood scenes](hetki.md) are in the first corridor. Add more from the local idea archive as the map expands. Prefer short, recognisable moments and generous calendar windows.
- [Six vessels](marine.md) follow surveyed water and pass beneath the bridges. Next check shoreline activity and the movement of passengers at real landings.

## Launch trailer

After the remaining tram and city features, make the trailer with the release gameplay build. Metro expansion is not a dependency. Give the film a deliberate opening, a musical build, an intimate passenger moment, a sequence showing the playable features and a memorable ending. Compose, arrange and record an original score for the edit. Use real journeys and repeatable camera tracks for gameplay. Plan a separate high-fidelity offline pass with ray-traced light, shadows and reflections using the same compiled city, trams and animation data in Blender Cycles or equivalent tools. Clearly distinguish enhanced cinematic shots from real-time gameplay. Review the final mix, colour grade, pacing, accessibility and platform cuts with the owner before any release.


## Optional expansion after the trailer

Evaluate metro as a separate project once rail transfers and multilevel collision are dependable. It needs dedicated stock and physics, grade-separated stations with vertical pedestrian access, tunnel rendering, signals and its own service checks. Keep tram authenticity and the release ahead of that cost.
