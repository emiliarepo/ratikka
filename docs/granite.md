# Line 12 exposed granite

Import `createGranite` from `web/granite/index.js` once per scene. No acquisition, bake, external textures or additional build step is needed. Add the result of `kit.makeTile(tile, level)`, when non-null, to the existing tile decorations at world origin. Use the same level as the RC terrain. On eviction or level replacement, remove the group and call its `userData.dispose()`. Forward the sky context to `kit.update(ctx)` before rendering. Lambert lighting, shadows and fog follow the scene, so time and night need no separate clock. Winter adds snow on upward faces and autumn warms the lichen. Call `kit.dispose()` after the last tile to release the shared noise texture.

## Placement

The [RC v1 terrain](city.md) provides the centimetre DEM, building bits, plant positions and ground cover. Korkeasaari and eastern ridge cells require rock (4) throughout each metre. The granite pavement class (10) is excluded. The renderer skips Nihti, the northern zoo embankment, landing works and quay areas. It excludes plant metres and cells touching a building bit. On Kruunuvuorenranta's western face only, the wooded polygon extends over visible shelves. Within X 3570–3655 and Z −246 to −22 the material can extend onto natural cover on an eastward rise above 29%, or the narrow coastal foot below that face. The lower height is clamped above sea level when estimating slope. These inferred exposures and procedural joints are artistic interpretations.

Reference checks used the [local aerial survey](aerial.md), Helsinki April 2026 orthophotography, © Helsingin kaupunki, kaupunkimittauspalvelut. In particular compare 10_-4 and 13_-4 with 18_-1, 19_-1 and 19_0. The photographs remain local. Where there is no photo coverage the layer relies on mapped rock. No independent geological survey was available.

Each occupied tile adds one indexed mesh and a 192² one-channel mask. The overlay matches the terrain's 1/2/4 m strides, diagonal and elevations. Relief affects lighting only. A nearest-cell test guards the filtered mask even at coarse levels. Fragments at or below +0.205 m are discarded. Keep this in sync with the RC sea datum and terrain triangulation.

## Render checks

Repeat with the stage camera format and the tile hook above. Use summer clouds unless specified.

| View | Eye | Aim | Vertical FOV | Hour |
| --- | --- | --- | --- | --- |
| Cliff detail | 3581,10,−104 | 3596,15,−121 | 59 | 16 |
| West face | 3535,6,−148 | 3594,12,−95 | 55 | 16 |
| Bridge, clear | 3480,20,−170 | 3600,13,−68 | 53 | 20.7 |
| Wet edge, clear | 3570,2,−127 | 3580,3,−138 | 60 | 15 |
| Zoo ridge | 2042,26,−702 | 2075,19,−695 | 58 | 13 |
| Eastern cape | 2654,3,−608 | 2597,3,−647 | 54 | 15 |

The local RC snapshot produced 32 occupied tiles, 84,824 eligible metre cells including 4,319 inferred ones, and 169,648 / 45,908 / 13,112 triangles if all tiles were held at one level. All 127,779 vertices across those levels matched the terrain samples. Checked on Chromium with Apple M1 Max Metal, including a winter west face and both route cameras travelling 14 m near the east landing at simulated 60 and 15 Hz. Those short runs check presentation only.

Remaining issues include angular boundaries around some tree bases, a faceted coast at grazing angles and some broad joints when viewed from very close. The new material leaves the engineered cut beside the eastern zoo cape and the underlying simplified terrain silhouette intact. Distant horizon tiles keep their original material.
