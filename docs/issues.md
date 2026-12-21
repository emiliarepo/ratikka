# Known issues and open checks

## Map and movement

### Finnoo street access and river crossing

Player report, pending reproduction. An entrance foundation sits so high above the surrounding ground that the station cannot be entered. A nearby road stops at a river with no visible bridge. The riverbank forms large blocks instead of the smooth slopes seen elsewhere. The exact entrance and crossing are unknown.

- Approach A, B and C from surrounding streets in the public build. Record the affected entrance, tile IDs and pavement-to-sill heights. Walk from the street to a platform and back without teleporting or starting inside the station.
- Trace the road from both banks. Check the mapped crossing, rendered span and continuous travel surface. Inspect bank geometry up close and across tile boundaries after detail loads and on a return visit.
- Repeat these checks beyond Tapiola–Itäkeskus, including both eastern branches. Other stations are at risk but unconfirmed. Compare the packed terrain with station overrides and runtime detail levels before choosing a shared fix.

### Finnoo interior and shared passenger controls

Player report, pending reproduction. Previous journey checks missed visible defects and confusing prompts. Verify the whole route at walking height in the public build with ordinary controls.

- Follow the floor guide beyond the platform in both directions. Check both edges for constant width and continuous joins around every turn. Preserve the centre stripe through the normal corridor beside the rock recess.
- Recheck the entire lift hall against the HSL plan and photographs from multiple angles. Check the room footprint, curved walls, landing depths and door alignment together. The lift bank should follow a smooth arc. Compare views from both ends and the centre.
- A wall appears to block the far side of the through lifts. Check each car from both landings. Enter, ride and walk out the opposite door without repositioning. Verify visible openings, door animation and collision agree.
- At Finnoo C the bottom hint combines Finnoonsilta / Finnobron, step-out advice, V, M and bilingual transfer instructions. Show only the currently usable key and a short localized action such as **[E] Ride lift**. Clear it during travel and on leaving. Walking out needs no prompt. Keep destination and transfer signage in the station.
- Exercise the same interaction across tram, Metro and commuter rail. Share action selection, key bindings, prompt rendering and dismissal. Test boarding, riding, alighting and transfers across modes, including remapped controls and transitions where no action applies.

### Other map and movement checks

- **Keilaniemi street relief.** Run `python -m qa.street_relief CITY --centre -6465 -647` on both builds. The 3,632-tile city has six path candidates in 7,382 samples within 450 m. Path 1203631565 dips 54 cm below the lower of its two shoulders at (−6317.91, −1051.42). Path 620200501 rises 39 cm above both shoulders at (−6245.4, −860.7). The [audit](../qa/street_relief.py) compares ground four metres each way and reports excursions of at least 15 cm. It covers packed walking and traffic lines. Check other pavement separately. Verify steps, ramps and crossings before changing heights.

