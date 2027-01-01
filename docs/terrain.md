# Terrain, streets and paths

Read this before changing the ground, roads, pavements, crossings, stairs, rock or shoreline. Sources and licences are in [surveys](surveys.md), decks in [bridges](bridges.md), rail heights in [rails](rails.md).

Away from the tram lines, extra rules for shores, cut slopes and station doors apply. They are in [regional ground](regional-ground.md).

## Rules

- Heights are N2000 metres and plan coordinates EPSG:3879. Local x is E − 25497000 and z is 6673000 − N.
- Fix alignment and elevation in `compiler/`. A renderer change must not move a compiled feature.
- Prefer a rule that also covers ordinary off-route tiles. Keep one comparable place that must stay the same as a control.
- Ground samples alone cannot tell which level you are on. The 2021 terrain model reads old quays, bridge decks, construction fill and voids. Compare it with the street plan, OSM layers and the neighbouring survey before accepting a height. Where it shows a bridge deck between two streets under the bridge, `road_decks.empty` puts the ground back at their level.
- A city can have a perfect player route and still lose the street beside it. Check nearby roads and paths as well as the tracks.
- Missing data stays unknown. Never read a missing tile, polygon or finish as proof that a gap exists.
- Keep an underpass separate from the street above, and never raise a bank just to hide a gap.

## Order of the ground build

`compiler/bake.py` runs the city. The important order is:

1. [Terrain](../compiler/terrain.py) reconciles coastlines, dated elevation models and engineering profiles. Coast corrections live in [landings.py](../compiler/landings.py) and `compiler/overrides/shore.json`. They stop when the surveyed input changes.
2. [Graded streets](../compiler/graded_streets.py) give every street and path its own level along its centre line, with a small steady cross fall. Streets on one level blend. Each ground point averages only its own samples. If a street moves the ground by more than 16 m, the compiler reads that part of both original surveys again. It stops before writing the street if neither survey puts the ground within 16 m of the proposed height. Between two levels the edge stays clean, and a verge follows a slope that soil can hold. A strip narrower than three metres that streets cut free on both sides goes, unless the survey shows it as a ridge. A stair climbs evenly between the streets it meets, unless that would be steeper than 1:1. The rail decides the level of its street, and ground beside a railway track never rises. The city is solved in blocks that overlap by 200 m. Where a street crosses a path tunnel, [`underpasses.py`](../compiler/underpasses.py) carries it over on a slab and opens the trench below. Where a street enters a mapped tunnel that the survey hides, [`tunnel_mouths.py`](../compiler/tunnel_mouths.py) opens the way after the decks are laid, with a roof at the level of the ground above. A tunnel up to 60 m opens from end to end, a longer one for 18 m. It stays closed in front of a house and where nobody would fit under the roof. Where the survey shows the gap of only one of several streets over a tunnel, the others get a slab too, and the tunnel below is dug from end to end. The path may dip by 8 % to find 2.1 m of room. Where the hill is up to 45 cm too low, the head of the mouth stands that much above it. Two lists in that file name the tunnels that have a model of their own and those that stay shut. No street climbs two metres and drops again within a few steps, so such a bump along a street is a deck or a plaza over it. The street runs on below. If a bridge crosses it there between two walls, one slab covers the opening. A road bridge ties the streets at its two ends, so the deck still fits after they have moved. Walkways a storey up, as in East Pasila, are ground of their own where the survey shows a level floor. Two streets whose middles are less than 4.2 m apart have no room for a wall between them, so they share one level. Where a mapped road crosses a surveyed cliff rising faster than one in one over 12 m and even its fitted grade exceeds one in two, keep the surveyed bank through the transition. The survey check still reports every unsupported cut and fill over 16 m before writing any block.
   A path can turn and run lengthwise beneath a bridge. Where it shares a mapped point with a lower street and the survey rises more than 2.5 m above both approaches, the path takes the street’s level at the junction. The compiler ignores survey heights only along the continuous stretch beneath that span, including the next section if the path splits there.
