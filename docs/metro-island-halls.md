# The western island platforms

The [western packs](metro-west.md) supply the island corners, entrances and bilingual names. The client fits the station furniture to those corners. All dimensions above the platform are estimates. The game uses a short escalator model at each transfer and keeps the original landing coordinates.

## Architectural references

[Länsimetro describes Lauttasaari / Drumsö](https://www.lansimetro.fi/en/stations/lauttasaari-station/) through the theme of snow and ice. Its [platform photograph](https://www.lansimetro.fi/wp/wp-content/uploads/2022/02/lauttasaari-asemalaituri.jpg) shows small pendant lights against a dark ceiling, pale wall panels and transverse lights over the boarding edge. The game varies the height and spacing of the pendants with a fixed pattern.

[Länsimetro describes Koivusaari / Björkholmen](https://www.lansimetro.fi/en/stations/koivusaari-station/) through the sea and whale baleen. The [platform photograph](https://www.lansimetro.fi/wp/wp-content/uploads/2022/02/koivusaari-asemalaituri.jpg) shows curved fins above the track and large circular lights. The game builds the fins from short facets and lights their front edges. The wooden boat shape belongs to the street entrance.

Both halls use original geometry and the existing procedural textures. No photographs are bundled. The centre has paired benches around vented cabinets, with an open stretch for performers. Direction signs use the ends of the loaded line. The amber boards show the destinations of the actual scheduled services.

## Replay

Run `npm ci` with the prepared city and both [western packs](metro-west.md#reproduce) available. Run `.venv/bin/python qa/metro_islands.py`. The replay opens the game in headless Chromium and passes each unpacked fixture directly to the metro service and renderer. It bypasses the selector and pack validator.

The check casts rays along both train envelopes, the boarding strips, the live display edges and the landings. It checks room for the central encounters and walks away from each landing. It compares camera positions at 15 and 60 Hz with a 5 cm tolerance. Inspect the 960 × 540 captures in `.local/captures/metro-islands` for the cab, saloon, open doors, signs, ceilings and exits. File names include the pack, quality, west-to-east station index, view, direction and step rate. Direction 0 faces east. The first pack also runs the line 12 walking check in both directions.
