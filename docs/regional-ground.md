# Regional ground

These rules shape ground away from the tram corridor. They run in every
bake through `compiler/space.py`, `terrain.py` and `layout.py`. Finished
tiles get the same functions from `scripts/stage_smooth_ground.py`.

| Rule | Where | What it does |
| --- | --- | --- |
| Shore banks | `relief.banks` | Soft shores fall to the water over 6 m. Paved quays stay. |
| Quay paths | `relief.quay_walks` | After the wall fit, check the six triangles around each wet corner again. Carry paving under a mapped walk where a dry corner moved. Leave the shifted water face of a wall submerged. |
| Inland water | `relief.inland_level` | Ponds and rivers above 1.2 m N2000 keep their surveyed level and get ground id 255. Lower readings stay on the sea plane, because pontoons in harbours read the same. |
| Culverts | `relief.culverts` | A road across a narrow stream without a mapped bridge stays on dry ground. |
| Cut slopes | `relief.batters` | One-cell cliffs over 1 m in soil become even slopes. The point beside paving may only come nearer to its height, so no edge tilts. Beside a building soil may only rise. |
| Covered track | `relief.lids` | Street level returns over rail mapped as covered at layer 0 or −1. Deeper bores never touch the surface. Buildings that stood in the pit move up with it. |
| Station doors | `relief.thresholds` | A bank at least 0.9 m above the sill within 8 m is cut down. Ground inside the hall stays below the street, except within 6 m of the door, where it may reach the sill. |
| Decks | `crossings.carried` | A road tagged only by layer, across a mapped bridge outline over water, gets its deck. |
| Detail | `corridor.py` | 1/3 m surfaces and denser planting within 200 m of open rail or a station door, as beside trams. |
| Narrow walks | `retaining_walls.walk_diagonals` | When a grid diagonal runs from a wall crest across a mapped walk to the foot of the opposite wall, join the three level corners. Both triangles must face up and the steep one must fit inside the wall. |
| Undrawn walls | `relief.fixed` | A mapped retaining wall holds its step only at the authored quays. Elsewhere nothing draws the wall, so the bank becomes a slope. |
| Facades | `relief.footings` | A ridge that the survey left along a facade goes, up to 2 m on both sides. Slopes and cellars stay. |
| Dry bridges | `road_decks.py` | A mapped bridge over land gets a deck between its banks, with piers clear of the ways below. Bridges that would need more than 12% (roads) or 17% (paths) are left out. Those drawn elsewhere are listed in `overrides/drawn_decks.json`; that list alone decides, also at stations, where a path gets a deck if the ground falls more than 2 m below it. Both sides of a bridge that another one divides, and both carriageways in one outline, get a slab. A bridge that ends at the side of a street starts at the height of that street. A footbridge to a building can start at an interior node of a continuous pavement. Keep the pavement clear of railings and leave at least 2.10 m under the slab where a footway crosses below. A street or tram that leads onto a bridge, or that it ends at, does not count as something below it, so it raises no hump. |
| Streets on a hall | `street_slabs.py` | Streets on the roof of a hall get the slab that the laser scan shows, where the elevation model has the floor of the hall and the map no bridge. |
| Track beds | `north.condition`, `ring_north.grade` | A track shapes the ground only where the map puts it on the ground. On a mapped bridge or in a mapped tunnel under earth the survey stays. The cut runs 1.5 m into each tunnel mouth. |
| Railway beds | `ring_north.lower_tracks` | The Ring Rail bed stays out of tram cuttings below it. |
| Ways below the railway | `rail_passages.py` | Where the map takes a street or path through a tunnel below the I and P tracks and the survey shows the trench, the trench stays open and a slab carries the tracks. |
| Platforms | `platform_ground.py` | Ground on a railway platform and 1.5 m around it goes down below the paving, on every line. An old survey shows an earlier bank there. Higher ground behind stays and gets a wall. Where the track is covered, the platform keeps its hill. Plants on the paving go. |
| Tunnel roofs | `under_tracks.py` | A slab of a tunnel or railway bridge that stands above the rails crossing it is lowered below the ballast. |
| Low bridges | `over_tracks.py` | A street or path bridge gets 5 m of room above the tracks of running trains. The lift fades along the bridge, and a short bridge gets a ramp along its path. |
| Guard rails of bridges | `scripts/bridge_rails.py` | A mapped guard rail within 3 m of a deck and along it belongs to the bridge. The railing the deck draws replaces it, or it stands on the deck. A noise wall within 0.6 m stands on the deck. What passes below stays on the ground. No rail stands within 1.6 m of the middle of a tram track, or 2.7 m at a stop. One that crosses a railway track on the ground, sidings too, belongs to a road above and stops 6 m before it. |
| Ways through rails and noise walls | `scripts/bridge_rails.py` | A guard rail or noise wall on the ground opens where a mapped street, path or stair goes through it, with 0.6 m to spare on each side. At the mouth of a tunnel it opens only when the ground there is the floor of the tunnel. The rest of a noise wall stops people. A guard rail does not. |
| Fences and garden walls | `scripts/fences.py` | Every mapped fence and wall of the region, by the rules [below](#fences-and-garden-walls). It moves no ground, so it runs on any finished stage. |
| Motorway shoulders | `landcover.shoulders` | The rest of a mapped motorway or trunk road surface is asphalt. |
| Paving | `Corridor.forecourts` | Unclassified ground within 12 m of a station door, and pockets under 600 m² shut in by streets and walls within 60 m, are paved. Mapped grass stays. |
| Trees | `Corridor.blocks_way` | No trunk within 6 m of a station door or on the middle of a mapped path. |

Ground within 200 m of a tram line keeps its fitted heights, with a 20 m
fade. Line 15 is the exception: no place beside it was fitted by hand, so its
banks and cuts follow the rules. Tracks, platforms, bridges, walls and steps stay fixed everywhere.

## Overrides

Both elevation models predate two works at Finnoo. Heights come from plan
[7480/002A](https://admin.espoo.fi/sites/default/files/2024-02/7480_002A%20Meritie.pdf).

- `overrides/raised_streets.json`: Meritie at +9.7 m. Only that level is on
  the plan. The slopes to the junctions are estimates.
- `overrides/raised_ground.json`: the lower plaza at B, +3.4 on the plan. The
  file holds 3.37 because the client's paving lies 3 cm higher. The outline
  comes from the station model and the 1:4 bank is an estimate.

## Apply the rules to a finished stage

```sh
.venv/bin/python scripts/stage_smooth_ground.py .local/regional-v3 .local/regional-smooth
```

The source must be the reviewed V3 stage. Unchanged tiles are hard links,
and the source files stay as they were. The first run decodes every tile
into `.local/lattice`, about 2.3 GB, and rebuilds the surface layers. That
took 48 minutes on a busy machine. The rest takes about 15 minutes with
three workers.

`changed.json` lists each rewritten file with its size before and after.
Tiles that hold client-fitted ground (`FROZEN` in the script) never change.

The reviewed candidate predates the road rules in `compiler/roads.py` and the
building register fields. Running the script from a newer checkout paints
its rebuilt tiles with the newer rules, so its digest differs.

## Check the assembly before packing

Compare the new regional assembly with the previous assembly as soon as
`stage_region.py` finishes. Compare the same processing step on both sides.
A later repair in a published pack can hide a fault in its assembly. Recheck
each such repair against the corrected pack as well.

1. Match the tile names in the two release manifests. Stop on a missing or
   extra tile. Skip a pair only when its digests agree.
2. Read both grids with `scripts.compact_tiles.heights` and convert each to
   signed 32-bit centimetres before subtracting. A changed file can have
   identical ground. Count samples more than 100 cm higher and lower
   separately. Record both extremes, the old and new heights and the position
   in city coordinates, including tiles far from the lines.
3. Stop before packing for any unexplained change over one metre. Check the
   source survey, the owner of the height and the route through the spot.
   A deep cut through a forest path can sit well outside every route check.
   Verify the correction in the next assembly before dropping a repair.

A replay across 19,262 tiles found seven tiles with changes over ten metres.
The largest drop was from 101.30 m to 1.04 m. A comparison of the finished
city with its own packed copy would have preserved that drop exactly.

For a new bridge, count added slabs separately from moved slabs. Walk both
directions on the bridge, the pavement at its end and the path below.
Include the fitted ground and the railings. At a door the building supports
the bridge. Raising the bank there can bury the lower path.

## Known gaps

- Too steep bridges keep their gap. Compare `road_decks.LEFT` after `road_decks.missing`.
- Low walls around the sunken yard at Kontula still show as rock.
- `building=roof` still bakes as a closed block.

## Fences and garden walls

`compiler/sources/osm/fences.py` reads the fences, walls, gates, entrances and the places around them from `osm/Helsinki.osm.pbf` into `osm/fences.jsonl` beside it, because `features.jsonl` has no `fence_type`, no `wall` and few gates. `scripts/fences.py` does that by itself when the file is missing. It is the last step of a stage, and it also runs alone:

```sh
.venv/bin/python scripts/fences.py STAGE 3_-11 2_-11   # or --all
```

A tile gets `enclosures`, rows of kind, height in cm, tone and line in cm. The game draws them (`src/town/streets/fences/`) and makes the collision from the same rows, so a fence that nobody sees cannot stop anybody. Rows of kind 0 are the first 0.6 m of a fence in the next tile. They only stop people. Old versions of the game do not know the field and leave the fences out.

- **Shape.** The tags `fence_type`, `wall`, `material` and `height` come first. Most fences have none. Then the setting decides: wire 3 m high along the rim of a pitch, wire 2 m high round works and railway land, posts with netting between them before an old school or museum, an iron railing on a stone foot before other houses of up to 1932, rails by fields, pales by small houses, and wire elsewhere. A wall is stone by small houses, churches and fields, concrete round works and plaster elsewhere.
- **Openings.** A fence opens where a mapped way, a gate, a door, a way of the people in the game or a dead end leads through it. When the fences and houses still close a yard of 12 m² or more, the step cuts one gate of 1.4 m into it, where a way or a door is nearest. A yard that no gate can open loses the fence that shuts it.
- **Room.** A fence keeps 2.2 m from the middle of a tram line, 1.6 m from the line of any road that cars of the game drive, up to 2.6 m from the middle of a mapped way and 1.2 m from a bridge.
- **Left out.** Ropes, chains, hedges, building sites, noise walls (drawn already), everything on another level or a bridge, and what would stand on a road, a cycle path, a track, a platform or a stair, in water, on a cliff, along a house wall, or beside a guard, a noise wall, a retaining wall or a hand-made place that is drawn already. Also what sticks out across a pavement, hangs over a dip in the ground, or remains as scraps of a fence that mostly had to go.

The step prints how many kilometres each rule left out. It stops when `features.jsonl` covers less of the region than `fences.jsonl`, since a fence without its ways has no openings. Use the file that the map was built from.

In the game a road ends at a fence, also where paving goes on behind it. Two checks look at a finished stage:

```sh
.venv/bin/python -m qa.stray_fences STAGE osm/features.jsonl --out .local/strays.json   # in tracks, roads, doors, water or the air, across pavements, closed yards
node qa/lanes_beside_fences.mjs STAGE/city                                              # roads that cars lose because of a fence
```
