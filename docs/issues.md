# Known issues and open checks

## Map and movement

- **Line 9 stays in Beta.** The 1.8.1 traffic controller (#267) completed all 216 calls in eight journeys, and 1.8.2–1.8.4 (#268, #269, #274) plus traffic PRs #270–#273 (crossing-queue draining, rail-crossing wake protection, offline road berth audit, Leppävaara cycle-ring exit) and HRI road/cyclist demand calibration (#275) are now on `main`. Re-run the full line 9 acceptance matrix on the combined controller before removing its Beta label. The [earlier line 9 review](line-9-review.md) describes the previous controller.

- **Länsi-Pasila.** Before the new timetable, line 11 waited 165 m short of Maistraatintori behind 13 at 18:16 even with road traffic off. The revised 17:46 weekday vehicle opens its doors there just after 18:14 and continues as 13 at 18:18. This is a simulated pairing. Repeat with live traffic after changes to the street network.
- **Traffic and handoffs.** [The revised controller](traffic-controller.md#expanded-city-checks) cleared the sampled Viikki bus conflict and both departure checks across 32 directions. The original controller could move a tram through a stopped bus after 30 seconds. The new one reports a stall and keeps the physical limit. The [line 9 replays](line-9-review.md) reproduced three separate road queues on Monday and Saturday. Continue testing busy periods and West Terminal handoffs. The Saturday 11:13 outbound 9 held for over three minutes between H0822 and H0824 at Kampintori, 2,663.5 m from the start. Recheck both rates before changing its label.
- **Surface ownership.** The rebuilt Vallilanlaakso bend and Korkeasaari track bed passed the matched [release views](../qa/release_views.py). The corrected [bridge approach](road-joins.md) keeps the car visible throughout the line 5 replay. Retain surveyed kerbs, intentional tunnels and independent paths. Continue reviewing uphill windows and buried entrances separately.

- [Central network](central.md) covers 1–13 and weekend 1T and 5T. The selector and map retain Beta for 1, 1T, 4, 6, 9 and 10. The [full journeys](full-replays.md) on 5, 5T and 7 passed. [Line 8](line-8-review.md) passed after the Arabianranta timetable change. The atlas can include H and N services for reference. Review tight bends on 9 through Pasila, berth handoffs in the West Harbour and the wider centre-door step around the Käpylä curve.
- Service times use one GTFS week. Segment timing, acceleration, gradients and speed limits include approximations. Reversing uses the same physical track and a restricted speed. Turnback for a new trip selects the opposite running path.
- [The grade audit](landings.md) tracks remaining outliers. Check the changing Nihti shoreline, recent fill, crossing materials, and multi-level approaches such as Fabianinkatu and Pengerkatu in the field.
- Off-route walking stops at unloaded cells, unsuitable surfaces and mapped obstructions. Collision is a height and occupancy model. Small street furniture, moving people and trams do not all block the player.
- The timetable still lacks enforced signals, depot runs and some conflicting moves. Road actors wait for trams and preserve their identities through tile changes. Off-camera traffic is simulated in a limited area. Long queues and sparse island buses remain. Passenger groups can overlap near doorways.
- Mobile Safari returned to the loading screen at Ride startup and north of REDI on line 13. A separate launch crash was reported before a trip. Recheck both on a physical iPhone after [streaming the expanded city](memory.md#first-load-on-the-30-direction-city). The [mobile resource tests](memory.md) cover graphics interruptions and reduce retained allocations. The physical cause and sustained performance remain open.
- REDI has a rebuilt roof garden, street portals, original towers and an elevated traffic layer. The eastern copper seam has a regression test. Check distant glazing shimmer, the lower walks and bridge edges in motion.
- The [route table](roadmap.md#regular-routes-and-scenery) separates playable, locally built and lighter areas. Check narrow kerbs, shared platforms and through movements on 2 and 3. Verify weekend berth conflicts and the outer door gap on the tight Käpylä loop before extending service.
- Bird mode suspends the journey. Low flights can clip small building details. Boarding thresholds and seat changes snap to position. Test the gamepad controls on physical hardware.

## Metro section

- [Koivusaari to Kulosaari](metro.md) is in Beta and currently parked for later expansion. The [walks](metro-passage.md) connect all 21 street entrances to the platforms with station-specific *lippuhalli* ticket halls (#276, #277), street-level entrance canopies/pavilions/arcades (#278), 3-lane deep escalator banks with yellow *vinohissi* shafts (#279), and Sörnäinen's enclosed yellow-enamel twin-tube platform (#277). At a shared landing, use Street exits to choose a different street door.
- Further station expansion (west toward Tapiola and east to Itäkeskus) and older metro stock (M100/M200) remain deferred.
- The game shows the service destination even where the installed section ends first. The planner identifies the last playable station. The metro does not yet save a ride for later.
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

- **Flat tree silhouettes.** The 1.1.0 release uses crossed planes. Main refreshes nearby crowns and draws more distant trees in depth layers. Some transitions remain visible from a moving vehicle on line 13. Check [the matched foliage views](flora.md) on real phones and during season changes. The first [GPU measurements](daylight.md) cover fixed cameras on a Mac.

- The [shared depth diagnostic](solid.md#visible-depth-ties) found competing opaque panels on the Valmet. The [model repairs](model-surfaces.md) improved the gangway and three landmarks. Dashboard shimmer remains visible. Verify motion and draw order separately.

- Helsinki Central has a walkable yard. Commuter trains remain parked. The [rail corridor](rata.md) continues to Pasila, with some approximate viaducts and service tracks. Glass is an approximation, interior doors remain closed and station crowds circulate independently of the train schedule. Ordinary blocks now use seven Helsinki/Espoo architectural district profiles and façade relief (`src/residential/districts.ts`), HSY 2024 land cover and canopy-height scaling (`compiler/landcover.py`, #280), and 17+ multi-beat set-piece encounters (`src/hetki/setpieces.ts`, #281); a full city repack is still needed to bake the compiler-side HSY terrain and foundation updates into `web/city`. Busy street joins, angular shoreline edges and tree transitions remain visible. Light and precipitation are artistic interpretations.
- The high lighting pass approximates one mirrored plane for wet streets and one for the nearest tram. Pavement on steep slopes and the far car on a bend can reflect the wrong section of sky. Some decks and raised platforms still lack wet reflections.
- Four seasonal appearances are available independently of time. Adhesion, road treatment, snow depth, weather sounds and other physical responses remain incomplete.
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
