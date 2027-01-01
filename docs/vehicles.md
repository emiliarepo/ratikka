# Vehicles

Use this when you change a train or tram model, its cab, its seats or which lines it can run on. Driving keys are in [controls](controls.md), and the timetable and duties are in [service](service.md).

## The fleet

| Vehicle | Runs on | Size | Notes |
| --- | --- | --- | --- |
| X54, the long Artic | Default on lines with long platforms | 34 m, five sections, 2.42 m wide, floor 0.36 m | Cab at both ends, doors on both sides. Lines 11, 12 and 13 wear white and green, line 15 turquoise |
| X34, the short Artic | Lines with short platforms | 27.60 m over buffers, three bodies, 2.40 m wide, 74 fixed seats | One cab, doors on the right. Fleet numbers 403–472 |
| Valmet MLNRV II | 11, 13 and lines with short platforms | 26.52 m, three bodies, 2.30 m wide, 49 seated and 120 standing | Step-free through the middle door only. Fleet numbers 71–112 |
| SpåraKOFF, HKL 175 | The summer pub circuit | 13.50 m, one body, 2.30 m wide | 24 seated and six standing |
| Sm5 | I and P commuter trains | 75.200 m over couplers, 3.2 m wide, 4.4 m high, floor 0.6 m | See [commuter rail](commuter-rail.md) |
| Sm7 | R, Z and D commuter trains | 106.4 m over couplers, 3.2 m wide, eight doors a side | See [commuter rail](commuter-rail.md#train-types) |
| M100, M200, M300 | Metro | M300 is 88.22 m, 3.2 m wide | See [Metro](metro.md) |
| Banaani, 2010 and 2012 | Every city line at night | 12.5 m, 15.3 m with its brush, 2.20 m wide, 3.55 m high | Windhoff SF 50. Not drivable. See [maintenance cars](#maintenance-cars) |
| Brush cars 2122 and 2123 | Every city line on winter nights | 7.6 m, 2.04 m wide (estimate) | Not drivable |
| Ananas, 2282 | Line 15 on winter nights | 20.12 m, two bodies, 2.30 m wide (length is an estimate) | Rebuilt from a Valmet. Not drivable |

X54 runs on 4 and 5 only when the packed city says that both directions of the line have long platforms. `supportsX54` and `supportsValmet` in [`src/vehicles/stock.ts`](../src/vehicles/stock.ts) decide. A car that stays on through a line change must fit every platform on the whole duty, which ties 2 with 3, 7 with 9 and 1T with 5T. Which tram runs which duty is a game choice and does not claim to match the real allocation.

## Strange but right

Agents have taken these for faults more than once. Leave them alone. Before you call anything else on a vehicle a fault, find out in the code what draws it, and compare it with a photograph of the real one. When somebody tells you that a detail is right, add it here.

- **Dots on the windows.** A curved line of 15 round stickers runs up each side of both ends of the long Artic, over panels and glass alike. From a seat you see some of them from behind, as a row of green ovals that floats on the pane (turquoise on line 15). They are the `dots` in [`livery.ts`](../src/vehicles/artic/livery.ts), paler towards the top, and no reflection, lamp or stray geometry.
- **One wiper or two.** The short Artic has a single upright wiper in the middle, and the long Artic has two whose arms hold the blades in the middle. The single one leaves a patch of drops low in the middle, under its arc.
- **Doors that do not face each other.** The two sides of the long Artic's middle body have their doors at different places.
- **One pantograph down.** The long Artic has two, and only one touches the wire. The other lies folded.
- **A side without doors.** The short Artic and the Valmet have doors on the right only, and one cab.
- **Steps in a Valmet.** Only the low middle part is level with the platform.
- **Two colours of the same tram.** The long Artic is white and green on lines 11, 12 and 13 and turquoise on 15.
- **No logo.** Panels are plain where the real ones carry the mark of the operator. See [HSL logo](#hsl-logo).

## Where the code is

Each vehicle has a folder: `src/vehicles/artic` (X54), `src/vehicles/x34`, `src/vehicles/valmet`, `src/vehicles/sparakoff`, `src/vehicles/commuter` (Sm5 and Sm7), `src/vehicles/m300` and `src/vehicles/metro-classic`. Its `interior.ts` gives one description of the floor, seats and doors, and `src/vehicles/saloon` uses it for walking, sitting and the camera.

- **One list of seats.** The mesh, occupancy, camera, seat plan and aiming all read the same list. A second list drifts.
- **Passing Artics and Valmets.** On Ultra, up to two nearby trams show a furnished saloon. `scene/passing.ts` instances each type once for the fleet, following each articulated section. The painted interior takes over between 10 and 18 metres from the nearest section centreline. A third car shortens that range as it approaches. Cars that already have a full interior keep it.
- **Axes.** Metres, +X right, +Y up, −Z forward, with the origin on the rail head at the middle of the vehicle. Door side +1 is the right.
- **Sections follow the track.** Place each section from the track before calling `update`. The bellows bend between neighbours. Keep all section transforms under one parent.
- **The caller owns the doors.** Models draw a door progress from 0 to 1. The simulation decides when they may open.
- **Reversing.** The X54 changes ends and moves the driver. The X34, Valmet and SpåraKOFF keep the driver at the front and only shunt backwards.
- **Two detail levels.** Distant trams keep moving doors, lamps and signs but have opaque glass and no saloon.
- **Colours.** `fleetFor(line, variant)` picks the paint, separately from the vehicle type.

## Maintenance cars

[`src/travel/workcars.ts`](../src/travel/workcars.ts) plans one night at a time, from noon to noon. The week's night, the season and the car number seed the plan, so the same night always has the same cars. A run goes from end to end without calling anywhere, and keeps 100 seconds clear of every scheduled tram on its track, at crossings and at the terminus. `Separation` then moves the cars with the other trams. The plan is made a little at a time in the hour before 20:00, so it never holds up a frame. A car joins and leaves out of sight, at least 560 m away. One that is held up behind the player gives up its run when nobody is looking.

- **Seasons.** Winter has the brushes and the Ananas. The rest of the year the two Banaanis grind. The real cars swap the brush and grinding bogies twice a year.
- **Turning.** Only the Ananas has two working cabs in the game, so only it goes straight back from a stub end. The others turn on loops.
- **Models.** [`src/vehicles/workcars`](../src/vehicles/workcars/index.ts) loads its models the first time a car comes within drawing distance and drops each car when it leaves. The Ananas takes its walls, bellows, bogies and roof from `src/vehicles/valmet`.
- **Driving one.** `Stock` leaves these cars out. It would need a cab view and desk, an entry in `interior()`, a player vehicle in `Fleet` and a way to start a run without a timetable.

Estimated: the length of the Ananas, which is two Valmet end sections, its tank and spray nozzles, the width and height of the brush cars, every working speed, all routes and times, and the roof equipment, brush drive and grinding stones in detail. Which lines a car visits on a night is a game choice.

## How a car rides

The track places every body of a car, as it does for doors, boarding, collision and traffic. Then `Springs` in `src/vehicles/springs.ts` moves the drawn bodies on their suspension. Nothing in the game reads that back, and a car that stands ends up exactly where the track has it.

- `src/core/trackbed.ts` holds what the wheels run over: welds, worn joints, points, crossings and long waves in the track. Each belongs to a place on the route, so the same spot knocks the same bogie on every ride. Points come from where shared track ends, and crossings from the packed rail crossings.
- `src/core/suspension.ts` moves each body up, sideways and in three turns. The driver's real acceleration, the bends and hills under each body and the bed under each bogie drive it, in steps of 1/120 s. It looks the same at 15 and 60 pictures a second.
- `src/core/balance.ts` is a head or an upper body on such a floor. `src/scene/head.ts` puts the player's eyes there. They keep 70% of the lean and nod out of the view, so the horizon is steadier than the cab. `Neck` adds what a neck does: the face goes up at a start, down at the brake and back when the wheels stop, each knock throws it for a moment, and it breathes. The horizon is level again about a second later, also while the push or the bend goes on, and nothing slower than half a swing a second turns it.
- `tremble` and `lumps` in a `CarSpec` say how much and how coarsely a floor trembles. It belongs to the place on the rails and grows with the speed. An old tram trembles more than a new one, and a train least. Only what stands on a floor feels it. The body itself is not drawn with it.
- `Fleet.jolts()` lists what the wheels of the player's car ran over in this picture: the kind, bogie, axle, force and place along the car.

| | Tram | Commuter train | Metro |
| --- | --- | --- | --- |
| Lean in a bend | outwards, 1.1° for each m/s² | inwards with the tilt of the track, up to 2° | the same, up to 1.7° |
| Swings up and down, to the side, over | 1.25, 1.15 and 0.8 Hz | 1.0, 0.62 and 0.68 Hz. Old trains on steel springs 1.1, 0.68 and 0.68 | 1.5, 1.05 and 1.0 Hz |
| Share of a knock that shakes the body | 55% | 40%, old trains 50% | 42% |
| Sway of the body on straight track at 80 km/h, from one side to the other | 5 to 6 mm, though no tram goes so fast | 13 to 15 mm | 14 mm |

The numbers are in `springs.ts`. They are chosen by eye and by what a passenger car is known to do, not measured on these trains. Rails in the game lie level, so `cant` leans the body and not the track, and not in bends sharper than 300 m, where points lie.

Points of the railway come from the turnouts that the map has and `src/stations/rail/turnouts.ts` draws: the blades 17 m before the place where the tracks meet, and the crossing 13 m after it. The list of turnouts leaves out the places where two tracks cross on the level, so `trackbeds` finds those itself. Whoever makes the sound of wheels gets the same places from `Trackbed.visit` and `Fleet.jolts()`. The packed Metro has no turnouts, so its trains meet only welds and joints.

These limits keep a ride from making people sick. `tests/springs.test.mts` holds the trains to them.

- Nothing sways slower than half a swing a second. Around one swing in five seconds is the worst.
- The horizon moves by at most 20 pixels of 1080 over points at any speed, and rolls by half a degree.
- The desk moves by at most 20 pixels to the side on straight track, and by 40 for a moment over points. The driver's head leaves out 30% of the sway of a train (`aloof`), which is why the desk moves in the picture at all.
- Points do not spill coffee.

A body leans up to 2° within the speed limits. The driver's head moves by one or two centimetres in a tram and three in a fast train, and a standing passenger's by about four. At 1080 lines the horizon goes by about 6 pixels at a start, 7 under the full service brake and 12 the other way as the wheels stop, rolls by 0.3° into a bend of 25 m where the car leans 1.1°, and trembles by half a pixel at 40 km/h. More than twice that makes people sick. Judge it in a film with a real driver: a scripted ride at one speed has no start and no brake. `sprung` in [levels.ts](../src/render/levels.ts) sets how near other vehicles must be to move. **Reduce camera motion** keeps the player's own car still around them.

`Aboard` in `src/core/balance.ts` moves the passengers and the hand straps with the floor they are on. People near each other move alike, but one gives way more than the next. The straps slant as one shape for each body. They cost a draw for each of the X54's three bodies with straps, and only for a player who is inside or close by.

`src/vehicles/shiver.ts` gives play to what is held loosely in the player's own vehicle: the leaves of the doors with their rubber in every tram and train, the arms of the wipers in the trams and the curtains of the pub tram. Mark a thing with `loosen(thing, kind)` and add `quiver(thing)` where the vehicle places it. The handles of the straps tremble at the same speed as the head. All of it stops with **Reduce camera motion**. While the shut doors of a new tram tremble, one more draw for each finish of a body has all of its leaves. A leaf that strikes its track is also the rattle that is heard: `Springs.rattled()` hands the blow to the ears, and the sound has no clock of its own. It sounds with reduced motion and on a phone as well.

Check a change with `tests/springs.test.mts`.

## How a car pulls and brakes

Only the tram or train that somebody drives has motors and wheels of its own. Computer trams follow their timetable. `src/travel/traction.ts` gives each bogie its load, its grip and a slip control, `src/travel/drives.ts` has the numbers of each stock, and `src/travel/railhead.ts` says what lies on the rail. The sum of the bogies is `Cab.acceleration`, and everything that sways, spills or nods reads that one number.

- **Grip.** Dry .36, wet .17, first drops .12, frost .12, snow .11, wet leaves .09, with waves of 10 to 30 m. Leaves lie where a tree that sheds them stands within ten metres. Sand doubles that, and gives no more than .24.
- **A slip.** The wheels run up or drag, the control lets go after about half a second and takes hold again, and sand falls before that bogie for four seconds. With sand under it the control soon tries for full force again. A bogie that slips tells the others. Each slip lasts one or two seconds. A new tram with half a lever never slips.
- **The brake.** Motors down to walking speed, then discs. The quick brake adds magnets, which need no grip.
- **The lever.** No desk here has steps. The hand feels the middle and the two ends. On the Valmet the quick brake lies past a detent, as in its manual. Nothing is published about the levers of the Artic and the X34, so they have no more than that.
- **Room.** `Cab.stopping()` looks at the rail and the slope ahead, and `drive()` in `src/travel/separation.ts` brakes early enough for the tram ahead. If the service brake cannot hold on a slope, it takes the magnets too.

| From 45 km/h, full brake | Measured | In the game |
| --- | --- | --- |
| Valmet, dry | 45 m | 44 m |
| Valmet, dry, quick brake | 29 m | 28 m |
| Valmet, oil (measured) or wet leaves (game) | 88 to 107 m | 79 m |

The measurements are of car 70 in [accident report B2/2008R](https://www.era.europa.eu/system/files/2023-07/B2_08R_Report-130608.pdf). No figures of the X54 and the X34 were found. Theirs are estimates from cars like them, and their quick brake is the one that the game had before.

Check a change with `tests/lever.test.mts`.

## Cars on the street

[`coachwork.ts`](../src/vehicles/cars/coachwork.ts) presses seven bodies of our own. None copies a make, and none may.

- Lamps, grille, bumpers and lids are strips that `around` lays on the body, so they turn where the pressing turns. Never put a flat part in front of a curved end. `tests/parked-cars.test.mts` checks that no paint cuts through a lens.
- A door, a lid or a bumper ends in a true gap: `Press.gap` leaves a strip 2 cm wide, and `gap` in the paintwork draws a dark line of 7 mm in it that stays smooth at any distance. Do not paint shut lines or add dark ribs.
- Vans, buses and lorries come from [`heavy.ts`](../src/vehicles/cars/heavy.ts), pressed with the tools in [`pressing.ts`](../src/vehicles/cars/pressing.ts). `faces` gives the skin of a body, and seams, plates, lamps and sunken panels lie on it, so they follow its bow. Wheels stand in wells. A van stays under 4,300 triangles.
- `bodyPaint` in [`lacquer.ts`](../src/render/rainlight/lacquer.ts) has one mirror, the clear coat. It shows the houses, the sky between them and the street in its own light. three's blurred reflection is taken out, because it lies like a mist over paint and glass. Phones read a drawn row of roofs instead of the houses. `tintedGlass` is darker than the paint and has no colour of its own. In rain, everything level gleams like the wet street. So the shelf behind the windows has normals that lean.
- Body and glass of a car together stay under 3,000 triangles. Beyond 60 m, or 35 m on a phone, the light body in [`hull.ts`](../src/vehicles/cars/hull.ts) takes over. The paint of a phone hands two values to the pixels, and shows no plate numbers, panel gaps or flakes.
- What waits at the kerb is chosen by `parkedLook` from its place in the world alone. Places within 7 m of each other have different sets of looks, so neighbours never share both model and colour, across tiles too. Keep every look in one set only, and `CELL` no wider than the least distance between two cars in the map, 2.44 m.
- A car is drawn whole or not at all. Its body, glass and wheels are separate crowds that many cars share, so each could reach the graphics card at its own time. `createFleet` and `parkedCars` ask `hold.able` for all of them together. Until that says yes, the car keeps its light shape, which is one mesh with its wheels, and without that the car is not there yet: no lamps, no shade. A new part of a car goes into that question. Three writes the number of places of a crowd into its shader, so all crowds of a material have the same number, and a full one gets a second mesh instead of a larger one.
- [`paintwork.ts`](../src/vehicles/cars/paintwork.ts) goes by the shape before it is placed (`positionGeometry`), because an instance has already moved to its street when the material runs. Dirt gathers on the sills, behind the wheels and on the tail. It is dust in summer, slush in rain and salt in winter.
- `register` in [`plates.ts`](../src/vehicles/cars/plates.ts) hides the plate, the dirt and the place of the axles in the colour of a car. Film from the road lies round those axles, so pass them for a new body. The number starts with a zero, which no real plate does.

### The cars of Ultra

[`scripts/models/cars.py`](../scripts/models/cars.py) cuts ten bodies out of the smooth skins in [`cars_skin.py`](../scripts/models/cars_skin.py). `python3 scripts/models/build.py cars cars_more` writes them into two files of `web/models`, five in each, because one would be larger than a model may be. Build both after a change to any of the three scripts. Set `CARS=3` and add `--look DIR photo lines` to look at one of them.

- The sizes come from `coachworks` in `coachwork.ts`, so traffic, parking and lamps keep one source. Build the file again after changing them. `stances` beside it holds the larger wheels and the wider axles of the sculpted bodies. Three bodies are guests on the floor of another shape, and traffic does not know them apart: the electric crossover on the tall car, an old estate on the estate, and a small round car on the hatchback (`guests`).
- `STYLES` gives each body its own shoulder line, windows, lamps, grille, wheels and stance. Its `size` moves the plain sizes by a few centimetres for the eye alone.
- The file holds one side of a body as `N-half`, and the game mirrors it.
- [`sculpted.ts`](../src/vehicles/cars/sculpted.ts) makes the shapes ready: the finest within 15 m, a lighter one along the street, and the pressed body until both can be drawn. A moving car is a body, its glass, its wheels and a head. A parked one has its wheels in the body, and a blanket of snow in winter.
- [`enamel.ts`](../src/vehicles/cars/enamel.ts) paints them. Each point knows its material and how open it lies, so one lacquer serves all of a car. A new material needs a line in `sculpted.ts`.
- What makes a body a car and not a toy is in the skin: straight sides between the axles and corners that sweep back beyond them (`ends` in `Plan`), a nose that leans back and is rounder than the doors (`snout`, `stern`), a barrel side with a sill that tucks in (`barrel`, `tuck`), and a rolled lip round each wheel (`roll`). Tyres stand a finger inside their arch. Judge a body in clay first: `--look DIR clay-front clay-side clay-back clay-face`, then the same with `paint-`.
- The bonnet and the tailgate end `RIM` inside the edge of the shoulder. A corner that is tighter than that folds the sheet, and a fold shows as a dark chip. Every sheet looks outwards, because its shade is measured on that side: a roof that looked down once had the light of the cabin.
- A parked tyre sinks `SUNK` into its own rubber and bulges beside the road. A driven one stays round, because it turns.
- All rows of points in a side run along its two creases. A row that crosses one shows as a dark smudge on a black car.
- The side of a van is one sheet: a soft bow below a sharp crease and a nearly flat wall above it (`bow`, `soft` and `lip` in its style). Hollows and ledges like those of the other bodies bend the street on such a large panel. `tests/sculpted-cars.test.mts` measures how much the normal sways along the doors of all ten.
- Paint that looks up mirrors a clean sheet of sky and the sides a darker street. `bodyPaint` in [`lacquer.ts`](../src/render/rainlight/lacquer.ts) does so wherever a shape knows how `open` it is. The dark road under every vehicle is in `optics/bodies.ts`.
- Lamps shine in their own bowls up to 30 m. `lit` tells each car which. Beyond, the usual glare takes over.

## Cab and seat views

Every driver's cab comes from the parts in `src/vehicles/desk`. A vehicle has a `console.ts` of its own that gives the shape of its front and its windows and places the desk, the controls and the pillars. All of it is one mesh and one draw call, with a few numbers per corner for the finish, and the instruments are a second one. The material works out the sky and the sun from the openings of the cab, so give it their true sizes. Measure a cab in metres from the tip of the vehicle, with the driver's eye 1.90 m up and 1.53 m back, and move the whole desk up or down for a higher vehicle. Hang everything of the cab on it, the screens too, since a phone hides it from outside.

Share the parts, not the layouts. Every type has its own desk after photographs of it, in the `controls.ts` or `console.ts` of the vehicle. The desk of a train is a `well()`: a shelf, a leaning panel and a cowl over it. The switches on it come from `switches.ts`. What a desk once had must not get lost, so each part counts itself, and `tests/desks.test.mts` has the list for every type. Add to it what you add to a desk.

The desk of a tram takes the lowest fifth of a wide picture, and that of a train up to half. Behind every desk, on every screen, there must be at least as much street or track as in the version before. When a new desk or frame takes some of it, move the seat and the desk nearer to the glass, or lean the eye forward or down in `sights`, before you make the desk smaller. The X54 driver's eye is at (0, 1.9, −2.87) with the view tilted down 0.05 radians and a 66° vertical field of view. On a computer it is 4 cm lower and 10 cm nearer, so that the switches below the screens are in the picture. The lower edge of the windscreen then hides as much as the hood does, so an eye that is higher or lower shows less street. A tall phone sees too much roof from there. `sight.ts` raises the eye by up to 28 cm, moves it back over the headrest, tilts it down until all instruments fit the width, and ends the picture at the upper edge of the windscreen. Give a new cab its line in `sights`, and `tests/sight.test.mts` checks that nothing hangs into the picture. The material of a phone has no mirrors, so it takes more plain daylight. That light has less and less effect on paper, skin and white keys, so their print and shape stay in the picture at noon.

A phone held upright shows the desk down to the driver's knees and not its wings. Its lowest fifth must be full of cab too. `consoles()` in `knees.ts` puts a console on each side of the knees, with keys and buttons on the right. Give the lever a `tall` frame there. `lookThrough` moves it, with its scale and the hand, when the picture is less than .64 times as wide as it is tall, and back again. A Valmet has the running sheet, more switches and the heater there instead. Put print on `legends.ts` at the size that a phone shows, and draw paper as grey as it is in the shade.

In a tunnel the screens, the passing lamps and a small reading light over the driver keep the shapes of the desk readable, and the corners stay dark. The picture of a phone does not get used to the dark, so there the screens keep 60% of their light at night, where others go down to 28%, and `trim.ts` adds an even light from the screens and a grey sheen from the street. The desk stays dark, but its switches, their marks and the hands show. By day the picture is exposed for the street alone. What is nearer than 2.4 m belongs to the own car and does not count, else a dark desk would wash the street out.

The light in a cab comes from `light.ts`. The sun falls on the desk only where the street lets it through, so houses and trees shade the desk as the car passes them. `sunReaches` asks the sun's own map at a place 2 m outside, since the roof of the car throws a shadow too. At night the nearest street lamp counts most and its light sweeps over the desk, and the red of tail lights ahead comes in low. `pane.ts` is the inner face of the windscreen. It mirrors the top of the desk and the glow of the screens, and shows dust and the scratches of the wiper around a low sun or a lamp. It adds light and never hides the street. Phones do without it.

On Ultra `shade.ts` draws two maps of what stands in the driver's cab: a fine one from the sun or the nearest street lamp, and a coarse one from the middle of the windscreen for the soft shade under a hand and between switches. `trim.ts` presses a grain into plastic, lays dust in the corners and gives back the lights in each finish. `film.ts` is the glass over the screens: it mirrors the ceiling, the driver and the side windows and shows a pale patch where the sun would be mirrored. The speed, the limit and the doors must stay easy to read through that patch, so look at a low sun when you change it. By day the plastic is a middle grey that `lying` in `trim.ts` takes from the light of the sky, and the screens are dimmer than the street. Name switches with `tape()`, only where the driver can read it. The small keys in rows are `small()` with a `pictogram`, and the articulated trams have about 60 switches there (`denseSwitches` in `artic/console.ts`). Those that the driver uses keep their places. `cabFrit` in `pane.ts` prints the black edge on the windscreen with dots that turn into an even shade before they could flicker.

On Ultra daylight comes into a cab only through its glass. `openings.ts` sends rays from a grid of places, 10 cm apart, past everything solid in the cab, and keeps how much each place sees through the upper and the lower part of the windscreen and through the windows on the left and on the right. That takes half a second for a cab, so `Daylight` does 3 ms of it in each picture once somebody sits there, and then the light fades in over a second. Never do it before the first picture. The colour of the light is asked in every picture: `waiting` in `light.ts` reads what the city knows about the light outside in those four ways, so the desk gets dark under a bridge and warm beside a wall in the sun. Four numbers a corner carry it, and the arms hand on 15 of the 16 values that a card allows, so pack two into one before you add another. In the foot of the windscreen the top of the desk is mirrored in the same light, with the sleeves of the driver and the sheet of paper that `leftPaper` lays before the hood. Dust, finger marks and the trace of a sleeve show on the glass only against the light. They must never hide a signal or a person on the street.

One driver sits in the cab that the player looks out of: `lookThrough` says which one, and nobody sits in any other. Both arms are one mesh and one draw. `arm.ts` has their shape and 19 bones each, `reach.ts` bends the shoulder, elbow, wrist and fingers to a goal, and `driver.ts` decides where the hands go. Give the lever of a new desk a `grip`, the middle of its handle, and a `girth`, half its thickness there. `around()` in `reach.ts` then lays the palm on the handle and bends every finger over the far side until it touches, and `tests/grip.test.mts` checks that no joint bends backwards. Draw `kit.rest` where the other hand lies: flat on the desk, around a rail, or on a wheel. Without one it lies in the lap.

- `driver.press(action)` sends a hand to the switch when the player opens the doors, rings the bell, reverses or turns the wipers, and `driver.pull` to the emergency brake. The action itself never waits for the hand. Call it only when the player drives.
- The hand takes the nearest switch of that `action` that is in the picture. It is there after .25 to .45 seconds, and the switch goes down and lights up under the finger. The next errand begins where the hand is, so nothing jumps. Give each desk a `kit.control` for every action where a wide picture and an upright phone show it.
- The hand on the lever stays there while the vehicle moves, except for the emergency brake.
- The arms cost nothing while they are still. `driver.live` works out the bones only when the lever, the seat or a hand moves.
- While the car stands, `fidgets` in `driver.ts` moves a finger or a hand every few seconds. When another trip begins, the free hand takes the first page of the running sheet and pushes it in below the second. A switch or a start of the car comes first.
- `trim.ts` draws the folds over the knuckles, the blood in the skin and its grain from the shape of the hand, so they move with it. At night a hand keeps only a little of its colour and is no brighter than the desk. A phone has the same colour without the folds.
- On Ultra `flesh.ts` puts joints, tendons, veins and the pads of the fingers under the skin. All of it is laid on the skin of the plain hand, so move the bones in `arm.ts` and the rest follows. The arms are drawn once and take about a second, behind the cover of a ride.

From the street a cab is dark glass that mirrors the sky and the houses, with the driver behind it in a dark blue jacket. `cab-glass.ts` in `src/vehicles/saloon` works out the figure, the seat, the desk and the wall behind them where a ray from the eye meets them, so no vehicle carries a body and the player's own cab doubles nothing. Give each car body that has a cab `cabIn(body, …)` with the place of the driver's eye, the rail of the desk and the top of the glass, and call what it returns when the driver changes ends. The eyes belong a third to two thirds up the windscreen, and beside the post where one divides it. In a batch, draw the windscreen as `'windscreen'`, so that it comes after the partition behind the seat. `tests/cab-glass.test.mts` checks all of this for each vehicle. Phones keep the plain glass.

No sky reaches the street under a long vehicle. `Undershade` in `src/vehicles/undershade.ts` lays one soft dark patch under each body, all of them in one draw, by day, in the shade and at night. Phones do without it.

What lies or hangs loose in a cab moves with the car. Draw it inside `kit.loose(slack, draw)`, in a frame whose middle is where it hangs from and whose z axis points away from the wall. `loose.ts` has one swing for each kind: coffee, a cord, keys, a coat, a blind that rattles in its window and paper. They feel the same springs as the driver's head, stop at the wall behind them and end exactly where they were drawn, so that a parked cab uploads nothing. With **Reduce camera motion** they hang still, and on a phone only the coffee moves. `belongings.ts` has the jacket, the lanyard and the fire extinguisher. An old cab has more scratches on its enamel and a jacket that has hung there for years, a new one a joint in the ceiling.

The cup on the desk shows how smoothly somebody drives. `coffee()` in `cup.ts` draws it with its holder and with the drops that may lie around it, once for a wide picture and once for a tall one. Give each new desk a cup where the driver sees it and where it covers no control. `Coffee` in `src/core/coffee.ts` belongs to the trip. A gentle stop, a bend at its limit and a crossing must spill nothing, the full service brake a little, and an emergency stop half a cup. When you change the springs or the brakes, run `tests/coffee.test.mts` and adjust `BRIM` there rather than the picture. On a phone the cup stands only in the X54, the Sm2, the Valmet and the Metro, and neither steams nor leaves drops. `tests/sight.test.mts` keeps every cab on a phone below 25,000 triangles, with nothing loose but the coffee.

The wipers have a switch (Z) in every tram. They follow the weather until the player turns it. `Rounds` in `src/core/rounds.ts` keeps the time of the blade for the picture and for the drops on the glass. A blade that is switched off ends its round first. Blades and arms of the articulated trams come from `wiperMesh` in `artic/cab.ts`, which fades their edges over two pixels on a computer. Four samples in a pixel leave steps where black rubber crosses a lamp.

Seated views turn towards the glass, because several seats otherwise face a window post or the bellows. A passenger at a tram window sits 42 cm back from it when the next seat is free, so that the frame, the poles and the seats around are in the picture. X54 seats 17 and 18 look inwards through the gangway for that reason. When a passenger changes seat, the camera rises above the heads, follows the aisle and lowers over the new cushion. Reduced motion skips that move. The camera never changes the rider or the reserved seat.

The side windows mirror the lit room without a second picture of it. `src/vehicles/saloon/window.ts` follows the mirrored line of sight to the lamps, rails, poles and seats, which each vehicle lists in metres as its `Fittings`. A mirror is as strong as the street behind it is dark, and it fades around the driver, who must see out. The same code adds mist above the lower edge and finger marks against the sun. When you move a lamp or a rail, change its number there too.

On Ultra the Metro and the Sm5 have rooms of their own: `room.ts` in the folder of each builds one, `railparts.ts` in `src/vehicles/saloon` has the parts they share, and `railroom.ts` is the one material for all of it. Give each face a surface code from there, and list what throws shade as `solids`. `mouth.ts` knows where the train is in its tunnel, so daylight reaches the cars one after another.

Surfaces of a saloon share `src/vehicles/saloon/wear.ts` for floors, ceilings, steel and plastic, and `fabric.ts` for the covers of the seats. Give each kind of vehicle a weave of its own, so that you can tell them apart by a seat alone. All of it is worked out from metres in the car body, and each detail fades out before it is two pixels wide. `beams.ts` lets the sun and the nearest street lamp in through the windows.

SpåraKOFF has one deliberate change from the real car. The backing beside the entrance ends at x +0.030 instead of +0.522, because the full panel left no room to turn from the top step.

## HSL logo

A clean checkout shows plain panels. For a private comparison, `python3 compiler/sources/hsl/mark.py` reads the logo outline from HSL's guide into an ignored file. Keep it local. Publishing it needs HSL's permission.

## Checks

| Need | Command |
| --- | --- |
| Vehicle choice in the menu for every line | `.venv/bin/python qa/fleet_menu.py`. For a release add `--directions` and `--long yes` or `no` so missing data cannot shrink the check |
| Fit on every platform and duty | `node qa/fleet_acceptance.mjs` |
| Rail contact and ride along line 12 | `node qa/headways.mjs web` |
| Models | `.venv/bin/python qa/stock.py`, `qa/x34.py` and `qa/m300.py` |
| Walking, sitting and the aisle | `.venv/bin/python qa/interior.py` and `node --test tests/interior.test.mjs` |
| Seat and journey cameras | `.venv/bin/python qa/ikkuna.py` and `qa/lens.py` |

Look at new models from the cab, the saloon and the pavement, in both directions, by day and at night.

## Known gaps

- Most door positions, step depths, bogie centres, colours and dashboard layouts are estimated from drawings and photographs. The table sizes are from the sources below.
- No photograph from the seat of an M200 was found. Its desk is an estimate, and only the horseshoe of round buttons is taken over from earlier versions of the game.
- On High and Ultra the Valmet desk follows a photograph of 1983. Its lamps, its display, the larger dial and the five controls on the right belong to the game, its pale plates are dark so that shadows do not make them flash, and it keeps the lever where the real car has pedals. The wear, the radio and the loose things are invented. Other levels keep the older, freer desk.
- The M300 has 228 seats in the operator's data. Their layout is an approximation, and most cab switches do nothing.
- In the SpåraKOFF the bar and taps do nothing, and seat changes and stepping out still snap.
- The rotary knobs, the radio and the keys for the lights and the heating are decorative in every cab.
- Independent wheel and trailing motion on tight curves is simplified.

## Sources

### X54

- The X54 on lines 11, 12 and 13 uses white ends, a green skirt, white operator lettering and a yellow belt above the windows. The separate line 15 uses turquoise on both bands with dark lettering. See [HSL’s announcement and diagrams](https://www.hsl.fi/hsl/uutiset/uutinen/2025/06/raitiovaunujen-varitys-uudistuu-helsingissa) and the [city fleet side elevation](https://www.sttinfo.fi/data/images/public/4396/71280958/5a059565-a73d-4e82-91a1-fcdd224bc2d7-w_960.jpg). Number 638 is the example city unit. The sRGB values are daylight approximations. `fleetFor(line, variant)` selects the palette independently of vehicle length, articulation, cab and door geometry. The optional `livery` override supports comparison renders. The older conventional Artic has a separate palette.
- The X54 uses the 34 m five-module configuration, 2.42 m body width, 1 m gauge, four two-axle bogies and 360 mm boarding floor in [Škoda's technical sheet, page 2](https://admin.skodagroup.com/wp-content/uploads/2024/09/TRAM-FORCITY-SMART-ARTIC-JOKERI_Produktovy-list_Skoda_A4_EN_PREVIEW.pdf). The 4 m nominal height includes folded equipment. Section lengths, door and wheel centres are estimates from the elevation. The cab contours and paint sweep were drawn from the factory photos and the [operator's fleet photograph](https://kaupunkiliikenne.fi/content/uploads/2021/10/Pikaratikka_raitiovaunu-2.jpg). [Raide-Jokeri's description](https://raidejokeri.info/pikaraitiolinjan-vaunut-ovat-kainuulaista-tekoa-penkit-okranvarista-kierratettya-kuitunahkaa/) informed the seat colour and accessible centre space. Seating, console graphics, equipment enclosures and badges are artistic approximations. The furnishings do not reproduce the full rated seating capacity. Bogies follow their section without independent steering.
- The X54 test model can read the original eight-loop horizontal outline in [HSL's identity guide, page 3](https://www.hsl.fi/sites/default/files/tyyliopas/hsl_mainonnanilme_2019_v.1.0.pdf#page=3). For local vehicle comparison with PyMuPDF installed, run `python3 compiler/sources/hsl/mark.py` from the repository root. The command pins the source digest and writes contours to ignored `web/city/vehicle-mark.json`. The atlas stores ink coverage and the shader composites that ink into the body colour before lighting, keeping the native aspect ratio and differing HSL and HRT weights at distance. A clean checkout displays unbranded panels. Keep the saved guide and contours local. Confirm permission and the appropriate master with HSL before including any trademark artwork in distribution. The identity of RATIKKA itself is independent.

### X34

- [Škoda's Helsinki product sheet, page 2](https://admin.skodagroup.com/wp-content/uploads/2024/09/TRAM-FORCITY-SMART-ARTIC-HELSINKY_Produktovy-list_Skoda_A4_EN_PREVIEW.pdf) gives a side elevation, seating plan, dimensions, nominal 520 kW output and 80 km/h design speed. The front photograph and saloon views informed the black lamp band, projecting buffer, yellow-framed doors, grey roof, red bolsters and steel grab rails. [Suomen Raitiotieseura's fleet register and photographs](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/matalalattiaiset-nivelvaunut-401-460-8-aks/) supply the bogie and pin spacing, wheel diameter, 41.6 t empty mass, floor heights and fleet history. The register lists eight 85 kW motors. The kit uses the manufacturer's 520 kW vehicle figure. [Kaupunkiliikenne](https://kaupunkiliikenne.fi/liikennointi/raitiovaunulla/tilausajot/) identifies the city Artic as X34. All source photos and diagrams were used for visual or factual reference only. The artwork is procedural and supports the existing optional operator atlas.

### Valmet

- [Kaupunkiliikenne, Kalusto, figures 1–2](https://kaupunkiliikenne.fi/kalusto/) gives the end elevation, length, overhangs, truck spacing, door pattern and window rhythm. [Suomen Raitiotieseura, HKL 71–112](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/nivelvaunut-matalalattiainen-71-112-8-aks/) gives fleet data, wheel sizes, floor heights and the insert seating breakdown. The photographs of 77, 109, 110 and the insert of 74 guided the asymmetric body, visor, roof equipment and green waist. Treat the drawings and photographs as rights reserved. [Kalle Id, Nr II interior](https://commons.wikimedia.org/wiki/File:Nr_II_interior.jpg) shows the modernised high-floor saloon and is offered under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). All are visual or factual references. No image, diagram, logo or downloaded texture is embedded in the model.
- The desk follows the maker's own photograph for the manual, "Kuvia Valmetin raitiovaunusta ohjekirjaa varten", in the photo archive of the Vapriikki museum, found through [Finna](https://finna.fi/) and licensed CC BY 4.0. It was only looked at and is not part of the game.

### SpåraKOFF

- [Suomen Raitiotieseura, HKL 175](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/mainosvaunut/koff/) identifies 1959 HM V car 15, builder number 2315. Karia built the body, Suomen Autoteollisuus (Sisu) supplied bogies and Strömberg the electrics. The 1995 conversion at Vallila removed the centre entrance, added two narrow panes and blanked a forward window for the WC. The article inventories blind choices, paired and single seats, recessed table settings, rear counter, left ventilation panes, brass poles, roof walks, trim and lighting. It records a later renovation.
- [Sinebrychoff's vehicle sheet](https://www.sinebrychoff.fi/uutiset/artikkelit/spaarakoff/) and [operator's hire sheet](https://www.raflaamo.fi/fi/ravintola/helsinki/sparakoff/sivu/varaa-sparakoff) give 2.30 m width, 3.60 m height, metre gauge and 24 seated plus six standing. [HM V class table](https://newikis.com/en/Karia_HM_V) and the [fleet list](https://fleets.alltrams.com/systems/Helsinki.php) give 13.50 m length. The latter was available as an indexed extract only.
- Inspected [right side and nose](https://www.sttinfo.fi/files/69819510/70873442/180359/fi), [opposite front quarter](https://www.sinebrychoff.fi/media/oyfhwfvq/05-spaarakoff.jpg) and [rear looking forward](https://files.venuu.se/attachments/000/176/579/10f7d9ed2667b21636a4d8020e2b2af96c805129.jpg) from [Venuu](https://venuu.fi/tilat/sparakoff). These informed the single-arm collector, PUB roll, black trim, projecting visor, central wiper, paired lamps, rounded backs, taps, curtain ties and overhead woodwork.

### Maintenance cars

- **Banaani.** [Suomen Raitiotieseura, HKL 2010 and 2012](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/tyovaunut/hkl-2010-2012/) gives the length, width, height, wheelbases, wheel sizes, power, mass, brush, grinding bogie, groove mill, defroster collector and water jet, and the photographs from several sides. [A photograph of 2012](https://www.flickr.com/photos/allanscotson/30312044715) shows the summer front. [Sightings in January 2026](https://jlf.fi/viestiketjut/hsl-alueen-raitiovaunuhavaintoja-tammikuu-2026.17806/) put 2012 at work in Hämeentie.
- **Ananas.** [Verkkouutiset, 25 February 2025](https://www.verkkouutiset.fi/a/keltainen-erikoisuus-talta-nayttaa-kunnossapitovaunu/) and [Railway Gazette, 11 March 2025](https://railwaygazette.com/light-rail-and-tram/pineapple-tram-conversion-to-de-ice-light-rail-line/68419.article) describe the rebuild of articulated tram 82, the second cab and the de-icing of the line 15 wire at night. Two press photographs show the front and right side. No dimensions were published.
- **Brush cars.** The same society lists the 7.6 m length, 2.2 m wheelbase, 815 mm wheels, two 55 kW motors and 12–13 t. It gives no width or height. [A forum thread](https://jlf.fi/viestiketjut/uusi-ty%C3%B6vaunu-helsinkiin-tilaus-2024-toimitus-2026.16908/) reports 2122 still running in January 2026. Nothing confirms that 2123 still works.
- **Left out.** The new grinding car ordered from Teräspyörä had not arrived by November 2026. [The city](https://paatokset.hel.fi/fi/asia/hel-2026-015592) looks after line 15 mainly with road-rail trucks, but no model or photograph of them was found.

### M300

- [Kaupunkiliikenne’s fleet data and photograph](https://kaupunkiliikenne.fi/liikennointi/metrolla/metrokalusto/) give the 88.22 m length, 3.2 m width, 3.7 m height and 228 seats. The photograph guided the orange shell, raked windscreen, black lamp apron and two-line display. [Raitio’s M300 technical table](https://www.raitio.org/vanhasivusto/metro/kalusto/m300/m300.htm) gives 22 m driving cars, 22.11 m intermediate cars, 15.7 m bogie centres, 2 m axle spacing and 850 mm new wheels.
- [HKL’s M300 brochure](https://www.hel.fi/static/hkl/m300_v2.pdf#page=2) and [interior photographs](https://commons.wikimedia.org/wiki/Category:Interior_of_HKL_Class_M300) informed the orange seating, handrails, lighting and desk. The seat layout is an approximation with 192 seats between the doors, 32 at intermediate car ends and four beside the driving-car gangways. The screens show an original gameplay layout. The controller pivots with traction and braking. Most other switches are decorative. The floor height of 1.1 m, 1.3 m clear door width, 7 m door pitch, eye heights, nose profile and joint clearances are modelling estimates. The open leaves project about 8 cm beyond the closed body. The bellows use overlapping ends aligned between neighbouring cars.

### Metro desks

We only looked at these pictures. None of them is stored.

- **M300.** Photographs and drawings in the city's documents ([1](https://ahjojulkaisu.hel.fi/4932F60B-4224-C8FD-8EFB-685790E00000.pdf), [2](https://ahjojulkaisu.hel.fi/33E289DE-B6EF-C31E-8C97-685792B00000.pdf)) show the field of buttons with its groups, the ball of the controller between two cheeks, nine more buttons beside the screens, the tablet and the pale cowl. The words on the switches are partly guessed.
- **M100.** A [photograph of the cab](https://www.raitio.org/vanhasivusto/metro/kalusto/m100/m100.htm) shows the black desk, paddles on steel plates, a field of amber lamps, ringed buttons, the controller on a grey box, the microphone and the loudspeaker. The coloured square keys and the round gauges over the cabinet are the game's own.

### M300 cab door

- [Yle, Isot koneet: Metro, 04:21–04:24](https://areena.yle.fi/1-73681228?t=4m21s): the **311-D** number on the real full-width bulkhead is visible; the driver opens and shuts its near-centre door. It is a single opaque, light warm-grey hinged leaf, saloon-view hinge on the left, swing towards the saloon, with a small central peephole and latch/lock near the free jamb. This is not large glazing. At ~04:22.5 the opened leaf is close to edge-on from saloon view; head and free jamb remain in place.
- [04:27–04:30](https://areena.yle.fi/1-73681228?t=4m27s): return to the opposite **311-A** end; reverse view has the hinge on the right and the leaf opens away into the lit saloon. At [00:27–00:33](https://areena.yle.fi/1-73681228?t=27s), footage follows a driver from saloon to cab on the 310 set, across a flush threshold between red seat banks. It also establishes that the actual cab workstation is offset rather than a replica of the game's centered seat.
- The Helsinki [M300 driver ergonomics decision and appendices](https://paatokset.hel.fi/fi/asia/hel-2019-000316/89709143-2302-c5dd-9e50-6a1635b00001) support access through the saloon, not an independent exterior cab door. The published CAF [M300 environmental product declaration](https://www.environdec.com/library/epd724) supplies **3.20 m exterior width**, but it does not specify this partition's jamb width, floor sill details or clear height. Dimensions for the carriage's boarding doors cannot be reused here.

### Tram cab

- [HKL’s Liikennepeili 3/2021, pp. 4–5](https://www.hel.fi/static/liitteet-2019/Kymp/HKL/LIIKENNEPEILI%203-2021_saavutettavuus.pdf#page=3) shows the driver at a dark inclined desk with rotary selectors, a recessed display and coloured keys. The driver describes separate door controls on each side. The three LCD layouts, Finnish readouts, switch symbols, dimensions and wiper motion are interpretations for play. No photograph is bundled.

The SpåraKOFF model was adapted from an earlier local study. Its inputs were `index.ts` `370bd020936534158a6f082a549e012506afa420158267860c82594bc869a817`, `inside.ts` `bcc773377b00a3d2f57d2b20188ff5211d54a4d139b77f8b6d2b35462876aff2` and `kit.ts` `ff88b761a18de42371e27eac2bf5a2e6dc1b9fb90e0f9600076cc5779605df8f`.
