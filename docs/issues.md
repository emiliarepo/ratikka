# Known issues and open checks

## Map and movement

- [Central network](central.md) covers 1–13 and weekend 1T and 5T. Eight of the numbered lines and both weekend variants are in Beta. The atlas can include H and N services for reference. Review tight bends on 9 through Pasila, berth handoffs in the West Harbour and the wider centre-door step around the Käpylä curve.
- Service times use one GTFS week. Segment timing, acceleration, gradients and speed limits include approximations. Reversing uses the same physical track and a restricted speed. Turnback for a new trip selects the opposite running path.
- [The grade audit](landings.md) tracks remaining outliers. Check the changing Nihti shoreline, recent fill, crossing materials, and multi-level approaches such as Fabianinkatu and Pengerkatu in the field.
- Off-route walking stops at unloaded cells, unsuitable surfaces and mapped obstructions. Collision is a height and occupancy model. Small street furniture, moving people and trams do not all block the player.
- The timetable still lacks enforced signals, depot runs and some conflicting moves. Road actors wait for trams and preserve their identities through tile changes. Off-camera traffic is simulated in a limited area. Long queues and sparse island buses remain. Passenger groups can overlap near doorways.
- Mobile Safari returned to the loading screen at Ride startup and north of REDI on line 13. A separate launch crash was reported before a trip. Recheck both on a physical iPhone after [streaming the expanded city](memory.md#first-load-on-the-30-direction-city). The [mobile resource tests](memory.md) cover graphics interruptions and reduce retained allocations. The physical cause and sustained performance remain open.
- REDI has a rebuilt roof garden, street portals, original towers and an elevated traffic layer. The eastern copper seam has a regression test. Check distant glazing shimmer, the lower walks and bridge edges in motion.
- The [route table](roadmap.md#regular-routes-and-scenery) separates playable, locally built and lighter areas. Check narrow kerbs, shared platforms and through movements on 2 and 3. Verify weekend berth conflicts and the outer door gap on the tight Käpylä loop before extending service.
- Bird mode suspends the journey. Low flights can clip small building details. Boarding thresholds and seat changes snap to position. Test the gamepad controls on physical hardware.

## Terrain and building support

**Eastern line 12.** The terrain and buildings around the Yliskylä end have been reported as rough. Specific defects still need locating. Inspect both directions through the residential streets and terminus, using the [network review](roadmap.md#scenery-review-across-all-lines). Check pavement and cycleway ends against the [continuity plan](junctions.md#network-continuity-backlog).

**Lines 2 and 3.** Reported in passenger mode, pending reproduction. Start line 2 at Messukeskus toward Olympiaterminaali. Check for distorted terrain at spawn and along the departure. Inspect **Tripla’s eastern side** for a visible gap beneath the building. The previous west frontage repair covered a different location. Other buildings reportedly float along both lines 2 and 3.

For the next full review, log each affected tile, building ID and camera position. Compare matching cab, passenger and street views in both directions. Check for unsupported walls, abrupt slopes and cracks at tile joins. Verify that repairs keep the pavements walkable and preserve intentional openings under bridges, overhangs and raised entrances.

## Visual and platform work

- Helsinki Central has a walkable yard. Commuter trains remain parked. The [rail corridor](rata.md) continues to Pasila, with some approximate viaducts and service tracks. Glass is an approximation, interior doors remain closed and station crowds circulate independently of the train schedule. Generic buildings can still be repetitive. Busy street joins, angular shoreline edges and tree transitions remain visible. Light and precipitation are artistic interpretations.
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
