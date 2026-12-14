# Known issues and open checks

## Map and movement

- Lines 12 and 13 are playable in both directions. The rest of the atlas is for orientation. The [northern route guide](northbound.md) records current geometry, timetable and junction checks.
- Service times use one GTFS week. Segment timing, acceleration, gradients and speed limits include approximations. Reversing uses the same physical track and a restricted speed. Turnback for a new trip selects the opposite running path.
- [The grade audit](landings.md) tracks remaining outliers. Check the changing Nihti shoreline, recent fill, crossing materials, and multi-level approaches such as Fabianinkatu and Pengerkatu in the field.
- Off-route walking stops at unloaded cells, unsuitable surfaces and mapped obstructions. Collision is a height and occupancy model. Small street furniture, moving people and trams do not all block the player.
- The timetable still lacks enforced signals, depot runs and some conflicting moves. Road actors wait for trams and preserve their identities through tile changes. Off-camera traffic is simulated in a limited area. Long queues and sparse island buses remain. Passenger groups can overlap near doorways.
- An iPhone Air playtest of the public game reported both weak graphics and poor frame pacing. Reproduce in Safari and compare resolution, lighting, memory pressure and time spent loading. Emulated phone viewports on the M1 Max do not measure handheld performance.
- Bird mode suspends the journey. Low flights can clip small building details. Boarding thresholds and seat changes snap to position. Test the gamepad controls on physical hardware.

## Visual and platform work

- Helsinki Central has a walkable yard. Commuter trains remain parked. The [rail corridor](rata.md) continues to Pasila, with some approximate viaducts and service tracks. Glass is an approximation, interior doors remain closed and station crowds circulate independently of the train schedule. Generic buildings can still be repetitive. Busy street joins, angular shoreline edges and tree transitions remain visible. Light and precipitation are artistic interpretations.
- The high lighting pass approximates one mirrored plane for wet streets and one for the nearest tram. Pavement on steep slopes and the far car on a bend can reflect the wrong section of sky. Some decks and raised platforms still lack wet reflections.
- Four seasonal appearances are available independently of time. Adhesion, road treatment, snow depth, weather sounds and other physical responses remain incomplete.
- Cold shader and geometry work may stall a frame. Measure continuous turns and crossovers as well as standing views. A hidden WebKit run and emulated mobile view cannot establish Mac fullscreen performance, device heat, iOS memory use or gamepad feel.
- The Mac app is a local ad hoc signed build. The separate Metal studies are parked. Windows and Linux test packages have only had archive checks, with neither OS run locally. There is no installer or notarised game binary. The browser test edition is independent of the Mac client.
- Check every source and attribution obligation before distribution. The real aerial study, private identity guide and derived marks remain local.
