# Optional optics for line 12

The module uses the existing Three r187 import map and WebGL2 renderer. Enabled at Balanced and High on compatible GPUs. Light uses direct rendering. It assumes the opaque canvas, perspective camera, conventional depth, neutral tone mapper and full canvas viewport used by the Helsinki stage.

The production pass adds one depth-reconstructed lighting buffer for the warmer service windows and nearby street lamps. Only live lights within 82 m participate. Each instanced rectangle bounds one sphere in view space. The regular scene depth supplies local position and normal, including the reflection lobe on wet streets. At most 62 pools draw at once. Ambient light and sunlight still work when this option is disabled. Sharp depth discontinuities and precipitation can reveal approximation errors. There is no per-lamp shadow map.

The stage clears renderer statistics once per game frame to count the shadow, reflection and postprocessing work together. Measurements below describe the initial effect in isolation. See [the integrated comparison](renderers.md) for combined costs.

## Wiring

In `web/view/stage.js`, import `createOptics` from `../optics/index.js`. Construct it after the sky and before the first resize. Keep all existing light, weather, shadow and water updates. In particular, leave the reflection camera alone.

```js
const optics = createOptics(display, scene, camera, sky, city)

// At the end of resize(), after display.setSize()
optics.resize()

// In frame(), replace only display.render(scene, camera) after sky.reflect()
optics.render(ctx, settings.quality)

// When releasing the stage, before display.dispose()
optics.dispose()
```

The renderer reads the current sky uniforms and exposure after the sky update. The context argument is reserved for stage compatibility. Changes in drawing buffer size and tier are also detected on render. Call from the stage, never from a scene render callback. Three resets its frame counters per render by default. To profile draw calls across the entire frame, disable `display.info.autoReset` and reset once before the reflection pass.

| Tier | Scene | Contact and air field | Samples per field pixel |
| --- | --- | --- | --- |
| 0 | Existing direct render | Off | None |
| 1 | Full resolution, 4× MSAA | One third per axis | 8 depth, up to 12 shadow |
| 2 (default) | Full resolution, 4× MSAA | One half per axis | 18 depth, up to 32 shadow |

Tier 0 is also the fallback for a bound render target or missing floating-point colour or 4× RGBA16F support. The stage still controls the pixel budget. Both effects tiers retain the same full-resolution HDR and depth cost. For a memory-constrained device choose tier 0 before first use, or dispose the chain when disabling it. Changing to tier 0 alone leaves buffers allocated for reuse.

## How the light is formed

* Render the scene once into linear RGBA16F with resolved depth. Three skips its display transform on this target. Apply the renderer's tone map, exposure and output colour space once in the final pass. The sky's existing colour design and planar water reflections remain in place.
* Recover view-space positions including the cab lens shift. Estimate the surface normal from the nearer-depth neighbour on each axis. A spiral samples nearby geometry above the tangent plane, weighting by angle and squared distance falloff. The radius is capped at 1.45 m and 78 screen pixels. Occlusion fades from 42 to 105 m and leaves a little more blue in sheltered areas.
* Integrate sunlight through up to 76 m of air using the actual directional PCF depth map. Samples concentrate near the eye and fade at the shadow volume boundary. Alignment with the sun controls forward scattering continuously past the screen edge. Sun brightness and mist follow the weather. Without a comparison shadow texture this term switches off. There is no separate shadow render or radial streak texture.
* A bilateral filter and depth-weighted quadratic reconstruction keep sky, pavement and near objects separate. Sample rotation is fixed in screen space. There is no frame history to drag across cuts. Bloom extracts bright linear highlights with a soft knee at quarter resolution, then filters at eighth resolution. The threshold drops at night for warm windows and small lamps.

## Repeatable checks

Playwright Chromium 160, ANGLE Metal on Apple M1 Max, Helsinki stage at 1440 × 900, DPR 1, stage quality 1, shadows and reflections enabled, 66° gameplay FOV. The local harness serves the stage unchanged, routes module requests to the new files, and intercepts only the main camera draw. It is intentionally outside Git. For matched stills, prepare all nearby tiles and use zero delta on subsequent frames.

| View | Setup |
| --- | --- |
| Cab and reverse | Drive 12-0 or 12-1, index 0, 15:48, summer clouds for 12-0 and clear for 12-1 |
| Walk | Walk 12-0, index 1, 15:42, summer clouds |
| Crossing | Prepare menu, advance 14 seconds once. The sun projects at NDC x ≈ −1.13 |
| Sun under bridge | Eye (3020,5,−540), aim (2948,13,−610), 52°, summer clouds, hour 21.78 |
| Tree shafts | Eye (−55,4.14,−156), aim (−151,10,−175), 55°, summer clear, hour 20.05 |
| Night windows | Eye (95.67,8,−224.82), aim (202,8,−315), 64°, autumn clear, hour 1 |
| Winter low sun | Eye (−58,4.2,−142), aim (−117,13,−21), 51°, winter clear, hour 12 |
| Midday and snow | Eye (89,7.88,−212), aim (202,8,−315), 64°, hour 13, summer clear or winter snow |

