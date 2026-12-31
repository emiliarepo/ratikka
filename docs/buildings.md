# Buildings

Read this before changing building shells, walls, windows, doors, roofs or collision. Named buildings are in [landmarks](landmarks.md).

## Where a building comes from

- **Surveyed shell.** Helsinki has municipal LoD2 meshes. The city simplified the level that the extracts read, so facades lean there. A house with more than 10 m² of leaning wall takes its mesh from the finest level when that one stands straighter and fits the registered footprint, or fits it as well as the coarse mesh does. A house that the client names by ID takes it only when the SHA-256 of the packed shell is written in the client, because a station cuts its doorway into exact faces. Until then it keeps the coarse mesh. The station names both shells, the finest as `upright` in [`cutStreetShell`](../src/stations/parts/access/shell-opening.ts). Add one only after looking at the door from the street, because the finer wall can stand in front of the built entrance. Toinen linja 7, Vuorikatu 14 and Hämeentie 54 keep the coarse mesh for that reason. `stage_region.py` keeps published walls near station doors, unless they lean and the new ones stand. That level bends a round wall every metre or less, too narrow for a window, so its corners move along the curve until the pieces are about 2.6 m wide. A wall moves by at most 25 cm. Its skyline shape merges corners within 1.35 m and keeps the walls upright. The compiler packs them in centimetres and otherwise never moves a measured wall, floor or roof to hide a defect.
- **Open roof.** A `building=roof`, `canopy` or `carport` without a survey is a thin roof on posts, and a house with a `min_height` or `building:min_level` above 2.2 m starts there ([`canopies.py`](../compiler/canopies.py)). Posts keep clear of every mapped way and of the houses beside. A roof that would get none, and that no house beside it carries, takes places at its rim: there the outline of a square, a yard or a platform counts as open ground, and posts keep 1.4 m from trams and trains and, at stops, 0.8 m from the lane. Only posts more than 30 cm wide stop people. A roof with railway tracks below stays solid until `raise_halls` lifts it above them. Shells that the client names by ID keep their old shape.
- **Plain extrusion.** Elsewhere the city holds a footprint and a height. In the regional city that is 161,035 of 174,833 buildings.
- **Landmark.** A hand-built model replaces the shell. [`src/town/landmarks/replacements.ts`](../src/town/landmarks/replacements.ts) and the compiler's exclusions must list the same IDs.

Where a building and an Espoo survey outline share at least three quarters of both plans, the compiler first looks for distinct roof levels. It groups faces within 9 m of the highest face in each band and keeps levels with at least 60 m² and 8% of the building exposed. A difference of 12 m or more distinguishes a tower from a sloping roof. Each higher floor fits inside the one below. The base keeps its street walls, including their ground height, and the skyline uses the same triangles. At Leppävaara the old full-height window panels fit only the old block.

A single extrusion takes the first height that is known ([`building_heights.py`](../compiler/building_heights.py)):

