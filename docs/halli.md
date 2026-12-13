# Hakaniemen kauppahalli and Hakaniementori

Local implementation and integration, 14 December 2026. The requested check is a recognisable, illustrated brick hall from both sides of line 12 and on foot, a legible roof sign at dusk and a modest daytime produce market on dry public paving. No release or main-branch integration is implied.

## Evidence and interpretation

Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [municipal inventory](helsinki-sources.md) records the 13 December 2026 download, original links and normalisation. The local normalized buildings GeoJSON has SHA-256 `e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb`. The inspected tile `1_-6.rc` has SHA-256 `269d1ce03c7c60e39b850736d3220fc0a4be7b3ef02b247ab189ecce843e4631`.

Hämeentie 1a is register source 741097, RATU 2062, VTJ 1031710103, GML `BID_71a14f1b-7765-4597-ba33-df852ca317da`. The record lists two brick storeys, year 1912 and height 14.5 m. The mesh spans +2.384 to +16.861 m N2000. The west corner at E 25497265.19 N 6674126.44 in EPSG:3879 becomes local X 265.19 Z −1126.44. The long wall follows (0.804, −0.5946) in XZ. In that frame the L has a 55.5 × 16.2 m arm, an eastern return to 41.4 m, four roughly 3 m deep entrance projections and a rounded wing reaching back to X 29.85. The model straightens small offsets, retains the curved wing's principal vertices and interprets the roof breaks at roughly +9.3, +12.8, +15.2 and +16.86 m.

The [renovation architects' photographs and floor plans](https://www.a-konsultit.fi/projektit/hakaniemen-kauppahallin-peruskorjaus/) informed the arches, portal masses, cornices and narrow upper lights. The [hall's own site](https://hakaniemenkauppahalli.fi/) shows the yellow name and two smaller lines of roof lettering. Their scale, repetition, sash spacing, colour, roof plant and night illumination are interpretations. The bond, glass, lettering and light falloff are generated locally. No imagery is bundled.

[Helsingin torit](https://helsingintorit.fi/torit/) lists produce and market tents and gives ordinary hours of 06.30–15.00 Monday through Saturday. The model omits holiday, weather and special-market exceptions. The six pitches are illustrative, with two rows facing a shared aisle south of the cycle strip and east of the separate Siltasaarenkatu 7 building. Each centre uses the RC triangulated surface. Every quarter-metre sample in each 6 m square was unblocked setts (ID 11), above +2.5 m, within 15 cm of its centre. No mapped road, path or rail centreline, tree or prop came within 6 m of a centre. Keep the existing hall occupancy and all neighbouring buildings.

## Integration and checks

Instantiate `createHalli()` from `web/landmarks/halli/index.js` once. Add its group to the landmark layer, show it with active tile `1_-6`, and add every string in `replacedIds` to the building suppression set before generating tiles. Forward `update({clock,hour,night})` with Monday-based service seconds. Include `halli.blocks(x,z)` in the ordinary ground blocked predicate after deck selection. It uses world metres and follows market visibility. Initialise time before checking a walking spawn and avoid opening stalls around an existing walker inside a pitch. Passing `{stalls:false}` removes both market geometry and collision. Detach the group and call `dispose()` on teardown.

Run `node --test tests/halli.test.mjs`. The placement audit runs when the city tile exists. The local scratch harness used the game in Chromium 160 with ANGLE Metal on M1 Max, 1800 × 1125, summer clear. Three tests passed. The full model contains 32,268 triangles across six meshes. Closed and disabled stalls returned no hit, and a noon query at (281, −1049) was blocked. Both cab checks returned WebGL error zero, including ten manually advanced 0.32 m steps in 496 and 498 ms with frame callbacks throttled. These were brief visual checks.

| View | Eye XYZ or route station | Aim XYZ or cab look | Hour |
| --- | --- | --- | --- |
| Market aisle | 286, 4.457, −1038 | 283, 4.6, −1046 at 56° | 12 |
| Courtyard | 295, 4.277, −1075 | 297, 7, −1129 at 45° | 12 |
| Portal | 269, 4.197, −1148 | 273, 8, −1131 at 58° | 11.8 |
| Sign | 243, 4.657, −1109 | 273, 8, −1125 at 46° | 22.5 |
| 12-0 and 12-1 | 1067.278 and 6538.186 m | Turn toward X 287 Z −1088, pitch +0.08, wheel −0.92 | 12 |

The source terrain captured a construction pit under the restored hall. The [grade correction](../compiler/market.py) raises that hollow from +0.34 m to roughly +2.6 m on a draining plane fit to the surviving pavement north and south of the excavation. The surrounding measured street remains intact. These are estimated grades. The approximate upper-storey rhythm and simplified courtyard still need a walking review at each entrance.
