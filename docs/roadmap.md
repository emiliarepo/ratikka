# RATIKKA development roadmap

## Active requests • 13 December 2026

This is the project backlog. Start here after any handoff. **In progress** means a change is being built or tested. **Verified** entries link to checks or describe what a player can actually use on the main branch. Site releases are listed separately in [progress](progress.md).

| Priority | Feature | State and acceptance check |
| --- | --- | --- |
| 1 | One model of the city | In progress. Resolve disagreements in the compiler. Every tram, walking query, landmark and traffic path must agree with the drawn surface. Keep repeatable tests for failures reported in play. |
| 1 | Track continuity | [Verified branch contacts and mathematical sweeps](landings.md). Inspect every new point in motion and retain the Kaivokatu close camera. |
| 1 | Street gradients and bridges | [Verified the Hakaniemi rebuild and landing checks](landings.md). Review remaining crossfall outliers, underpasses and edge finishes. |
| 1 | Level crossings | In progress. Check pavement across the Laajasalo tracks and keep the running rails visible. Cover cycle strips and footways as well as road intersections. |
| 1 | Helsinki Central | Replace the last aerial-textured buildings with distinctive station and theatre architecture. Add the trackside concourse, platform canopies, lighting, heavy rail and a proper walking surface. Use the coloured city mesh only as a reference. |
| 1 | Moving details | Reproduce and eliminate flicker on the free-standing tram flag and the horizontal cab controls. Check the same pass on multiple cameras. |
| 1 | Surface stability | Check Pitkäsilta and Hakaniemensilta road textures in motion, plus flickering façades in overlapping building shells. Inspect short camera sweeps for depth and texture artefacts. |
| 1 | Frame pacing | In progress. Measure both full journeys on the M1 Max. Report p95, p99, worst gap and counts over 33 and 50 ms, including first crossings into new tiles. Investigate shaders, reflections, geometry, decoding and object disposal. |
| 1 | Natural movement | In progress. Click to capture the mouse in first person. Escape releases it. Reset keys on focus changes and keep the cab desk clickable. Preserve trackpad, touch and keyboard fallbacks. Tune velocity, sensitivity, camera and braking. |
| 1 | Stay aboard | In progress. Board through the physical doors, walk the saloon, look at any free seat to sit, then stand again. Walk to a cab to take over. Keep the optional seat selector secondary. |
| 1 | Persistent traffic | In progress. Keep cars moving after their tile leaves view. Keep the same tram through arrival, a layover and departure in the other direction on line 12. Do not remove a vehicle in view or eject a passenger when its trip ends. |
| 1 | Jump to a stop or a tram | In progress. Search Finnish or Swedish names, stop codes, lines and destinations from the live map. Pick a stop to walk or select a particular moving tram to ride. Support switching lines, show which services are playable, preserve time, validate the landing and make the last location easy to revisit. |
| 2 | Bird mode | A player-facing flight mode to enjoy the city from any height. Glide, hover, circle a tram or landmark, slow down for details, hide the HUD and return to the last safe position. Support smooth pitch and altitude changes with terrain-aware streaming. Keep the existing F2 inspection camera as a development tool. |
| 2 | Windows and Linux | Keep shared gameplay, assets, saves and bindings portable. Exercise desktop packaging for both systems and record actual target hardware runs independently of artifact checks. Test D3D12 and Vulkan when comparing native options. |
| 2 | Turnback patterns | For later corridors, keep the line through a turning loop. Support a timed change of route on through workings at Jätkäsaari and on lines 2 and 3. Use believable duties without requiring exact fleet assignments. Keep a useful path to the depot when in service geography permits it. |
| 2 | Light and materials | In progress. Add soft contact shadows, depth-aware sunlight, reflections on tram glass, rain-darkened pavement, more expressive waves and distant roof silhouettes. Compare warm and cold frame times with the effects enabled and disabled. |
| 2 | Finnish visual identity | Keep the approved pantograph wordmark, menu composition and illustrated loading sequence. Keep app and web icons independent of any one route. Use measured landmarks with restrained, stylised materials. Preserve the uncluttered physical driving desk. |
| 2 | Native rendering experiments | In progress. Weigh visual quality and performance together. Compare the same city on Godot Forward+ and Rust wgpu through Metal against the live WebGL 2 renderer. Check moving frames, glass, soft shadows, wet surfaces, low sunlight and water on the M1 Max. |
| 2 | Portable clients | Keep deterministic simulation and compiled city data independent of Three.js. Verify both the HTML game and standalone Mac bundle. Maintain the native Godot Metal probe and the browser build on phones. |

