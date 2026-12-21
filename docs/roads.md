# Roads

[The road compiler](../compiler/roads.py) turns OSM ways into streets, and [the client](../src/roads/index.ts) paints them. Motorways, main streets and residential streets each get the width, lines and roadside of their class.

## Width

OSM gives lane counts for every motorway and trunk way in the region and for 95% of primary, 90% of secondary and 70% of tertiary length. Surveyed Helsinki carriageways set the metres per lane in `LANES`, using the narrow quartile of each class and lane count. Where the survey covers a street its own kerbs win. Digiroad's `dr_leveys` widths are not used: on city streets they hold class defaults of 4 or 6.5 m whatever the lane count.

Turn lanes, `placement`, `lane_markings` and noise walls come from the pinned `osm/Helsinki.osm.pbf`, because the shared extract drops those tags. The compiler checks the file against its manifest when one exists.

## Shape

- Ways that continue each other join into one street. A missing lane count comes from its neighbours.
- The centre line follows a smooth curve within 0.35 m of the mapped line, or 0.6 m on motorways and trunk roads. Corners, and vertices near tram tracks and platforms, stay in place.
- Width changes taper at 1:10, or 1:20 on fast roads. Where a two-way street splits around a median, both outer kerbs run straight on.

## Tile fields

Both are optional. An older client ignores them, and the client draws today's streets when they are missing. Distances along a street are in decimetres, everything else in centimetres. Points and heights are relative to the tile.

`streets` rows are `[class, flags, lanes, forward lanes, speed, start, line, cuts, marks, turns, deck]`, without empty trailing fields. `line` holds x, z and the distances to the left and right kerb, each as a difference from the previous point. `cuts` lists the stretches where another street, a crossing or a track interrupts the kerbs or lane lines. `marks` places stop and give-way lines, and `turns` the arrows of each lane.

`barriers` rows are `[0 guard rail or 1 noise wall, height, line, deck]`.

## Repaint a few tiles

[qa/road_tiles.py](../qa/road_tiles.py) applies the current rules to chosen tiles of a finished stage, without a city build:

```sh
.venv/bin/python -m qa.road_tiles STAGE OUT --at finnoo=-13180,1990,1
```
