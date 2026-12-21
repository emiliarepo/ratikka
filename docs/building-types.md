# Types for unsurveyed buildings

Outside the municipal LoD2 area the packed city holds plain extrusions. In the regional city that is 161,035 of 174,833 buildings. Most have no year or facade material. One-storey homes are filed as `small`, which the renderer draws without windows.

[`dress`](../src/residential/dress.ts) gives each plain extrusion a type, colours and a roof in the client. The near tiles and the skyline call the same function, so a building keeps its shape as it changes detail. The skyline stores outlines simplified by 1.35 m and rounded to 10 cm. Near tiles derive that outline with [the same simplification](../src/solid/outline.ts) and make every choice from it, then build the roof on their own detailed footprint. Surveyed shells, landmarks, mapped shopfronts and buildings with their own finish are left alone, as are the [shells that station entrances open or adjoin](../src/residential/stations.ts). Add a building there when a new entrance uses it.

## Selection

[`classify`](../src/residential/typology.ts) reads the packed use, storeys and footprint.

| Type | Rule | Result |
| --- | --- | --- |
| Outbuilding | `small`, under 60 m², or under 75 m² without storeys | Low roof, no windows |
| House | Up to two storeys, under 330 m² | Wood or brick, wider window spacing, some blank bays |
| Row | Up to two storeys, slender, under 2,200 m², or `apartment` without storeys under 1,100 m² | As a house, with one ridge along the row |
| Block | Three storeys or more | Period colours, mostly flat |
| Pavilion | Other `small` buildings, and `campus` up to three storeys | School and day care finish with wide windows and an entrance canopy |
| Shop | `office` up to two storeys | Glazed front under a canopy and sign, sheet cladding elsewhere |
| Hall | `works` from 120 m² | Sheet cladding, loading doors, high windows, ventilation units |

Larger `apartment` buildings without a mapped use are mostly retail, public and industrial in the register, so a random draw makes them shops, pavilions or halls. The packed base of a skyline building includes its foundation, so no rule reads the height.

About 2% of plain extrusions carry a repaired wall mesh. Both distances leave them undressed.

From the next bake, the compiler adds the construction year and cladding of the matching register building to each plain extrusion, in [`compiler/register.py`](../compiler/register.py). An outline must share more than half of the joint area. In 700 tiles of the current region that gives 3,602 of 5,365 plain buildings a year and 2,637 a cladding, where 69 had a year. These facts then replace the area average below. They do not change heights, footprints or the packed finish.

Attached units share one random draw, so a terrace keeps one palette and roof. A shared wall gets no overhang and the ridge runs through it.

The period and share of brick come from a 384 m grid of the [HSY building register](https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset), with separate values for houses and blocks. Each building samples the grid up to 134 m away, which blends the edges of neighbourhoods. The grid describes an area. It does not record the facts of any one building.

## Roofs

The compiled top becomes the ridge and the walls drop to the eaves. Footprints, overall heights and collision do not change. The shares and slopes come from 1,429 buildings in fourteen 600 m windows of the Espoo city model.

| Storeys | Before 1960 | 1960–79 | 1980–99 | From 2000 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 88% | 46% | 89% | 63% |
| 2 | 91% | 32% | 83% | 78% |
| 4 | | 14% | 45% | 0% |

The figures are the share of buildings with more than half of the roof pitched at 6° or steeper. The client pools storeys and uses slightly different periods. Helsinki and Vantaa are assumed to follow Espoo.

A rectangular house gets one gable or hip. An L, T or U shape gets a main ridge over its largest rectangle and a crossing ridge over each wing at least 2.8 m wide and 1.5 m deep. A narrow wing keeps the main slope, so its ridge sits lower. In 908 sampled tiles 918 buildings fit this rule before the draw between flat and pitched. Main bodies wider than 17 m, and very irregular footprints, stay flat.

Light and mobile leave shed roofs flat and omit eave boards.

## Ground line

Near walls of dressed buildings store the ground height outside at four points per bay, after the window cells in the openings texture. That costs 4 bytes per bay and no triangles. The facade shader draws a concrete plinth from the soil to just above the floor, and the layout uses the same heights.

- A ground-floor window starts at least 45 cm above the soil. It is dropped when less than 60 cm of glass would remain.
- Doors go where the floor meets the ground, within 60 cm. A house has at most two, a terrace one every other bay on one side, and a block one per long wall. A house on a very steep plot can have none.

The skyline has no ground heights, so it keeps the regular openings.

## Block detail

Within 175 m (225 m on High) dressed blocks get instanced detail from [`decorateBlock`](../src/residential/block.ts). It uses the bay layout of the windows.

- Balcony stacks cover the recessed balcony bays on the side facing the sun. Some have side walls or glazing. Four in five blocks have them, where there is room above the ground and no road below.
- Glazed stairs stand every 21 m or so on the other side, with a door and canopy at ground level.
- Flat roofs get a raised edge.
- One block in six gets shopfronts in the bays that face paving.

Lift machine rooms, from four storeys up, belong to the building shell. The skyline draws them too, so they never appear on approach. They rise up to 2.7 m above the compiled top. Chimneys on houses only exist in the near tiles. About half of postwar slab blocks have gable ends without windows.

Light and mobile have none of the added pieces, only the blank gables. The orientation, the spacing and the share of each feature are judgements from photos, not survey data.

| 25 tiles around | Pieces near | Pieces at mid distance | Triangles near | Mid distance | Processor time per tile near |
| --- | ---: | ---: | ---: | ---: | ---: |
| Matinkylä | 12,007 | 5,860 | 134,724 | 70,320 | 1.5 ms |
| Kontula | 4,668 | 2,885 | 53,276 | 34,620 | 1.3 ms |
| Detached houses in Espoonlahti | 1,549 | 800 | 17,668 | 9,600 | 0.5 ms |

Kontula had 1,309 pieces and 15,708 triangles near before this. The other two had none. Each tile adds at most two draws, plus shadows.

## Cost and agreement

Building the 25 tiles around each centre with Node 20 gave these medians of seven runs. The first column has the single gables and unshared vertices that shipped first. The machine was busy, so old and new runs alternated and only processor time counts.

| Area | Tile build before | After | Light | Shell memory before | After | Light before | Light |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Centre | 4.99 ms | 6.57 ms | 5.10 ms | 7.68 MB | 5.67 MB | 7.48 MB | 5.54 MB |
| Matinkylä | 2.99 ms | 4.09 ms | 2.84 ms | 2.65 MB | 1.83 MB | 1.79 MB | 1.31 MB |
| Kontula | 1.77 ms | 1.56 ms | 1.36 ms | 1.86 MB | 1.30 MB | 1.47 MB | 1.04 MB |
| Detached houses in Espoonlahti | 4.15 ms | 6.52 ms | 4.53 ms | 8.20 MB | 5.55 MB | 5.03 MB | 3.55 MB |

Loaded shells share repeated vertices and pack normals and colours, which saves about a quarter to a third. The roofs add no draw calls. Before any pitched roofs the detached area took 3.19 MB.

In 908 sampled tiles, 9 of about 7,070 buildings still pick a pitched roof at one distance and a flat one at the other, down from about 1.5%. Coordinates that end in exactly 5 cm can round differently in the compiler.

## Refresh the grid

```sh
.venv/bin/python sources/buildings/fetch.py
.venv/bin/python sources/buildings/priors.py
```

The first command downloads about 180 MB to `.local/sources/buildings`. The second rewrites `src/residential/priors.ts`.