## Already in the first public build

- Drive, ride or walk the line 12 corridor, operate doors, ring the bell, switch cameras, explore the live map, choose time and season and resume a saved session. Only line 12 currently has a complete playable world.
- The city X54 has a white cab, round green side transition and yellow roof accent. The model also supports a turquoise line 15 finish.
- The University metro entrance and stairs, Hiekkasilta at Nihti, the station square kiosk and shelters and the stylised Ateneum replace earlier gaps. Recheck the surrounding grades and crossings as terrain changes.
- The [public edition](https://ratikka-helsinki.emialis.chatgpt.site/) is independent of the earlier game. Keep both the earlier build and the ignored source archive intact.

## Owner requests • 13 December 2026

- **Four seasons, independent of the clock.** Offer spring thaw, midsummer, ruska and snow as selectable modes at any time of day. Change tree cover, ground, water, sky, daylight duration, road treatment, visible breath, ambient sound and adhesion coherently. Check twilight and underpass legibility in each. Initial colour and vegetation changes are a starting point.
- **Older Helsinki rolling stock.** Expand beyond the Artic family. Research the Valmet articulated generations, low-floor rebuilds and historic two-axle cars. Give each its correct profile, paint, doors, cab, wheelbase, motor character, period route board, operating constraints and compatible routes. Keep operator liveries and archive photography documented.
- **SpåraKOFF.** Build a carefully modelled red sightseeing pub tram with its own saloon and route. Check current operation, real stop and timetable, branding permission and passenger-only options before release.
- **Every seat should work.** Allow the player to sit at either driving desk and choose any passenger seat, including those in the articulated sections. Derive camera anchors from the same seat placements as the mesh. Keep sightlines correct through curves and let players stand up, change seats, board and leave through open doors.
- **First and third person.** Bring both perspectives to walking and to tram travel where appropriate. Preserve heading and seat selection when switching. Keep the third-person camera clear of walls and overhead wires and show the player's own character on foot.
- **Control feel.** Tune braking, throttle response, looking, walking and camera transitions with people using keyboards, trackpads, mice, gamepads and touchscreens. Test low and variable frame rates, latency and small movements. Include separate sensitivity controls, inversion, remapping and reduced motion.
- **Optional fursuit cheat.** A hidden, reversible physical-keyboard combination dresses both the player and NPCs in varied original furry costumes. Mix full suits with partials wearing everyday clothes and character heads, paws and tails. Retain the option across camera switches and check seated poses, doors, cab sightlines and the third-person player. Keep everyday Helsinki as the default. Do not list the combination in menus, control hints or the public guide. No touch equivalent is required.

## Beyond the first corridor

- Use the same physical graph, level model and tile audit on Sörnäinen, Kalasatama, Pasila, the central railway underpasses, Maari, Otaniemi, Leppävaara and line 15's tunnel. Publish the exact driveable area on the map.
- Record longer Metal runs, tune prefetch and mobile budgets and compare equivalent views with the Godot prototype. Keep file contracts and deterministic movement fixtures portable.
- Expand car and pedestrian routing into full persistent journeys and boarding groups. Derive signalling, actual speed zones and intersection behaviour from verified infrastructure.
- Review historic landmarks from street level and model missing entrances and storefronts.
- Revisit metro expansion once transfers and grade-separated stations work.
- Integrate everyday life and encounters once the geography and movement support them. The 66 starting ideas and owner responses are archived locally under `.local/design/city-life.md`. Start with line 12. Give priority to moments that passengers, drivers or people on foot can experience in one pass. Use generous multi-day or seasonal windows. Keep new scenes a surprise. English and Finnish dialogue can coexist where appropriate. Voice support remains an open decision.
- Add a navigable marine traffic layer to the bay. Use real navigable water and verified clearances.

## Final production milestone

Produce a launch trailer once the game has settled into its release form. Give the film a deliberate opening, a musical build, an intimate passenger moment, a sequence showing the playable features and a memorable ending. Compose, arrange and record an original score for the edit. Use real journeys and repeatable camera tracks for gameplay. Plan a separate high-fidelity offline pass with ray-traced light, shadows and reflections using the same compiled city, trams and animation data in Blender Cycles or equivalent tools. Clearly distinguish enhanced cinematic shots from real-time gameplay. Review the final mix, colour grade, pacing, accessibility and platform cuts with the owner before any release.
