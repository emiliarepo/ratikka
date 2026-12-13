# Evening sky and wave reflections

Local WebGL 2 study for line 12. The change is confined to the weather module. It adds one scalar shared by the sky and sea, one more sample of the existing slope texture, and no new textures, assets, downloads or rendering passes. Existing callers, the warmup hook and the optional Optics and Rainlight integrations keep their original interfaces.

## Light and water

The existing Helsinki solar calculation drives the sky, light and reflection. The sun updates once per simulated second to reduce visible steps. A low western sun warms the horizon, lit cloud faces and ground bounce. The upper sky keeps its blue and shaded banks stay slate. The morning uses a much weaker warm tint. Mist and heavy cloud attenuate the golden halo. Six density probes through the bank still control the visible cloud volume, with soft edges and partial forward scattering through backlit cloud.

The sea combines crossing wave trains with a fourth, short ripple layer and a slightly sharper mip bias. A wide band of small glints and a narrower facet highlight follow the reflected direction. The linear eight-bit mirror can clip bright colours before tone mapping. A warm correction near saturation and an estimate of open sky from the reflected brightness help preserve the contrast of dark bridge reflections. A cool glint follows the existing decorative moon. With reflections off the analytic sky and wave lighting remain active.

## Repeating the visual check

Use the stage and stock fixtures at 1440 × 900 with neutral tone mapping, time 80 s and wind 0.4. The bridge camera matches both native studies exactly. Rust uses a fixed synthetic sun, so its disc falls in a different part of the frame. The WebGL study keeps the time from the Metal comparison and also samples later hours. Hours are decimal local time.

| View | Eye | Aim | Vertical FOV | Hour and conditions |
| --- | --- | --- | --- | --- |
| Bridge | 3357,12,-274 | 3104,54,-486 | 40 | Summer clouds at 6, 13, 20.4, 20.95, 21.51, 22.26, 23 and 1 |
| Deck | 3048,26.8,-537 | 3133,32,-485 | 57 | 17.9 summer clouds |
| Square | -61,8,-106 | -105,7,-210 | 52 | 15 summer clouds and 16 summer rain |
| Sea | 2960,2,-410 | 2910,-6,-510 | 62 | 15 summer clouds |
| Quay | 1535,5,-1136 | 1495,4,-1250 | 56 | 18.3 summer clouds |
| Moon | 2840,7,-431 | 2740,-2,-500 | 59 | 1 autumn clear |

Also use the stock bridge cab at 3760 m and the native Metal zoo and tram side presets. Repeat the bridge at 20.4 in clear weather, overcast, rain, mist and winter snow. Check with both optional effects enabled at tier 2 and with the planar mirror disabled.

## Motion measurements

Headless Chromium 160 on M1 Max, ANGLE Metal WebGL 2. Test the actual game stage at 1440 × 900, tier 2, summer clouds at 20.4. Start both cabs at 3760 m at 8 m/s with no control input. For the bay, move the free camera right from the bridge view at 9 m/s. Warm up 32 frames at 60 Hz or 8 at 15 Hz. Measure 120 or 30 frames respectively with one or four animation callbacks per simulation update. Tier 0 uses the stage's built-in pixel cap, shadows off and reflections off.

Times in milliseconds are median / p95. CPU covers the synchronous stage frame including draw submission. GPU is the elapsed WebGL timer query around that frame, including reflections. Interval includes browser scheduling. Both means Optics and Rainlight together. These short samples measure warm motion and cannot establish sustained frame rate or device performance elsewhere.