3. Decks and split levels come next. Walking and drawing use the same indexed triangles, and a height hint picks the level.
   Nobody can survey the ground under a house, so the model can keep a ramp or a deck that stood there before it. Closed houses hide that. [`house_ground.py`](../compiler/house_ground.py) takes it out where people walk: a mapped passage rises no higher than a straight slope between its two ends. The mall at Kalasatama has no walls that stop people, so its ground stands no higher than a sheet stretched between the ground on all sides.
4. Railheads are protected last. Inside the running corridor the ground is cut at least 24 mm below the rails before centimetre rounding, which leaves about 13–17 mm after it.
5. Municipal (YLRE) materials paint over inferred aprons. Pedestrian asphalt is 23, plain cycle asphalt 24, coloured cycle surface 8 and cast concrete 25.

The last step belongs to `scripts/stage_region.py`, when the railways have cut their beds. [`retaining_walls.py`](../scripts/retaining_walls.py) removes thin fins of ground beside the cuts and draws a clean wall wherever paving ends at a drop. A long paved ridge can carry a path. Under a bridge across the tracks, a ridge more than four metres high needs a mapped way to keep it. Between piers, first remove ridges up to eight metres wide if they stand more than six metres above their surroundings. The thin fins left beside them then go too. The track beds, platforms and bridge landings keep their protection. It moves the two rows of lattice points beside a wall by up to a metre, so the ground meets the wall in a straight line. At the end a point that belongs to no square of four at its height joins the ground beside it, because the rules for walls choose point by point and can leave a row of teeth. A retaining wall on the map stands on its mapped line, also in grass. The survey decides its height, and where the survey shows no step there is no wall. A guessed wall fills in only where the map has none, and joins the mapped ones beside it. A wall gets a railing or a parapet where people walk within reach of a drop of over a metre, or where the map has a fence. A wall under a bridge ends below the deck, and has no railing where a deck goes on from its top. A steep grass bank with a path at its foot stays a bank. The survey smears a wall over several metres. The smear within six metres of the wall goes to the level of its side, so that no ridge or trough runs beside the wall, but ground that rises away from its foot stays as surveyed. Where a street runs along a house one level down, the ground inside the house follows the street, so none of it shows through the wall. Tiles that Metro rooms were fitted to stay as they are. No wall comes between a platform and its track, across a mapped way or along its middle, within 2.6 m of the middle of a street, or with its railing over a deck. Where a way comes to a bridge, the wall of the bridge end stands 1.5 m below the deck. [`wall_openings.py`](../qa/wall_openings.py) checks that. Two cases stay closed: a way that meets a wall of 6.5 metres or more, which is taken for a tunnel, and a way mapped as a bridge that the city lacks. Neither the pass nor the check reports them. Where a finished wall or its ground would stop people on a way that they could walk before, the wall opens and the way keeps the ground of the survey. For a mapped wall, the compiler first tests whether the face would block the original way. If only reshaping the bank caused the step, the path keeps its surveyed level and the face continues alongside it. Earth that a wall takes off a way beside it is no loss. [`walls_beside_tracks.py`](../qa/walls_beside_tracks.py) compares the walls beside tracks with those of an older city.

After fitting the banks, the compiler looks for abrupt drops of more than a metre with paving on the upper side. The earlier pass leaves some of these alone because they stand too near a lane to reshape the bank. Here the ground keeps its heights. Its triangles move sideways to meet the face, which tapers into the slope over the last metre at each end. The same line supplies the coping and the collision boundary across tiles. Narrow roads keep their running width in place of the usual 2.6 m setback. A crossing, a stair, a door or a deck breaks the line. Each remaining face has to cover at least 70% of the connected crest, enough to avoid isolated panels in a longer bank. A low kerb or an island between two traffic lanes keeps its old shape, as do rock and the shore.

Under a bridge the lower path can run beside a wall with grass at the top. The same fit follows a drop of more than 1.5 m for at least 5 m where the path agrees with the foot of the wall to within 60 cm. Only the lower row moves towards the face. At a cycle ramp, paving at the foot of the wall can follow the adjoining row right up to the deck. The deck keeps its height and has no collision boundary across it. Where two wall ends meet within one grid cell, the paving in front of the joint takes its level from the lower side. A narrow spike beside a path can come down to its neighbours. A bank that supports three rows of points in both directions keeps its level.

