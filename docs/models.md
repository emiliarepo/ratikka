# Models

Shapes that need true curves, bevels and depth come from Blender. A script in the repository makes each one, and everybody who runs it gets the same file. There are no `.blend` files, and no shapes that somebody else made. The shape in the code stays for phones, for the steps below, and for a player whose download fails.

## Make one

1. Write `scripts/models/NAME.py`. Its function `shapes` returns `{'part': [near, far]}`, where each level of detail is a list of shapes. A part is what the game places, moves or leaves out by itself. Numbers are those of the game: metres, Y up, and the front of a vehicle looks towards negative Z.
2. Build the shapes with [kit.py](../scripts/models/kit.py): `box`, `sheet`, `lathe`, `tube`, `prism`, `round_edges`, `cut`, `thicken`, `coarse`, `mirrored`, `move`. For the body of a vehicle, write its curved skin once as a function and cut every panel out of it with `plate`: it has holes, bevels and thickness, and light runs from one panel to the next without a break. `patch` and `drape` cover a skin without a cut. All of `bpy` and `bmesh` is there too. Put a bevel of 2 to 5 mm on every edge that a hand could touch.
3. Look at it: `python3 scripts/models/build.py NAME --look .local/look` renders the views of `LOOKS` in grey, with light from the side. Compare with photographs. For lacquer, give a look `strips` of light: they must run clean from end to end. A wrong shape does not get better in the game.
4. `python3 scripts/models/build.py NAME` writes `web/models/NAME.bin` and prints triangles, bytes and a hash. Commit the script and the file together. A family stays under 1.5 MB, and all of them under 12 MB.

Keep clocks, random numbers and the order of sets out of a script. `tests/test_models.py` builds each file again where Blender is installed, and always checks that a file belongs to its script. The kit is shared, so add to it, and rebuild every model if you change what it does.

## What a file holds

`kit.save` packs it and `readModel` in [models.ts](../src/render/models.ts) reads it. Each point has its place in 16 bits for each axis, its normal in two numbers of 16 bits, and one byte each for:

- **open**: how much of the sky it sees. The kit works it out with 80 rays, up to `REACH` metres. Shade changes only at points, so put some where a shape meets another. Name the material of smooth panels in `SHEETS`: their corners are measured outside of a strip that covers them, and none is much darker than its neighbours.
- **wear**: 1 on convex edges tighter than about 3 mm, 0 where it is flat or hollow. An attribute `wear` on the shape says it by hand.
- **material**: a name. The file knows no colours.

A normal has 16 bits instead of 8, because lacquer that mirrors a street shows steps of half a degree.

## Draw one

The desk of the cab fills the picture, so nobody may see it change. A drive asks for its model `first`, and it comes behind the cover together with the models of the houses, for at most `HOLD` in [stage.ts](../src/scene/stage.ts). If it is later than that, the desk from the code stays until the player looks into the cab the next time (`look` in [parts.ts](../src/vehicles/desk/parts.ts)). `bring` is for a model with several levels of detail, which chooses itself what it shows. The outside of the Artic does so in [shell.ts](../src/vehicles/artic/shell.ts): trams of one fleet share their shapes, and a rider sees none of them.

- The file is fetched after the first picture of a ride. `models` in [levels.ts](../src/render/levels.ts) says which steps draw any: Ultra all of them, High only those asked for with `'high'`, phones none.
- Paint with the materials of the game, so that rain, snow, dirt and lamps go on working. Vehicles use `coated` in [modelled.ts](../src/vehicles/modelled.ts), which gives a model the same lists of points as the shapes in the code. Then no new shader has to be built. Others can start from `geometryOf`, which has `open`, `wear` and the number of the material in the attribute `baked`.
- Wear that stays in one place belongs in the points and not in a shader, so no pixel pays for it. A coat has `worn` for rubbed edges and `deep` for hollows that hold dirt, which are darker than the open sky alone makes them. [marks.ts](../src/vehicles/marks.ts) lays scratches on doors as strips a few millimetres wide. Their outline has the colour of the sheet below, so they need no blending, and they stay clear of its edge. A strip narrower than 7 mm breaks into dots on Ultra, which draws fewer points than the screen has.
- Keep the simple shape as the one that throws the shadow.
- `make` returns nothing if a part or a material is missing, for a page that is older than the file.

## Fronts of houses

On Ultra `windows`, `fronts` and `shops` replace the simple shapes of a front within 60 m of the eye. `residential/units.ts` draws each part once for all houses around the camera and chooses them anew every half metre, so a street costs one draw per part and level and not one per house. Farther off, and on every other step, the wall and its simple shapes stay as they were.

