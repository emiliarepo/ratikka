# Kampin keskus

Local branch, 14 December 2026. The owner requested the Kamppi shopping centre and asked to leave this first version as it stands. Check both tram approaches, the shop windows, the walk under the canopies, the night entrance and the roof from Bird. Integration into main and the public edition are separate steps.

## Fit and registration

Import `createKamppi` and `replacedIds` from [the entry point](../src/landmarks/kamppi/index.ts) in the southern landmark layer. Spread the IDs into `southIds` before building the street and skyline. Register at (−728, 83), radius 1450 m, with `createKamppi(mobile ? 0 : quality)`, `update(ctx.night, ctx.clock)` and the normal site disposal. Keep the existing compiled walls and ground.

One municipal record, **b739782**, contains both wings. The registry gives RATU 47550, VTJ-PRT 103055979D, Urho Kekkosen katu 3, WFS 33260. The [centre's visitor address](https://www.kamppihelsinki.fi/en/arrival) is Urho Kekkosen katu 1. The adjacent terminal pavilion b831733, kiosk b786015 and Scandic Simonkenttä b740374 retain their own models. The large rounded corner across the lane belongs to the hotel. Kamppi has three smaller curved profiles above its brick offices.

The [City of Helsinki survey](helsinki-sources.md) and untextured 3D tiles are from Helsinki Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The standard building match requires a one-to-one correspondence. Here two separate 3D objects share the same register identifiers. The model uses rounded dimensions from both meshes.

- [Tile 15/18653/9484](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/15/18653/9484.glb), BID_efc2530d-167d-4b77-bf51-94a81e49169b, covers the square. The main gallery, upper roof and tower reach 38.1, 44.4 and 50.2 m N2000.
- [Tile 15/18653/9485](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/15/18653/9485.glb), BID_ea5a57c8-714e-40ce-a560-6df574c06616, covers the shops, flats and offices to the west. The courts sit at about 25.14 m and the highest roof is about 48 m.
- The local origin is E 25496317.73, N 6673002.10 m in EPSG:3879. Subtract the city origin and reverse northing for game coordinates (−682.27, −2.10). Yaw is atan2(44.48, 65.88). Positive u faces Narinkkatori and positive v faces Urho Kekkosen katu.

[Archinfo's gallery and aerial view](https://www.finnisharchitecture.fi/projects/kamppi-shopping-centre-and-public-transport-terminal) informed the stepped blocks, balcony rhythm and long steel canopy. Compared the [tram curve](https://commons.wikimedia.org/wiki/File:Streetcar_curve_by_Kamppi_mall_(43696150525).jpg), [brick offices](https://commons.wikimedia.org/wiki/File:Urho_Kekkosen_katu.jpg), [square façade](https://commons.wikimedia.org/wiki/File:Diagonal_view_of_Narinkkatori_with_Kamppi_Center_on_a_sunny_afternoon_in_May_2024.jpg) and [night doors](https://commons.wikimedia.org/wiki/File:Entrance_to_Kamppi_Center_on_an_evening_in_February_2025.jpg). The image search was rate limited and thumbnail requests failed with HTTP 403. The originals were available directly. All geometry, lettering and colours are procedural. No photographic or advertising assets ship.

## Local checks

Run `npm run build`, `npm run typecheck` and `node --test tests/kamppi.test.mjs`. All four [tests](../tests/kamppi.test.mjs) passed with the ten-direction city. The optional wall test needs cells −4/0, −4/−1 and −5/0. Five walks in both directions at 15 and 60 simulated steps per second stayed open. Walkers stopped at all five closed entrances. The local geometry audit found no overlapping axis-aligned coplanar triangles above 0.0001 m². Projecting each triangle with a vertex below 26 m onto the plan and comparing with the graded centrelines for 5, 5T, 7 and 9 gave a minimum horizontal gap of 6.435 m.

Both presets use three opaque meshes, without textures or a reflection pass. The clock moves eight vertices once a minute. These are geometry counts, excluding GPU driver allocations and the rest of the city.

| Detail | Triangles | Buffer bytes |
| --- | ---: | ---: |
| 0 | 7,336 | 388,272 |
| 1 and above | 9,742 | 518,772 |

Run [the WebGL review](../qa/kamppi.py) with `python3 qa/kamppi.py` or add `--paths path/to/paths.rc` for line 7 poses when using the smaller city. The local run used the graded 30-direction path file for camera and tram placement, with the ten-direction city's terrain, decorations and neighbours. The review uses the existing street and rail scenery with a single posed tram. Chromium 160 with ANGLE Metal on an Apple M1 Max rendered ten 1200 × 740 frames at detail 1. Both cab approaches show the entrance, both side windows show the shops, the tower stands out across the square and the lettering is visible at night. The seat frames cut into the edges of the views. A tree partially screens the rear balconies. The shop displays are simple, the recessed entries still have patches of green ground, and canopy stays cross the lettering at some angles. Bird's standard roof query still uses the city's generic top of 42.69 m, so very low flights can intersect higher details. No physical phone or performance trial.

## SHA-256 inputs

| Input | SHA-256 |
| --- | --- |
| Kaari Helsinki normalized buildings | `77334edb8c6cd44a86c6d95048b328a16204ec3caac0746e659aa075fc994471` |
| Helsinki LoD2 15/18653/9484 | `48bbb77653e8da9538be1c6a6e03a1915a8fb300ab122d3fd2eea4884fdbdbe7` |
| Helsinki LoD2 15/18653/9485 | `03416d96486ef8fd300cadc0e116964e2b95a7d1f5ef7fdd0ba0823017c39aa1` |
| Local network legs paths.rc | `5f73f90ba79d7df9bb6042faa726d65e241a628283a5486ebc1cfbccca2cca77` |
| Local city −4/0 | `578bdd62a1b8fd95dbc448435732d4ba143c79cb238a8c89446fcfef31178ed1` |
| Local city −4/−1 | `ace0011308d774644a41c9dec3095e3ea63cd4c1978d1575976300df8d2e7f22` |
| Local city −5/0 | `8cf95d805b01cb02c682b442e2c0764e699b636db2f781747cad3b6d0c604206` |
