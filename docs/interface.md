# Interface

Use this when you change the menu, prompts, the map, the trip page or the icon. Keys and input are in [controls](controls.md). Take pictures with the [visual check skill](../.agents/skills/visual-check/SKILL.md).

## Prompts and signs

The world shows the trip: cab desks, displays in the saloon and platform signs. The screen repeats it only for outside cameras.

One prompt offers one action, such as **E** Ride lift. [`src/ui/prompt.ts`](../src/ui/prompt.ts) picks it for trams, Metro, trains and walking, in this order: lift, board, wait, drive, sit, stand, doors, step out, continue. It names something that works now, or shows nothing. To add a mode, report what it can offer to `choose`. [Tickets](events.md#working-on-ticket-inspectors) can replace that prompt when an inspector is waiting, or fill the space when it is empty. Do not draw a second hint.

A lift with three floors names the floor, such as **E** Ride to shops. After a press its doors wait 2.5 seconds and the same prompt offers the other floor, such as **E** Change to street. Each three-stop lift lists short floor names in its `names`.

The key follows the player's keyboard layout, or shows the pad button after gamepad input. On touch screens the prompt is the button. At a stop the driver sees Open doors, then Step out, then Close doors when they apply power.

## Colours, sizes and buttons

[`web/ui/tokens.css`](../web/ui/tokens.css) names every colour, text size, space and corner of the game. The other sheets use those names, and `tests/style-tokens.test.mts` fails on a raw colour, text size or corner. Add a name only when nothing in the list fits.

| What | Names |
| --- | --- |
| Pages, which follow the theme | `--paper`, `--surface` for fields, `--raised` for quiet buttons, `--hover`, `--tint` for the chosen row, `--border`, `--faint` for lines. Text is `--ink` or `--grey`, headings and icons `--jade` |
| Panels over the city, the same in both themes | `--night` with `--ivory` text, `--mist` for units, `--rim` for the edge, `--veil` on hover. `--amber` marks the current choice and focus, with `--on-amber` text |
| Meaning | `--go`, `--brake`, `--alert`, `--tram`, `--metro`. Other line colours come from `src/ui/map/palette.ts` |
| Text | `--text-1` to `--text-7`: 12, 14, 16, 18, 21, 27 and 34 px, in `--regular`, `--strong` or `--heavy`. Reading text is 16 px. Fields are at least 16 px, or iPhones zoom in |
| Space | `--space-1` to `--space-7`: 2, 4, 6, 8, 12, 16 and 24 px |
| Corners and shadows | `--round-1` for key caps, `--round-2` for buttons and fields, `--round-3` for panels. `--lift` and `--float` |

There are four buttons:

- **Main**, `.confirm`: filled with `--action` and `--main` high. One on each page.
- **Second choice**, as Ride and Walk on the trip page: the same height with an outline.
- **Row**, `.trip-row` and `.options button`: icon, name and current value.
- **Icon**, `.tool`: round, `--tap` wide, always with a label for screen readers.

The front page and the news page load before the game and keep small sheets of their own.

## Title and pause

- The title shows live 3D views, 28 seconds each, starting at the bridge, under the sky and clock a new trip would start with. Loading uses five drawn prints that change every 5.5 seconds. Reduced motion stops the changes.
- The bar under the contact wire holds **Continue** when a trip is saved, then **Choose a trip**, **Spotter’s notebook**, **Screensaver** and **Settings**. Drive, Ride and Walk are chosen on the trip page.
- What’s new, Controls, Credits and sound sit below the tram on phones. Pause stays at the top right. Desktop puts the links at the top right alongside Tramdle, sound, full screen and pause. Closing a page returns focus to its button.
- **Screensaver** opens a small page with its parts. While one runs there is no interface, only a quiet line now and then. The cinematic ride chooses its journeys by the sights in `src/screensaver/ride/sights.ts` and tests every shot before it uses it. There the first touch or key offers to drive, to ride along or to go back, and the choice closes by itself after nine seconds.
- Pause opens on Resume, with **Change trip** as the second large button. **Bird** and **Photo** share a row. Change trip opens the trip page at the current line, time and nearest stop. The map never opens by itself.
- A tram or train chosen on the map shows its line, up to four next stops by the timetable and its taken seats. In the Metro, **Stops and times** opens from Pause and from the trip page, and Back returns to the one that opened it.
- Every page has the head from `src/ui/head.ts`: Back, title and Close. Back goes up one step and lands on the button that led there. Close returns straight to the trip or the title. When both would do the same, only Close shows. The logic is in `open`, `back` and `close` in `src/app.ts`.
- A change applies at once, so there is no Done or Save. A page has one main button, or none.
- The arrow keys and the gamepad move to the nearest control in the direction pressed, through `src/ui/spatial.ts`. In a slider, list or time field left and right change the value.
- Touch targets are at least 44 CSS pixels.

The prints in `web/prints` are our own vector drawings on a 1600 × 900 canvas, with no linked images or fonts. The bottom 15% sits under the interface. A phone shows only about x 592–1008, so keep the tram and one landmark inside that strip.

## Now in Helsinki

New trips start at the time, season and weather in Helsinki. The line under the wordmark says so, and one switch under **When** on the trip page replaces the time, day, season and weather fields while it is on. Switching it off, or picking a season or weather in Settings, keeps the player's choice in later sessions until they switch it back on.

- [`src/render/helsinki.ts`](../src/render/helsinki.ts) takes the season from the calendar month and the sky from the Kaisaniemi weather station. It asks the Finnish Meteorological Institute once at start and then at most every half hour, on the title or when a trip starts. A running trip keeps its sky.
- Loading never waits for the answer. After six seconds, or without a usable answer, the game draws the usual sky for the season and the menu leaves the weather out.
- Editions before this saved all settings together. A saved season or weather other than their defaults, summer and partly cloudy, must have been picked, so it stays. The default pair moves to live.
- `?qa` on a local server starts in summer with live conditions off and makes no request, so pictures repeat. Call `ratikka.setting('live',true)` to test it.

## Driver shifts

**Shift** on the trip page offers free driving or the next vehicle with enough trips left. A shift starts at the first stop of the line. During a shift one sign shows the trip and when to leave, or how late it is. **Skip the wait** appears when the departure is more than 45 seconds away and passes the time until 20 seconds before it. The Metro has no skip while driving.

The result opens when the doors open at the last stop. The best score is kept for each line on the device. A passenger comments on whatever went worst. Stepping out keeps the shift while the vehicle waits. Boarding another vehicle or changing the clock ends it.

Players do not get shifts with trouble yet, because these still need refinement. Only a page opened with `?qa` on a local server or in the desktop app offers them. There **Something goes wrong** in the same list, on line 12 only, puts one trouble on the shift: a dead wire, a closed stop, a passenger who holds a door, a fragile load or a signal stuck at stop. The rules are plain data and a small state machine in `src/travel/trouble`, the texts are in `src/ui/trouble.ts`, and `src/scene/trouble.ts` does it to the tram and the street. Keep these when adding one:

- It always ends by itself, whatever the driver does.
- The time that the trouble costs never costs **On time** points. Being late for other reasons does.
- It is over before the last stretch, and nothing else unusual starts until then: no parked car on the rails. Ticket inspectors only board passengers' rides.
- `places.ts` finds places by the shape of the line, so no stop is named in the code. `tests/trouble-city.test.mts` checks both directions and drives every fragile load without a loss. A car on the track is not a sixth kind, because line 12 has too few places for it towards Rautatientori.

`python -m qa.shift_trouble STAGE scenes` shows each kind, `trip` drives a whole trip with the pedals on the screen, and `pad` uses a gamepad.

## Choosing a trip

**Choose a trip** on the title and **Change trip**, **M** or the minimap during a trip open the same page, built in `src/ui/trip`. It has the line choice on one side and the only full map on the other. The brief from the owner:

- Trams, Metro and trains are separate groups of coloured tiles. A phone has no room for their headings, so all tiles share one grid there, with Metro after the trams and trains on a new row. The chosen line stands out on the map and the others keep their colours.
- From, When, Vehicle and Shift are rows that show the current choice. Each opens one short list.
- Any stop, Metro entrance or spot can be picked on the map or found by name. A line stop starts any journey. Another spot starts a walk, or a trip from the nearest stop.
- Drive, Ride and Walk are always in view. The filled one is the main button, which is **X** on a gamepad. Nothing changes in a running trip until one is pressed.
- The ring round a chosen or focused tile must stay clear of the heading and the next tile.

On a desktop and a phone on its side the page is a panel beside the map. On an upright phone it is a sheet under it. The map centres on the part left in view.

During a trip the map opens around the player and shows every tram and train on its way. They go on from the paused trip by a clock of the map's own (`src/travel/onward.ts`), and closing the map returns to the paused moment. Late ones keep their delay, but on the map they do not wait for each other. Only the vehicles are drawn again, ten times a second, and with reduced motion they stand still. Metro trains can be seen but not tapped. Any other can be tapped or found by its number, and **Ride** boards it where it is and starts the trip at the map's time. A round button in the corner shows where the player is, and **Previous location** goes back after a jump. Picking another time shows the traffic of that time instead, which nobody can board.

Lines 1 and 5 run on weekdays and 1T and 5T at weekends. Picking one of them moves the day and keeps the hour. Depot runs such as 3H and H are left out: no trip, shift or save needs one, and traffic still shows those signs. Browsing leaves the trip as it was.

The search in `src/ui/trip/places.ts` and `catalogue.ts` accepts names without accents, Swedish names, stop codes and fleet numbers. Two rules keep a jump safe:

- Check the duty, day and actual car again when the player boards. The same displayed number can appear twice.
- A walking pin must pass the same ground and movement checks as walking there. The walk starts within 28 m of it, at least 2 m from every wall where there is room, and looks along the street or towards the nearest stop with 8 m of free view. In water or inside a building **Walk** goes away, and areas outside the city give no pin.

## The map

`src/ui/map` draws the atlas `kartta.rc`, with north up. It uses the city's local metres and never asks a tile server. `python -m compiler.cartography` builds the atlas from the OpenStreetMap extract, the horizon and the paths. Rebuild it when one of those changes. Without it the map falls back to `map.webp` and loses street names and platforms.

- The map draws exactly the lines on offer, through `drawnLines` in [`src/ui/map/network.ts`](../src/ui/map/network.ts). A line on offer without a path is an error, so a new line cannot be forgotten.
- The shaded **Map only** area is outside the installed city. A bridge can still carry trams across a missing water tile.
- Vehicle positions come from the timetable on the game clock, so pausing stops them.
- **Stops move apart.** [`spread.ts`](../src/ui/map/spread.ts) keeps different stops 5 to 16 pixels apart, depending on the zoom. The platforms of one stop share a dot, and a thin line ties a moved dot to its place. A tap that falls between two stops zooms in there.
- **Every line in view has its number.** The number sits on its line where there is room. Otherwise it stands beside the line on a short stem. `qa/phone_map.py` fails when a line has none at the zooms where stops show.
- **Lines join from far out.** Parallel lines up to 11 m apart are drawn side by side close up, and up to 40 m apart from far away, so that they stay in order through a junction.
- On phones the client streams the atlas and frees it when the map closes.

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Projection is EPSG:3879 minus the city origin, and records keep their OSM IDs.

### In squares

`kartta.rc` unpacks to 141 MB, more than a phone can spare during a ride. `python -m compiler.map_squares CITY` cuts it into squares of 1,024 m, and [`squares.ts`](../src/ui/map/squares.ts) keeps only what the picture shows.

- **Closer than 0.3 pixels to a metre** the squares under the picture load, the middle one first, four at a time. Farther out the map uses `minimap.rc`, and that also fills in for a square that is still on its way.
- What leaves the picture is let go. A phone needs at most about 20 squares.
- **A square** (`map-I-K.rc`) has streets, paths, parks, water and houses in whole metres, as `kartta.rc` has them, and the street names. Parks that overlap are merged. A house is in one square only, because the shadows of two would add up.
- **`map-index.rc`** has the place names, the sea, the platforms and the relief at half its size. All the files are listed under `extras` in `city.json`.
- **A city without them** still works: a computer reads `kartta.rc`, and a phone reads `minimap.rc`, which has no street names, footpaths or small houses.

On the city of 23 December 2026 this gives 847 squares with 15.3 MB together, the largest 50 KB, and an index of 2 MB. The script takes about two minutes.

## The minimap

[`src/ui/map/mini.ts`](../src/ui/map/mini.ts) shows a small part of the map under the tools at the top right. That corner is free in every mode: signs are at the top left, prompts in the middle, and the speed, the cab desk and the touch controls below. The performance monitor moves under the map, and captions wrap beside it.

- **Phones never fetch it.** [`roomy.ts`](../src/ui/map/roomy.ts) needs a window of at least 696 × 531 pixels, where the menus stop using their phone layout, and a touch screen with a short side of at least 600.
- **A worker draws the ground.** `mini-worker.ts` runs the full map's own drawing code on a picture twice as wide as the map. The page moves that picture five times a second, adds vehicles and stop names, and asks for a new picture before the old one runs out.
- North is up. The zoom follows the average speed, so one stop does not change it.
- More than 3 m under the ground for two seconds, the map leaves out the streets and shows only tracks, stations and Metro entrances. It uses the dark colours there and at night.
- **It reads `kartta.rc` in pieces of 1 MB** and stops after the last kind it draws. A browser that is sent the whole file keeps it in memory, even if the page reads slowly. `compact.ts` turns the bytes straight into packed numbers, in a second worker that ends when it is done. The canvas is drawn from those numbers, without `Path2D` objects, which browsers are slow to clear away.
- **A city can bring a small file, `minimap.rc`,** listed under `extras` in `city.json`. `python -m compiler.minimap CITY` makes it from `kartta.rc`: about 2 MB, with parks and buildings merged, thinned and cut into squares of 512 m. The layout is that of `kartta.rc`, except that points are stored as steps from the one before. `--small FILE` tries one in `qa.minimap` and `qa.minimap_memory` before a city has it.
- **Without that file, tablets show water, lines and stops, but no streets.** The coast is in the first piece of `kartta.rc`.
- It costs 0.02 to 0.04 ms of script a frame at 60 frames a second, with single updates up to 0.6 ms, and about 6 ms once when it starts.

| MB more than an empty page | Peak while loading | Loaded | After 78 pictures in a row | Highest then |
| --- | --- | --- | --- | --- |
| Computer, Chromium | 101 | 38 | 67 | 101 |
| Computer, WebKit | 124 | 55 | 80 | 124 |
| Tablet, Chromium | 18 | 12 | 41 | 44 |
| Tablet, WebKit | 27 | 10 | 22 | 47 |
| Small file, Chromium | 31 | 18 | 44 | 44 |
| Small file, WebKit | 44 | 21 | 23 | 49 |

Measured on a busy M-series Mac on 22 December 2026 with `qa.minimap_memory`, the tablet rows with `--coast`. With the small file computers and tablets do the same work. Without the small file a computer downloads 24 to 25 MB of the 29 MB file and a tablet 1 to 2 MB. When Chromium already has the file from the full map, it downloads nothing. Playwright's WebKit does not keep a file of this size, so Safari is unmeasured.

## On phones

A tall phone raises the cab camera and tilts it to the screens. Power and brake sit together on the right, bell and reverse on the left. Outside, the vehicle [stands above them](controls.md#how-the-flying-camera-works).

## Icon

The icon is the pantograph from the wordmark, raised to the wire over a tram roof, in front of a low Baltic sun. It has no text or route number. The owner chose this on 22 December 2026.

| File | Used for |
| --- | --- |
| [web/identity/icon.svg](../web/identity/icon.svg) | Browser tab, and the source of every raster size |
| [web/identity/apple-touch-icon.png](../web/identity/apple-touch-icon.png) | Phone home screen, square because the phone rounds it |
| [desktop/RATIKKA.icon](../desktop/RATIKKA.icon/icon.json) | Mac app, in Icon Composer's layered format |
| `desktop/icon.ico`, `icon.png` | Windows executable, and Windows and Linux windows |

On macOS 26 and newer the Mac icon has a dark night style, and its clear and tinted styles use a white pantograph because the dark one disappears there. Keep the pantograph the same shape as in `web/identity/ratikka.svg`. Edit the SVG and the matching layers, then run `PYTHONPATH=qa .venv/bin/python qa/icon.py` and look at the 16, 32 and 48 pixel images at full size. Below 32 pixels the wire is left out.

Preview a Mac style with the tool inside Xcode's Icon Composer. Check `Default`, `Dark`, `TintedDark`, `ClearLight` and `ClearDark`.

```sh
"$(xcode-select -p)/../Applications/Icon Composer.app/Contents/Executables/ictool" desktop/RATIKKA.icon \
  --export-image --output-file .local/icon.png --platform macOS --rendition Default --width 512 --height 512 --scale 2
```

## Checks

| Need | Command |
| --- | --- |
| Prompts, signs and every stop name at several sizes | `.venv/bin/python qa/hud.py chromium`, then `webkit` |
| The minimap in every mode and window size, its cost and pictures | `.venv/bin/python -m qa.minimap STAGE layout`, then `cost`, `phone`, `pictures` or `tablet` |
| The memory of the minimap alone, on a Mac | `.venv/bin/python -m qa.minimap_memory STAGE`, with `--coast` for a tablet |
| Title, pause and dialogs | `.venv/bin/python qa/menu.py` |
| A driver shift from the trip page to its result | `.venv/bin/python -m qa.shift STAGE` |
| Photo mode by keyboard, gamepad and touch | `.venv/bin/python -m qa.photo STAGE` |
| Trip page, boarding from the map, and the map itself | `.venv/bin/python qa/linjat.py`, `qa/finder.py` and `qa/kartasto.py` |
| Stops on a phone: a tap on each one in the centre and Pasila, and pictures | `.venv/bin/python -m qa.phone_map STAGE` |
| Phone framing and controls | `.venv/bin/python qa/puhelin.py chromium controls 12-0` |
| Logic without a browser | `node --test tests/{guidance,trip,linjat,finder,kartasto}.test.mjs` |
| Dark mode and release notes | `.venv/bin/python qa/appearance.py` and `qa/release_history.py` |

`qa/hud.py` and `qa/menu.py` also run on GitHub in [city checks](city-checks.md).

## Known gaps

- Phone layouts are checked by emulation. Physical reach, memory and WebKit crashes on opening the map need a real iPhone.
- The atlas leaves out some courtyards, and shows buildings and minor paths only in the centre.
- A long Finnish name can wrap when space is tight.