## Measured performance

The target is 60 fps. These are short local measurements, with 35 warm-up frames followed by 180 samples per row, one animation callback per frame. GPU time uses WebGL2 disjoint timer queries around the complete stage frame, including any scheduled reflection. Interval measures wall time between animation callbacks. Both columns give p50 / p95 / p99 in milliseconds. Tiers were run sequentially after resetting each shot. The cab accelerates at full power, the menu camera moves and the walk camera stands at the stop with traffic running. The light test uses the free camera at the trees. The first compilation and tile loading are excluded.

| Shot | Tier | GPU ms | Interval ms |
| --- | --- | --- | --- |
| cab | 0 | 3.46 / 4.72 / 5.44 | 16.7 / 17.2 / 17.5 |
| cab | 1 | 4.39 / 6.43 / 7.28 | 16.7 / 17.2 / 17.6 |
| cab | 2 | 3.35 / 4.87 / 6.66 | 16.7 / 17.2 / 17.3 |
| cross | 0 | 2.76 / 4.99 / 6.5 | 16.7 / 17.6 / 17.8 |
| cross | 1 | 3.45 / 5.79 / 9.27 | 16.7 / 17.6 / 17.9 |
| cross | 2 | 3.88 / 6.78 / 8.32 | 16.7 / 17.5 / 17.7 |
| walk | 0 | 2.72 / 3.41 / 3.51 | 16.7 / 17.5 / 17.6 |
| walk | 1 | 3.45 / 4.46 / 5.28 | 16.7 / 17.1 / 17.5 |
| walk | 2 | 4.71 / 4.9 / 5.39 | 16.7 / 16.8 / 17 |
| light | 0 | 2.11 / 2.72 / 3.24 | 16.7 / 16.8 / 17 |
| light | 1 | 3.02 / 4.29 / 5.65 | 16.7 / 16.7 / 16.8 |
| light | 2 | 2.96 / 4.35 / 5.35 | 16.7 / 16.8 / 16.8 |
| reverse | 0 | 3.54 / 5.14 / 6.12 | 16.7 / 18.1 / 18.5 |
| reverse | 1 | 3.51 / 4.83 / 6.83 | 16.7 / 18.3 / 18.6 |
| reverse | 2 | 3.69 / 6.69 / 7.84 | 16.7 / 18.6 / 18.7 |

The crossing added about 1.1 ms of median GPU time at tier 2. At the walking stop the increase was about 2.0 ms. Short runs include scheduling and power-state variability. The reversed ordering of the cab medians illustrates why small differences here cannot rank the tiers reliably. These tests hold stage detail and display size fixed. They do not predict the cost of the stage's 4.4-megapixel ceiling.

### Lower cadence

The same drive test uses one simulation step of 1/30 s every other animation callback, with the same warm-up and sample count.

| Shot | Tier | GPU ms | Interval ms |
| --- | --- | --- | --- |
| cab | 0 | 3.22 / 5.5 / 5.99 | 33.3 / 35 / 35.4 |
| cab | 2 | 4.2 / 6.57 / 7.05 | 33.3 / 34.4 / 35 |
| reverse | 0 | 3.65 / 6.21 / 6.89 | 33.4 / 34.7 / 35.4 |
| reverse | 2 | 4.89 / 7.6 / 8.29 | 33.3 / 34 / 35 |

## Visual review and limits

The initial 76 m uniform integration put an orange wash under the deck. Weighting the nearer air more heavily and lowering the peak preserved the dark structure against the peach sky. In the tree view, narrow warm shafts reach the pavement through gaps near the centre trunk. The extra bilateral pass reduced visible grain in that patch. Shoes and stop posts sit more convincingly on the paving, with softer darkening in recessed windows. The low sun still lifts distant dark surfaces and the effect is deliberately quiet when facing away from it.

* Screen-space contact shading cannot recover hidden surfaces. Fine wires, leaves and small distant contacts can be missed by the reduced-resolution field. The directional map retains its existing resolution, coverage and PCF softness. Moving shadow-map boundaries and fine foliage may still shimmer. Cloud cover modulates the light globally. Individual cloud banks do not cast shadows into the volume.
* The HDR pass blends transparent surfaces in linear space. Glass and precipitation without depth writes use the geometry behind them for contact and air depth. Materials marked `toneMapped: false`, including dashboard art, participate in the final display transform along with the rest of the resolved image. The blue panels look deeper and slightly more saturated, though the instrument text stayed legible. Exact preservation would require a separate overlay or mask from the stage.
* The module does not add reflective surfaces or change the source geometry. Bloom on the water comes from the existing highlights. It cannot repair missing reflection content or aliasing already present in the mirror.

