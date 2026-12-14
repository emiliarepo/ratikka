# Whole windows on ordinary buildings

Local work on the 14 December city. The owner asked for complete openings on sloping, stepped and notched walls, and more architectural variety. The first reproduction was Mikonkatu 10, building `b739940` in tile `-1_-1`. The old shader drew a row across the bounding rectangle. One fourth-storey opening had masonry under only 17% of its central rectangle.

## How a bay earns a window

The renderer groups faces by bearing and distance to the plane. It checks all three vertices. A survey triangle can lean slightly, but a parallel wall even one centimetre behind the first wall stays separate. Each plane keeps the complete bay grid. A rejected bay still owns its ordinal, so a hole does not move the windows, shop masks or lamps on either side.

Project the faces onto the wall and split the horizontal axis at vertices and edge crossings. Between adjacent cuts, every edge is linear and their order is fixed. Merge the overlapping vertical spans at the midpoint. The sill and lintel must fit the same connected span at both ends of each strip crossed by the jambs. This catches internal holes, overlapping faces and narrow cuts between the corners. The opening envelope includes trim, balcony rails and shop fascias. A door can meet the ground.

A tile stores four bytes per candidate in a nearest-sampled texture. They hold half-width, sill, head and sash pattern. Zero width leaves masonry. The near mesh retains its existing vertex stride. The signed sash flags occupy the low two bits of the magnitude of houseInfo.w. The high bits address the texture. Measured close trim reads the same decisions. The shader groups paired casements and narrow stairs by bay phase, changes the upper course and preserves the existing glass lighting. Fitted street frames keep their surveyed dimensions.

The distant measured shell uses the same planner with the heights recovered from its centimetre mesh. Skyline records omit address metadata and shop fixtures, so they use the ordinary sash pattern within the common tested envelope. Simple footprint proxies have no measured triangles and use integer rows on each rectangular side. They can still change rhythm on approach. One material and lookup texture follow each building batch and retire with its geometry. Drawing shells before trim keeps material creation order from changing depth ties.

## Reproduce

Run from the repository root with the local packed city and Python QA environment.

```sh
npm run typecheck
npm run build
node --test tests/{openings,roof,skyline-residency,skyline-geometry}.test.mjs
python qa/openings.py audit routes
python qa/openings.py audit all
node qa/openings.mjs cost
python qa/openings.py after
python qa/facades.py casino nihti
```

## What the city replay measured

The geometry check now reads the same replacement inventory and fitted shopfronts as the game. This matters at the Ateneum. Its hidden municipal shell made a poor example of a visible clipped window. Use the actual Mikonkatu 15 setback or Bulevardi 14 arches from the camera list instead.

The full December replay now includes the [repaired survey walls](wall-faces.md) and [resolved shared faces](facade-cuts.md). Of 2,171 cells, 1,706 supplied stock meshes. Of 1,658,137 complete reference rectangles, 1,524,077 retained an opening. Narrower alternatives brought the total to 1,524,496. GEOS checked each accepted pane with a margin on both jambs and over the head. None crossed a wall boundary. The 436,804 partial reference rectangles include clipped courtyards, slopes and notches. These counts describe the fitted renderer, and cannot measure how many windows a real building has.

Stair glazing stacks receive a common coloured surround. Office infill, lintels, painted balcony fronts, recessed railings and laminated glass vary by building seed. The shader works inside existing bays. A shared palette reduced the Light skyline sample to 4,908,096 bytes over 164 batches, including the vertex field and lookup textures. See [the paired memory experiment](skyline-cost.md) for what changed. The 13,471,744 bytes of lookup textures across all visited near tiles do not reside together. The phone GPU cost is unmeasured.

Chromium WebGL 2 on Apple M1 Max Metal rendered 19 cameras at 960 × 600 in frozen summer daylight. The three-metre approaches in both travel directions at 15 and 60 simulation steps per second produced identical endpoints in each of 38 pairs. They include both directions of line 12 at Kaisaniemenpuisto and Reiherintie, Mikonkatu, Hopealaakso, Nihti, Tehtaankatu and three Eteläranta angles. The three Eteläranta views show a continuous façade in place of the earlier diagonal slice.

Balconies are shaded recesses on ordinary wall meshes and remain flat in silhouette. Near Hopealaakso grass reaches into a ground-floor window. Nihti has an abrupt paving change across its waterside path. Both locations need a ground review. The view along old offices still repeats some bay groups. The independent camera perturbation check can also count subpixel trim movement.
