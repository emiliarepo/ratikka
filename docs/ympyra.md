# Ympyrätalo · Siltasaarenkatu 18

## Source inventory and dimensions

City of Helsinki building register and 3D city model, via the [municipal ingestion](helsinki-sources.md) and [RC compiler](city.md). The local normalized record has source ID 792319, RATU 2078, VTJ 1031519121, GML `BID_49877441-38b6-45b3-8cba-2af05b3c8051`, completion year 1968, ten registered floors and measured height 31.9 m. The single compiler ID is `b792319` in tile `0_-7`. The two footprint components share that ID.

* Least-squares circles through each 48-vertex register contour give outer radius 38.200 m, inner radius 20.881 m and central disk radius 15.065 m. The main diameter is 76.40 m. The outer centre in EPSG:3879 is E 25497163.539, N 6674166.215. The model uses local X 163.54, Z −1166.22 for all three centres.
* Decoding the packed LoD2 triangles gives only three Y values, +28.38, +31.28 and +35.33 m N2000. The normalized extrema are +28.379 and +35.331. The compiled base is a roof setback. The street storeys are absent from this mesh. The 31.9 m register height implies a +3.43 m foot, consistent with the southern pavement.
* At radius 38 m the compiled centimetre DEM, rounded to the nearest grid point every 15° clockwise from east, ranges from +3.47 to +4.23 m. The threshold interpolates samples at 15, 26, 32 and 38 m radii with an 85 mm finish and a turned-down edge. Supports and glazing extend below grade. The model changes neither terrain nor occupancy.
* Local SHA-256 for `0_-7.rc` is `af02cbe8e903b0676e4206309521c16090a0916d62a9d6a8ff6806ab7a4bd4b8`. The adjoining `1_-7.rc` is `586066d3d49bff191c0131accc51c3425789c7a89e8a5f946b9f37f71bdcd824`. Both matched the line 12 test checkout.

[Archinfo's English description](https://www.finnisharchitecture.fi/projects/circle-house) identifies Kaija and Heikki Siren, copper cladding, ribbon glazing and the 2004 refurbishment. [Antilooppi's Finnish property gallery](https://antilooppi.fi/kiinteistot/ympyratalo/) shows the current mottled copper panels, round ribbed supports, timber soffit and orange awnings. [JIP's street photograph](https://commons.wikimedia.org/wiki/File:Ympyr%C3%A4talo.jpg) gives the setback rhythm and the broad square-facing passage. The opening has a level soffit following the curved plan. All surfaces and lettering are generated locally. No photos, logos, commercial fonts or tenant artwork ship with the module.

## Interpretation and limitations

The 144 bays, seven office ribbons, 10.68 m soffit level, upper radii of 35.32 and 32.68 m, opening angles, column grid, central drum and shop layouts are visual estimates. The rear passage is inferred. The inner elevation and roof are simplified, with no plant equipment. The two service labels describe generic uses and the address and building name are newly typeset. Their positions do not document actual tenancies.

Glass uses a procedural skyline with eye-dependent reflections, shallow display parallax and stable groups of lamps. It cannot reflect passing trams. The repeating shelves and simplified court are visible under the canopy. Some hairline gaps remain at oblique shop corners. A separate generic box blocks part of the eastern storefront from the intersection. Outbound, the intervening block hides most of the landmark. Keep those neighbouring records intact.

## Integration and checks

Import `createYmpyra` and `replacedIds` from `web/landmarks/ympyra/index.js`. Construct once in the browser, attach the already positioned group to the landmark layer, and filter ordinary tile buildings by **b.id** while the replacement is available. The existing suppression set keyed by RATU takes numbers. Use a separate ID predicate. Match visibility to active tile `0_-7` so the distant horizon can take over without overlap. Forward the normal weather context to `update` and detach the group and call `dispose` at teardown. Only night intensity is read directly. City lights and fog supply seasonal colour.

The local scratch overlay uses the real stage, shadows and weather with a Playwright response override for the building filter. Run `.venv/bin/python -B .local/ympyra/test.py day entry sunset late out in` from the project root when that local harness is present. Repeatable stage inputs at 1360 × 850 follow.

| View | Eye XYZ | Aim XYZ | Vertical FOV | Hour, season, sky |
| --- | --- | --- | --- | --- |
| Day | 233, 5.25, −1098 | 166, 17, −1166 | 40° | 10.8 summer clear |
| Entry | 197, 5.3, −1124 | 184, 8, −1138 | 64° | 14 summer clouds |
| Sunset | 208, 5.3, −1092 | 161, 17, −1166 | 43° | 21.95 summer clear |
| Night | 208, 5.3, −1092 | 161, 17, −1166 | 43° | 22.5 autumn clear |
| 12-0 | 227.94, 6.53, −903.25 | 201, 9, −1150 | 52° | 14 summer clouds |
| 12-1 | 319.26, 4.65, −942.98 | 165, 13, −1166 | 48° | 17 summer clear |

Measured on Chromium 160, ANGLE Metal, Apple M1 Max. The indexed shell has 33,040 triangles and lettering has 64, two main-pass draws plus the shell shadow pass when applicable. The target was under 70,000 triangles and roughly five to eight draws. Each route also ran 48 frames paced at 24 Hz, moving at 8 m/s from stations 1017.875 and 6548.190 m respectively, looking at the landmark. Both completed in about 2.00 s with WebGL error zero. These short camera checks exclude the vehicle simulation and do not measure uncapped game throughput.
