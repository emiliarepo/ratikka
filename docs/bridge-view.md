# Line 12 bridge meshes

The module uses Three r187, the compiled local metre frame and the dimensions in [the bridge notes](bridges.md). No runtime photos, reference-game files or network assets are required. The city owns the rail geometry, heights, deck axes, terrain and water. The main scene supplies rails, wires, centre poles and lighting.

## Integration

Use the parsed contents of paths.rc once, before creating the scene or its spatial index.

```js
import {createBridges, fitBridges, section} from './bridges/index.js'

const bridges = fitBridges(paths.bridges, paths.routes)
const view = createBridges(bridges)
scene.add(view.group)
const surface = section(bridges[i], distance, rightOffset)
view.update({time, night, season})
// On scene teardown
view.dispose()
```

**Pass the same fitted records to walking and rendering.** The one-argument createBridges also accepts the six original records directly. Those records contain only the outbound height. Without fitting, a common flat datum 35 mm under that height gave 9.5–53.5 mm clearance on the inbound path in this build. The optional pure fitBridges returns copies with quarter-metre samples of both compiled route polylines intersected with each station plane. Each track bed follows its own railhead with a 35 mm recess. A 96 cm wide strip between them takes up the difference. No route or bridge axis is moved.

Distance is outbound metres from the start, between zero and b.b − b.a. Interpolate the points by fraction along this interval. Positive offsets go right along the normalized (−tz, tx) vector. Add section.y to the interpolated centreline elevation. Left and right are positive extents including lookout widening. Test blocked before accepting a step. It covers the perimeter, divider including the tower, bench positions and out-of-range queries. Track, cycle, road and walk remain traversable. Apply the player's own clearance radius separately. The divider is reserved across its entire width. For adjacent Palosaari and Kruunuvuorensilta, resolve against the next span at the seam. Time is in seconds, night ranges from 0 to 1. Season currently has no effect on the deck.

## Model decisions and uncertainties

The [bridge manifest](../sources/bridges/manifest.tsv) identifies the design sheets and pages used. Materials and repeating patterns are generated locally. The following elements are visual estimates.

- Pitkäsilta has three 16 m shallow openings, cut stone arch rings, dark haunches, coursed parapets and stone end posts. The September 2022 photograph linked from pitfi shows much more varied weathering. Vault rise, block bond, post intervals and modern road allocation are approximate.
- Merihaansilta uses the three-column section of drawing 31404/2 and the compiled support stations. The resulting spacing is coarser than the design drawing. The proposed branch is absent. Walk levels and the marker stations are inferred.
- Finkensilta uses two beams on six forked supports, grey paving, north cycleway, navigation markers and faint night illumination on its supports. WSP views guided the profile and rail finishes. Bearings, fork angles and marker positions are illustrative.
- The Palosaari opening continues the lowered cycle and walk section with warm ribbed wing walls. Gunillankallio uses a wider urban road section and grey ribbed portals. Both use inset lighting and chamfered haunches. Detailed portal surveys and lane layouts were unavailable. Terrain must be checked at the wing walls in the assembled city.
- Kruunuvuorensilta follows Betoni figure 3 and the Knight completion views. The diamond is longitudinal, widest around the tie at the deck. It narrows towards the anchorage zone. The 68 stays run in two fans each way, with interpolated sockets at +101 to +122 m and deck offsets of 40 to 235 m. The head reaches +135 m before the mast. The 15.30 m normal section widens to 18.80 m and then 19.30 m around the tower. Exact widening transitions, lift seams, tower facets, sag, bearings, wind screen, timber benches and lighting are inferred. The pier illumination and handrail spill are material effects. They do not cast light on moving objects.

## Standalone check

Chromium 160 on Apple M1 Max via ANGLE Metal, WebGL2, Three r187. The isolated 1440 × 840 fixture has sea at +0.20, hemisphere intensity 1.58 and a directional light from (−4,6,6) at 2.25. It omits city terrain, rails, wires, poles and vehicles. Use frame from web/bridges/mesh.js to recreate each perspective camera. A triple (s,r,h) means frame(bridge,s)(r,h). Angles are vertical degrees.

| View | Eye | Aim | FOV |
| --- | --- | --- | --- |
| Pitkäsilta arches | 5,−58,−3 | 36,0,−1.7 | 30 |
| Merihaansilta cycle | 83,7,1.65 | 120,6,0 | 54 |
| Finkensilta piers | 87,56,−5 | 119,0,−4 | 36 |
| Palosaari | 8,33,−3 | 8,0,−2 | 33 |
| Gunillankallio | 18,−48,−3 | 18,0,−2 | 35 |
| Kruunuvuorensilta water | 350,112,−15 | 510,0,29 | 44 |
| Outbound cab | 410,2.11,2.6 | 469,2,8 | 62 |
| Inbound cab | 577,−2.14,2.6 | 521,−2,5 | 62 |
| South path | 502,13,1.3 | 537,9,1 | 72 |
| Night tower | 510,335,18 | 510,0,35 | 30 |

Raycasts from both routes at 4,061 compiled sample positions, excluding 0.5 m at each end, hit the fitted deck in all cases. Measured gaps were 34.76–35.17 mm. At every third sample, upward probes 1.42 m either side from 0.08 to 5.48 m above rail found no bridge obstructions. This is a sampled check. It cannot certify the full swept vehicle, overhead equipment or navigation envelopes.

The outbound cab frame drew 155,100 triangles in 14 calls and the inbound frame drew 223,106 in 31, including the sea and other visible bridges. Twenty frames per direction per crossing near midspan, paced at 50 ms, completed without WebGL errors. Measured run averages ranged from 50.6 to 60.2 ms per frame including the artificial wait. These are isolated smoke checks, not whole-game performance figures.

Fine stays lose contrast against bright sky and slats shimmer at grazing angles. The mesh lacks photo-level grime and waterline staining. Deck-to-land transitions still need the assembled terrain pass. Screenshots, fixture scripts and extracted reference views stay under the ignored .local/bridgeview directory.
