# Ilmala depot scenery

The local regional I/P overlay replaces six Helsinki building meshes at Veturitie 44 and 27. Talli occupies two meshes. The remaining four are Pendohalli, Vaunuhalli and wash halls 2 and 4. The Helsinki tile rings, base and top provide the footprint and N2000 elevations. The first regional preview uses municipal IDs, so the compiler reports missing buildings if a different inventory is supplied.

[OSM way 25542109](https://www.openstreetmap.org/way/25542109) bounds the service roads and fences. Their centre lines follow the local Helsinki PBF and sample the packed one-metre terrain triangles. Rail crossings through walls cut 4.9 m wide bays centred on the supplied tracks. The renderer aims for 7 m above each rail, capped below the roof. Only halls with openings lose the original building collision. Solid wall segments do not acquire individual walking collisions.

[Rautatietekniikka 2/2026, p. 16](https://bin.yhdistysavain.fi/1605615/8zmbQAZqtQ55Ei9b1li90e0OuM/Rautatietekniikka_2_2026_harva.pdf#page=16) describes the workshops. The [yard panorama](https://vaunut.org/kuva/171616) and [maintenance siding](https://vaunut.org/kuva/173903) provide context. Colours, glazing, framing, roof vents, service lane widths and fence construction are illustrative. No photo assets are included. This work does not change the passenger station.

## Local verification, 2026-12-21

Run pytest on tests/test_rail_depot.py. Supply the regional city directory and final rail lines to build_depot and attach its return value at paths.rata.depotScene. Pass a dedicated static Batch to depot and include it in the railway structures list. Merge both returned sets into the railway exclusions.

The initial scenic rail file gave 60 open wall sections, including 42 across the two Talli buildings. A Chromium WebGL render used the client createRata with streaming and temporary in-memory wiring. Repeat with a 52° vertical field of view at 920 × 530.

| View | Eye | Target |
| --- | --- | --- |
| Talli | −1050, 60, −4650 | −1100, 24, −4810 |
| Southern approach | −1000, 145, −4240 | −955, 22, −4670 |
| Door height | −1100, 25, −4700 | −1110, 26, −4820 |

These isolated railway renders omit city terrain, traffic and walking collisions. Recheck road edges, fence clearance, facade occlusion and final rail grades in the assembled city. The line 12 simulation matrix remains unverified here.
