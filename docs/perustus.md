# Municipal wall contact

Local integration candidate, 14 December 2026. The owner asked for ordinary buildings along 2, 3, 11 and 13 to meet sloping streets, with support under the downhill edge and less buried glazing. Check real wall contacts, preserve routes through buildings and compare the same viewpoints before and after. Neither terrain nor the public edition changed here.

## What changes

The building compiler inspects packed municipal LoD2 geometry before shared-face consolidation. Each downward floor triangle contributes directed edges. Cancelling internal diagonals must leave exactly one simple loop with the same area, matched edge for edge by surveyed walls. This excludes split floors, sloping undersides, holes, raised soffits, unsupported projections and missing walls. The loop must also follow the registry boundary within 35 cm. A slight lean of the original wall is allowed. No wall is inferred from a cadastral outline.

For every wall the compiler intersects its foot with integer x, z and x+z lines. These are all the breaks of the WebGL terrain triangles, including their NE–SW diagonals. Heights use the same centimetre rounding as the tiles. Each eligible edge with at least 2 cm of daylight gets two vertical triangles down to 8 cm below its lowest contact. Existing façade shading continues below the sill. The shader gives offices a plain base. Every measured roof, horizontal floor and wall vertex stays in place. The detailed and distant mesh use the same bytes. Walking still uses the original downward faces.

A separate rule applies to uniformly buried, taller buildings. If the entire perimeter is 40–220 cm below ground and relief is at most 105 cm, raise the procedural window datum towards 6 cm below the lowest contact by at most 125 cm. This can change the spacing and count of procedural storeys. It leaves the shell, height, collision and roofline intact. The uphill side may still have partly buried windows.

Leave gaps above 1.65 m, burial beyond 3.6 m, measured exterior changes above 65 cm over one metre and collision floors above the 1.85 m walking threshold for inspection. Skip water, bridges, mapped paths, tunnels, entrances, gates, railways, cuttings, custom buildings, fitted shopfronts and the long harbour canopy. The transport extract has limited entrance coverage. Keep the fitted survey IDs in sync when adding shops or bespoke windows. Extrusions already extend 1.6 m below their datum. The audit includes them, but the automatic pass requires a measured floor.

## Reproduction

Run from the project root using the existing municipal and OSM inventories. The five-line extent uses the etela source set. Choose the line list matching the packed city.

    python -m pytest -q tests/test_perustus.py tests/test_facades.py
    RATIKKA_LINES=12,13,11 python qa/perustus.py web/city --limit 5
    RATIKKA_LINES=12,13,11,2,3 python qa/perustus.py web/city --limit 5

The report groups both directions of each line and lists the stable ID, address, extremum in centimetres, local x and z, and approximate track distance in metres. The default radius is 80 m. The crossfall probe measures the absolute height change one metre outward. The step probe measures the absolute second difference along that offset at one-metre intervals. Burial uses the window datum. Gaps use the lowest packed edge of each panel. Rows include shared walls, ramps and buildings with several levels. These are review candidates, not a count of visible faults. Incomplete probes at missing tiles are counted separately.

## Local checks and budget

Replayed the building stage twice with the same existing packed terrain, municipal meshes, water inventory, mapped ways, bridge and crossing outlines. The replay used just the measured buildings present in each bundle. It omits neighbouring extrusions from shared-face ownership and uses quantised terrain. No full city bake was run.

| Replay | Surveyed shells | Supported | Raised datum | Added triangles | Selected buildings with gap over 5 cm, before → after | Largest residual |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Six directions | 7,499 | 289 | 7 | 1,328 | 219 → 0 | 1.8 cm |
| Ten directions, 180 cells | 1,321 | 46 | 2 | 216 | 35 → 0 | 1.1 cm |

All changed walking footprints and tops compared equal after consolidation. The harbour check retained b794284 at 630.69 m north–south in signed 32-bit centimetres, with a maximum absolute local coordinate of 38,131 cm. No format, material or draw pass was added.

For compressed sizes and WebGL, only substitute buildings whose unmodified replay matched the existing record exactly. Three changed records in the six-direction replay and one in the partial replay failed this comparison. The matched six-direction tile payload grew by 8,959 bytes in total, at most 234 bytes per cell. The matched partial tiles grew by 1,256 bytes, at most 173 bytes per cell. These figures exclude the distant file. The partial building stage took 1.98 s and 2.36 s in one local pair. The six-direction runs took 10.70 s and 11.34 s. These are wall times with concurrent local work. No phone performance measurement was made.

Across the matched 180-cell probe, the count of buildings within 80 m with a measured gap over 5 cm fell from 49 to 47 on 2, 96 to 86 on 3, 48 to 37 on 11, 44 to 34 on 13 and 35 to 32 on 12. Lines share buildings. A full integration bake should repeat the audit. Review Paulankatu 2 (b759055), Siltasaarenkatu 13 (b879253), Pasilankatu 11 (b878031) and Kultaveneenkatu 2 (b877864) for large grade differences. Työpajankatu 12 (b794406) has mapped building passages. Do not blanket-fill those openings.

## Paired inspection views

Use the stage camera with summer clouds at 14.5 h and an 880 × 510 viewport. These short Metal WebGL captures used the complete six-direction city, including neighbourhoods crossed by the new 2 and 3 alignments. The partial city was used for geometry checks only.

| Location | Eye x, y, z | Aim x, y, z | Vertical FOV | Observation |
| --- | --- | --- | ---: | --- |
| Ruusulankatu 3, b753047 | −1119.53, 10.03, −1313.55 | −1124.89, 9.03, −1309.88 | 54 | The 66 cm gap at the corner closes. The adjacent frontage still cuts into grass. |
| Aleksis Kiven katu 50, b749542 | 31.37, 18.75, −2421.08 | 26, 16.85, −2425.57 | 56 | Stone reaches the bottom of the 97 cm hollow. The hollow remains. |
| Mannerheimintie 112, b753515 | −1778.77, 15.54, −2320.36 | −1783.15, 14.55, −2315.56 | 59 | The 62 cm datum change reveals the sill. Material boundaries are still jagged. |
| Veturitori 3, b878743 | −190.49, 16.56, −3419.67 | −198.21, 15.92, −3422 | 55 | The grass visible under the 61 cm raised corner is replaced by masonry. |
| Kyläsaarenkatu 5f, b752813 | 1439.59, 3.24, −3088.01 | 1435, 1.68, −3093.29 | 54 | The 91 cm opening closes. The paving still dips sharply. |
| Koirasaaret, b882044 | 4045.19, 15.92, 293.47 | 4053.24, 15, 293 | 52 | The 53 cm unsupported corner meets the slope. The uphill doorway is partly buried. |
| Kaivoshuvilankuja 1, b878669 | 4414.54, 3.44, 82.41 | 4420, 3.5, 88.34 | 54 | The 1.15 m gap closes above the grassy bank. The steep verge still needs terrain review. |
