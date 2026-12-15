# Station surface checks, 15 December 2026

The owner reported flicker on repeated platform beams and columns. These local checks compare the ten-station city at `bc849f9` with the hall geometry changes alone. The escalator banks are unchanged.

Run after `npm run build` with the ten-station city installed.

    node --test tests/metro-stations.test.mjs tests/panels.test.mjs
    .venv/bin/python qa/station_depth.py --oblique --out .local/station-check
    .venv/bin/python qa/station_depth.py --moving Rautatientori --out .local/station-walk

Headless Chromium on M1 Max Metal rendered each 960 × 540 pose at 15 and 60 Hz simulation steps. Normal images matched at both rates and after restoring the depth test. Counts sum pixels where strict depth changed an RGB channel by at least four levels. The six standard views cover both directions down the aisle, up at the ceiling and towards the station name. The two oblique views face the central beams. A count measures sensitivity to equal depth at these poses. It cannot rule out flicker elsewhere.

| Station | Six light | Six high | Oblique light | Oblique high |
| --- | ---: | ---: | ---: | ---: |
| Koivusaari | 29 → 6 | 31 → 8 | 17 → 2 | 16 → 1 |
| Lauttasaari | 51 → 3 | 50 → 2 | 13 → 5 | 13 → 5 |
| Ruoholahti | 104 → 4 | 98 → 2 | 22 → 3 | 22 → 3 |
| Kamppi | 51 → 22 | 55 → 24 | 16 → 5 | 17 → 6 |
| Rautatientori | 36 → 3 | 39 → 4 | 33 → 29 | 34 → 30 |
| Helsingin yliopisto | 20 → 10 | 23 → 10 | 7 → 1 | 7 → 1 |
| Hakaniemi | 181 → 144 | 147 → 144 | 26 → 22 | 23 → 22 |
| Sörnäinen | 6 → 2 | 7 → 2 | 26 → 1 | 26 → 1 |
| Kalasatama | 2 → 2 | 2 → 2 | 0 → 0 | 0 → 0 |
| Kulosaari | 2 → 2 | 7 → 7 | 3 → 3 | 4 → 4 |
| Total | 482 → 198 | 459 → 205 | 163 → 71 | 162 → 73 |

The Rautatientori walk adds 15 positions per side to the six standard views. Light fell from 119 to 32 and high from 131 to 38. The largest remaining light sample had nine changed pixels. Rays at eight of those pixel centres reached edges of a notice board and a column base. The adjacent faces meet at an angle.

## What changed

The floor and ceiling own the horizontal contact faces of boxes inside the hall, including the western islands' textured roofs. A cap that extends beyond the tapered ceiling stays closed. The end walls meet the vault at its spring line. Ruoholahti has separate central and side spans. Hakaniemi's battens and the stone between them share each chord of the vault. The name ribbon retains its original lettering and painted spans.

The largest remaining clusters follow the escalator rails. At Hakaniemi the steel sides and black handrails share a 7 cm strip along the slope. Before the hall changes, centre rays through 66 of 78 affected pixels in one light aisle view hit both colours at the same distance. The same join appears in the Kamppi, Helsingin yliopisto and Rautatientori views. Recheck these after the bank changes.

## Geometry cost

Across the eight underground rooms, light went from 201,150 to 197,422 triangles and high from 240,002 to 236,586. The combined index and vertex buffers fell from 11,365,332 to 11,161,556 bytes in light and from 13,481,004 to 13,295,740 in high. Both versions use 40 meshes. This excludes textures and temporary allocations.

Six alternating browser builds of all eight rooms after two warmups per version gave overlapping times. Light medians were 94.4 ms (88.5–100.7) and 92.5 ms (87–95.7). High medians were 106.2 ms (103–116.5) and 103.3 ms (101.3–107.7). These measure `createStations` including canvas work, with disposal outside the sample. Other checks ran concurrently. No speed or GPU frame-time conclusion follows.

## Line 12 controls

The five-second `DRIVE` replay in [streaming.py](../qa/streaming.py) ran with both walk and drive for 12-0 and 12-1 at both rates and both quality extremes. All 16 runs passed the movement, tile selection and WebGL checks. Each walk covered 8.73 m. Cab travel was 35.35 m on 12-0 and 52.13 m on 12-1. The distances matched across rates and quality settings.