Across the inspected daytime, night and snow stills I saw no black sky, dark cutout borders or missing alpha layers. Switching through tiers 1, 2, 0 and 2 with shadows off and on at 1001 × 667, 390 × 844 and 1920 × 1080 produced no WebGL errors and returned to the canvas. Disposal dropped the renderer's texture count from 94 to 87 and geometry count from 680 to 679. The next direct frame succeeded.

## High film curve and street-scale light

High replaces the neutral transform in the last pass with its own film curve. Neutral subtracts the darkest channel near black, which turned blue-grey shade into navy and night streets into near black. The curve rolls each channel through a soft toe and a long shoulder. `sky.u.film` holds its exposure. Zero keeps the neutral transform for the title, the sunset poster and the lighter tiers.

A quarter-resolution pass gathers blocked sky and sunlit colour within 5.2 m of each surface. A 4 × 4 rotation pattern and a matching depth-aware resolve cancel the sampling pattern without frame history. The final pass darkens wall bases, eaves and arches and adds the bounced colour. Only surfaces on screen contribute.

Capture the review views with `.venv/bin/python -m qa.immersion STAGE`. Use `--against OLD_WEB` for alternating GPU timings and add `--motion` for shimmer on line 12 in both directions at 15 and 60 Hz.

A second sun map covers 920 m of buildings, landmarks and bridges beyond the detailed one. It is redrawn after 48 m of travel, a visible change in sun angle or a streamed tile. The final pass applies it from scene depth with the same sun and sky terms as the materials, so city shaders gain no sampler. Distant trees cast nothing. Vehicles are left out because the map can be several seconds old.

## Lens, glass and lamp glow

The last pass on High also draws what a camera in the vehicle would see. `src/optics/cinema.ts` owns these effects, and `sky.u.film` switches all of them off for the lighter tiers and the title.

- Sun glare is sampled from scene depth, so buildings, wires and leaves dim it as they cross the disc. It adds veiling light, streaks, faint lens ghosts and lit dust on the windscreen.
- Rain beads are placed in metres on the windscreen and side windows of the tram. They bend the street behind them and stay put when the head turns. Each wiper clears the arc its own mesh sweeps. A new wiper needs a kind in `unwiped()` and `follow()`.
- Motion blur follows the camera with a fixed 1/80 s shutter, so 15 and 60 Hz streak alike. It is off with reduced motion, on foot and in cameras that follow the vehicle.
- Lamps scatter light in damp air and light the ground by the recovered surface colour. High draws them to 150 m, 160 at a time.

## Ultra

Ultra keeps `settings.quality` at 2 and sets `settings.ultra`, so everything that asks for High still gets it. The optics and rain modules see it as tier 3. It renders up to 8.3 megapixels at twice the CSS resolution, doubles both sun maps to 4096, redraws the water and wet-street mirrors every moving frame at 1632 × 936 and 1280 × 720, gathers bounced light at half resolution from 9 m, follows sunbeams 520 m down a street, and keeps detailed tiles and trees further out. Expect two to three times High's GPU time in the centre.

`src/flora/blades.ts` grows real grass within 46 m of the eye. Each 12 m cell scatters up to 120 tufts per square metre on the compiled ground. Tufts skip kerbs, the rails and the shafts cut in the terrain, and stay below the railheads on grass track. They take their colour from the swatches of the turf below them, bend in the wind and are gone in winter. Outer strands, contrast and density fade with distance so the lawn stays calm from a moving tram. At most two cells fill in a frame. `lawn-noon` and `lawn-low` in `qa/immersion.py` show it.

`src/surroundings/index.ts` lets windows mirror the live street. It draws the scene along six axes from the eye, 768 pixels square and 420 m deep, into one texture with its depth. Each pane then follows its reflected ray through those views until it meets a wall, a tram or a passer-by. Hits are placed in the world, so an older set of views still lines up: two views are redrawn each frame and the finished set replaces the last. Inside a tram the point rides 3.2 m above the eye, clear of the roof. The views share one flat texture because writing the faces of a cube texture took some 30 ms a frame in Chrome on an M1 Max. The panes carry the `STREET_MIRROR` define on Ultra only. `street-noon` and `tram-noon` show it.

## Weathered walls

On High, `weathered()` in the façade shader adds trowelled relief lit from the sun's side, uneven colour, repairs, soot runs below the eaves and splash dust at the foot. Sills streak the render under their ends. Everything is noise in metres along the wall, so it needs no textures or streaming, and each octave averages out before it reaches a pixel.