Where paving, concrete or asphalt from a footway or cycle path spreads up a bank, the wall pass gives the bank grass after fitting the walls. The rise must exceed 30 cm per metre across a block of at least two by two metre cells. The compiler smooths that slope over half a metre and follows the contour at texture resolution. It skips patches smaller than 12 m² unless they reach the tile boundary and can continue into a neighbour. This keeps isolated steps, mapped paths and roads, stairs and the 1.5 m strip by a wall. It leaves the heights alone.

Where the city keeps an older station tile, the new ground meets its edge and the height difference fades over 24 metres. If a bank has moved between surveys, the slope of the new ground may already lead to the old edge level. Subtract that part of the climb before spreading the difference. Applying it twice dug a hollow beside Itäväylä.

A railway bridge is as long as the way that the map tags as one, and the bank in the survey can start some metres later. First of all, [`rail_bridge_ends.py`](../scripts/rail_bridge_ends.py) makes such a slab reach its bank, up to 10 m away. In the city of 25 December that is only the five track bridges at Oulunkylä.

Before the walls, [`under_decks.py`](../scripts/under_decks.py) clears the ways below bridges. The bank of a bridge end, or a survey that shows the bridge itself, can leave a hump there. The way gets a straight line between the ground on both sides, and the bed of a track stays. The ways and tracks on top keep their bank as far as a metre under the deck. Where the two do not both fit into the lattice, the street above wins and the way below keeps the width that is left. A way that meets the cleared one comes down to it at one in four.

For a spiral stair that winds back into its own foot, the heights of the two paths tell which end is up. If the rise leaves too little room for two turns, the outer turn carries the steps. The first two risers have open sides so the lower path stays passable. Walk the flight from each approach. Following every inner loop of the map line can put the walker below a higher tread.

Where the map shows a railway bridge without a matching deck, the track itself gives the underside. The compiler looks up to 50 metres further along each approach for the foot of the bank. It needs at least one open approach and a rise of more than a metre. A passage entirely under the deck keeps its floor. After a cut, the railway slabs reach across the new opening.

Streets on their own levels can meet with a jump. [`ramp_ground.py`](../scripts/ramp_ground.py) runs before and after the walls and turns such a jump into a slope along the way: up to 15 % on a street and 35 % on a path. It leaves tracks, crossing streets, stairs, tunnels, bridges, station doors and the ground beside houses alone, and never makes another way worse. After the walls go in, a ramp can cut away the last square of bank behind a wall point. A newly isolated point more than 1.2 m above its neighbours comes down to the bank if only the wall held it up. [`under_decks.py`](../scripts/under_decks.py) runs first. It clears the ways below a bridge, and it closes a notch between a bridge end and the street behind it, when that street is up again within 16 m. Low ground that the slab itself covers is no notch. A short landing between a bridge and a stair comes up too. Where a stair doubles back and its short path to the upper street climbs more than a metre per metre, the flights take the climb and the landing stays level. The rail opens at the foot, the turn onto the landing and the street. [`train_room.py`](../scripts/train_room.py) then thins or lifts a bridge that hangs into the trains below it.

The compiler does not know the rails of the Metro, so the survey can leave a road, a bank or the roof of a tunnel on them. [`metro_room.py`](../scripts/metro_room.py) runs between those steps. It takes the ground above the ballast away for 2.4 m on each side of an open track, with a bank of 80 cm a metre beyond that. Streets, paths and bridge ends beside the track keep their ground, and so does the hill over a tunnel or a station. Where the city's register has paving across the tracks, the bed gets the soil of a railway. A bridge whose members are all Metro tracks goes under its rails. On the common eastern line, a bridge section without a mapped deck gets a slab 30 cm below each track, following the rail profile. Kulosaari, the Siilitie station entrances and the branches keep their own structures. A house of guessed height, a lamp and a guard rail leave the room of the train free. A grid of heights cannot stand upright, so a slope fills the first metres of every tunnel. The client opens them with `tunnelMouths` in [`clearance.ts`](../src/stations/metro/mellunmaki/clearance.ts). In the tiles that Metro rooms were fitted to, [`open-bed.ts`](../src/stations/metro/itakeskus/open-bed.ts) lowers the ground when the client loads them.

