# Laajasalo Church from line 12

The passenger window near Yliskylän keskusta looks across the road to the west wall of Laajasalo Church. Trees hide part of the nave. The separate bell tower rises above them. The cab approach and the platform behind the shopping centre offer shorter glimpses.

## Local model

Register `createLaajasalo(quality)` from `src/landmarks/laajasalo/index.ts` with its exported `anchor`. Use the usual civic group, update and dispose hooks. Keep `replacedIds` empty. The municipal building supplies the roof, walls, door and ground contact. The added mesh draws the copper screen, glazed corners, timber mullions and detached tower. It adds no collision or path data.

Helsinki's building register identifies Reposalmentie 13 as RATU 47525, packed as `b741227` in tile `31_-5`. The municipal LoD2 vertices give the west screen top at 23.27 m N2000, the adjoining hall at 20.17 m and the lower wing near 12 m. The screen projects about a metre to cover the irregular stock frontage. The [OpenStreetMap tower footprint](https://www.openstreetmap.org/way/1444475007) comes from the local extract, © OpenStreetMap contributors, ODbL. The 26.82 m tower crown is an estimate based on the [published elevation](https://puuinfo.fi/wp-content/uploads/2020/07/laajasalojulkisivu500.jpg). [Puuinfo's photographs and project description](https://puuinfo.fi/arkkitehtuuri/public-buildings/laajasalo-church/?lang=en) informed the materials and openings. The louvers, pane divisions and night lighting are interpretations. The rear parish wing and low sacristy retain stock finishes.

## Reproduce the views

Build the client and run `node --test tests/laajasalo.test.mjs`. With the city installed, run `.venv/bin/python qa/laajasalo.py` with the production landmark registry. The close camera checks for exactly one visible church. It aims the cab, passenger and walking cameras toward the church on both approaches and samples the same 2/15 second movement at 15 and 60 Hz. It saves the first and last frames under `.local/captures/laajasalo`. The phone preset uses desktop Chromium with touch emulation. These samples check visibility and WebGL errors. Use a physical phone for performance measurements.

At the upper rim the copper cladding and cap meet at 26.4 m. The former 30 cm overlap covered 1.52 m² across two sides of the tower. Run `node qa/overlaps.mjs laajasalo` for the detailed model or `node --test tests/overlaps.test.mjs` for all three detail levels.
