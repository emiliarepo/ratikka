# Eduskuntatalo on Arkadianmäki

Local integration candidate, 14 December 2026. The request covers Parliament House at Mannerheimintie 30. The acceptance views are the roofline, colonnade and foot of the stairs from both tram directions, plus an unobstructed walk across the frontage and up to the doors. The host registration and public edition are separate work.

## Integration

Use the exports of [the landmark](../src/landmarks/eduskunta/index.ts). Register `replacedIds` before the ordinary building and horizon meshes are built. Only `b739664` belongs to this kit. Its register polygon includes the two low wings. Retain its collision walls, the adjoining buildings, trees, paths, lawn and road.

Add `createEduskunta(quality).group` to the landmark layer, call the returned `update(night, clockSeconds)` with the normal night fraction and dispose the instance on removal. Import `eduskuntaSurface` from [ground.ts](../src/landmarks/eduskunta/ground.ts) for the final dry ground query after the existing wall and terrain checks. This entry point has no Three.js dependency. It preserves blocked points and unrelated surfaces. No change to a transport alignment or the compiled tile is required.

The two presets use three indexed meshes each, with shared stone, glass and lit-window batches and no texture downloads. The local geometry totals below count position, colour, normal and index arrays. They exclude driver allocations and the rest of the city.

| Preset | Triangles | Buffer bytes |
| --- | ---: | ---: |
| 0 | 10,720 | 855,744 |
| 1 and above | 30,298 | 2,394,852 |

## Survey and interpretation

The [Helsinki register and LoD2 inventory](helsinki-sources.md) gives the source conventions and attribution to the City of Helsinki, Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The register record is `Rakennukset_alue_rekisteritiedot.33304`, source ID 739664, RATU 2736, VTJ-PRT 1031902037. Its correspondence code 3 excludes it from the usual one-to-one roof match. The local generic extrusion ended at 36.5 m N2000. Matching the identifiers and outline to [Helsinki 3D tile 15/18653/9484](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/15/18653/9484.glb) identified `BID_31acb401-f0ce-43c6-aed2-167cbed5d05e`. The model uses rounded measurements from that building, with a new procedural exterior.

The centre of the register frontage is E 25496305.47, N 6673308.17 m in EPSG:3879. After subtracting the city origin and reversing northing, the group is at `(-694.53, 0, -308.17)` with yaw `atan2(.955, -.296)`. Local `u` points towards Eduskuntapuisto and `v` towards Mannerheimintie. Dimensions are in metres and heights are N2000. The lower terraces reach 18.5 and 20.0. The main roof reaches 44.4, its parapet 45.4 and the chamber lantern 48.1. The inner courts are open.

