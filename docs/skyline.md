# Helsinki skyline

Import `createSkyline` and `replacedIds` from `web/landmarks/skyline/index.js` with the game's `three` import map. Add the returned group once at the city origin. Call `update({time,night,season})` with night in [0,1] and `dispose()` on teardown. Only night affects the windows. The meshes use scene lights and fog. There are six indexed Lambert draws and 88,844 triangles before culling. Each church has separate stone and luminous batches. No external runtime assets or per-frame geometry work.

Suppress only these three IDs in the building pass, including their procedural decorations. Keep the underlying collision, terrain and all adjacent buildings, especially the separate Hallituskatu 7 pavilions. The compiler's horizon records lack IDs. If drawn alongside these models, exclude their matching outlines before creating horizon prisms or the original full-height boxes will obscure the domes.

| Church | ID | Tile | Mesh min / max N2000 m | Model top m | Local design centre X,Z | Rotation around Y radians |
|---|---|---|---|---|---|---|
| Tuomiokirkko | b740432 | 1_-1 | 9.93 / 72.04 | 72.04 | 345.15, −56.18 | .054 |
| Uspenski | b743682 | 4_0 | 14.22 / 52.01 | 52.013 | 773.18, 151.25 | .071 |
| Kallion kirkko | b740965 | 0_-9 | 26.56 / 94.28 | 94.28 | 189.84, −1590.13 | .054 |

## Evidence and interpretation

The local [municipal inventory](helsinki-sources.md) documents the 2026-12-13 acquisition, joins and source URLs. Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [City data terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot). Local source manifest SHA-256 `2892787ff769f9d5ed575d4fd884129ca960a5854f5f47c9aa30c1bdd4665a87`.

The foundation outlines in `footprints.js` are the corresponding gzip JSON tile buildings' rings[0][0], copied in order after compiler simplification and centimetre rounding. X = E − 25497000 and Z = 6673000 − N in EPSG:3879 metres. Roof levels and tower positions follow the linked municipal LOD2 triangle clusters. The design centres, rotation, stair runs, colours, mouldings, window spacing and curved profiles are fitted estimates. Absolute mesh minima extend below the sampled grade. The landings instead follow nearby tile heights, around 17 m at the Senate Square terrace, 18.5 m at Uspenski and 30 m at Kallio. Only the foundations use exact compiler rings.

* The [cathedral parish history](https://helsingintuomiokirkko.fi/en/index/historyofthecathedral.html) documents the 60 m staircase and twelve zinc apostles. Its [exterior photograph](https://helsingintuomiokirkko.fi/material/images/9JbEHa651/mpi_1888.jpg) informed the drum clock, window rows, copper ribs and star pattern.
* The [Orthodox parish](https://hos.fi/en/uspenski-cathedral-main-cathedral-of-the-orthodox-parish-of-helsinki-and-the-diocese-of-helsinki/) gives a 33 m central cupola height. The [Katja Hagelstam photograph](https://hos.fi/wp-content/uploads/2017/05/UspenskinKatedraali_kuvannut_KatjaHagelstam-1020x765.jpg) shows the pointed corner towers, arcaded drum and south bell tower.
* [Finnish Architecture's Kallio gallery](https://www.finnisharchitecture.fi/projects/kallio-church) shows both ends of Sonck's church. The [south elevation by Teemu Mattsson](https://www.finnisharchitecture.fi/uploads/fa/Kallio_church.Mattsson_Teemu_Ulkokuva2.jpg) shows the tall granite piers and green apse roof.

All ornament and upper geometry are original procedural interpretations. Photos are visual references only, with rights retained by their owners. No image bytes are included. An initial Wikipedia image lookup returned HTTP 403 for all three sites. The parish and architecture sources above succeeded.

## Isolated render checks

Local scratch command from the root, while the stage is present, is `PYTHONPATH=. .venv/bin/python -B .local/skyline/render.py`. The stage uses qa/browser.py, Three.js WebGL on Apple M1 Max Metal, a 1240 × 800 perspective viewport, two-metre terrain samples, and neutral surrounding compiler triangles. Day uses a hemisphere intensity of 1.58 and directional intensity 2.1 from (−6,7,5). Night uses .55 and .33 respectively. Fog density is .00051. These camera values allow reproduction without the scratch files.

| Capture | Eye X,Y,Z | Target X,Y,Z | Vertical FOV | Light |
|---|---|---|---|---|
| senate | 304,10.4,66 | 345,36,−56 | 34° | day |
| square | 350,10,61 | 345,36,−56 | 35° | night |
| harbor | 650,6,191 | 773,31,151 | 22° | day |
| south | 891,31,327 | 773,31,151 | 14° | night |
| axis | 202,27,−1445 | 190,59,−1590 | 32° | day |
| north | 333,54,−1705 | 190,58,−1590 | 28° | day |
| water | 1090,11,694 | 345,46,−56 | 8° | day |
| bridge | 251,8,−458 | 190,57,−1590 | 7° | day |

The first west view exposed a roof piercing Uspenski's gable. Reducing the roof radius cleared it. Breaking up the tower courses reduced striping on Kallio. In the revised views the low western approach hides part of Uspenski's entrance behind the hill, foreground roofs obscure the lower cathedral across the water, and the long Kallio sightline depends on the street alignment. The apostles are simplified silhouettes. The stair edges blend unevenly into sloping terrain. The glazing uses a common warm tint, including some recessed panels. Shading uses vertex gradients and darker recesses, without a ray-traced occlusion bake.

The stage omits trees, traffic and final city materials. No compiler tile exists at 4_3 or 5_{−4,−2,−1} in this local sample. Geometry indices, finite attributes, disposal and update sequences at simulated 15 and 60 Hz were checked separately. Neither an integrated line 12 run nor a frame-rate benchmark was performed. Visibility at 1,800 m remains a design goal.
