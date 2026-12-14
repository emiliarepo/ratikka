# Municipal wall contact

Local integration candidate, 14 December 2026. The owner asked for ordinary buildings along 2, 3, 11 and 13 to meet sloping streets, with support under the downhill edge and less buried glazing. Check real wall contacts, preserve routes through buildings and compare the same viewpoints before and after. Neither terrain nor the public edition changed here.

## What changes

The building compiler inspects packed municipal LoD2 geometry before shared-face consolidation. Each downward floor triangle contributes directed edges. Cancelling internal diagonals must leave exactly one simple loop with the same area, matched edge for edge by surveyed walls. This excludes split floors, sloping undersides, holes, raised soffits, unsupported projections and missing walls. The loop must also follow the registry boundary within 35 cm. A slight lean of the original wall is allowed. No wall is inferred from a cadastral outline.

For every wall the compiler intersects its foot with integer x, z and x+z lines. These are all the breaks of the WebGL terrain triangles, including their NE–SW diagonals. Heights use the same centimetre rounding as the tiles. Each eligible edge with at least 2 cm of daylight gets two vertical triangles down to 8 cm below its lowest contact. Existing façade shading continues below the sill. The shader gives offices a plain base. Every measured roof, horizontal floor and wall vertex stays in place. The detailed and distant mesh use the same bytes. Walking still uses the original downward faces.

A separate rule applies to uniformly buried, taller buildings. If the entire perimeter is 40–220 cm below ground and relief is at most 105 cm, raise the procedural window datum towards 6 cm below the lowest contact by at most 125 cm. This can change the spacing and count of procedural storeys. It leaves the shell, height, collision and roofline intact. The uphill side may still have partly buried windows.

Leave gaps above 1.65 m, burial beyond 3.6 m, measured exterior changes above 65 cm over one metre and collision floors above the 1.85 m walking threshold for inspection. Skip water, bridges, mapped paths, tunnels, entrances, gates, railways, cuttings, custom buildings, fitted shopfronts and the long harbour canopy. The transport extract has limited entrance coverage. Keep the fitted survey IDs in sync when adding shops or bespoke windows. Extrusions already extend 1.6 m below their datum. The audit includes them, but the automatic pass requires a measured floor.

## Reproduction

Run from the project root. The audit reads packed tile coordinates from the
city manifest; it does not need the compiler source cache or a matching
`RATIKKA_LINES` setting.

    python -m pytest -q tests/test_perustus.py tests/test_facades.py tests/test_perustus_audit.py
    python qa/perustus.py web/city --limit 5
    python qa/perustus.py edition/city --tile 19_0 --tile 20_0 --tile 29_-4 --tile 30_-4 --green --limit 4

For a sparse run, supply `city.json`, `paths.rc`, the selected building tiles
under `tiles/` and their available neighbours from the same packed edition.
Repeat `--tile` to choose building owner cells; their neighbours are used for
probes but are not scanned for buildings. Missing neighbours make affected
walls incomplete rather than assigning a height. The summary compares both
height copies at each available east/west or north/south border touching a
selected cell. It does not imply that pavement, walls or decks meet at those
borders. Each repeatable `--building ID` selects a stable packed building for
inspection and prints whole-perimeter maxima before any route or green filter.
Pair it with the building owner `--tile` to avoid loading the complete city.
Missing IDs fail instead of silently reporting a clear result. Named protected
shells and incomplete candidates are shown explicitly.

The report groups both directions of each line and lists the stable ID,
address, extremum in centimetres, local x and z, approximate track distance,
building owner tile, and material one metre outward. Radius defaults to
80 m. `--green` keeps probes facing meadow, tree, shrub or garden material;
this is a nearby-surface filter, not a mapped park boundary. Crossfall
measures absolute height change one metre outward. Step measures the
absolute second difference along that offset at one-metre intervals.
Burial uses the window datum. Gaps use the lowest packed edge of each
panel. All four metrics are relative to **ground**, not a bridge deck,
retaining wall, platform or other supporting surface. Known custom shells
are excluded; remaining rows can still include shared walls, ramps or
several floor levels. Review openings, upper surfaces and both directions
before treating a row as a repair target.

### Public line 12 spot check

