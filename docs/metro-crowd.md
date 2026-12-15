# Metro platform crowds

Call `createCrowd(stations, interiors.obstacles, quality, seed)` once per trip. Add its `group` to the station scene. Pass the same seed when changing quality. The cast stays fixed through camera changes and seeks.

Call `update({clock, eye, inside, stops, audio})` after positioning the camera. Use absolute service seconds for `clock` and world coordinates for `eye`. Set `inside` on board the train to damp the music. Each stop supplies a station ID, direction 0 east or 1 west, seconds until departure and door openness between zero and one. Negative seconds mean the train has left. Waiting groups turn towards their own train. They leave the boarding strip clear and stay on the platform.

Pass the shared Web Audio context and master bus as `audio: {context, bus}`. Omitting audio or calling `silence()` disconnects the instruments immediately. Call `dispose()` on unload.

Each side has up to twelve groups beside door positions, four walkers and one encounter. Light drops the third member of each group and one walker. Each side uses three instanced meshes. The hall visibility limits match the station renderer.

At Kalasatama each direction has its own deck and A landing. Walkers follow a line 2.45 m from the track edge. Waiting groups and encounters share the rear strip between benches. Pass both decks' obstacles to the crowd. At Sörnäinen the cast uses the existing island layout. A body within 40 cm of the walking camera disappears until the player steps clear. This leaves sound and movement on the same clock.

A seeded draw can leave a side quiet. Otherwise the encounter repeats on a 90-second cycle with a fixed offset. Friends meet, give directions, take a selfie, check a map, drink coffee or wave goodbye. Individuals check a watch or stretch. Guitar and accordion players perform original synthesized phrases. The nearest audible performer feeds the master bus within 19 metres.

## Repeat the checks

1. Run `npm ci` and `node --test tests/metro-crowd.test.mjs`. The tests cover directions, clearance, encounter variety, train response, seeks, culling and cleanup.
2. With the prepared pack at `.local/metro/metro.rc`, run `.venv/bin/python qa/metro_crowd.py`. Headless Chromium checks crowd separation against the station obstacles and compares paired 15 and 60 Hz frames. A muted analyser checks both instruments, distance cutoff and removal of the audio bus.
3. Inspect `.local/captures/metro-crowd/`. Filenames include quality, direction, station ID, view and step rate. The suffix `_0` marks the first frame. The other frame is one second later. The views show waiting, a nearby encounter, the open M300 doorway and departure. Seed 15 puts a reunion at Kamppi westbound and both instruments at Helsingin yliopisto.