1. The mean height of the roof in the [City of Espoo's 3D model](sources.md#roof-heights-in-espoo), for an outline of which the model covers three fifths ([`roofs.py`](../compiler/roofs.py)). It counts from the lowest wall. Where the highest part stands more than 4 m above the mean, as with a tower on a wide base, the house keeps the height by the map or the storeys, up to that part. The top never raises a house, because the whole footprint is one block. A roof below 1.4 m a storey is left out, because the model then shows an unfinished house. A shed, garage or house below 60 m² that is only a small part of a building of the model keeps its own height, unless it is a home about as tall as its storeys. A house above the ground on posts takes the next sources.
2. `height` on the map, unless it leaves less than 2 m for each storey.
3. Storeys on the map, or in the [HSY building register](https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset) for an outline that shares more than half of the joint area. When the registered floor area fills far fewer storeys, as in a mall with one tower, it takes those plus one. A car park keeps its storeys, because the register counts no floor area for its decks. The extract must keep `amenity=parking` for this, since most are only `building=yes`.
4. The median of nearby peers with a measured shell, the same use and the same storey count, within 1,536 m.
5. A guess by floor area.

The height counts from the low side of a slope. Where that leaves less than two thirds of the house above the middle of the ground around it, `hillside` makes it taller and adds the storey that a hillside house has on its low side. Garages, car parks, underground buildings and houses that a station names keep their height. The base and this rule read the same ground, `ground_around`. A house with a corner over a tunnel opening that the compiler digs keeps the ground from before, so it neither sinks nor grows.

Tested on 9,178 surveyed houses that the register knows, against the average height of the roof. The guess is 6.8 m off in the middle case, and the storeys of the register 1.4 m. For the 382 houses where the floor area fills far fewer storeys, the middle error falls from 4.6 to 2.6 m with the limit. Houses that the client names by ID keep their old height, because station doors were cut to their walls. To let one follow the sources, add its ID to `RESIZED` in [`leikkaus.py`](../compiler/leikkaus.py) and give the station `planSha256`, the hash of its shell without heights, as for Iso Omena.

[Building colours](surveys.md#building-colours) from the textured city model are estimates from sunlit photos. Do not infer a wall material from colour alone.

## One face per wall

Neighbouring shells often share a wall, which flickers when both are drawn. [`facades.py`](../compiler/facades.py) groups faces by exact integer plane and gives each patch one owner. Measured faces beat fallback prisms, then the stable ID decides. Walls even a centimetre apart stay separate.

Cuts that fall between centimetres go into the optional `cuts` field, which only affects drawing. A row is a triangle index followed by groups of nine coordinates. The original `tri`, collision and entrances stay as they were. The renderer still plans windows from the original mesh, because planning from the visible remainder once changed the top-floor windows. A house can change or go after its walls were shared out. Its neighbour's wall then touches no other one, and `python scripts/house_cuts.py --mend STAGE` takes out its rows so that the whole wall is drawn. The stage script runs it last.

[`wall_faces.py`](../compiler/wall_faces.py) re-triangulates bent survey walls for drawing. Collision keeps the original.

The survey was thinned out, and sometimes a corner of a long wall ended up at the setback behind it. The triangles that hang from that corner lean, and their windows with them. [`upright.ts`](../src/town/buildings/upright.ts) puts them into the plane of the wall beside them or above their foot before a house is drawn, near and far, and closes the gap with a level ledge. Row numbers stay, so `cuts` still fit. A face with a neighbour in its own plane, as in a mansard, is left alone, and a foot may move only where the outline of the house allows it. A house with a station doorway keeps the survey nearby, because the doorway was fitted to it. `node qa/leaning_fronts.mjs CITY` lists what still leans, along the trams first, and the [map checks](map-checks.md) fail when a house leans more than in the other city. On the map of 3.11.0 what `slant` measures fell by half. Most of the rest waits for its finest mesh. A spire, whose leaning faces meet at one point from all sides, really slopes and does not count, as at the church at Korkeavuorenkatu 12.

`python qa/facades.py --audit` checks ownership, winding and coverage. About 379 tiny slivers collapse when the cuts are rounded to Float32. That is a known precision limit.

## Walls that meet the ground

Municipal shells have a flat base, so a downhill wall can hang in the air. [`perustus.py`](../compiler/perustus.py) adds foundation panels to 8 cm below the lowest contact, and leaves everything else alone. Later passes can still lower the ground, so [`house_feet.py`](../scripts/house_feet.py) runs last on the finished stage. It extends every wall that hangs more than 5 cm, and keeps stations, houses over railway tracks and houses over water open. A path through or beside a house keeps its own width of the wall open, a street its lanes and kerbs, and the rest of the house reaches the ground. A wall with a path up to 4 m behind it, below the house, is an arcade and stays open. A house more than 4 m above a path on all sides stands on posts and stays open too. Only edges at most as steep as a ramp count, so the diagonal of a wall never gets a second wall below it.

A wall qualifies when the floor is one closed loop, matches surveyed walls edge for edge and follows the register boundary within 35 cm. [`slab_rim.py`](../compiler/slab_rim.py) covers some irregular floors, and exterior paths that end at a recess have their own rule. The pass leaves these for a person to look at:

- a gap over 1.65 m, or ground more than 3.6 m above the floor
- a jump in the ground of more than 65 cm over one metre outside
- water, bridges, tunnels, railways, entrances, gates, parking and mapped paths
- buildings with their own model or fitted shopfronts

These gates are deliberate. A large opening can be a passage, a garage or a yard on another level. Do not fill gaps in bulk, flatten the slope or raise the floor. Two real cases with their own drawings are Koirasaarentie 43 and Kultaveneenkatu 2 ([`saari_base.py`](../compiler/saari_base.py)).

`python qa/perustus.py web/city --limit 5` lists the worst gaps by line, `--building ID` inspects one. Every figure is relative to bare ground, not to a deck or retaining wall.

## Windows and doors

The client plans openings from the visible wall triangles in `src/town/buildings/` and stores four bytes per bay: half width, sill, head and sash pattern. Zero width leaves masonry.

- A window needs the whole opening, with its trim, inside one connected part of the wall. A rejected bay keeps its place in the count, so nothing shifts beside a hole.
- An upper bay that fails gets one narrower sash if that fits. A balcony recess can fail on its own and leave the glass.
- At each generated window, sample the pavement 30 cm outside the wall at both jambs and the middle. If the street rises past the sill, raise the frame above the highest sample. Leave plain wall when less than 60 cm of glass would remain. This can affect several floors above a low courtyard.
- `streetDoor` in `src/town/buildings/index.ts` gives a long front without a usable door one of its own, in the bay nearest its middle where the pavement meets a floor. On a slope that can be any storey. It needs ground heights, so distant tiles keep the window that was there. The same holds for the walls of passages.
- The survey cuts a curved or stepped front into many short walls, and each has a middle. `spareDoors` leaves one door within 14 m on those and gives the others a window.
- `solid/gateways.ts` finds passages through a house from its shell alone: a flat low ceiling with walls along it and open ends. Those walls get no windows, and `facade.ts` lights them from the ends by day and by the lamps under the ceiling at night. On Ultra `passageLights` gives the same lamps to the floor and lets their light fall out over the pavement. Recesses, canopies and high ceilings are left alone.
- `residential/entrances.ts` adds steps, stone surrounds, canopies, lamps, gateway frames and iron gates close by, and nothing on phones. One end of a passage gets a gate, the one whose ground looks most like a street.
- A generated door can have its sill raised on a shallow, nearly level rise of 10–22 cm. Beyond a 41 cm step, look for a level landing in the same bay or along the same wall. Try a 96 cm single door if the double door cannot fit. Keep fitted entrances and the street slope.
- Fitted shopfronts keep their surveyed dimensions and hide the generated bays behind them. Keep the front manifest and the excluded IDs in step. A shop leaves out any opening that a station cuts in its wall, such as a Metro door (`visibleStreetRows`).
- A house with a model of its own can leave its street front to the city. List it in `shopWalls` (`src/town/landmarks/replacements.ts`) with its outline and the height up to which the wall is free. It then gets shops and a front door by the same rules as any other house, and its windows can use `cityGlass`. Phones keep the plain painted front.
- No house has the same invented shop twice while another one is free, and a name of the inner city returns after eighty metres at the earliest ([names.ts](../src/town/buildings/shopfronts/names.ts)).

Packed heights cannot reveal a buried garage, a planted roof or an outside stair. Counts from the audits describe generated openings, never real windows. Distant buildings have no ground heights, so a sill can change as you approach.

`python qa/openings.py audit routes` checks near the lines, `audit all` the whole city.

## Types for plain buildings

[`dress`](../src/town/buildings/residential/dress.ts) gives each plain extrusion a type, colours and a roof. The near tiles and the skyline call the same function on [the same simplified outline](../src/town/buildings/solid/outline.ts), so a building keeps its shape as it changes detail. Surveyed shells, landmarks, mapped shopfronts and buildings with their own finish are left alone, as are the [shells beside station entrances](../src/town/buildings/residential/stations.ts). Add a building there when a new entrance uses it.

[`classify`](../src/town/buildings/residential/typology.ts) reads the packed use, storeys and footprint.

| Type | Rule | Result |
| --- | --- | --- |
| Outbuilding | `small`, under 60 m², or under 75 m² without storeys | Low roof, a door or garage door, small windows |
| House | Up to two storeys, under 330 m² | Wood or brick, wider window spacing, some blank bays |
| Row | Up to two storeys, slender, under 2,200 m², or `apartment` without storeys under 1,100 m² | As a house, with one ridge along the row |
| Block | Three storeys or more | Period colours, mostly flat |
| Pavilion | Other `small` buildings, and `campus` up to three storeys | Wide windows and an entrance canopy |
| Shop | `office` up to two storeys | Glazed front under a canopy and sign |
| Hall | `works` from 120 m² | Sheet cladding, loading doors, high windows |

Larger `apartment` buildings without a mapped use are mostly retail, public and industrial in the register, so a random draw makes them shops, pavilions or halls. The packed base of a skyline building includes its foundation, so no rule reads the height.

[`register.py`](../compiler/register.py) adds the construction year and cladding from the matching register building. An outline must share more than half of the joint area. Until then the period and share of brick come from a 384 m grid of the [HSY building register](https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset). The grid describes an area, not any one building. To refresh it:

```sh
.venv/bin/python compiler/sources/buildings/fetch.py
.venv/bin/python compiler/sources/buildings/priors.py
```

The first command downloads about 180 MB. The second rewrites `src/town/buildings/residential/priors.ts`.

A surveyed shell filed as `small` is often a school or a sports hall without a mapped use. From 75 m² of roof it gets the windows of a house, and from 300 m² those of a hall. Smaller ones get a door like an outbuilding.

Phones and Light draw the same roofs, doors and balconies as a computer, within a shorter distance.

### Roofs

The compiled top becomes the ridge and the walls drop to the eaves. Footprint, height and collision do not change. Shares and slopes come from 1,429 buildings in the Espoo city model. Helsinki and Vantaa are assumed to follow Espoo.

| Storeys | Before 1960 | 1960–79 | 1980–99 | From 2000 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 88% | 46% | 89% | 63% |
| 2 | 91% | 32% | 83% | 78% |
| 4 | | 14% | 45% | 0% |

The figures are the share of buildings with most of the roof pitched at 6° or steeper. L, T and U shapes get a crossing ridge over each wing at least 2.8 m wide and 1.5 m deep. Bodies wider than 17 m and very irregular footprints stay flat.

### Ground line and block detail

Near walls store the ground height at four points per bay. The shader draws a plinth from the soil to the floor. A ground-floor window starts at least 45 cm above the soil and disappears when less than 60 cm of glass would remain. Doors go where the floor meets the ground, within 60 cm.

On Ultra the stone base keeps one level over three bays and steps down with the street. The band above the street floor stops where the base reaches it. The coloured strip around stair windows runs from the lowest sill to the highest head.

Each house has one colour for its window frames, chosen by its seed: pale paint, brown, green or grey. Doors, shops, halls and towers keep dark metal. The table byte `CELLAR` marks a street-floor window with a low cellar window below it. `layout` sets it only where the pavement lies under the opening, and leaves the window above as it was. The shader draws the lamp over a door never smaller than a pixel, so far doors stay lit.

`balconied` in `src/town/buildings/index.ts` gives some old houses stacks of balconies from the third or fourth floor up: one or two on a classic or jugend wall, and more on a functional one. The seed of the house picks the bays, floors, size and railing, so no two neighbours need look alike. Such a bay gets a glazed door with the table byte `BALCONY`. Houses under four storeys and those with a wall over 45 m have none, because the map does not tell homes from offices and halls. Close by, `residential/balconies.ts` hangs a slab with an iron railing or a rendered parapet at each door, at least 4.2 m above the ground. Where there is no room the door gets a railing across it. Far off, and on phones, the shader paints the parapet. The share and places are judgements, never surveyed balconies.

Within 175 m, or 225 m on High, [`decorateBlock`](../src/town/buildings/residential/block.ts) adds balconies, glazed stairs, parapets and some shopfronts, and [`decorateShed`](../src/town/buildings/residential/shed.ts) adds doors and windows to sheds. Their orientation, spacing and share are judgements from photos.

On Ultra, blocks of flats of 1960–1989 from four storeys and 11 m up have balcony towers. `slabHouse` picks them by year, use and height, and there is no list of places. [`towers.ts`](../src/town/buildings/residential/towers.ts) hangs a stack of slabs between side walls on every third bay, which the wall already glazes from floor to ceiling, so the window grid stays as it was. A stack stands on the ground, or ends 2.7 m above a door or an obstacle and 4.4 m above a carriageway. It is left out beside another house, a shop front or a neighbouring window, and on walls under 30 % of the longest one. The seed of the house decides the depth, the width, one or two side walls, the share of the solid front, the glazing and the tone, so neighbours differ. Snow, lamps and strings of bulbs lie in the seasonal tail of the batch and change at dusk and with the season.

`secondTone` gives such a house the darker sister of its paint for blind gables, stairs and some parapets. Three of its eight pairs are brown clinker tiles. The skyline has no year for surveyed houses, so far off their gables keep the first tone until the near tile loads. The tones, shares and belongings are judgements from photos.

## Fitted street fronts

`src/town/buildings/stone/` dresses selected stone buildings on the central street and `src/town/buildings/shopfronts/` places mapped shops on real walls. The list uses register IDs, year, façade class and bearing. No street photography was used, so ornament, tenants and displays are interpretations. Recheck the OSM node, wall and width together when a source changes.

## Collision

The tile field `walls` holds `[building ID, polygon]` pairs in metres. [`walls.py`](../compiler/walls.py) takes the ground outline from downward faces up to 1.85 m above grade, which keeps passages open below raised floors. The player has a 0.32 m radius and slides along walls. A landmark with a different ground plan must supply its own polygons before the bake.

Most shells and all extruded outlines are solid, so [`house_passages.py`](../scripts/house_passages.py) cuts the passages of the map on the finished stage. A street or path with `tunnel=building_passage` or `covered` gets an opening of its width through the walls and the outline: at least 2 m for people and 3 m for cars, 2.6 m and 3.6 m high above the highest ground inside. The map can end a passage up to 2 m inside the surveyed wall, and the opening then goes on straight to the outside. Deeper ends are garages and halls, and keep their back wall. A house that ends less than 40 cm above the ceiling stays whole. So do houses that the client knows by ID. A house that keeps less than 35 % of its ground floor stands on posts beside the way. A passage that goes on from a bridge more than 2 m above the ground is a floor inside the house, so the house stays shut there. Many paths through houses carry `tunnel=yes`, some with `layer=-1`. [`house_tunnels.py`](../compiler/house_tunnels.py) treats such a path as a passage when it is at most 30 m long, goes on in the open at both ends, lies in houses for 90 % of its length and has no ground more than 30 cm above its ends. That holds for 32 paths. Driveways stay shut, because most of them lead to a garage. A path without any such tag never opens a house.

[`passage_floors.py`](../compiler/passage_floors.py) paves a `building_passage` with its mapped surface, or with the hardest one that it meets at its ends.

The old occupancy bitset still decides where scenery can stand. Decks and piers have their own barriers. The side walls of a balcony tower that reaches the ground stop a walker too, also on a street deck that passes the house, and so does the whole plot where the first floor hangs under 2.2 m.

## Sources

- [Heka, Konttisatamankatu 8](https://www.hekaoy.fi/kohde/konttisatamankatu-8/) shows broad dark glazing between masonry piers, with set-back plant rooms. RC RATU 73235 has seven floors, a 1.40 m base and a 28.80 m maximum. The lower roof is at 24.80 m. Pair adjacent bays on long Nihti walls and leave existing roof volumes intact. A light grey-brown brick swatch would fit this block.
- [Helsinki, Merihaka](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/suunnitelmat-ja-rakennushankkeet/merihaka) describes profiled concrete and coloured aluminium. Use tall concrete cheeks and painted fronts above the lower floors. Haapaniemenkatu 16 includes 1973–74 fourteen-storey towers 2041–43. Keep their wall palette cool grey.
- [Heka, Koirasaarentie 33](https://www.hekaoy.fi/kohde/koirasaarentie-33/) shows grey opaque returns, glazed uppers and dark brick. RC 64176–78 are six-storey 2018 blocks. Use shallow projecting forms as a visual approximation. Recesses would require changes to the underlying wall. Photographs informed proportions and colour only.
- [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The output is a derived database. Retain the OSM credit and [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) notice and provide the database under those terms on public use. Credit City of Helsinki, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), for municipal geometry and addresses. Preserve the underlying [city source credits](city.md) for the compiled terrain and buildings.

## Shop signs

The [front compiler](../compiler/sources/fronts/extract.py) keeps the reviewed shopfronts and entrances first. Elsewhere it reads named shops and services from the same OpenStreetMap extract. A node needs one clear ground-floor wall within 7 m. The whole panel must fit on solid wall above a level, paved strip. Two walls within 1 m of the same distance are ambiguous. A sign uses the mapped name in the game's lettering and gives the player no new entrance.

On a 25-tile Töölö trial, 41 of 122 candidates found a wall. Four fixed phone-level views near Mannerheimintie (two positions at noon and 23:00, 50 frames each, 507 drawing pixels wide) took 0.27 to 0.59 ms more median GPU time with the signs, cabinets and drains together. The 95th percentile frame interval was 16.7 ms in each view. These are local WebGPU measurements on a desktop at phone settings.
