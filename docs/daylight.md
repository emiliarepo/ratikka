# Clear daylight on High

Local graphics pass against 326df46. The request was to give ordinary and hand-built streets stronger sunlight, readable shade and green canopy highlights while preserving the title, golden hour, lower tiers, winter and bad weather. These results describe the local build only.

The existing directional light takes over some of the hemisphere fill as the clear sun rises. The ground half of the hemisphere gives shaded surfaces a modest warm bounce. At midday the beam is nearly neutral. Morning and late afternoon warm the beam and horizon together. The sky, glass and sea share the same colours. Less distance fog keeps the far shore readable. No changes to exposure, shadow maps, draw passes, geometry or baked city data.

Wall grain keeps its mean reflectance while increasing the range of the existing noise. The foliage shader changes the colour of the open-sky end of its existing diffuse response. Both use uniforms in place of constants. The seasonal atlas, cutout depth and mesh generation are unchanged. The flora snapshots include shader source and uniforms, so both hashes changed.

## Reproduce

Use the same city bundle, viewport and build tools on both revisions. For the baseline run the new QA scripts against the old browser build. Run one Chromium session at a time.

```sh
npm run build
npm run typecheck
FLORA_TILE=web/city/tiles/9_-10.rc node --test tests/{lighting,flora}.test.mjs
python3 qa/daylight.py after 2 60
python3 qa/daylight.py high15 2 15
python3 qa/daylight.py low60 0 60
python3 qa/daylight.py low15 0 15
```

[The camera list](../qa/daylight.py) writes 16 PNGs per run under `.local/captures/daylight/<label>`. Frames are 960 × 600. Both cadences advance the stage by 2/15 second after preparation. These are simulation steps, not measured frame rates. Each run checks the WebGL context, missing tiles, browser errors and near-white area. Fewer than 0.1% of pixels may reach 250 on all three channels in each view. This catches broad clipping while allowing small specular glints. The lighting tests cover the material reset, solar colour, wall contrast and exposure.

## What changed in the views

- **Line 12 at 13:00**. The outbound tram and cab retain light body panels and readable instruments. The shaded wall beside the stop is darker. On the inbound grass track the eastern tree crowns separate into green and blue-green areas.
- **Senate Square and Tripla**. The cathedral columns stay distinct against the deeper blue sky. Tripla's glazed bays alternate between dark and bright reflections. The close residential facade shows more variation across the brick and recessed windows.
- **Juno at 08:30, 13:00 and 18:30**. The morning sun warms the upper wall. Midday shows cool shade against the pale quay. The evening light warms the tram and opposite bank.
- **Bridge and bay**. More of the island tree line and its reflection survive the haze. The water still uses the existing wave field and mirror.

The cathedral inspection camera was only 5 cm above the packed cobbles. The near plane cut through the square, exposing water below the ground. Raising the camera from 7.50 m to 9.10 m puts it at a pedestrian eye height of 1.65 m. The revised view shows paved ground. Forest clumps remain rounded and the close shaded façade is darker. Moving foliage, water and traffic can vary between frames.

## Local measurements

Chromium 160 on an Apple M1 Max reported ANGLE Metal for all four runs. All 64 frames passed. Across the 16 High views at 60 Hz the count of near-white pixels was four both before and after. The largest mean absolute RGB channel difference between 15 and 60 Hz captures was 0.079 on High and 0.126 on Low, rounded up on a 0–255 scale. Against the Low baseline at 15 Hz the largest such difference was 0.171. All three maxima occurred over the bay. No GPU timings were collected.

## Rendering cost of the combined daylight and foliage update

The first comparison above isolated colour changes. For a second comparison on the same M1 Max, I measured the new daylight and [seasonal tree rendering](flora.md) together against the earlier renderer. Both clients used the same 2,171-tile fixture, city settings and cameras. The command accepts multiple built web directories. It serves one at a time and rejects camera or framebuffer differences, graphics failures and disjoint timer samples.

```sh
python3 qa/sun_cost.py "$before" web web "$before" --views tram forest island sea tripla --quality 2
python3 qa/sun_cost.py "$before" web web "$before" --views tram forest island sea tripla --quality 0
```

Set `before` to an absolute path to the comparison client, built from 5f3410f with the same city and audio. Each camera warmed up for 30 frames before 90 measurements at 1280 × 800. The values are the average of the two run medians in milliseconds. The WebGL timer covers the full frame. An unsupported timer gives a null value, separate from CPU submission time.

| Camera | High before | High after | Low before | Low after |
|---|---:|---:|---:|---:|
| Tram | 9.44 | 9.18 | 7.51 | 7.11 |
| Forest | 9.04 | 8.67 | 4.77 | 4.72 |
| Island | 8.21 | 7.98 | 5.33 | 5.36 |
| Sea | 5.48 | 5.39 | 3.95 | 3.73 |
| Tripla | 8.24 | 7.87 | 6.09 | 5.71 |

High dropped from 3.50 million to 2.69 million triangles in the forest view and from 3.93 million to 3.08 million on the island. Low adds about 29,400 triangles on the island. The largest increase in High's 95th percentile GPU time was 0.31 ms at the tram. The averages of the two 95th percentile frame intervals stayed between 16.7 and 16.8 ms. Two runs per client do not establish small speed differences, especially with concurrent CPU work.

The renderer reported the same average geometry and texture counts on High. The two tree sweeps in the foliage report measure active plant buffers directly. Changes ranged from a 52,448 byte reduction to a 55,396 byte increase across both quality settings. These are local GPU and buffer observations. They leave physical phone memory and sustained thermal performance unmeasured.

After integration, 64 additional renders covered both quality tiers at 15 and 60 simulation steps per second across the 16 daylight views, including the corrected cathedral camera.