[Parliament's description](https://www.parliament.fi/fi/vieraile-ja-osallistu/eduskuntatalo) identifies Sirén's Kalvola granite façade and stylised Corinthian columns. The [Library of Parliament](https://www.kirjastot.fi/kysy/eduskuntatalon-mannerheimintien-julkisivun-portaikon-portaiden) gives 14 columns, a 4.28 m circumference and 46 steps. The [visitor guide](https://www.eduskunta.fi/fi/vieraile-ja-osallistu/vieraile-eduskunnassa/ohjeita-vierailijoille/sanakartta-eduskuntatalosta) puts entrance A on step 16. The shafts taper from a radius of 4.28 / (2π) and the columns run 17 m from landing to soffit.

The three runs follow [lower](https://www.openstreetmap.org/way/1006919263), [middle](https://www.openstreetmap.org/way/1006919255) and [upper](https://www.openstreetmap.org/way/1006919253) stair ways and landing areas 1006957486 and 1006957490. The [front footway](https://www.openstreetmap.org/way/27558094) and [private road](https://www.openstreetmap.org/way/80722636) remain open. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL, via the [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/).

The 24/6 split above the first landing, risers, flight widths, handrails and individual openings are visual estimates. The lower nosing is set back from the mapped stair centreline endpoint to clear the entire transverse footway. The upper flight ends outside the closed register wall. The treads and walking query use the same dimensions.

| Flight | Steps | Width | First to last nosing, v | Last tread, y |
| --- | ---: | ---: | ---: | ---: |
| Lower to the side doors | 16 | 68.8 | 18.76 to 13.97 | 15.4 |
| Middle | 24 | 51.2 | 12.16 to 3.80 | 18.55 |
| Upper to the colonnade | 6 | 51.2 | 2.14 to 0.72 | 19.4 |

Across the main treads the smallest sampled clearance above the local 1 m and 2 m terrain grids was 0.18 m and 0.08 m respectively. The 4 m distant grid can cover part of the lowest two risers by up to 0.15 m. The nearby footway and walking heights use the 1 m grid. Keeping the lower flight at street level takes priority over raising it for the distant grid.

Photo references informed proportions, tone and ornament. No image pixels are included. The [oblique façade](https://commons.wikimedia.org/wiki/File:Eduskuntatalo_20211025.jpg), [raised front view](https://commons.wikimedia.org/wiki/File:Eduskuntatalo_2_2020-03-23.jpg) and [capitals](https://commons.wikimedia.org/wiki/File:Eduskuntatalon_kapiteelit.jpg) were checked against the geometry. The first image lookup was rate-limited. The originals were available directly.

## Repeatable checks

    npm run build
    npm run typecheck
    node --test --test-concurrency=1 tests/eduskunta.test.mjs

The [tests](../tests/eduskunta.test.mjs) cast rays at all 46 steps, the two side doors, the shafts and the bays. They check bounds, lighting, disposal, finite vertices, duplicate triangles and collapsed faces. With tile `-4_-2` available, the last test additionally exercises the normal wall sweep, the full front footway, both landings and return walks at 1.76 and 4.67 m/s at 15 and 60 Hz. These are simulation intervals. The local ten-direction fixture passed all five tests. A separate local projection check found zero overlapping pairs of axis-aligned triangles above 0.0001 m² in the detailed mesh.

For the visual check use [the stage](../qa/stage.py) with the regular city, decoration and replacement hooks, 1420 × 860, clear summer weather. The coordinates here are local `(u, y, v)`. Transform eye and target with the group matrix. The lens is vertical field of view in degrees.

| View | Eye | Target | Lens | Hour |
| --- | --- | --- | ---: | ---: |
| Across the tracks | 0, 11.02, 62 | 0, 25.9, 0 | 49 | 11 |
| Foot of stairs | 4.7, 14.1, 21 | 3.1, 19.5, 2 | 58 | 10.6 |
| First landing | −7.55, 17.05, 13 | −4, 28, −1 | 71 | 13 |
| South and north edges | ±52, 13.3, 25 | ±13, 21, 0 | 59 | 13 |
| Roof | −95, 83, −119 | 0, 24, −22 | 45 | 17 |
| Night | 22, 11.15, 61 | 0, 25, 0 | 52 | 0.12 |

For the tram checks, the local ten-direction city supplies the terrain. Use the provisional 4/10 alignments with their local terrain profiles smoothed at 4 m. The closest stations to the frontage centre were 2705.73 m on 4-0, 5241.97 on 4-1, 1747.93 on 10-0 and 5064.42 on 10-1. Set the car 80 m before this point northbound or 75 m before it southbound. Use `cameraInCar` in the cab at 12.5 h with yaw +0.51 or −0.51, pitch 0.1 and lens 67°. For passenger views use 14 m before the centre, saloon seat 16 or 19, yaw +0.38 or −0.38, pitch 0.27 and lens 63° at 11 h. These local checks do not cover a full 4/10 service bake.

### Render findings

The local WebGL 2 check ran in Chromium 160 on ANGLE Metal, Apple M1 Max. For the track and wire layers the test used the ten-direction city's matching contact module. The older host only enumerates six directions and could not construct those wires. Neither host was edited. Both track directions showed the broad first flight above the lawn and the recessed colonnade through the saloon windows. The cab pillars and roadside trees screen portions on approach, and a traction pole briefly crosses the southbound window. Fine steps still merge at oblique angles. The backs, courts and capital carvings are simplified. Interior rooms and public entry are outside this exterior model.

At the fixed passenger camera positions a diagnostic toggled only the landmark materials between less and less-or-equal depth tests. On the detailed preset 13 pixels per view changed by more than 32 in any colour channel. At the foot of the stairs the count was zero. This measures sensitivity to depth ties, not flicker during motion.

## Source fingerprints

SHA-256 of the inputs inspected for this fit. The city tile is a QA fixture only.

| Input | SHA-256 |
| --- | --- |
| Kaari normalized Helsinki buildings | `77334edb8c6cd44a86c6d95048b328a16204ec3caac0746e659aa075fc994471` |
| Helsinki LoD2 GLB | `48bbb77653e8da9538be1c6a6e03a1915a8fb300ab122d3fd2eea4884fdbdbe7` |
| Kaari Helsinki terrain | `e020c7bc302065ad80a35f1408c74a5c8e86b02756e8dfef6bdaba49a518ed23` |
| Helsinki OSM PBF | `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09` |
| Kaari OSM features | `939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2` |
| Rail routes | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |
| Southern city tile −4, −2 | `ec729ffdca7b3b1221f5598cbd6c59121c8ac25142eb09c809175bce960de79a` |
| Oblique façade | `a4509f69477e231152b9ea21a2ee22c41c0dced5ce27d09f431387726ccd1746` |
| Raised front view | `ff9096aa2eb915666f0bf97077e57c90fe4e0775f27d72839f954914642d3b6d` |
| Capital detail | `5595036f814917710e554d634f8a14c38c09ffc8796f4b233b709e016e1cb385` |
