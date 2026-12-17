# Known issues and open checks

## Map and movement

- **Line 9 stays in Beta.** The 1.8.1 controller reached all 216 calls, but only six of eight trips passed the full road checks. 1.9.0 adds fixes for crossing queues, road wake and the Leppävaara cycle ring. Re-run the full acceptance matrix on the combined controller before removing Beta. The [earlier Line 9 review](line-9-review.md) records the long stalls.

- **Länsi-Pasila.** Recheck the 18:16 weekday Line 11 → 13 handoff at Maistraatintori with live road traffic after street network changes.
- **Traffic and handoffs.** Recheck the West Terminal handoffs and the outbound Line 9 queue between H0822 and H0824 at Kampintori, including Saturday 11:13, at both simulation rates. Laajalahti remains proof-only and Katajanokka still needs a runtime fix; the [offline berth audit](road-berth-audit.md) does not change traffic behaviour. HRI traffic demand is now written by the standard traffic compiler (#315) within gridlock-safe `[0.55, 1.35]` bounds.
- **Surface ownership.** Continue reviewing uphill windows and buried entrances. Preserve surveyed kerbs, intentional tunnels and independent paths.

- **Central routes.** Review the tight bends on Line 9 through Pasila, berth handoffs in the West Harbour and the wider centre-door step around the Käpylä curve.
- Service times use one GTFS week. Segment timing, acceleration, gradients and speed limits include approximations. Reversing uses the same physical track and a restricted speed. Turnback for a new trip selects the opposite running path.
- [The grade audit](landings.md) tracks remaining outliers. Check the changing Nihti shoreline, recent fill, crossing materials, and multi-level approaches such as Fabianinkatu and Pengerkatu in the field.
- Off-route walking stops at unloaded cells, unsuitable surfaces and mapped obstructions. Collision is a height and occupancy model. Small street furniture, moving people and trams do not all block the player.
- The timetable still lacks enforced signals and some conflicting moves. Depot runs and loop turnarounds work for mapped/tested duties; broader continuity remains to check. Off-camera road traffic has limited coverage. Long queues, sparse island buses and overlapping passenger groups at doors remain.
- Mobile Safari returned to the loading screen at Ride startup and north of REDI on line 13. A separate launch crash was reported before a trip. Recheck both on a physical iPhone after [streaming the expanded city](memory.md#first-load-on-the-30-direction-city). The [mobile resource tests](memory.md) cover graphics interruptions and reduce retained allocations. The physical cause and sustained performance remain open.
- **REDI.** Check distant glazing shimmer, lower walks and bridge edges in motion.
- The [route table](roadmap.md#regular-routes-and-scenery) separates playable, locally built and lighter areas. Check narrow kerbs, shared platforms and through movements on 2 and 3. Verify weekend berth conflicts and the outer door gap on the tight Käpylä loop before extending service.
- Bird mode suspends the journey. Low flights can clip small building details. Boarding thresholds and seat changes snap to position. Test the gamepad controls on physical hardware.

## Metro section

- **Drive controls and HUD.** Manual M300 driving without intermediate platform auto-stopping, tram-matching keybinds/minimal HUD, and Metro session save/resume landed in #312 and #313. Physical gamepad and small-screen touch verification remain open.
- **Station fidelity and release coverage.** The [rebuild](roadmap.md#next-up) includes all ten developed stations and their real public entrances, halls, circulation and platforms. The city bundle served on 17 December had eight stations (Ruoholahti–Kulosaari), so verify Koivusaari and Lauttasaari in the deployed pack before advertising ten. Recheck street-to-platform transfers and alternate exits after layout changes.
- Further station expansion (west toward Tapiola and east to Itäkeskus) and older metro stock (M100/M200) remain deferred.
- The planner shows the last playable station when the displayed service destination continues beyond the installed section.
- Most dimensions outside the tracks and the M300 envelope are estimates. Check signs and seats again on small screens. WebKit emulation covers layout and controls. A long journey on physical Safari remains unverified.

## Terrain and building support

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

- **Tree transitions.** The visible crown swap was fixed in 1.12.5. Retest [matched foliage views](flora.md) on physical phones across seasons, including Line 13, and file new cases only if they still reproduce.

- **Remaining motion shimmer.** The moving-tram shader and the separate title-scene rear shadow fix are on main. Verify Valmet dashboard draw order separately using the [shared depth diagnostic](solid.md#visible-depth-ties).

- **Helsinki Central and city surfaces.** Some [rail corridor](rata.md) viaducts, service tracks and glass remain approximate; interior doors remain closed and station crowds do not follow the train schedule. Busy street joins and angular shoreline edges still need matched checks on the latest city. A new city bake is needed for the compiler-side terrain, land-cover and foundation changes.
- The high lighting pass approximates one mirrored plane for wet streets and one for the nearest tram. Pavement on steep slopes and the far car on a bend can reflect the wrong section of sky. Some decks and raised platforms still lack wet reflections.
- **Weather follow-up.** Seasonal adhesion and dynamic wind are implemented. Road treatment, snow depth, and weather sounds still need refinement.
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
