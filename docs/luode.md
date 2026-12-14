# Northwestern pavements and Käpylä

14 December 2026. Local partial comparison on `04f6e47` using [Kaari](kaari.md) and the
30 route poses. No release or full bake. In the full build call `luode.prepare(city)`
once immediately after `meilahti.prepare(city)`, before `safety(city)` and `Space(city)`.

The Mäkelänkatu and Paciuksenkatu shoulders follow the street grade across the
surveyed walk, tapering into the banks before the stairs and lower approaches.
Hesperianpuisto and Munkkiniemen puistotie 15 had hollows below the paved links.
Korppaanmäentie had a single sharp step between two walks. Crossfalls and tapers
are estimates. At Metsolantie the mapped widths of five OSM walks override only
the intersecting YLRE lawns, leaving small clearances around registered trunks.

| Site | Cell | Local x, z | Triangle slope before → after (m/m) |
| --- | --- | --- | --- |
| Mäkelänkatu west, 1 and 1T | `-1_-25` | −139.5, −4721.5 | 1.277 → 0.014 |
| Mäkelänkatu east | `-1_-25` | −100.5, −4739.5 | 1.585 → 0.014 |
| Paciuksenkatu, 4 | `-15_-14` | −2747.5, −2515.5 | 0.588 → 0.060 |
| Paciuksenkatu across the seam | `-15_-13` | −2717.5, −2494.5 | 0.885 → 0.060 |
| Munkkiniemen puistotie, 4 | `-20_-17` | −3726.5, −3137.5 | 1.115 → 0.030 |
| Hesperianpuisto, 1, 1T and 8 | `-5_-8` | −812.5, −1450.5 | 0.674 → 0.102 |
| Korppaanmäentie, 10 | `-16_-23` | −2976.5, −4244.5 | 0.778 → 0.095 |

## Local checks

The fixture used cropped source layers, actual terrain and water, and packed near
tiles with buildings, walls, vegetation and movement paths. It omitted secondary
rail geometry and the rest of the city. Both directions of all five lines retained
the same terrain at 7,194 nearby centre and ±1.5 m samples. All 27 seams matched.
The seven tiles lost 363 paved squares at or above 0.16 m/m and gained none.
At Metsolantie, `0_-27`, 289 grass texels became setts and 57 became asphalt walk.
All 11 `Ground.move` probes passed both ways at ≤10 cm intervals. All five access
paths stayed paved. The existing 30 cm platform lip on w875414794 remains.

Matched WebGL 2 walking view in summer, clear at 15:45, 960 × 540, vertical FOV
54°, eye (−819.2, 6.73, −1444.98), target (−807.4, 3.8, −1450.65). The dip at the
park entrance is gone. Pale paving fragments remain on the right grass edge.

## Incremental check

Run `python3 -m pytest -q tests/test_luode.py`. In a separate process with the
same full service set and prepared bake inputs after `spaces.quays`, use
`qa.luode.stage(spaces, blocks, rails, base, output)` with a matching unmodified
city directory and a fresh output directory, both `Path` objects. It writes only
the seven cells. Repeat with `python3 -m qa.luode BASE OUTPUT` to check rails,
walls, blocked rasters, heights and both surface guard rows against adjacent
staged or base tiles. The patch excludes global files such as the horizon and map.
Regenerate those in the integrated build.
