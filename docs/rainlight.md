# Rainlight

Rainlight changes the light on nearby paved terrain and the outside of detailed tram windows. It uses the live sky, buildings, survey meshes, nearby trees and, for the road, the nearest detailed tram body. No new assets, source data, dependencies or changes to compiled positions are required.

## Stage integration

The game activates nearby reflections at Balanced and High when reflections are enabled. In `web/view/stage.js`, import the factory and create one instance after creating the fleet and before the first frame.

```js
import {createRainlight} from '../rainlight/index.js'

// Inside makeStage, after fleet.setRoute
const rainlight = createRainlight(display, scene, camera, city, sky, fleet)
```

After `sky.reflect(...)` and before the main draw, call

```js
rainlight.update(ctx, settings.quality, settings.reflections)
```

Keep the normal main draw or `optics.render(ctx, settings.quality)`. Rainlight has no screen pass, exposure adjustment or effect on the water camera's render target. Call `rainlight.dispose()` at stage teardown, before disposing the renderer. It restores material hooks, detaches listeners and releases both targets. A streamed material's own disposal removes it from the patch registry.

The module chains the current material shaders. If refactoring terrain or tram finishes, preserve the insertion points in `shaders.js` or expose explicit hooks for the paving grid, diffuse wetness and final outgoing light, and the exterior branch of the glass shader. Unknown terrain shader variants skip the patch. The existing glass back-face treatment remains intact. Inside a carriage the side capture stops.

## Rendering and limits

World-space grain, the existing paving cells and joints, and expanding drop rings break up the reflection. The paved areas darken between pools. The smoothest patches retain sharp detail while coarse stone samples blurrier mip levels. The effect fades from 54 to 125 metres. Natural land, ballast, winter ground, distant terrain and water retain their existing materials. Puddles are a visual pattern, without hydrological simulation.

Ground uses a reflected camera across the terrain height under the eye. A guard band and the saved capture matrix keep the image registered during turns between refreshes. Glass mirrors the viewer across the nearer side of the nearest detailed section, including the surrounding pavement, and fades to a directional sky at the curved ends. Both captures exclude the receiving surfaces, use linear RGBA8 and depth, and restore the active target and shadow update flags in a finally block.

| Quality | Road in rain | Exterior glass in any weather |
| --- | --- | --- |
| 0 or reflections disabled | Sky gradient only | Sky gradient only |
| 1 | 352 × 198 every 3 frames | 400 × 224 every 4 frames |
| 2 | 512 × 288 every 2 frames | 704 × 396 every 2 frames |

Large changes in position, orientation, time or quality can trigger earlier captures. The two targets together cost approximately 1.42 MiB at quality 1 and 3.80 MiB at quality 2 assuming four bytes each for colour and depth, plus colour mips. This estimate excludes driver overhead and shader programs. Lowering quality to zero stops captures and keeps any already allocated targets available for reuse.

The square can still look too glossy beneath dense trees. A horizontal plane misregisters steep streets, kerbs and changes in grade. Raised platforms and separate deck meshes look dry. Captures omit vehicles other than the nearest detailed tram, pedestrians, some landmarks, wires and street furniture. Reflections can therefore be missing beneath cars. The shared glass view loses accuracy around articulated ends, on a second tram and close to walls. At grazing angles glass can obscure passengers. Moving silhouettes update in steps, especially at low frame rates. Bright lights clip at the RGBA8 ceiling.

## Isolated checks before integration

The timings below used an earlier, coarser reflection. See the [combined comparison](renderers.md) for measurements of the current pair of passes.

The scratch Playwright harness served the live web directory and inserted the stage calls in memory. Captures, scripts and logs stay under `.local/rainlight/`. Use the production city bundle, 1280 × 720, resolution 1, shadows and reflections on, quality 1, summer rain, 14:00, FOV 66. Prepare drive mode on 12-0 at stop index 0 with all tiles, then render eight 1/60 s frames per view.

- For the square use `lens.fly({x:-55,y:4.14,z:-156,yaw:1.98,pitch:-.22,fov:63})`. Compare `before-square.jpg` and `final-square.jpg`. Also check winter, low and high.
- For the street use `lens.fly({x:94,y:7.88,z:-210,yaw:-.83,pitch:-.20,fov:64})`. Repeat at 23:36 for the amber window reflections on setts. The earlier baseline street camera intersected traffic, so use the square for a matched road comparison.
- For the side view set a to `game.route.pose(game.train.s+5,6)` and b to `game.route.pose(game.train.s-3)`. Fly at a with y raised by 1.55, yaw `Math.atan2(a.x-b.x,a.z-b.z)`, pitch −0.035 and FOV 59. Compare the side, sidedry and sidenight pairs. Also check the saloon and walking at stop 1.
- For the reverse cab use 12-1 at the penultimate stop. For a paced motion test pause simulation, advance chainage by 8/24 metres each frame and call `frame(1/24,{})` 60 times at 24 Hz. With optics enabled this took 2.507 s outbound and 2.504 s inbound. These are camera tests, with the speed gauge stationary.

Chromium 160 on M1 Max Metal and Playwright WebKit 27.2 on Apple GPU returned no GL errors or failed tiles in the square, side, dry side, reverse cab and walking checks. Chromium also passed a forced render exception test for target and shadow flag restoration and rendered after disposal. The first treatment read as floodwater. Subsequent passes reduced the continuous sheen, varied the pool shapes and dimmed the bottom of the glass.

The target is 60 fps. In short Chromium samples without optics, 145 animation frames per run, the measured mean interval after warmup was 16.67 ms and the 95th percentile was 16.7–16.8 ms. Mean CPU time inside frame, including submission, was 2.18 → 2.49 ms outbound, 2.70 → 2.75 ms inbound and 2.64 → 2.86 ms alongside the tram. Cab position advanced at 7 m/s, with simulation paused. The side view panned by 0.0006 radians per frame. Quality 1 added 49 captures in 145 cab frames and 64 alongside, averaging 12–33 draw calls per capture. The low tier added none. These short runs do not establish GPU headroom at Retina resolution or sustained performance through the full route.