- **Hakamäentie footways north of Ilmalantori.** The [Line 9 checks](line-9-review.md#line-9-leaves-beta) passed on the plaza and at both platforms. The [matin40 visual recheck](line-9-review.md#ilmalantori-visual-recheck-on-matin40) found two blocked footways and three wrong-level starts. Recheck the footways in both directions after the next bake. Inspect the missing intermediate railway and jagged slopes beside the lower road.

- **Länsi-Pasila.** Recheck the 18:16 weekday Line 11 → 13 handoff at Maistraatintori with live road traffic after street network changes.
- **Traffic and handoffs.** Recheck the West Terminal handoffs and the outbound Line 9 queue between H0822 and H0824 at Kampintori, including Saturday 11:13, at both simulation rates. Laajalahti remains proof-only and Katajanokka still needs a runtime fix; the [offline berth audit](road-berth-audit.md) does not change traffic behaviour. HRI traffic demand is now written by the standard traffic compiler (#315) within gridlock-safe `[0.55, 1.35]` bounds.
- **Surface ownership.** Continue reviewing uphill windows and buried entrances. Preserve surveyed kerbs, intentional tunnels and independent paths.

- **Central routes.** Review the tight bends on Line 9 through Pasila, berth handoffs in the West Harbour and the wider centre-door step around the Käpylä curve.
- Service times use one GTFS week. Segment timing, acceleration, gradients and speed limits include approximations. Reversing uses the same physical track and a restricted speed. Turnback for a new trip selects the opposite running path.
- [The grade audit](landings.md) tracks remaining outliers. Check the changing Nihti shoreline, recent fill, crossing materials, and multi-level approaches such as Fabianinkatu and Pengerkatu in the field.
- Off-route walking stops at unloaded cells, unsuitable surfaces and mapped obstructions. Collision is a height and occupancy model. Small street furniture, moving people and trams do not all block the player.
- The timetable still lacks enforced signals and some conflicting moves. Depot runs and loop turnarounds work for mapped/tested duties; broader continuity remains to check. Off-camera road traffic has limited coverage. Long queues, sparse island buses and overlapping passenger groups at doors remain.

- **REDI.** Check distant glazing shimmer, lower walks and bridge edges in motion.
- The [route table](roadmap.md#regular-routes-and-scenery) separates playable, locally built and lighter areas. Check narrow kerbs, shared platforms and through movements on 2 and 3. Verify weekend berth conflicts and the outer door gap on the tight Käpylä loop before extending service.
- Bird mode suspends the journey. Low flights can clip small building details. Boarding thresholds and seat changes snap to position. Test the gamepad controls on physical hardware.

## Metro section

- **Underground frame rate.** Compare enclosed rides against daylight approaches in both directions. Count surface draws, street updates and frame times. Keep the simulation clock running and prepare visible scenery before portals, with no loading screen. Check station exits and Continue for missing geometry or stalls.
- **Menu responsiveness.** Time an actual menu action immediately after 100% on the normal release path. Record the longest frame gap as well as time to reveal. Check the first Metro entry for deferred stalls.

- Verify [street-to-platform transfers and alternate exits](metro-acceptance-inventory.md) across the 16 stations from Tapiola to Itäkeskus. Test lift and escalator routes with adjacent streets loaded at 15 and 60 Hz. Check Keilaniemi A and F against the surrounding walls.
- Test M100, M200 and M300 braking, overshoot recovery, doors, turnbacks and Continue. Switch between Drive, Ride and Walk on a physical gamepad and touch screen. Check labels and map controls at 320 px and in short landscape.

- The planner shows the last playable station when the displayed service destination continues beyond the installed section.
- Most dimensions outside the tracks and the M300 envelope are estimates. Check signs and seats against station evidence.

- **Neighbourhood coverage.** The pinned 16-station city has six neighbours beyond the manifest at Tapiola and Itäkeskus. Inspect water-level structures `bw322040719`, `bw322040720` and `b750233`. Check podium support for `b792319` and `b876865` before changing foundations.

## Terrain and building support

**Helsinki Central and Postitalo.** The owner reports unexpected curves on Postitalo and hills along the station foundations. Compare wall outlines with the source footprint and roof. Sample ground across each wall and the adjoining pavement. Check the packed result from both Line 12 approaches and on foot. On the 2.0.1 city, Postitalo `b739779` matches the municipal LoD2 triangles, including a tilted face near (−394, −159). Compare the model with street evidence before straightening either rounded corner. At station `b739621`, the packed ground rises 95 cm from (−227, −108) to (−226, −108). The municipal and national surveys disagree. Check the entrance steps before flattening the pavement.

**Eastern line 12.** The terrain and buildings around the Yliskylä end have been reported as rough. Specific defects still need locating. Inspect both directions through the residential streets and terminus, using the [network review](roadmap.md#scenery-review-across-all-lines). Check pavement and cycleway ends against the [continuity plan](junctions.md#network-continuity-backlog).

**Kruunuvuorenranta and lines 11/13.** The owner reports floating buildings even on these detailed lines. The east landing of Kruunuvuorensilta serves 11 and 12. Continue the separate review on 13 from Nihti through Pasila. The [foundation audit](perustus.md) found the following wall-to-terrain differences in the 30-direction city. Units are metres in local x, z. Check for intended openings or an alternative supporting surface before filling a gap.

| Building | Tile | Probe x, z | Gap | Evidence |
| --- | --- | --- | ---: | --- |
| Koirasaarentie 43, b877865 | 20_0 | 3844.14, 59.86 | 1.86 | Visible from both approaches in the published baseline. [The bounded compiler support](perustus.md#koirasaarentie-43-closed-west-foundation) closes it in a paired local tile replay; full repack/release pending. |
| Koirasaarentie 49, b878675 | 19_0 | 3694.48, 43.88 | 1.15 | About 8 m from the nearest rail alignment. Check the sloping corner behind the trees. |
| Kultaveneenkatu 2, b877864 | 20_0 | 3846.56, 39.31 | 4.53 | Check the actual supporting level. The nearer building obscures this probe from the track. |

The [sparse green-edge probe](perustus.md#public-line-12-spot-check) adds Isosaarentie 8 (b880510): 78 cm to ground at a meadow-facing wall. The packed record does not pass the simple-floor check. Inspect in-game before changing its support.

Test the entire load-bearing wall along each terrain triangle boundary, including neighbouring tiles. Flag gaps over 5 cm for review. Require continuous support on repaired edges and preserve intentional passages and entrances.

**Diagonal slices on template houses.** Check for [malformed shells](leikkaus.md) separately from window grids, cladding or [roof finishes](roof.md) changing across a triangle edge. Test the same plain wall triangulated both ways. Its courses, window positions and finish should agree along the shared diagonal. Compare projected coverage against the intended footprint, preserving courtyards, sloping roofs and setbacks. Check near and distant representations. Record the actual failing building IDs when reproduced.

**Lines 2 and 3.** Two [stair flights at Messukeskus](steps.md) are walkable. Tripla’s [Ratapihantie frontage](anchors.md#eastern-tower) now has a continuous screen, round openings and a clear passage. Check the bank by the southern landing, the corner opening and the remaining floating buildings on both lines.

For the next full review, log each affected tile, building ID and camera position. Compare matching cab, passenger and street views in both directions. Check for unsupported walls, abrupt slopes and cracks at tile joins. Verify that repairs keep the pavements walkable and preserve intentional openings under bridges, overhangs and raised entrances.

## Visual and platform work

- **iPhone crash opening the map.** The owner now reaches the animated 3D menu and reports a crash when opening the map. The local touch client streams the atlas and frees it on hide. Recheck on physical Safari from a cold launch. Open Ride along, zoom to street level, pan, close and reopen, then start Line 12. Record the device, iOS version, build, any reload or WebGL loss and the WebKit termination report if available. The [local measurements](progress.md#2026-12-21) exclude native paths, decoded images and GPU memory.

- **Regional iPhone startup after 36%.** The crash persisted after #511. This marker precedes mobile WebGL context creation. Recheck on iOS, including the first rendered frame. Chromium touch emulation does not establish a safe WebKit memory peak.

  **Prior report at 28%.** The owner reports a crash before the next progress update and slower Mac loading. The packaged desktop reproduction at `d35e85c3` went from 26% to 45% during station and city construction. Check the new 29%, 36% and 40% milestones in a fresh phone launch, then enter a station, return to the menu and reload. Record the last milestone and any WebKit termination report. Chromium touch emulation does not reproduce iOS memory limits.

  **Earlier phone report.** A prior launch reached 85% before crashing. The public HTML advertised `d0219c07` when checked afterward. The exact phone build and cause remain unknown. On initial menu load, [stage preparation](../src/view/stage.ts) maps [nearby tile processing](../src/view/city.ts) to 65–92%. At 85%, roughly three quarters of those tiles are active or failed. Capture tile completion, horizon preparation and first draw separately because the last painted percentage can lag.

  **Earlier evidence.** The owner reported a crash on 2.0.1 after timetable preparation. Reproduce in the public build without QA flags. Record the device, iOS version, deployed commit and whether the browser reloads or shows an error. Verify a menu action, Metro departure and Continue. The [memory changes](https://github.com/emiliarepo/ratikka/pull/404) reduced retained memory in the desktop fixture. After #406 the owner reproduced the crash on an iPhone Air running iOS 27.3. Safari Web Inspector reported non-critical memory pressure after a sample totaling 1.65 GiB. No JavaScript exception, WebGL loss or iOS termination reason was captured for that tab. See the [sign atlas change](progress.md#2026-12-20--iphone-startup). This does not block releases.

- **Flicker in motion.** Compare both Central railway approaches and tram tracks at a low angle. Check the backs of the flower pots at Elielinaukio 5 and the Valmet dashboard. The Line 12 depth scan also flagged Korkeasaari. Confirm the affected object in motion before changing it. The [depth diagnostic](solid.md#visible-depth-ties) cannot rule out aliasing.
- **Slow startup.** The owner reports a long wait before the Metro expansion and a further slowdown since. Measure the first usable screen on a cold and warm visit. Treat the 2.0.1 phone fixes as regression coverage unless startup crashes recur.

- **Tree transitions.** Recheck the visible changes on Line 13 with [matched foliage views](flora.md) in motion across seasons.

- **Helsinki Central and city surfaces.** Some [rail corridor](rata.md) viaducts, service tracks and glass remain approximate; interior doors remain closed and station crowds do not follow the train schedule. Busy street joins, angular shoreline edges and tree transitions remain visible.
- The high lighting pass approximates one mirrored plane for wet streets and one for the nearest tram. Pavement on steep slopes and the far car on a bend can reflect the wrong section of sky. Some decks and raised platforms still lack wet reflections.
- Cold shader and geometry work may stall a frame. Measure continuous turns and crossovers as well as standing views. A hidden WebKit run and emulated mobile view cannot establish Mac fullscreen performance, device heat, iOS memory use or gamepad feel.
- The Mac app is a local ad hoc signed build. The [next graphics comparison](engines.md#next-graphics-comparison) includes both native studies. Windows and Linux test packages have only had archive checks, with neither OS run locally. There is no installer or notarised game binary. The browser test edition is independent of the Mac client.
- Check every source and attribution obligation before distribution. The real aerial study, private identity guide and derived marks remain local.

## Footway checks away from the tram

- Check the Rajasaarenpenger transition between w40801050 and w40801049
  at (−2165, −1250). The packed surface suggests a 4 m interruption.
- Check the Killingholmanpolku transition between w30621339 and w295558869
  at (5002, −1283). The packed surface suggests a 4.5 m interruption.
  Both approaches are over 750 m from the nearest tram. Confirm the
  walkable level in a close view before changing either bridge.