Special places have their own module, for example `kaisa.py`, `kansi.py`, `sompa.py` and `luode.py`. Their evidence is in [landmark evidence](landmark-evidence.md).

[`tunnel_rest.py`](../compiler/tunnel_rest.py) goes on where `tunnel_mouths.py` stops, with path tunnels up to 110 m: to the other end, into side passages and up an open stair at the end. It also goes on from the passage of a station, at the floor in its list `PASSAGES`. A piece stays closed if a house, a tram, a bridge or another slab stands in the way.

## Find bad ground

```sh
PYTHONPATH=. .venv/bin/python -m qa.ground_scan STAGE/city --json .local/scan.json
```

The scan reads the finished tiles and measures cross fall, grade and edge steps of every mapped street and path, torn cliff edges, ground over tracks, bridges without a deck and buildings above or below the ground. It ranks places by how much of a normal game is spent in sight of them. Each place comes with `eye`, the nearest passenger who sees it, so you can go and look. Its numbers are leads, so look at a place before changing a rule. It needs 2 GB of free disk while it runs.

To try a fix on one of those places, [bake a few tiles](rebuilding.md#bake-a-few-tiles).

### Smoothing paved areas

On city `d26b4353`, fitting a smooth grade to yards and other paving while holding mapped ways and steps fixed removed only 95 of 2,826 departures over 20 cm and one of 769 over 40 cm across ten median tiles and ten from the roughest fifth, so keep the peak and ridge rules.
The figures give the percentage of unblocked square metres more than 10 / 20 / 40 cm from a six-metre smoothed centreline across each way or a local 5 × 5 m plane elsewhere, including real changes of level at walls.

| Surface | m² | Before (%) | Trial (%) |
| --- | ---: | ---: | ---: |
| All | 241701 | 5.403 / 1.169 / 0.318 | 5.060 / 1.130 / 0.318 |
| Arterial | 30822 | 9.805 / 1.320 / 0.412 | 9.805 / 1.320 / 0.412 |
| Local | 23338 | 1.011 / 0.004 / 0.000 | 1.011 / 0.004 / 0.000 |
| Service | 27499 | 2.084 / 0.567 / 0.095 | 2.084 / 0.567 / 0.095 |
| Footway | 20332 | 0.487 / 0.172 / 0.069 | 0.487 / 0.172 / 0.069 |
| Cycle | 10667 | 0.591 / 0.300 / 0.056 | 0.591 / 0.300 / 0.056 |
| Stairs | 121 | 32.231 / 10.744 / 0.000 | 32.231 / 10.744 / 0.000 |
| Other asphalt | 9773 | 13.046 / 3.029 / 0.737 | 13.015 / 3.008 / 0.737 |
| Yards and other paving | 119149 | 6.505 / 1.583 / 0.440 | 5.812 / 1.505 / 0.439 |

### Ground laid as planes

The survey has whole centimetres every metre. Under a low sun paving swells like cloth, heaps of old building sites lie where a house stands today, and a hill can bury the wall of a house. [`ground_planes.py`](../scripts/ground_planes.py) is a trial only. Running it before fitting ramps and retaining walls erased a railway wall and cut a fold into the bank at Pasila. Keep it out of regional assembly until it preserves the ground on both sides of walls. [`planes.mts`](../compiler/planes.mts) looks for planes that meet in a few sharp creases. Paving moves by at most 40 cm and bare ground by 80 cm, apart from heaps, hills against a wall and the fill behind a quay. Roads, tracks, decks, platforms, stairs, station doors and the tiles that Metro rooms were fitted to stay.

Each tile is solved with 24 m of its neighbours and writes into them, so paving lies on across an edge and both tiles hold the same heights there. The client did this at first, for each tile it opened. That took 0.17 to 0.21 s a tile and left waves along every edge, because it knows only one tile.

Do not compare the ground with the `base` of a house to find buried walls. A large house on a hill has one base, at its lowest end, and its yards can lie ten metres higher. Compare the ground with the roof.

### Which pass wrote it

[`height_owners.py`](../compiler/height_owners.py) gives each point of the ground to one owner, from the map: track, platform, opening, street, path, stair or soil, in that order of strength. Authored places outrank all of them and own what they change.

There is one way to write a height:

```py
with land.writing('my_pass', STREET):
    land.put(points, heights)
```

The grid is locked during a bake, so any other write stops it with an error. After each pass the bake counts what changed, how much of that moved more than 0.2 m, how much a stronger owner holds, and the new steps over 1 m on a way. It only counts: the heights are the same as without it. Finished tiles change through `put_heights` in [`compact_tiles.py`](../scripts/compact_tiles.py) or `move` in [`regional_ground.py`](../compiler/regional_ground.py), and [a test](../tests/test_ground_book.py) keeps it that way.

The bake saves the owners in `heights.zip` in its own folder, with the last pass that wrote each point, the openings of the tunnels and the streets that have no paving. The stage reads them and goes on counting with [`ground_book.py`](../scripts/ground_book.py), step by step, from the railway to the restored places. The counts of both are in `ground.json` beside the finished stage. Neither file goes into a release.

To see what any other change did to that ground, compare the city before and after it:

```sh
.venv/bin/python qa/height_owners.py BAKE/heights.zip BAKE BEFORE/city AFTER/city --as soil
```

A tile that changed since the bake, or came from a published city, counts as authored.

## Ground materials

On the three-sample grid, a street or kerb fills one or two bare samples between it and a tram bed. The surface cut follows the bed outline through that margin. A marked path, a planted strip or a full metre of open ground keeps its own surface. Area bakes carry a moved cut across even when both centre samples keep their materials, provided the staged edge still matches the old one.

Each tile has a 193 × 193 height lattice and a material raster at one or three samples per metre. Heights are sampled at lattice points and materials at cell centres, with a guard band. [The seam test](../tests/test_material_seams.py) keeps both detail levels aligned.

- Existing mapped and authored surfaces win over anything inferred.
- [`landcover.py`](../compiler/landcover.py) recovers planted OSM relations. Closing the member ways one by one would invent edges and lose courtyards, so it assembles multipolygons. Generic residential plots are not evidence of planting.
- [`sidewalk.py`](../compiler/sidewalk.py) keeps the asphalt finish of tagged sidewalks outside the municipal inventory.
- [`outer_streets.py`](../compiler/outer_streets.py) fills margins between streets and paths outside the original central rectangle. Its distances and tree species are estimates, and a mapped tree row does not locate a trunk.
- Ground under a house is paved, never lawn or bare soil, unless the house lies underground. People see it through glass fronts and in covered passages. `space.floored` does this for the tile and for its fine edges.
- [`edges.py`](../compiler/edges.py) stores optional decorated edges for detailed tiles. They depend on the exact material bytes, so rebuild them together. They never change heights or walking.

`python -m qa.path_gaps web/city` lists short breaks in paving and `python -m qa.crossing_paths` the ends of crossings. Their results are leads. Look at the place and the source polygon before filling anything.

## Openings for stations

Stations, tunnels and lifts say in a few lines of text where the ground gives way. A shader that reads such a text is a shader of its own, and building one in the middle of a ride can hold up a picture. The ground is therefore cut before it is drawn, distant ground and near tiles alike:

- `src/town/ground/holes.ts` reads the text as solids with flat sides. `src/town/ground/carve.ts` cuts them out of the triangles. Triangles that share an edge also share every new corner on it, so no gap can show.
- `cutTile()` in `terrain.ts` cuts a near tile after its heights are final and before it is shown, within the time that loading has in a frame. A tile without openings shares its triangle list with all others.
- The text stays the only source. Walking, grass and the sea read the same text or the same surveys as before.
- Rocks get their shape in the shader. Where one reaches into an opening, all rocks of the tile keep a shader of their own.
- An opening with round sides, or one that looks at the eye or at a picture, stays in the shader. It is worth writing openings with straight sides.
- Cutting a patch takes up to 30 ms where the texts are long. `prepare()` in `terrain.ts` does it in steps of about a millisecond, nearest patch first, from 180 m before the patch is needed. Only a jump still has to wait.
- At Helsinki Central, the stairs, lift shafts and both ramps are known from the tunnel plan. Distant ground reads those openings while the station continues to build in the background. Where two parts of a station share a site, the survey of the whole site supplies the openings.
- The two test crossings allow eight preparation steps per frame at 60 Hz and 45 m/s. A station survey yields after each step of the model. The same number of steps does the same work on a slow machine. The test repeats both crossings with the opening texts already known.
- `tests/ground-holes.test.mts` starts the game in Node with whatever city `RATIKKA_STAGE` names. It compares all distant ground with openings to the text at many points, and looks for gaps and doubled triangles. It also rides through the city twice: no patch may come late, and no step may hold up a frame. It takes about a minute and a half.

On 24 December 2026, 97 of 2,412 distant patches had openings. They needed 97 shaders before and 4 since. Of 190 near tiles with openings, 9 still need their own. `tests/ground-holes-near.test.mts` compares these; `GROUND_PART=0/2` and `1/2` split it between two processes.

## Roads

[The road compiler](../compiler/roads.py) turns OSM ways into streets, and [the client](../src/town/streets/roads/index.ts) paints them.

OSM gives lane counts for every motorway and trunk way in the region and for 95% of primary, 90% of secondary and 70% of tertiary length. Surveyed Helsinki carriageways set the metres per lane in `LANES`, using the narrow quartile of each class and lane count. Surveyed kerbs win where they exist. Digiroad's `dr_leveys` widths are not used: on city streets they hold class defaults of 4 or 6.5 m whatever the lane count.

Turn lanes, `placement`, `lane_markings` and noise walls come from the pinned `osm/Helsinki.osm.pbf`, because the shared extract drops those tags.

- Ways that continue each other join into one street. A missing lane count comes from its neighbours.
- The centre line follows a smooth curve within 0.35 m of the mapped line, or 0.6 m on motorways and trunk roads. Corners, and vertices near tram tracks and platforms, stay in place.
- Width changes taper at 1:10, or 1:20 on fast roads. Where a two-way street splits around a median, both outer kerbs run straight on.

Tiles carry two optional fields. `streets` rows are `[class, flags, lanes, forward lanes, speed, start, line, cuts, marks, turns, deck]`, without empty trailing fields. `line` holds x, z and the distances to the left and right kerb, each as a difference from the previous point. `cuts` lists where another street, a crossing or a track interrupts the kerbs or lane lines. `marks` places stop and give-way lines, and `turns` the arrows of each lane. `barriers` rows are `[0 guard rail or 1 noise wall, height, line, deck]`. Distances along a street are in decimetres, everything else in centimetres relative to the tile.

[qa/road_tiles.py](../qa/road_tiles.py) applies the current rules to a few tiles of a finished stage without a city build:

```sh
.venv/bin/python -m qa.road_tiles STAGE OUT --at finnoo=-13180,1990,1
```

[`road_joins.py`](../compiler/road_joins.py) adds dry asphalt where one terrain triangle would fall from the bank to the seabed at a bridge. [`ajotie.py`](../compiler/ajotie.py) holds four reviewed repairs. `python qa/junctions.py` compares junction arms with the mapped roads. A label there can also mean a closure, a driveway or a shifted plan.

## Crossings and stairs

- [Zebras](../compiler/suojatie.py) are painted once in the compiler and split at tile edges. Paint needs marking evidence. A crossing tag alone stays unresolved. A signal tag does not locate a mast.
- [Helsinki's crossing guidance](https://kaupunkitilaohje.hel.fi/kortti/suojatiet/) gives white bars parallel to traffic, with bars and gaps of 0.5 m. The default width is 3 m, at least 2.5 m, or 4 m above 50 km/h.
- [The tram crossing guidance](https://www.hel.fi/static/liitteet/kaupunkiymparisto/julkaisut/aineistot/aineistoja-05-21.pdf#page=12) separates an unpainted track crossing from a zebra. Keep refuges and separate tram beds free of paint.
- [Trenches below railways](../compiler/tunnel_mouths.py) keep the level and the surface of the street that leads through them. The survey leaves the railway bridge out, so ground 1.5 m or more below a track shows a trench. A tunnel under a bank stays closed.
- [Passages through houses](../compiler/passage_floors.py) have a floor wherever they lie on the ground, whatever layer the map gives them.
- [Level crossings](../compiler/railcross.py) lay asphalt over the track bed where a path or road crosses at grade. Bridge, tunnel and layer tags rule a crossing out. A coloured cycle surface continues only when both ends are coloured.
- [Stairs](../compiler/steps.py) usually need a municipal stair polygon, one uphill OSM stair way and support at both landings. In a yard, a mapped wall beside the flight can also fix its width. The stair needs its own uphill way and both surveyed landings must agree with the shelves within 30 cm. The 165 mm rise, spacing, edge strips and rails are estimates, and rails are decorative. The Messuaukio (s42886, w24284593) and Junailijankuja (s43303, w909296456) flights are reviewed cases. Of the 44 hills audited in December, 35 still need inspection.

For a mapped retaining wall that turns a corner, the survey must show a continuous drop along at least a third of the line. Looking up to 6 m out on both sides must confirm the same two shelves over at least two thirds. Compare with the ground without the return. Keep the old tile if the change moves a tile edge, blocks a way or leaves a new peak, dip or exposed steep face over a metre high or 2.1 m long.

For short returns, sample the finished ground at both faces every 10 cm. Omit a new wall when the median rise is below 30 cm. If a shallow bank leaves the coping high above the rear shelf, bring the coping down to the actual ground and omit the rail. A wall supporting a fitted stair keeps the two landing heights.

## Rock and steep banks

`src/town/ground/rock/` decides where bare rock shows and draws it. It works on the published city and needs no new tile data. `bedrock()` runs once per tile in the decoding worker.

- Compiled rock (material 4) is always rock. It spreads up to 8 m along slopes over 33°.
- Forest and scrub steeper than 39° show patches of rock between moss.
- Any other steep ground is a bank of turf, with earth where it is too steep to root. Slope never makes rock by itself.
- Paving steeper than 50° is drawn as a retaining wall.
- Rock within 22 m of roads, rails or paving counts as blasted. Elsewhere it is rounded.

These limits come from comparing 1,200 random tiles with HSY's 2024 open rock layer. Only 1–11% of steep meadow and unclassified ground was near mapped rock, against 22% of tree cover between 35° and 54°.

Paving in the land cover runs up to the walls of town houses, and on for at most 1.3 m where the building register draws the wall farther away than the aerial survey. Other mapped cover stops it. Planting keeps 1.3 m from every wall, and small houses of one or two storeys keep that strip bare.

`src/town/ground/rock/surveyed.ts` holds one HSY outline, Kruunuvuorenranta's west face beside line 12, which the published tiles call forest. Delete it after a bake that puts mapped open rock above forest.

Relief comes from `facets.ts`. It pushes steep rock out by up to 0.45 m, fades to nothing on ground you can walk on and stops 85 m from the camera, or 150 m on Ultra. The ground underneath sets the collision. Boulders block walking and stay 2 m clear of paving and buildings. Light and phones get joints, moss and boulders only.

`PYTHONPATH=.:qa .venv/bin/python -m qa.rock STAGE --out .local/rock` captures every test place at eye height.

## Shoreline and quays

The city sets the seabed at −1.6 m. The client estimates how far the bed falls from the amount of sand, rock and low vegetation within 3 and 9 metres of the water. A meadow at the water's edge can stand in for reeds because the ground map combines wetlands and grass. Paving does not contribute to shallows. These estimates are for drawing the scene only.

The next coastal data should carry surveyed bottom elevations in N2000 metres with a missing-data mask, the survey date and source, and a shore type along the waterline. Distinguish sand, exposed rock, reed bed, fill and vertical walls. Include wall toes and dredged limits where available. Keep the walking surface separate so a deck or pier can have deep water underneath.

[`quays.py`](../compiler/quays.py) attaches finishes to the municipal sea edge of line 12. The shoreline supplies every endpoint. Named `w0/` guides cover places where wall records are incomplete, so recheck them when the hydrography changes and never extend them to another coast. Exact fences, fittings and the finish of unclassified walls are estimates.

The 2021 terrain still puts reclaimed ground at +0.34 m on parts of Hakaniemenranta and Kruunuvuorenranta. Walls there look low.

[`piers.py`](../compiler/piers.py) adds the landing decks. Freeboard, slopes, railings, sheds and fittings are design estimates and say nothing about public access.

## Useful checks

| Question | Command |
| --- | --- |
| Does the ground hide an elevated street? | `python -m qa.surface_cover web/city --area WAY --osm FEATURES` |
| Are lanes and paths on paving? | `python -m qa.packed_lanes web/city` |
| Is a bank continuous on foot? | `node qa/bridge-walks.mjs web` |
| What can a walker reach from here? | `python -m qa.walk_catchment web/city --start X Y Z` |
| Did a rebuild lose anything? | `python -m qa.city_quality web/city --json REPORT`, see [testing](testing.md) |

Known defects and unverified places are in the [issues labelled "city data"](https://github.com/emiliarepo/ratikka/issues?q=is%3Aopen+label%3A%22city+data%22).

## Things on the pavement

Two rules fill one pool of instances around the eye ([`pavement.ts`](../src/scene/pavement.ts)). `pavementBudget` in [levels.ts](../src/render/levels.ts) says how many things and how many flat marks each level draws. Phones leave out gum, stains and scraps.

- [`pavementSites`](../src/town/buildings/shopfronts/pavement.ts) puts goods, boxes, bins, bikes and rubbish by the walls. [`clutter`](../src/town/streets/clutter/index.ts) then adds what people leave by lamp posts, racks, bins, doors and stops.
- Everything that stands keeps 1.9 m free for people to pass, stays 1.1 m from doors and off crossings, stairs, tracks and the 24 m around a stop. `footprintOf` is its solid body. `sizes` is the room that a shape may use, and `tests/street-clutter.test.mts` holds the shapes to it.
- `loose` says how far a thing stands off the line of the wall. Give a new kind some, because nobody puts things down straight.
- [`greens.ts`](../src/town/streets/clutter/greens.ts) draws what stands in the pots and on the boards by a shop door. `plantOf` goes by the season: box, thin leaves and pansies in summer, no pansies in autumn, twigs in winter, when a third of the shops take their pot in. Boards carry strokes instead of letters, and none sells ice cream in winter. With `few`, phones share one look of each kind: fewer, broader leaves and larger writing, which still read across the street. The limits are 236 triangles a pot and 124 a board.
- [`bicycle.ts`](../src/town/streets/clutter/bicycle.ts) draws every parked bicycle, at the racks, by the walls and by the shops. `tube` makes round tubes. The seed picks a low frame or a basket, and one bicycle stays under 530 triangles.
- Marks lie flat, follow the slope and stop nobody. Under snow they are gone.

[`layMarket`](../src/town/streets/market/index.ts) sets out stalls on squares whose name on the map ends in *tori*. It fills the open paving around the name, 2.6 m from its edge, in pairs of rows that share a lane of 4.6 m, and leaves the ways across the square free. By the water that is a market of up to 44 stalls. Elsewhere it is five at most. `trading` decides who comes by season, hour and rain. Tents come and go only while nobody looks. A square without a name on the map, such as Hakaniementori, has no stalls yet.
