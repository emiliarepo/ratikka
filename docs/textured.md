# Helsinki textured buildings

The [city's textured LoD2 catalogue entry](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457)
specifies open access, ETRS-GK25, N2000 and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Keep visible attribution, source and licence links and describe modifications when distributing. Suggested credit follows.

> Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected buildings, transformed coordinates and converted geometry and textures.

## Rebuild

From the repository root with Node 20 and the project Python environment, run

```sh
cache=.local/sources/textured
mkdir -p "$cache"
.venv/bin/python -m pip install --target "$cache/deps" DracoPy==2.2.0
npm install --prefix "$cache" --ignore-scripts --no-audit --no-fund three@0.180.0
.venv/bin/python sources/textured/extract.py
```

The Python environment also needs requests, numpy, pyproj and Pillow. No credentials, Cesium ion subscription or running browser are needed. All downloads and results stay in the ignored cache. The test cache including dependencies and investigation files was about 62 MiB.

| Building | RATU / GLB | Textured / total triangles | N2000 min–max (m) |
| --- | --- | ---: | ---: |
| Helsinki Central Station | 324.glb | 3543 / 3946 | 1.54–52.00 |
| Ateneum | 401.glb | 613 / 752 | 1.967–30.591 |
| Finnish National Theatre | 310.glb | 581 / 654 | 1.848–39.80 |

For another selection, look up positive RATU values in the city building footprints and provide a search window around the complete buildings. Example for Ateneum alone

```sh
.venv/bin/python sources/textured/extract.py --bbox 25496830 6672975 25496950 6673060 --ratu 401 --origin 25496800 6673100
```

Use small windows (at most 1 km per side). The script traverses overlapping REPLACE leaves, selects whole records by RATU and fails on duplicate features or missing IDs. Buildings without reliable RATU need separate matching by GML ID or geometry. Reusing an ID overwrites its output. Each adjacent JSON records the origin, ENH bounds, IDs, address, triangle counts, source URLs, cache timestamps, SHA-256 digests and credit. The city updates its model. Keep the downloaded JSON hierarchy and leaf GLBs to reproduce this snapshot. Move those cached tiles aside together before refreshing.

## Placement

The default origin is E 25496800, N 6673100 metres. GLB vertices are already in right-handed Three.js metres, with X east, Y elevation and Z south. Copy selected GLBs into the build's served assets and load with ordinary GLTFLoader. For scene origin (E0,N0,H0), position the loaded scene as follows.

```js
const { scene: landmark } = await loader.loadAsync('/city/324.glb')
landmark.position.set(25496800 - E0, -H0, N0 - 6673100)
scene.add(landmark)
```

Use the selected origin from the sidecar if overridden. Suppress the matching generic building by RATU. Keep the city elevations when using N2000 terrain. Minimum heights include buried wall skirts. Avoid snapping minima to the pavement.

The extractor accumulates column-major tile matrices, maps glTF (x,y,z) to tile (x,−z,y), transforms into ECEF and uses pyproj EPSG:4978 → EPSG:3879 with always_xy. It subtracts the horizontal origin in float64 before exporting float32. This layer encodes city elevations directly in the radial height channel. The 2D target leaves those values intact. Do not apply a second geoid correction. This convention is specific to these tiles. The extracted horizontal bounds agree with city footprints within a metre and nearby terrain samples were 2.18–3.37 m. The WFS returned an overload exception during investigation, so there is no independent CityGML vertical comparison.

## Appearance and checks

Draco faces are expanded by feature ID. The Basis Universal transcoder distributed with Three.js decodes KTX2 to RGBA, then Pillow saves opaque JPEGs at quality 92. The GLBs retain UVs, sampler wrap modes and plain fallback materials, with double-sided faces and flat normals generated at load. No runtime codecs needed. JPEG is lossy and decoded maps can consume substantially more GPU memory than their file sizes. Stream a few landmarks close to the route.

All three files passed Khronos glTF Validator with zero errors and warnings. Local software renders confirmed facade orientation and recognizable detail. Expect baked shadows, station scaffolding, Ateneum banners, stretched pixels and simplified roofs. Some surfaces have no imagery. The source does not establish a uniform capture year.

## Source discovery

[Helsinki 3D in Finnish](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/helsinki-3d)
and [English](https://www.hel.fi/en/decision-making/information-on-helsinki/maps-and-geospatial-data/helsinki-3d)
describe textured CityGML and the Cesium viewer. [HRI](https://hri.fi/data/en_GB/dataset/helsingin-3d-kaupunkimalli)
points to Kartta and the [open mesh archive](https://3d.hel.ninja/data/mesh/).
The central 2017 OBJ archive 672496x2 alone was listed as 1,937,055,920 bytes, so it was skipped. Kartta also lists a 2024 mesh. This workflow uses the explicitly licensed building layer, which allows individual replacements.

If the [tileset](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/tileset.json)
moves, follow the modules in [Kartta's app configuration](https://kartta.hel.fi/3d/app.config.json)
and locate Rakennukset_LOD2_tekstuureilla. Verify the licence and schema before updating BASE. The decoder targets this particular public layer's identity mesh node, Draco attributes, KTX2 images and structural metadata.
