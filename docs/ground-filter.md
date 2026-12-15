# High paving in motion

Local comparison with d9cdd6e on the same city-120 fixture. The change applies to the shared detailed terrain, including ordinary streets. It leaves the distant horizon, compiled IDs, edge masks, bridge finish, geometry and shadow map alone.

The crossing at 245 m showed an abrupt loss of stone contrast with distance. Each pixel used the colour of the stone at its centre even as it crossed a joint. High now brings that colour toward the mean at the joint. The rain shader sees the same filtered stone tone. Once a pixel spans a full stone on either axis, the shader returns average paving without the stone lookup or bevel. The sun-facing rim affects direct diffuse light only, so it fades with the caster's shadow. The joint remains dark under diffuse sky light.

On the return route the verge was mottled right up to the pole shadow. High now reads broad grass variation and fine turf from spare channels. The vegetation path uses four grain samples instead of six. The fine texture shifts slightly with a slower noise field to break up the 3.08 m repeat on asphalt. Explicit gradients keep adjacent grass and asphalt scales out of each other's mip selection. The dependent texture read and extra arithmetic may offset some savings. No texture, mesh or draw was added.

## Reproduce

Install dependencies with npm ci. Use the same ignored city and audio in each build. Use the updated QA scripts for both runs, with the original web build first. Keep both capture folders under the same .local/captures/ground directory.

```sh
python3 qa/ground.py base
# Rebuild with the changed terrain shader.
npm run build
python3 qa/ground.py final
python3 qa/ground_compare.py base final
```

Headless Chromium 160 used ANGLE Metal on an M1 Max at 960 × 600. All 50 still camera positions matched. Each build also produced 96 moving frames across clear and wet runs in both directions at 15 and 60 simulation steps per second. The stills include winter, the forest timing camera, the courtyard, Rautatientori, island concrete and the 22:30 crossing. High and Light completed without shader or tile errors.

| Clear High, 60 Hz | Draws both | Triangles both | Active terrain vertices before / after | Renderer textures before / after |
|---|---:|---:|---:|---:|
| Road | 626 | 2,275,054 | 486,657 / 486,657 | 334 / 334 |
| Forest | 500 | 2,144,863 | 433,302 / 435,899 | 280 / 282 |
| Square | 977 | 2,168,972 | 408,609 / 408,609 | 493 / 500 |

Streaming changes the resident set between captures. The square's moving High crop showed less abrupt variation. Mean absolute change in 8-bit luma fell from 11.10 to 9.66 at 15 Hz and 11.05 to 9.97 at 60 Hz. Spatial standard deviation also fell from 10.23 to 9.14 at 60 Hz. The Light square stayed at 13.87 mean change at 60 Hz. High road rose slightly from 10.31 to 10.35. These crops include real motion and measure contrast as well as flicker. They cannot isolate shimmer. Near joints remain legible in tree shade and wet dusk. Narrow lines still crawl at oblique angles. The courtyard grass boundary remains angular and the paving grid still cuts across some street edges.

No GPU timing ran. For an exclusive whole-frame comparison use the warmed cameras below with both builds and no concurrent compilation. Check disjoint queries, calls and triangles before comparing p95. This harness cannot attribute a whole-frame change to one pass.

```sh
python3 qa/sun_cost.py "$before/web" web web "$before/web" --quality 2 --views forest tram return island
python3 qa/sun_cost.py "$before/web" web web "$before/web" --quality 0 --views forest tram return island
```
