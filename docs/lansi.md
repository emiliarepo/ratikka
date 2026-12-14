# Länsiterminaali 2

Local implementation and review, 14 December 2026. The requested common landmark for 7, 9, 1T and 5T replaces the generic terminal and passenger bridges. Acceptance covers both platform approaches, the door banks on foot, the side streets and the open lanes under the raised hall. Host integration, a new city bake and the public edition remain separate.

## Integration

- Add `replacedIds` from [the entry point](../src/landmarks/lansi/index.ts) to the shared street and skyline replacements. Register `createLansi(quality)` near (−1712.7, 2186.3). Allow for the northern end of the east gallery, 533 m from the entrance. Attach `group`, call `update(night, clockSeconds)` with night in 0…1, detach and call `dispose()` on retirement.
- Use the exported `blocks(x,z,y)` at walking height for the shelter legs, wing corners, piers and enclosed cores. It works independently of the visible meshes. Before `compile_walls` in the wall compiler, import `lansi` from the compiler package and apply `overrides.update(lansi.wall_overrides())`. The [override](../compiler/lansi.py) breaks up the east gallery’s continuous ground wall. Older tiles still obstruct the crossing service roads. Rebuild the affected wall tiles together.
- Build the TypeScript with `npm run build` and run `node --test --test-concurrency=1 tests/lansi.test.mjs`. The local terrain test skips without the southern tiles. It substitutes the new wall polygons in memory so the original city remains untouched.

## Survey and interpretation

[Helsinki’s building register and 3D model](helsinki-sources.md), City of Helsinki, CC BY 4.0, supply the plan and roof controls. The 2016 register entry at Tyynenmerenkatu 14 is `b794282`, RATU 63967, VTJ 103542276D, `BID_262dca78-f8e5-4d82-9b2f-4efb11b467fc`. Its 148 source triangles include the west gallery. The separate `b794284` shell follows the east quay from the older terminal, through two bends, to the far berth. Both IDs are retained for inspection.

The entrance centre is E 25495287.30, N 6670813.70 in EPSG:3879. In [the site frame](../src/landmarks/lansi/site.ts), rotate (u,v) by 0.4904 radians in game (x,z) then add the entrance. Positive u runs left from the arriving tram and positive v heads out to sea. Heights are N2000 metres. The entrance spans 29.97 m. The low roof is at 19.62 m. Its recessed rim rises to 25.63 m at v 58.46. The crown reaches 26.56 m at v 70.55. The 11.59 m soffit clears the traffic lanes. The panorama curves from v 115.4 to v 132.1. The west bridge spans v 64.50…214.94 at 17.14 m roof height, the east one v −524.9…208.9 with several different roof heights. The model averages small asymmetries and simplifies the northern plant rooms.

