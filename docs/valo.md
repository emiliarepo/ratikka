# High lighting

Local WebGL 2 work for the High preset. The owner asked for a more convincing low sun, depth, rain, lit interiors and night streets while keeping the title, sunset, menu poster, tunnel visibility and lighter presets intact.

## Rendering

- Only quality 2 in a live world receives the lighting profile. The menu and the sunset poster bypass it. A smooth gate also retains the summer western sky and sea at golden hour. No URL switch is needed.
- The directional shadow camera follows whole texels in its own coordinate system. Its basis includes the existing minimum light elevation. The sun moves between the one-second colour updates. A tilted hemisphere gives open shade a different colour from direct sunlight.
- Height-dependent haze uses scene depth in the existing HDR composite. On the direct path the original distance fog carries the full load. An upper crossing or Junatie surface above the eye fades precipitation and lets nearby dark tones recover gradually. The sky, bright tunnel exit and cab instruments keep their normal exposure.
- Real façade apertures determine window light, with stable room colours, interior falloff, blinds, curtains and glancing highlights. Light reaching the pavement comes from nearby bright pixels in the existing half-resolution lighting pass. The denoiser carries that signal in its alpha channel. Street lamps use existing fixture positions and ranges. Wet paving uses two wider taps of the existing reflection.
- No extra render pass, scene lights, geometry, image assets, depth readbacks or history buffer. The lighter presets retain their previous light and rain response. Touch devices still start at the light preset.

## Repeating the checks

Use a 1280 × 800 stage at resolution 1 with reduced motion, shadows, optics and reflections on for High. Prepare the route in the exterior view with the indicated tram centre in metres, then use the free camera. Set the time in decimal local hours. Prepare the visible city around the final camera and draw four frames with zero elapsed time. The `hill`, `rain` and `november` cameras also appear in `qa/postcards.py`.

| View | Route and centre | Eye | Aim | Vertical FOV | Time, season and weather |
| --- | --- | --- | --- | --- | --- |
| Day | 12-0 at 480 | 211,9,-411 | 174,12,-368 | 30 | 13.8 summer clear |
| Dawn | 12-0 at 3760 | 2904,9,-462 | 3012,26,-540 | 48 | 5.25 summer clouds |
| Rain | 12-0 at 369 | 159,7.38,-319 | 132,8.35,-290 | 29 | 21.98 summer rain |
| Fog above the city | 12-0 at 129 | 340,119,150 | -78,16,-328 | 55 | 13 spring mist |
| Dusk and night | 12-0 at 232 | 95.67,8,-224.82 | 202,9,-315 | 64 | Autumn at 19.25 clouds, 1 clear and 1 rain |
| Wet station | 12-1 at 7520 | -39,4.2,-183 | -91,12,-274 | 31 | 22.64 autumn rain |
| Lamp pools | 12-0 at 95 | -61,8,-106 | -105,7,-210 | 52 | 1 autumn rain |
| Sunset | 12-0 at 4110 | 3357,12,-274 | 3104,54,-486 | 40 | 21.51 summer clouds |

Check the opening menu and go back to it after a rainy night. Repeat the main cameras at qualities 1 and 0, disabling shadows and reflections on 0. For motion at 15 and 60 Hz, start line 12 at 10 m/s from 438 m outbound in the cab and 7160 m inbound in the front window. For the underpass, drive line 13 outbound from 3956 m at 12 m/s in clear weather and rain, then from 1244 m in rain.

## Local checks

The matched stage ran on Chromium 160 with ANGLE Metal WebGL 2 on an M1 Max. Each camera below had 30 warmup frames and 90 timed frames with a 1/60 s simulation step. A WebGL elapsed-time query covered each full stage frame including reflections. The queries all returned valid results. Draw counts and texture counts matched for these four cameras. The numbers are short samples on one shared Mac.

| View | Original GPU median / p95, ms | High GPU median / p95, ms |
| --- | --- | --- |
| Day | 4.43 / 6.78 | 4.47 / 6.72 |
| Dawn | 2.99 / 4.81 | 3.19 / 5.30 |
| Rain | 3.87 / 5.73 | 4.21 / 6.57 |
| Night in rain | 3.92 / 5.62 | 4.21 / 6.05 |

Both line 12 cameras matched the original train and eye positions on every frame. Over two thirds of a second the sun advanced on all 10 steps at 15 Hz and all 40 at 60 Hz. The largest fractional texel change of a fixed shadow anchor fell from 0.433 to 0.043 across these four runs. Under Vallila and Junatie, local adaptation rose and recovered while the renderer exposure stayed constant.

The title and western summer sunset changed by at most one code value per colour channel. The bird sunset matched exactly. Across the two lower tiers the largest mean absolute channel difference was below 0.0003 on an eight-bit scale, with small differences around individual rain streaks. Touch was emulated in Chromium.

## Limits

Screen-space bounce fades as a source leaves the image. Only the compiled upper surfaces queried by the profile shelter the camera. A roof represented solely by a visual mesh cannot signal cover. A wet reflection still uses the local road plane, so the existing approximation is visible at changes of grade.