- `createFitter` collects the parts of a tile. `fit(part, spot, size)` gives a list for the simple shapes that stand there while the part does not. They go on throwing its shadow.
- A part grows to the size of its opening. Bars and mouldings keep theirs: `DRAWN` says how wide its rim is and where a post and a rail stand.
- The wall keeps its shell whole. A sheet that nobody sees covers each opening, and the window with its room is drawn before the wall.
- Old windows have a surround that stands 6 to 10 cm out, a small cornice and a bench under the sill. The bench is a part of its own, because a shop or a sign can hang there. The wall draws the shade in the corner beside them.
- `evening` in `masonry.ts` lights the foot of a front from the street and leaves its eaves dark. The wall and the parts use the same one, or a part would stand out from its wall. A part gets its height above the pavement from `createFitter`.
- The house models go before the other models, so a street has its fronts early in a ride.
- `residential/rooms.ts` finds where the view meets the walls, the furniture and the lamp of a room. `homeLight` decides what burns in it, and the wall asks it too, so a window keeps its lamp from afar.
- Everything that hangs on a front asks what is there already: shops and their boards, street signs, doors, lamps, balconies and windows. Keep that when you add a part. A pipe through a sign is seen at once.

## Rooms behind the shop windows

On Ultra a shop within 42 m has a room of its own, 1.5 to 4.4 m deep: floor, walls, ceiling, shelves with goods, a counter, tables and lamps. `insides.py` makes the parts for `shops.py`, and `shopfronts/interior.ts` puts them in by trade.

- A part stands with its back at 0 and looks along Z. It has no back or underside. The room is drawn 1 m deep and pulled to its depth.
- `claim` in `shopfronts/index.ts` keeps rooms inside their house and apart at a corner. A shop without space keeps the painted room.
- `shopfronts/looks.ts` picks paint, letters, light and the plan for the night. It goes along the wall, so two neighbours never get the same. Add a new choice there and not by the number of the shop alone.
- `buildsOf` in `looks.ts` chooses how a front is built, by the age of its house: a deep board, a narrow one, a sheet of enamel or letters on the stone (`SIGNS`), a frame of wood or steel, and a door that may stand back. Fewer than half of the shops have an awning, and most of those are plain. The windows of the house stay behind a deep board, so every other front has a band of the stone of the house there (`lintel`). Without models, letters on stone become a narrow board. Paper on the glass hangs beside the figures of a window or not at all (`freeSpot` in `fitout.ts`).
- A few shops have a rolling grille behind the glass (`guarded` in `render/shop-hours.ts`), most of all those with small, dear goods. The model has its box and rails, and one sheet between them on which `grille` in `joinery.ts` draws a lattice. Its bars are thinner than a pixel from across the street, so there they cover a share of it, and do not flicker. The sheet is gone while the shop is open.
- Restaurants and pubs, hairdressers, snack bars and grocers have no stage (`openOf` in `fitout.ts`). Their floor runs up to the glass a finger above the pavement (`ground`), a front of steel has glass down to it (`bay-low`), and what belongs to the trade stands right behind: tables, a board to eat at, chairs to wait in or crates. A shop without space for a room keeps the stage. `floorOf` gives the door, the window and the room one floor.
- Prices hang from the rail (`tag`) where no figure stands. The glass of a door has the opening hours of its trade and round stickers (`OPEN` and `STICKERS` in `atlas.ts`). Phones keep the shorter sheet without them.
- By day the lamps of a shop burn at about half, or the lit room hides the street in the glass.
- A room and its shelves are separate parts, so the bake cannot see them together. `around` in `insides.py` lends the room boards that only throw shade.
- A window shows a few groups with space between them. One group follows the season (`seasonal` in `fitout.ts`), and `units.ts` leaves out what belongs to another.
- `wallOf` in `room.ts` gives the walls of the model the same paint as the painted room, or a shop would change its colour at 42 m.
- `box` in `shape.py` already has a top. A second face in the same place turns black in the baked shade.

## Things before the shops

`wares.py` makes what shops put out: garments, hangers and the rail, crates and fruit, buckets and flowers, pots and plants, chairs, tables, a board and a price card. `src/town/streets/displays.ts` puts them together by the seed of the place, so no two racks are alike. What stands where follows from the kind of shop (`stock` in `shopfronts/pavement.ts`). High and phones keep the simple shapes.

- A part is one draw for each of its three levels, however many stand around. They change at 7 and 18 m, and reach as far as the pool of the pavement. Only the lightest level throws a shadow, and hangers, cards and cups throw none.
- Keep a full rack under 42,000 triangles from close by, and any display under 3,500 from across the street. `tests/shop-displays.test.mts` counts them.
- `finishes` gives a material its colour. `dyed` says that it takes the colour of its piece. Leave it out for stems, hearts and hangers.
- Garments of one kind share a shape. The shader gives each its own lean, bend and weave, and keeps the middle of the rack dark, because clothes hang in each other's shade.
- `putOut` says what a shop has out at this hour and in this weather. It takes in clothes, fruit and flowers before its own window goes dark. A place changes only while nobody looks at it.
- The writing on boards and cards is strokes from `clutter/letters.ts`. Prices are ordinary ones, with the euro sign after the number.
