# Water and street shadows in motion

Local Three.js comparison against 86a855b on the same 1.3.0 candidate city. No new source imagery, geometry or external assets. The game still uses the procedural wave field, solar direction and planar mirror in [weather.ts](../src/view/weather.ts), with the existing refresh schedule in [stage.ts](../src/view/stage.ts).

## What changed

The mirror now exposes its depth buffer as a texture. A reflected object just above the waterline moves little when the wave normal changes. A distant object moves much more. In the live logarithmic-depth renderer, the water shader uses the measured depth to interpolate between those cases and correct the previous mirror view for camera travel. The reflected camera also follows roll. The water stays opaque and writes depth. The non-logarithmic test renderer retains the angular approximation.

Wave trains cross at different angles and use slightly coarser mip filtering for short ripples. Clear High daylight gives the water a green-blue body below the sky reflection. The sun shadow map attenuates the body colour and solar glints under nearby casters, fading at the shadow volume edges. The same light keeps its snapped projection on sunny streets, with a tighter filter and less separation between the shadow and its caster. The original filter and bias return when switching to lower quality or rain. Disabling reflections still leaves the procedural sky. Disabling shadows removes the comparison sample.

The first version widened the mirror view and submitted up to 32 extra draws at the bay. The final version retains the original field of view and 544 × 312 target. It interpolates the light and camera projections across the existing water triangles and skips shadow samples outside the light volume.

## Matched inspection

Build both checkouts with the same city and audio. Set BASE to the earlier web directory. The captures stay in the ignored local tree.

```sh
npm run build
npm run typecheck
node --test tests/lighting.test.mjs
python3 qa/baltic.py base --web "$BASE"
python3 qa/baltic.py final --compare base
python3 qa/depth_ties.py baltic-bridge baltic-quay
python3 qa/sun_cost.py "$BASE" web web "$BASE" --views sea bay cab tripla --frames 72 --warmup 20
```

[The camera sweep](../qa/baltic.py) checked 20 views per build at 960 × 600. Line 12 starts at 3,834 m outbound and 2,860 m inbound, advancing the train at 14 m/s for 0.4 seconds in the cab and seat 6. The final positions matched at 15 and 60 steps per second and across revisions. The three walking cameras use the Sompasaari quay, canal and Juno street. Other cameras cover line 11, Tripla, evening, rain, winter, Medium and the lowest setting with reflections and shadows off.

From the bridge window the nearer water reads darker and greener. The deck and pier retain a more continuous reflected silhouette. The quay edge is easier to distinguish against the ripples. The inbound cab and Juno show smaller changes around tree and building shadows. The far bank remains hazy, thin cables can still break up, and the passenger opposite seat 6 blocks part of the window. The colour and wave changes are easiest to see from above the bay.

For the reuse test, freeze the scene, draw the mirror 14/15 m to the side, return the camera to its original position and render with that cached image. Compare with a fresh mirror at the same position. Lower full-frame mean absolute RGB differences indicate less movement on refresh. Values are in 8-bit channel units, averaged over all pixels including land. This measures a single lateral displacement. It does not cover every moving object or camera turn.

| Camera | Base | Local |
|---|---:|---:|
| Sompasaari quay | 0.3841 | 0.1301 |
| Line 12 bridge | 0.3138 | 0.1976 |
| Line 11 bay | 0.8426 | 0.5476 |

[Opaque depth checks](../qa/depth_ties.py) flagged the same six bridge pixels and one quay pixel on both builds at 880 × 510. The masks matched exactly. Restoring the default comparison reproduced the original image in both views. The isolated ties remain.

## Metal cost

Chromium 160 on Apple M1 Max, 1280 × 800, High. Ran base, local, local, base serially, with 20 warmup frames and 72 measured frames per camera per run. Each pair below gives the two median GPU times in milliseconds in chronological order for that build. The cab here is the central line 12 daylight camera at 234 m. Timing cameras stay still.

| View | Base GPU ms | Local GPU ms | Median draws on both |
|---|---:|---:|---:|
| Sea | 5.53 / 4.46 | 5.32 / 4.60 | 950 |
| Bay | 5.30 / 4.17 | 5.17 / 4.27 | 871 |
| Cab | 7.63 / 6.94 | 7.31 / 6.23 | 939 |
| Tripla | 7.59 / 6.83 | 7.56 / 6.07 | 1,476 |

All 95th percentile frame intervals were 16.7–16.8 ms. The GPU timings drifted across both builds, so small differences are inconclusive. The mirror now uses one sampleable depth texture in place of its depth renderbuffer. Renderer texture counts went up by one in the bay, cab and Tripla, and by one to three at sea. No physical phone, sustained thermal or driver memory test was run.
