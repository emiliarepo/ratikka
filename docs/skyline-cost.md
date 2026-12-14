# Light skyline memory

Local comparison with `7deff8e` and the packed city with effective façade cuts. No bake or public release.

Run `npm run build`, then `node qa/openings.mjs cost` and `node --test tests/{openings,roof,skyline-residency,skyline-geometry}.test.mjs`. The cost check streams buildings around x −50, z −169 at 1,450 m. It counts only the first two rows below.

| Bytes across 166 batches | Original | Packed |
| --- | ---: | ---: |
| Window attributes | 4,576,344 | 3,844,512 |
| Window textures | 3,956,736 | 1,223,680 |
| Other vertex data | 13,894,488 | 11,698,992 |
| Indices | 0 | 1,116,510 |
| Total | 22,427,568 | 17,883,694 |

Each batch keeps its own texture and draw. In 154 batches the first row stores a palette of window values. Each remaining byte selects one value. The shader spends one extra texture fetch per sampled cell. Small grids and grids with more than 256 distinct values keep direct addressing. The palette preserves all four channels. `openingData` returns the physical bytes, so a streamed palette cell at address i uses the RGBA entry numbered by byte 1024 + i.

After normal and colour packing, batches with at most 65,535 corners share bit-identical vertices. The index preserves triangle order. A local replay expanded all 572,043 corners against the original build and compared positions, colours, normals and window attributes. All matched, as did 989,184 RGBA entries including row padding. The mixed batch test checks measured and footprint walls together.

## Startup cost

Five alternating fresh Node 20.18.0 processes per build ran the same cost check. Process CPU around the first sky.update call rose in every pair. Median CPU was 1,097 ms before and 1,127 ms after. Ranges were 1,043 to 1,157 and 1,086 to 1,188 ms. A separate CPU profile showed layout and base64 decoding ahead of indexing. Peak process RSS from process.resourceUsage included file loading and parsing. Medians were 435,648 and 427,008 KiB, with ranges of 426,624 to 449,008 and 420,464 to 436,496 KiB. The ranges overlap on this shared machine. The 4,543,874 byte saving counts retained buffers once each. Physical phone memory and GPU time remain unmeasured.

## Render check

Chromium WebGL 2 on M1 Max Metal rendered the four line 12 cameras in `qa/openings.py` at 512 × 320 with streaming enabled in CityView. Both directions of each three-metre traverse at 15 and 60 simulation samples per second gave 16 identical endpoint PNGs across builds. Repeating with just the horizon, an empty active set, a 1,450 m radius and white ambient light at intensity 3 gave another 16 identical pairs. The isolated view shows plain rectangular panes without close trim, and the street view still has abrupt paving edges near the crossing. These checks cover selected cameras only.
