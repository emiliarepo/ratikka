# M300 passengers

Create one `createCarriage(quality, seed)` per occupied near train. Add its group beside the train under an identity transform. After updating the train, call `carriage.update(train, clock, doors, inside)` with weekly seconds and door openness from zero to one. Call `carriage.dispose()` when removing the train.

Light seats 16 riders and High seats 27. Three more stand beside the aisle. Both camera seats and their adjacent rows stay clear. Riders keep their places when doors open or the camera changes. The seed varies clothes, phones, poses and seat choices. Nobody boards or alights.

Each car follows the slope and heading between its first two right door sills. The shared pedestrian model supplies three poses per rider at construction. Each car blends its own poses using the clock, with a small phase shift as the doors open. The lighting stays constant in tunnels. Changing the seat pitch, cushion height or middle door position in the M300 model requires checking the layout here.

## Repeat the checks

After `npm run build`, run `node --test tests/metro-passengers.test.mjs tests/metro-m300.test.mjs`. With a compiled metro and Playwright installed, run `.venv/bin/python qa/metro_passengers.py`. Compare the seat, aisle, window and cab images in `.local/captures/metro-passengers/`. The fixture compares the final frames after one second at 15 and 60 Hz in both directions, at a station and in a tunnel.

The fixture subtracts renderer counters with riders hidden from the same view with riders visible. Seed 12 added one draw and 14,948 triangles on Light or 21,364 on High in the leading car views. The forward cab added zero. All four meshes together contain 57,960 or 93,484 triangles respectively and cost at most four draws per pass. Clothing changes the triangle count. These counts do not measure frame time.