[Tuomas Silvennoinen’s plans, section and photographs in Betoni 3/2017, pp. 10–19](https://betoni.com/wp-content/uploads/2017/10/BET1703_10-19.pdf) and the [architectural project record](https://www.finnisharchitecture.fi/projects/west-terminal-ii) informed the overhang, curved haunch, silver seams, gills and night lighting. The [tram approach](https://commons.wikimedia.org/wiki/File:Tyynenmerenkatu%2C_West_Terminal_2_in_Helsinki%2C_Finland%2C_2019.jpg), [summer glazing](https://commons.wikimedia.org/wiki/File:L%C3%A4nsiterminaali_T2_in_J%C3%A4tk%C3%A4saari%2C_Helsinki%2C_Finland%2C_2022_June.jpg), [entrance lettering](https://commons.wikimedia.org/wiki/File:Entrance_to_L%C3%A4nsiterminaali_2.jpg), [winter taxi rank](https://commons.wikimedia.org/wiki/File:West_terminal_2%2C_Helsinki%2C_20250204_-_03.jpg) and [seaward face](https://commons.wikimedia.org/wiki/File:Ferry_terminal_T2_in_Helsinki%2C_Finland%3B_2022_June_%2802%29.jpg) were visual references. Commons thumbnails returned HTTP 403. The originals loaded. No reference images or textures ship. The 12.5 m canopy projection, glass rake, trestle spacing, leg and lift footprints, façade colours and lighting are estimates. Reflections, escalators and interior lights use a view-dependent opaque shader. The terminal has no playable interior.

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The west and east gallery axes follow w1042595434 and w1042595440. The taxi shelter follows w1042595442. Approach controls come from platforms w969241405 and w969241404 and door paths w487351521 and w1042595433. Roads w903322327/329/331/333/335/338 and w1022886802/804 constrain the supports.

### Input SHA-256

| Cached input | Digest |
| --- | --- |
| kaari/helsinki/normalized/buildings.geojson | `77334edb8c6cd44a86c6d95048b328a16204ec3caac0746e659aa075fc994471` |
| kaari/helsinki/normalized/buildings_lod2.npz | `433f8b581347766cb8fd5c1b7762a6b71a5d77fe39148953f5b17b101b7d3e81` |
| kaari/osm/features.jsonl | `939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2` |
| rails/tracks.geojson | `dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a` |
| rails/routes.json | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |
| Betoni, original PDF | `fd61eee49bb618218259eda31697ec7514977cf1a3305e850519ff1d06ddf1d2` |
| Tram approach | `d39f378fea9fe77b83e3a4fed873b0a763cb58e0cfeac64ef8c6b17a91971cf7` |
| Summer glazing | `bd60aab6de7a84c733f37d80e2446263d6ba9065780e75e8510bce38670aaa5a` |
| Entrance lettering | `7fa72f936407e805731de3ff0e9809d07fde319afac23261ed021d389b7f5081` |
| Winter taxi rank | `1f0f40b9b3c520ebd79e3234d26211e1f44d7c07eaedd64fdb8efe9f6d4ac813` |
| Seaward face | `0fed42fbb97304e7ed8d1dc1088e49c2ade7b7ac7de29db4e01351bc364c7f7a` |

## Local checks and limits

The southern ten-direction city at revision 7aa7767 supplied the terrain and surrounding meshes. The WebGL 2 fixture used Chromium on Metal, the production CityView, sky and Fleet, and the newer ysi and viikonloppu solves. It sampled the track at 0.5 m, draped temporary rail pairs and simple platform strips on the existing terrain, and used the actual solved stop centres. This is a geometry fixture. Final grades, stop furniture, wires, crowding and departures need the new bake.

| Stop | Directed solves | Approximate centre (x,z) | Cab sightline |
| --- | --- | --- | --- |
| H0238 | 7-1, 1T-1, 9-0, 5T-0 | (−1671.61, 2107.53) | Towards the glass entrance |
| H0239 | 9-1, 5T-1, 7-0, 1T-0 | (−1655.34, 2083.56) | Away after the loop |

Cab and saloon frames used 1040 × 632 and 62° vertical field. Use the stop centres, 1T-1 at −170 m and 5T-1 at −65 m from the stop. At 10 m/s the 15 and 60 Hz runs checked each centre and both ±1.5 m offsets across the local solves. All 72,816 samples cleared the model. The least sampled centre distance to a local bounding rectangle of a triangle reaching below 8 m was 22.10 m. This conservative plan measurement excludes the rest of the city. Both directions of the two platform walks and eight service paths ran at 3 m/s, 15 and 60 Hz. All 31,620 steps passed with the wall substitution. The largest terrain step was 0.0088 m.

Repeat the other views at 1280 × 760 in local (u, N2000 height, v), clear summer at 15 h unless indicated.

| View | Eye | Aim | Vertical field |
| --- | --- | --- | --- |
| Arrival | (−0.855,5.75,−88.84) | (0,9,0) | 44° |
| Door lettering | (−11,5.55,−13) | (1,6.6,0) | 60° |
| Taxi | (26,5.4,−20) | (5,8,2) | 63° |
| West | (−52,5.5,−35) | (−5,9,7) | 48° |
| East | (67,8,−39) | (14,9,40) | 50° |
| Wing at 16 h | (−29,5,12) | (−19,12,72) | 48° |
| Under the wing | (−35,5,73) | (−31,11,113) | 57° |
| Seaward | (0,8,165) | (0,14,115) | 51° |
| Autumn clouds at 22.4 h | (9,5.4,−35) | (0,10,0) | 54° |

The model has three opaque batches plus one local 1024 × 512 sign atlas. Including lettering, quality 0 has 4,054 triangles and quality 1 or 2 has 8,686. The three opaque buffers total 232,500 and 484,068 bytes respectively. These are geometry counts. No frame rate was measured. Two mapped lindens (n9597071607/608) partly hide T2 from H0238. The paving still changes abruptly near the door bank. The gallery ends and harbour apron remain sparse and a separate generic elevated strip (b873842) is visible beyond the rear lanes. The new landmark leaves those surrounding features in place.
