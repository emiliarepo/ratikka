# Building colours from Helsinki LoD2

Credit Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected buildings, transformed coordinates, sampled imagery and estimated diffuse wall and roof colours. See the [catalogue](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457) and [texture inventory](textured.md). Preserve the credit, links and modification notice in any downstream use. Capture dates may vary.

## Rebuild locally

Use the compiled city and the Python and Three.js dependencies in [textured.md](textured.md). Only the dependency installation steps are needed there. Also install Shapely and SciPy in the project environment. Tested with Node 20, DracoPy 2.2.0, Three.js 0.180.0, NumPy 2.5.5, pyproj 3.8.0, Pillow 13.0.0, requests 2.34.2, Shapely 2.2.0 and SciPy 1.18.1.

```sh
.venv/bin/python -B sources/colours/test_colours.py
.venv/bin/python -B sources/colours/acquire.py
.venv/bin/python -B sources/colours/sample.py
.venv/bin/python -B sources/colours/fit.py
```

All generated files stay ignored. Acquisition traverses the public Kartta hierarchy over the city bounds plus 80 m, nearest line 12 leaves first. Three workers back off on failures. The raw cache limit is 3 GB. Re-run to resume, keeping a single tileset revision together. For a live refresh move both colour cache directories aside. For a changed target set or sampling code, start with a fresh `.local/colours/` and repeat sampling and fitting. For fit changes alone reuse the samples.

Under `.local/sources/colours/`, `manifest.json` gives the base URL, relative paths, Unix cache times, sizes, SHA-256 digests, transforms and failures. `coverage.json` links RATUs to leaves and records input, pipeline and output hashes, coverage and gaps. Check unprocessed and failed lists after each run. `colours.json` is directly indexed by decimal RATU string. Only positive compiled IDs are in scope. Duplicate source matches and insufficient evidence yield null. The sample counts per surface are [passed pixel filters, tested, in winning cluster]. Confidence zero means missing.

## Use in daylight

Read wall and roof independently as sRGB. Decode to linear once for lighting or blending. The confidence scores measure support, consistency and exposure. They are heuristics without ground-truth calibration. Suggested starting weights for mixing each estimate into an existing restrained material default are 80–100% at 0.65 and above, 45–75% at 0.45–0.64 and 15–35% below 0.45. Keep the default for null. A brick tag alone gives little evidence of red paint. Relative channel differences on lit, matte surfaces are more dependable than absolute brightness or the wall-to-roof luminance ratio. Avoid inferring material class from colour alone.

The sampler reuses the textured extractor's Draco, ECEF and Basis conventions. It works in double-precision EPSG:3879 E/N and N2000 metres. Upward triangles with unit normal Z above 0.50 contribute roofs, near-vertical faces with absolute Z below 0.16 contribute walls. It skips untextured, tiny or undersampled areas, draws area-weighted interior points and measures a five-texel neighbourhood. A building-wide wall height band removes the base and upper edge. Filters reject strong blue casts, foliage, deep shade, clipping and high local variation. A smoothed mode of luma and channel differences favours better-exposed elevations and reduces white trim when warm masonry competes. The fit lifts shadows, reduces cool casts and compresses highlights, retaining darker roof tones. Short walls receive less weight and close warm roof matches are suppressed.

Inspect `.local/colours/examples.png` for nearby buildings and `.local/colours/audit.png` for landmark and failure cases. Left is wall, right roof. Black with a dash means abstention. Each crop shows the largest qualifying triangle's atlas rectangle with unrelated areas masked. Swatches use all qualifying triangles across all sides. Crops may be rotated or narrow. The station has scaffolding, some Merihaka elevations mix balcony glass with concrete, and trees or adjacent roofs obscure low buildings. A coherent wrong projection can still win. These are artist estimates from lit imagery, with no calibrated reflectance, per-street-face separation or guaranteed rejection of scaffolding.

## Measured snapshot, 2026-12-13

Kartta tileset 309763299649, root SHA-256 `7fcfda24bfa548ab1d39910f1c531b06f58c823ef25775aa2c6f60488cabf925`. The 106 JSON files and 2,606 GLBs total 870,687,961 bytes. No download failures or unprocessed leaves. Rechecked every cached digest. Output SHA-256 `933583997139647ad09028780550de075ce3a942b16a06e4cc45872f72483774`.

| Selection | Positive RATUs | Wall | Wall ≥0.45 | Wall ≥0.65 | Roof | Roof ≥0.45 | Roof ≥0.65 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Compiled city | 5744 | 2977 | 2015 | 766 | 4240 | 4092 | 3708 |
| Within 150 m of either direction | 371 | 235 | 167 | 73 | 292 | 286 | 266 |

Distance uses the largest exterior footprint polygon. Zone counts in the report use centroid distance up to 300 m from the sample centres in fit.py and overlap. Of the 5,744 IDs, 2,950 have both estimates, 15 are unmatched and 51 ambiguous. There are 95 leaves with no RATU column and 2,716 compiled buildings without a positive ID. They cannot be joined here. The five synthetic tests cover winding, UV orientation, no evidence, impostor colours, projected roofs and dark metal versus light plaster. Visual checks include Snellmaninkatu 18, where the warm masonry beats bright window frames, and Hopeasalmentie 13 and 16, where leafy wall crops now produce null. Hakaniemenranta 16 still reads darker than its sunlit balconies.