Four selected cells and their available neighbours from the public 14 December
edition reproduced the known shrub-edge differences at Kultaveneenkatu 2
and Koirasaarentie 43/49. The run audited 63 buildings, counted five incomplete
and found no height differences across nine available shared ground edges.
A meadow-facing probe at Isosaarentie 8 (`b880510`, owner `29_-4`, local
`5747.00, -734.48`) measured 78 cm above ground. That record and
Koirasaarentie 43 do not satisfy the existing simple-surveyed-floor check,
so neither is a candidate for blanket plinth insertion. The manifest SHA-256 for the
spot check is `3ee20f59e2ee05b462fd08c7dcfeb76daad397e951bb0c4078034056f2e9553e`.

#### Isosaarentie 8, both sides of the hill

```sh
python qa/perustus.py edition/city --tile=29_-4 --building=b880510 --green --limit=1
```

Public edition: 294 wall probes; whole-perimeter extrema are a 78.0 cm
gap, 729.4 cm of burial above the surveyed floor datum, and 218.5 cm of
crossfall one metre outward. Three available shared ground edges matched
exactly. The closest line 12 centerline distances from the low-side point
are 30.86 m in 12-0 and 27.55 m in 12-1. The street-level walking path
`299084765` is 7.60 m away horizontally; this is not a walking clearance
certification.

A Chrome SwiftShader WebGL 2 replay with four published local cells,
unchanged walls and clear weather at 14.5 h confirmed visible grass under part of
the low meadow-side plinth. Eye `(5749, 5.1, -745)`, look at
`(5747, 3.8, -734.48)`, 60° vertical FOV. The opposite close angle
`(5754, 6.03, -727)` aimed at the same point at 55° shows the plinth
meeting the higher ground further along the wall. It is not a continuous
gap around the building.

No repair is made by this audit. The surveyed wall at the corner
`(5750.79, -733.22)` includes a triangle with vertical-normal ratio
0.076 (wall gate 0.04); matching the remaining simple-floor edges manually
does not make the entire house eligible, because the steep upslope also
exceeds the compiler's burial and crossfall gates. Confirm the low-side
support against source/site evidence before adding a local side treatment.
Do not raise or flatten the slope to conceal the opening. The [Isosaarentie 8
permit 49-0747-24-A](https://ahjojulkaisu.hel.fi/D63C47E2-8D89-CB0F-AC40-8F194A600000.pdf)
specifies a shared structured courtyard at +9.45 m and garage at +6.10 m,
plus landscaped cuts along retained rock. Those designed levels establish
why bare-ground readings alone cannot identify load-bearing surfaces, but
do not establish the as-built detail of the low meadow edge.

#### Koirasaarentie 43, closed west foundation

The [building permit 45-2288-21-A](https://paatokset.hel.fi/fi/asia/hel-2021-008818)
and the [Anttinen Oiva elevation drawings](https://ahjojulkaisu.hel.fi/FCCBA977-72DC-C707-9724-7BF2F3C00000.pdf)
show a raised garden over a parking level, a west stair and a closed solid
base at its side (PDF pp. 4, 9–11). A [February 2024 photograph by Tuula
Sipilä, Helsinki City Museum](https://hkm.finna.fi/Record/hkm.231eb796-f9d0-428e-b782-4bfd156aa610)
shows the built stair and retaining base. Do not repair courtyard probes
against bare ground; the yard and its stair are real changes of level.

For b877865 (RATU 71004), the packed base of the surveyed west wall
from (3844.34, 64.34) to (3843.73, 50.82), and of the adjoining south wall
from (3890.51, 65.84) to (3844.34, 64.34), is +6.41 m N2000 while
ground along them is +4.55–5.91 m. Correct only these continuous
exterior wall planes below the existing floor, adding four faces to meet
terrain. Require an exact wall edge and base match; reject changed grades,
nearby protected mapped access, water or excessive slope across either
side. Nothing projects past the surveyed walls. The neighboring parking
deck, stairs, street and courtyard remain outside the correction.

Replaying the published wall tile `20_0` (SHA-256 prefix
`20f70cf21a23901da`) with the matching live municipal boundary and
available packed paths preserves the walking mask and every other
building field; the original wall triangles remain byte-for-byte identical
before the four appended faces. At (3844.14, 59.86), the measured wall gap
falls from 186.45 cm to −8.55 cm. This is a local compiler-stage replay,
not a complete city repack. Matched [west and east approach cameras](solid.md#visible-depth-ties)
in the game's WebGL 2 renderer with four published cells (Chrome SwiftShader,
clear sky, 14.5 h) confirm that the visible gap is closed on these walls.
The stepped courtyard and the separately visible gap at Kultaveneenkatu 2
were not changed. No physical GPU performance or full trip was checked.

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
