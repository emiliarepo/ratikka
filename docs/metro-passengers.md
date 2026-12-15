# M300 passengers

Create one `createCarriage(quality, seed)` per occupied near train. Add its group beside the train under an identity transform. After updating the train, call `carriage.update(train, clock, doors, inside)` with weekly seconds and door openness from zero to one. Call `carriage.dispose()` when removing the train.

Light seats 16 riders and High seats 27. Three more stand beside the aisle. Both camera seats and their adjacent rows stay clear. Riders keep their places when doors open or the camera changes. The seed varies clothes, phones, poses and seat choices.

Each car follows the slope and heading between its first two right door sills. The shared pedestrian model supplies three poses per rider at construction. Each car blends its own poses using the clock, with a small phase shift as the doors open. The lighting stays constant in tunnels. Changing the seat pitch, cushion height or middle door position in the M300 model requires checking the layout here.

## Doorway passengers

Create one `createExchange(service, quality, seed)` from `src/metro/exchange/index.ts` per underground world. Add its group alongside the trains. After updating the models and camera, call `exchange.update(journey.clock, camera.position, nearCars)`. Supply each near train once with its model, direction and service frame, including the opposite track. Keep the same exchange through view changes, driver takeover and alighting. Call `exchange.dispose()` at teardown.

Each middle doorway has one extra standing passenger. A second person waits off to one side on the platform. When the doors reach 90% open, the first person steps out and moves to the vacant side. The other walks in after a short gap. Their clothes and reaction times depend on the seed. The two places beside each doorway can hold both passengers after an early close. Anyone already walking clears the threshold on the nearer side. Reopening resumes the interrupted exchange. Holding the doors does not repeat it.

The middle doors open on the right at both Kalasatama platforms. Waiting positions use the matching deck height. Crossing passengers follow the live M300 sill on the side specified by the stop. Those inside turn back to their usual aisle position as the doors close.

The four crossings leave the inner pair of doors free for the player's normal alighting position. These passengers use the platform crowd rig and impose no collision boundary on the player. They stay near the doors between calls. Train occupants persist while the run has a near model. Platform occupants persist for the life of the world. The exchange samples actual door movement, so a newly started trip with doors already open begins its own exchange.

## Repeat the checks

After `npm run build`, run `node --test tests/metro-passengers.test.mjs tests/metro-m300.test.mjs`. With a compiled metro and Playwright installed, run `.venv/bin/python qa/metro_passengers.py`. Compare the seat, aisle, window and cab images in `.local/captures/metro-passengers/`. The fixture compares the final frames after one second at 15 and 60 Hz in both directions, at a station and in a tunnel.

The fixture subtracts renderer counters with riders hidden from the same view with riders visible. Seed 12 added one draw and 14,948 triangles on Light or 21,364 on High in the leading car views. The forward cab added zero. All four meshes together contain 57,960 or 93,484 triangles respectively and cost at most four draws per pass. Clothing changes the triangle count. These counts do not measure frame time.

With both local packs present, run `node --test tests/metro-exchange.test.mjs` and `.venv/bin/python qa/metro_exchange.py`. The latter samples the two walking paths against station obstacles and checks the platform anchors against the real sills at every stop. It isolates one exchange in the underground world at the second stop in each direction. Compare the platform and aisle views in `.local/captures/metro-exchange/` at arrival, 3.2, 6.4 and 8 seconds. Quality 0 is Light and 1 is High.

The 64 paired images matched at 15 and 60 Hz with seed 12. One near train and both platform groups added two draws and 19,442–20,492 triangles on Light or three draws and 27,836–29,336 triangles on High. The exchange shares its batches between trains. Counts exclude seated riders, other platform crowds and trains.

With the seven-stop pack under `.local/metro-daylight/`, run `.venv/bin/python qa/metro_exchange.py metro-daylight`. The fixture checks the crowds against the deck edges and furniture for 90 seconds at Sörnäinen and Kalasatama. It captures both stations in each direction. The filenames include the station ID. In a local run with the two station models and temporary host wiring, all 64 pairs matched. The isolated exchange added two draws and 19,652 to 20,352 triangles on Light or three draws and 28,136 to 29,136 triangles on High.
