# Finlandia Hall from the tram

Local integration candidate, 14 December 2026. A preliminary check of the surveyed paths, building outlines, terrain and approximate tree crowns found sightlines to the upper roof on 4, 10, 1, 1T and 2. At 4-0 distance 3085.7 m the north ridge was about 118 m from the tram, almost directly to the right. The reverse view at 4-1 distance 4858 m was about 121 m to the left. The Opera House is outside this change.

## Registration and geometry

Use [createFinlandia](../src/landmarks/finlandia/index.ts) in the southern landmark layer at (-690, -670), radius 1600 m. Pass zero on mobile and the usual quality elsewhere. Call update with the night fraction and dispose on retirement. Include the exported replacedIds in southIds before building the street and skyline. Only b739694 is replaced. Retain the compiled terrain and both cells' collision walls. No ground or compiler override is needed.

[Helsinki municipal register and LoD2 data](helsinki-sources.md) © City of Helsinki, Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The record at Mannerheimintie 13e is RATU 3034, VTJ-PRT 1032092665, BID_a1212feb-336e-4d01-a439-dada4d89d759. The model uses rounded measurements and a new procedural skin. Coordinates are east and south from E 25496310 N 6673670 in EPSG:3879. The low roof is 16.86 m N2000, the northern terrace 18.85, the chamber 20.05 and the folded auditorium ridge 34.68 to 35.60.

The [Alvar Aalto Foundation’s photographs and elevations](https://www.alvaraalto.fi/en/architecture/finlandia-hall/) informed the fan, bay stair profile and concave congress windows. [Finlandia Hall’s architectural account](https://www.finlandiatalo.fi/en/finlandia-hall/architechture-design/) informed the marble and dark granite palette. Window spacing, stair projections, panel seams, glass and lighting are estimates. No images or source meshes ship with this model.

Both presets use two indexed meshes, no textures or local light sources. Preset zero keeps the silhouette and window rows with 2,225 triangles and 176,898 bytes of geometry arrays. Higher settings use 4,529 triangles and 358,554 bytes, including relief on the bay and finer seams.

## Verification

Run the following with a local city fixture. The last of the [three tests](../tests/finlandia.test.mjs) needs tiles -4_-4 and -4_-3. The [camera check](../qa/finlandia.py) accepts a separate surveyed paths.rc when the local city lacks 4 and 10.

    npm run build
    npm run typecheck
    node --test tests/finlandia.test.mjs
    python3 qa/finlandia.py .local/dev/network/legs/paths.rc

All three tests passed, including 90 eye-height probes around the 30 wall segments. The local WebGL 2 pass used Chromium 160 on ANGLE Metal with the ten-direction city, static decoration and X54 gameplay cameras on the surveyed routes. The isolated check registered the building before loading the city. It omitted the service simulation and track and wire layers.

| Camera | Centre in m | Observation |
| --- | ---: | --- |
| 4-0 cab | 2880 | The ridge appears above the grassy bank beside a conifer. |
| 4-1 cab | 4832 | The fan and horizontal windows show left of the cab pillar. |
| 10-0 seat 19 | 2112 | A gap in the crowns frames the fan and two window strips. |
| 10-1 seat 16 | 4696 | Trees screen most of the front. Part of the roof remains visible. |

The initial bay view was partly screened by trees. The night view showed the lit foyer but its eye was below the park terrain. The script now raises these two inspection cameras to 34 m and 11.65 m respectively. Those revised heights await visual review. Physical phone play and the integrated service remain untested here.

## SHA-256 inputs

| Local source or fixture | SHA-256 |
| --- | --- |
| Kaari buildings.geojson | 77334edb8c6cd44a86c6d95048b328a16204ec3caac0746e659aa075fc994471 |
| Kaari buildings_lod2.npz | 433f8b581347766cb8fd5c1b7762a6b71a5d77fe39148953f5b17b101b7d3e81 |
| Surveyed paths.rc | 5f73f90ba79d7df9bb6042faa726d65e241a628283a5486ebc1cfbccca2cca77 |
| Tile -4_-4 | f13ae42d6a9b7ba72669b9037d530c50155429d9e08a55695da4117e52ce0be8 |
| Tile -4_-3 | 5fd13488bba441834cab126af179235382c6a978f0c9b63b258f9d7ade7d492a |