| Setup | View and Hz | CPU | GPU | Interval | GPU samples |
| --- | --- | --- | --- | --- | --- |
| Before | bay 60 | 2.40 / 3.60 | 3.06 / 5.57 | 16.70 / 17.20 | 120 |
| Before | 12-0 60 | 2.70 / 3.60 | 3.21 / 5.50 | 16.70 / 17.10 | 120 |
| Before | 12-1 60 | 3.00 / 4.40 | 4.14 / 7.65 | 16.70 / 16.80 | 120 |
| Before | 12-0 15 | 6.30 / 8.70 | 4.13 / 6.59 | 66.60 / 67.20 | 30 |
| Before | 12-1 15 | 6.20 / 8.80 | 5.90 / 9.18 | 66.70 / 67.50 | 30 |
| After | bay 60 | 2.80 / 4.10 | 3.01 / 5.78 | 16.70 / 17.50 | 120 |
| After | 12-0 60 | 3.00 / 4.10 | 3.03 / 5.87 | 16.70 / 17.60 | 120 |
| After | 12-1 60 | 3.10 / 4.80 | 4.14 / 8.46 | 16.70 / 17.40 | 120 |
| After | 12-0 15 | 2.90 / 3.90 | 4.53 / 6.46 | 66.70 / 67.30 | 30 |
| After | 12-1 15 | 3.30 / 4.50 | 5.91 / 9.84 | 66.70 / 67.30 | 30 |
| Before + both | bay 60 | 2.70 / 4.00 | 4.18 / 7.50 | 16.70 / 17.50 | 120 |
| Before + both | 12-0 60 | 2.80 / 3.70 | 4.02 / 6.59 | 16.70 / 17.40 | 120 |
| Before + both | 12-1 60 | 2.80 / 3.90 | 5.30 / 10.07 | 16.70 / 17.40 | 120 |
| Before + both | 12-0 15 | 3.30 / 6.80 | 5.28 / 7.48 | 66.70 / 66.90 | 30 |
| Before + both | 12-1 15 | 3.70 / 8.90 | 7.52 / 10.40 | 66.70 / 67.10 | 30 |
| After + both | bay 60 | 2.70 / 3.90 | 4.08 / 7.47 | 16.70 / 17.60 | 120 |
| After + both | 12-0 60 | 2.80 / 3.70 | 4.08 / 6.55 | 16.70 / 17.40 | 120 |
| After + both | 12-1 60 | 3.10 / 4.10 | 5.22 / 9.35 | 16.70 / 17.60 | 120 |
| After + both | 12-0 15 | 4.00 / 7.60 | 5.93 / 7.44 | 66.70 / 67.40 | 30 |
| After + both | 12-1 15 | 5.90 / 9.10 | 7.08 / 11.37 | 66.70 / 67.60 | 30 |
| After tier 0 | bay 60 | 1.60 / 4.90 | 1.68 / 2.19 | 16.70 / 17.60 | 120 |
| After tier 0 | 12-0 60 | 1.60 / 3.10 | 1.86 / 3.23 | 16.70 / 17.30 | 120 |
| After tier 0 | 12-1 60 | 1.50 / 1.90 | 1.98 / 3.05 | 16.70 / 17.40 | 120 |
| After tier 0 | 12-0 15 | 1.60 / 1.90 | 3.33 / 3.74 | 66.70 / 67.50 | 30 |
| After tier 0 | 12-1 15 | 1.60 / 1.80 | 3.00 / 3.55 | 66.60 / 67.10 | 30 |

At both rates the outbound cab reached 3779.151 m and inbound reached 3781.093 m after the same simulated time. WebGL returned zero errors and the disjoint flag stayed clear. The tier 0 drawing buffer was 1368 × 855 in the same viewport. Ambient system load and scheduling vary between runs, particularly at 15 Hz. Treat small differences as noisy. Separate tier 2 renders showed the wet paving in the square and glass on the tram side. The warmup hook applied cleanly alongside both effects. A rainy drive with all three active passed outbound at 60 Hz and inbound at 15 Hz with no WebGL errors.

In the 20.4 bridge still one pixel out of 1,296,000 reached 250 or higher in all three display channels. With both effects active no pixels met that threshold. The disc remained distinct from the golden halo and the bridge underside stayed dark. Morning and midday views retained a blue sky.

## Visual limits

The simulated sun sits higher and farther left than the Rust disc at 20.4. Later in the evening it passes behind the cables. The cloud bank still flattens near the waterline and its coverage does not cast local shadows. The far shore retains a sharp tree line. The sea is planar, with no displacement or wakes. The reflected skyline breaks up more in gusts and very small glints can shimmer. Reflected brightness only approximates sky visibility, so bright objects can admit stray glints. Tier 0 loses reflected structures and individual clouds. The night sky uses a decorative moon and the shallow angles under the bridge remain very dark.
