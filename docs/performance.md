# Performance

Use this when the game stutters, loads slowly or runs out of memory, or before you change streaming. The target is 60 frames a second.

## Rules

- **Measure on a real GPU, one run at a time.** Keep the Mac idle and plugged in. GitHub runners give no useful frame times.
- **Compare two builds in alternation.** Shader caches, heat and other apps move results more than most changes do.
- **Look at the worst frames.** An average hides the stall a player feels.
- A short drive says nothing about a phone. Memory, heat and long Safari journeys need a physical device. Touch mode in Chromium does not copy the memory limits of iOS.
- **Browser counters miss memory.** JS heap plus backing storage leaves out Blobs, GPU allocations and the process itself.

## When to time

A timing run needs a quiet computer, so everybody else waits for it.

- **Once per release**, by one owner: the new version against the last release, in a few fixed places. Time line 12, the Metro, a commuter train, rush hour and rain at night, on High and at phone size. When a place got slower, look for the change that did it.
- **A pull request on its own** only when it claims to be faster, or when it changes what runs in every frame across the city or the whole screen: traffic, crowds, lighting, shaders. Do one round of alternating pairs. Do not repeat it to make a small difference look certain.
- **Nothing else.** A station, a sign, a vehicle, a texture or a colour gets its pictures and its tests, and does not wait for a number.

A speed-up that shows no gain in its one round is closed.

## How the city streams

The city is cut into 192 m tiles, and terrain in each tile into 96 m patches so hidden ground can be skipped. Workers decode tiles. The nearest tiles get full detail, and a new request replaces the old wish list.

- **Changing detail keeps the material.** `CityView.make` hands the tile's material to its new mesh. Making a new one uploaded both ground textures again. In one test this removed 215 MB of repeated uploads.
- **A tile is built over several pictures.** `CityView.process` gives 3 to 8 ms of a picture to the steps of one tile, more when several wait. The old tile stays until the last step swaps it. Only missing ground closer than 96 m is finished at once. On 95 tiles of the released city (Node on a Mac, 25 December 2026) the longest stretch without a pause fell from 30 to 5.5 ms with phone settings and from 43 to 7 ms on High. In a phone page with the processor slowed four times, the longest city step of a ride fell from 97 to 21 ms on a tram and from 59 to 21 ms on a train. New work on a tile belongs in a step: `yield` after each house.
- **Far houses are built a house at a time.** `distantCity` begins a place 64 m before it comes into view and goes on with it every picture. A place that is less than 24 m from coming into view, and any place at 45 m/s and more, is finished at once. In Node, 6 km through the released city had 151 calls over 3 ms with phone settings before and 7 to 30 after, more when the Mac was busier. The longest fell from 13 to 5 ms on the quieter runs (25 December 2026). The last ones are single large buildings.
- **Decode once.** Hydration changes the tile payload in place, so do not run it twice.
- **Workers stand alone.** The worker source in `src/town/ground/files.ts` must not refer to anything outside its own function.
- **`Batch` merges geometry.** It keeps positions in double precision until the last step. Whoever creates a batch disposes it.
- **Shop signs live in one atlas per tile**, with 32 rows a sheet. They go when the tile goes. On a lost graphics context the canvases stay, ready for upload.
- **The skyline** packs its colours into a small palette. It drops a building only when a nearer model has drawn.

## How the game starts

- **On a phone, load roads and walkers in turn.** The worker sends walkers as packed arrays. Roads are a tree of objects, so sending them from a worker makes a second copy. Decode them on the page behind the loading screen. Keep the worker when the player is already moving. With only these two files on a blank page in Mac WebKit, the page footprint rose by 444 MiB with both workers together, 414 MiB with one after the other and 268 MiB with roads on the page followed by the walker worker (26 December 2026, one run each).
- **The planner builds the city while the player chooses a journey.** On a phone `makeStage` goes on in the planner as far as every journey needs the same things: the houses, the stations, the rails, the cars and the people. What depends on the choice waits for it. `plannerSteps` in `src/render/mobile-startup.ts` holds the pauses. It works for 16 ms at a time and waits for 400 ms without a touch or a key after each input. A pause after every small step had cost up to 50 ms each, hundreds of times. Do not wait for a collection there: each took about a second. A page that is hidden with a half-built city starts again with the same choice, because phones close hidden pages that hold much. After a start that Safari cut short, the page builds less before the choice. On an iPhone 14 Pro Max, with 8 s in the planner, the picture came 10.8 to 11.0 s after Ride, against 13.0 to 14.2 before. Pressed at once, it takes as long as before (30 December 2026, three starts each, the older build 2 °C warmer).
- **A published game brings the list of its first shaders.** After an update all shaders are new to a phone, and the streets that ask for them stand only seconds after the journey begins. `.github/workflows/ready-shaders.yml` starts the phone page of the same build, and `qa/ready_shaders.py` keeps the orders that it gives to the graphics device. The same build gives the same texts on any machine. `src/render/ready-made.ts` gives the orders that every tram line needs while the title shows, and the rest once a line is chosen. On an iPhone 14 Pro Max, 5 s after the planner opened, the first ride on line 12 with new shaders came after 16.5 and 16.0 s instead of 24.0 and 24.4 s, and with known ones after 12.6 s instead of 12.5 s. The page peaked at 1,407 and 1,384 MB with new shaders, against 1,406 and 1,401 MB before, and at 1,437 MB with known ones, against 1,429 and 1,395 MB (1 January 2027). Two orders wait at a time. With one the builder rested whenever the page was busy, and the ride took 20.1 s. A local page has no list.
- **The planner builds the shaders of the first picture.** Safari builds shaders one after another in a process of its own, about 0.13 s each and 5 ms more for every 1,000 characters. After an update a phone needs some 50 of them before the picture, and that process has nothing to do while the player chooses. `buildEarly` in `src/scene/early.ts` orders them one at a time and never while a finger is on the page. It goes on after Ride is tapped until the ride orders its own, some 8 s later, because that process would have nothing to do while the streets are finished. Until the streets stand it builds what every ride shows and what is large where the journey begins. Then `rehearse` in `src/scene/stage.ts` starts the chosen journey behind the planner and lets one whole frame run without drawing the city. `warm.ahead` lists what each eye would see, what its picture waits for first. Shadow shaders follow. The list comes from that frame because a guess by distance and size built some 70 needless shaders and missed the tram and its people. The rehearsal needs the real sizes and formats of the targets, so the city's picture is fitted before anything is ordered. A shader ordered while shadows were still off would be another one. On a Mac at phone settings, 56 shaders were missing at Ride when it was pressed at once, and 7 after 20 s in the planner. On an iPhone 14 Pro Max with all shaders new and 20 s in the planner, the picture came 10.4 s after Ride, against 18.8 s before, and the page peaked at 1,337 MB, against 1,445. With 8 s in the planner there was no clear gain, 23.7 s against 24.1, because the streets were ready only just after Ride. The building now goes on after Ride. With 8 s in the planner the picture came 20.4 s after Ride with the files at hand and 23.6 s with files to download, one start each. Five starts of the same earlier code took 21.9 to 25.5 s and peaked between 1,431 and 1,550 MB, so two starts prove no gain (31 December 2026).
- **The planner builds the streets of the chosen stop.** Once what every journey needs is there, `waitThere` in `src/scene/stage.ts` builds the tiles, the station, the tracks and the distant houses at the stop that the planner shows (`approach` in `src/scene/city.ts`), in the same small pieces. Their files are asked for as soon as the city exists, six at a time (`expect`). On a ride they come two at a time and in slices of 1.5 ms, and at that pace the planner did nothing for 1.5 s but wait for them. With 8 s in the planner an iPhone did not finish these streets before Ride. On a Mac in WebKit at phone settings they stand 5.9 to 6.1 s after the line is chosen, against 8.6 before. On an iPhone 14 Pro Max they are then done before Ride on a repeated start, but not yet on the first one after an update. The picture came 23.5 s after Ride on a first ride, against 25.1, and 9.8 and 8.6 s on repeated ones, against 10.1 and 9.2. The page peaked at 1,347 to 1,424 MB, against 1,400 to 1,427 (31 December 2026). Another choice starts again at its own stop. Trips with several legs, jobs and the Metro do not have it. The memory is tidied after the new streets and not before, because Ride waits for a collection that is under way. After that, Ride skips the two collections that used to come before and beside the tiles, and the distant houses are built even if their files are still on the way when the streets are done. On a Mac in WebKit at phone settings that took the tiles from 0.9 to 0.3 s, and the page peaked at 831 and 913 MB after Ride, against 862 and 901 before. With `askAhead` below, on an iPhone 14 Pro Max with 8 s in the planner, a ride whose shaders are all new showed its picture 32.1 s after Ride, against 33.8 to 35.1 before, and a repeated one 9.0 s, against 13.4 and 14.2. The page took no more memory (31 December 2026, one start each of the new build, three and two of the old).
- **Collect on a phone before memory is needed, not after.** Safari closes a page at 1536 MB on an iPhone 14 Pro Max when the phone itself is short of memory, and the kernel counts most graphics memory to the page. WebKit collects by itself only once the page has about doubled. `src/render/collect.ts` asks for a collection with resizable buffers that nobody touches, which cost no memory. It asks in pieces of 64 MB, because Safari counts the last piece as in use and sets its next limit by it. `stage.prepare` and `src/scene/warm.ts` do so after the tiles, between the two halves of the first frame, while the shaders are built and before the cover goes. In Mac WebKit at phone size the page stayed between 950 and 1,060 MB from the first picture into the ride, against 1,660 to 1,720 before (28 December 2026). A single frame must not make hundreds of megabytes: no collection fits inside it.
- **What runs in every frame takes nothing apart.** A ride at phone size threw away some 3,240 MB of script objects in 30 s. A tenth came from a few places: `eachShop` unpacked every shop window of the city to find that it was far away, `shapeKey` wrote the same text for the same shape again, and each tram section asked for new poses. They now read by index, keep the text or use two poses in turn, and the same ride throws away 2,910 MB (line 12, winter evening, 31 December 2026).
- **A ride on a phone collects everything every 20 s, and keeps its shaders.** The small asks of `keepTidy` start quick collections, which leave what has grown old. In one ride 220 MB of it went at once after 35 s. `sweep` in `src/render/collect.ts` waits for a full collection instead. A slow phone also no longer falls to the graphics step without sun shadows and lamp light (`lowestStep` in `src/render/levels.ts`), because that builds every shader anew. With both, two rides of ten minutes in winter rain on an iPhone 14 Pro Max stayed at or under 1,505 MB after the first minute and ended near 1,250 (28 December 2026). The seconds around the first picture still reach 1,550 to 1,610.
- **Watch the blocks of Safari's heap, not only what lives in it.** On arrival 200 MB of content lies in 560 MB of blocks. Safari gives a block back only when all of it is empty, and does so in the pauses between collections. Short collections all the way through loading (`keepTidy`) therefore help more than one long one at the end. Many small lists by square belong in `src/core/cells.ts`: a `Map` of arrays costs a hundred bytes for each.
- **An emptied list can keep all its room in Safari.** Two things did that. three.js put numbered getters on an object that others already inherited from, which turns every list of the page into a slower kind that never shrinks. `scripts/vendor.mts` moves them. And a plain `length=0` keeps the room once it is compiled, so a builder with its own list takes a new one, and shared lists go through `spend`. The builders' lists held 82 MB of nothing.
- **A phone's graphics chip keeps every corner of the picture, with all it hands to the pixels.** The store grows to the largest picture so far and never shrinks: 195 MB for a street in winter rain. `src/render/gpu/varyings.ts` hands over each place and direction once, and `src/render/behind.ts` leaves out what stands wholly behind houses or under the ground. Halls are split at street level (`src/render/storeys.ts`), so that the part below can be hidden. Before you give a shader another `varying`, ask whether the pixel can work it out. What stands in the street has plainer shapes on a phone from the start: stalls, signals, signs and cars, held to by `tests/phone-shapes.test.mts`.
- **Send pictures to the graphics card in small loads.** Each one needs a copy while it travels. `src/scene/warm.ts` sends 4 MB at a time and collects after every 32 MB.
- **On a phone each camera sends the people it sees.** The table of poses is one picture of floats, and Three can only send all of it: 180 KB for 64 people, for the street and for the trams, in every picture. `Skins` in `src/life/people/skin.ts` now sends where everybody is and the limbs of those in view, once they have moved by about half a point of the picture. In 40 s of a winter night on the phone page at 4x, poses fell from 516 to 88 MB and all textures from 639 to 214 MB (29 December 2026). Half floats would save half of the rest, but step by 1 mm, which shows on somebody at arm's length.
- **On a phone, a far sheet of signs is small.** `src/render/gpu/sheets.ts` sends painted sheets with a quarter of the width and height while everything on them is so far away that the card would read a smaller copy anyway. In between there is one of half the size. It paints the next one on the way there, a part at a time, and the smaller one stays in view until then. A fast tram asks 10 m ahead, somebody on foot 3 m. What lies more than 4 m under the street is not sent at all while the player rides above it (`src/scene/metro-approach.ts`). In Mac WebKit at phone size the pictures on the card grew from 89 to 193 MB in the first minutes of a ride through the centre, and now from 70 to 122 (28 December 2026, counted by name). An iPhone 14 Pro Max then held a ride of four minutes at 1,300 to 1,480 MB instead of growing until Safari closed it. Measure such things over a ride of minutes, not on arrival, and count bytes: the whole process varies by up to 100 MB from run to run.
- **A phone keeps no sun map without a sun.** The two layers of the sun map take 8.4 MB, and at night they held the shadows of a light that is off. `shadows.dark` leaves 4 × 4 pixels of one for the shaders to read, and draws neither layer until the sun is back. The faint moonlight is off on a phone too, as it would shine through the houses. Give a map another size only between two frames: what is already drawn in this one would read the old map (`tests/gpu-shadow-pass.test.mts`).
- **The signs of a tram have half the size on a phone.** That is 1 pixel of the sheet for each on the screen from two metres away. A sheet that is painted during the ride, such as this one, cannot follow the rule for far sheets.
- **A gradient is one row of pixels.** The glow, the wash and the fins of the bridges change along one side only, and took 1.4 MB each as squares of 512 pixels. Each is now one row or column with the same values.
- **Every shader costs a first ride about 0.13 s, and 5 ms more for each 1,000 characters.** Safari builds one after another. Three first rides on an iPhone 14 Pro Max built 114 to 124 of them in 28 to 33 s, and this rule explains the times (30 December 2026). A repeat finds them finished. So keep long lists out of shader text: the sea of a phone looks up the openings of all stations in a small table (`src/render/gpu/cut-map.ts`), which took its shader from 183,000 characters to 37,000. Two materials with the same text still need two shaders if their corners are packed in different ways or one shows both sides.
- **A phone builds the Metro stations that a trip can reach.** All of them together threw away 1.3 GB of objects and took 1.25 s in Node before the first picture (1 January 2027). Over four rides and a walk on an iPhone 14 Pro Max, four times with and four without this, the page peaked at 1,445 to 1,477 MB instead of 1,523 to 1,539. The walk began after 11.2 s instead of 14.1 on average. The first ride began after 13.1 s either way. All of these starts found their shaders finished, which a first ride after an update does not. `src/scene/beside.ts` chooses those within 650 m of the line, in both directions. The others follow one at a time within 650 m of the eye, nearest first, or all of them once somebody enters the Metro. A tile waits for the stations whose doors stand in it or within 220 m, because a station shapes the ground around it. `tests/late-stations.test.mts` compares late stations with those built at once. Register whatever a station adds in `addStations` in `src/scene/stage.ts`, or a late one lacks it.
- **Safari's graphics process has a limit of its own**, 300 MB on the same phone. On a Mac about 220 MB of it is the store that the driver keeps for the triangles and points of the busiest picture. It grows with what is inside the view, hidden behind houses or not, and is given back only when drawing stops. `footprint` shows it as owned and unmapped.
- **Painted pictures take turns on a phone.** Safari keeps the canvas and about two more copies of what was sent for a second, so a sheet of 9.5 MB makes its graphics process grow by about 30 MB. `Sending.paint` in `src/render/gpu/sending.ts` lets the page keep about 16 MB like that at a time. Everybody who paints during a ride asks it first, however near the sign is: the street, sheets that are painted again, stations that are prepared, and the mirror in the panes of a tram, which draws a scene of its own. The old sheet stays until the new one is there. The trams themselves never wait (30 December 2026).
- **Even ground takes large triangles.** `levelled` in `src/town/ground/level.ts` keeps a point of the ground grid only where leaving it out would move the surface by more than 1 cm or turn its light by more than 1°. A near tile falls from 75,264 to between 5,500 and 38,000 triangles. The borders of a tile, walls and openings stay whole. The points then sink, by 3 cm at most, until the ground stands nowhere above the surveyed height, because street paint lies only 4 mm over it. A test that needs the ground without openings makes its own `terrainKit`.
- **A phone leaves out what is thinner than a pixel.** `createBehind` in `src/render/behind.ts` measures the sides of a large shape once and works out how many pixels they could fill at most from where the eye is. With fewer than one pixel for every 29 triangles, and no more than 260 in all, the shape is left out. That takes bridge decks and piers a kilometre away out of the picture without a distance for each place. What glows stays. The same file hides what stands behind the houses, up to 1.2 km away: near tiles and the houses of the skyline both hold the height of their roofs in squares of 4 m.
- **What the panes of a tram mirror counts too.** That picture is 192 pixels wide on a phone, but its triangles need the same store. `display.aside` hides what stands behind houses from it, as `display.behind` does for the picture itself, and looks out from the glass. At Kaisaniemenkatu it drew all of the Central Station: 147,000 triangles, most of them 10,654 sleepers in one draw. Copies that never move say so with `userData.still`, or nothing can hide them. Lay long rows of them in shapes of 60 m.
- **A phone draws a driver’s cab only for somebody inside the vehicle.** `enter` in `src/vehicles/desk/driver.ts` hides all others with their screens, so a ride that starts outside loads neither shape nor print nor shader. The two cabs of an X54 were 37,812 of the 68,054 triangles that the street saw of the whole tram, and 1.9 MB of its textures (29 December 2026). `tests/phone-cars.test.mts` counts both. The first look into the cab holds the last picture until the shaders are ready.
- **Grass goes out in patches as small as its reach asks.** Blades end 6 to 15 m from the eye on a phone, and the shader takes those beyond down to nothing. The cells of 12 m are drawn there as nine patches of 4 m, and only those within reach and in view. At 5200 m of line 12 that takes a picture in summer from 1,240,000 to 799,000 triangles without changing a pixel.
- **Long shapes are drawn in stretches.** `drawInStretches` in `src/render/stretches.ts` sorts the triangles of every bridge, viaduct and railing over 300 m along its length. Each eye then draws from the first to the last stretch of 60 m that it can see, in the same single draw. On a phone a stretch that is thinner than a pixel does not count. Keep parts of very different fineness, such as cables and railings, in shapes of their own, or the dense one takes the other with it.
- **Shader progress counts work items.** Each view in the journey log is a separate call to Three’s `compileAsync`. Several items can share a pipeline. The view finishes when its compile promise resolves. That says nothing about when the GPU finishes drawing.
- **The far view loads around the player** in [squares](city.md) of 1,536 m (`town/ground/far-ground.ts`, `town/ground/skyline-squares.ts`). The squares within sight and one more on every side are here, four load at a time, nearest first. The title waits for the ground in sight, but not for the houses. The ground shader reads a picture of 8 × 8 squares that repeats, so its size does not grow with the city. A square that arrives late is laid a little at a time. A new reader of the far ground must cope with a place that has not loaded.
- **The terrain has low priority**, so the smaller files that station building needs pass it.
- **WebKit can keep the page before a reload.** After a ride the closed page often stays in the same process, even after forced collections: 0.6 to 1.8 GB on a Mac on 23 December 2026, and never after the menu alone. Unfinished tile loading, sound, the minimap, speech, the skyline and the stack are not what holds it. `releasePage` leaves about 236 MB of arrays and 76 MB of canvases in such a page. Quick reloads on a phone can therefore still end while loading.
- **The tap asks for everything the lines need.** The files of the routes, the Metro and the map used to be asked for one group after another, each after the one before had been read, and so did the scripts. `askAhead` in `src/core/ahead.ts` now asks for those files when the player opens the planner, three at a time in the order they are read, and the page asks for all scripts of the game at once (`game-scripts`, written by `scripts/bundle.mjs`). More at a time holds up the scripts and wins nothing. Every reader still checks what it gets. A new file that is read before the lines appear belongs in `PLANNED`. The files that every ride needs follow after those. In Chrome slowed to a third with the packed site, one start each, the lines came 6.1 instead of 7.8 s after the tap at 20 MB/s and 11.6 instead of 12.9 s at 4 MB/s. With Ride pressed at once, the first tiles were asked for after 17.2 instead of 17.7 s and after 22.8 instead of 25.1 s (31 December 2026).
- **Do not preload city files from the HTML.** WebKit ignores the preloaded copy and downloads them again.
- Scripts reach players [bundled](web-edition.md#scripts-in-the-packaged-site). A second visit asks for none of them again.

Median time to the menu on a local HTTP/2 copy of the packaged site, builds in alternation (22 December 2026, on a busy Mac). The phone is emulated, with a processor slowed three times:

| | One file per module | Bundled, terrain alongside |
| --- | --- | --- |
| 25 Mbit/s and 40 ms, first visit | 21.5 s, 1,042 requests | 16.6 s, 144 requests |
| 25 Mbit/s and 40 ms, second visit | 8.7 s | 6.3 s, 17 requests |
| Phone, 10 Mbit/s and 80 ms, first visit | 49.1 s | 40.2 s |
| Phone, 10 Mbit/s and 80 ms, second visit | 18.8 s | 14.4 s |

On a first visit the 20 MB of terrain decides most of what is left.

## Things built on approach

| What | Prepared | Shown | Dropped |
| --- | --- | --- | --- |
| Stop signs, shelters and displays | 235 m | 195 m | Beyond 300 m |
| Metro platforms, entrance halls and their people | From 450 m, up to 590 m at fast speeds | 245 m | Beyond 600 m, or 460 m at fast speeds |
| Railway stations | From 1 km | 740 m | Beyond 1,060 m |
| Helsinki Central tracks and trains on phones | 48 m before its edge | At its edge | 192 m after |

The gap between showing and dropping stops a small reversal from rebuilding everything. On phones, sign textures use half the width and height.

`src/core/works.ts` builds the stations a little at a time.

- **Builders are generators.** Put a `yield` in long loops. `complete()` runs the same code at once, so both ways give the same shapes.
- **One job runs at a time**, because the scratch arrays of an unfinished room stay alive between its steps.
- **A room stays hidden until it is whole.** `src/render/prime.ts` paints its pictures, then builds its shaders for the passes in use and uploads it, about 700 kB at a time.
- **When a ride gets there first**, the last picture stays up and the loading cover comes down until the room is ready. In the street the rest is built on the spot.
- **`src/scene/metro-approach.ts`** does the same shader work for stations that always exist, such as Tapiola.
- **Underground, streets and far rooms that are not ready are left out of the picture**, because rock hides them. They get ready in the background.

Railway switches are planned from the track map once, 3 ms a frame behind the title. A journey that begins beside the railway finishes the plan behind the loading screen, in slices of 8 ms. The rails and sleepers of a section are then built over several frames between 255 and 195 m away.

## Shaders

`src/scene/warm.ts` compiles materials behind the loading screen, with at most 800 ms a phase and 600 ms for the monument loader. Three small meshes that are never drawn keep the ground programs alive when tiles go. If you change those materials, check their cache keys there. Phones and Light skip the speculative part. A late asset or a quality change can still compile a shader during travel.

During a ride a touch device leaves a new shape out of the picture until its shader is compiled and its pictures are uploaded (`src/render/hold.ts`). The distant view of a tile stays until the tile is ready. Its far trees go earlier, as soon as the near trees can be drawn, or two copies of a tree stand in one place. A grown tree beside the eye shows its next simpler copy until the shader of the close one is there (`follow` in `grove.ts`). Take them out in the same frame (`settle` in `src/scene/city.ts`), because no other tile may come while the player stands still. It also compiles shaders within 700 m in quiet frames.

A computer does the same, because one shader built in a frame can stop the graphics process of a browser for a second, and ten new materials at once are a quarter of a second of script. Only what would leave a hole is built in the frame: the player's own tram, ground and water within 400 m, bridges and rails within 150 m, a Metro station within 40 m, and all of a picture that cuts to another place. It also sends the pictures of what is within 150 m ahead. Reflections in glass and on wet streets never wait for a shader, and take on new shapes over several pictures. The detail of an oncoming train is sent to the graphics card before it takes the place of the plain model (`src/scene/metro-fleet.ts`). So are the dark lining and panes that the player's own saloon takes on in a tunnel. A shadow may come a moment later than the thing itself. The maps that are kept, of what stands still, of the distant sun and of the roofs that keep the rain off, are drawn again as soon as a missing shader is there.

`python -m qa.frame_shaders STAGE` rides trams 4 and 12, a commuter train and the Metro, on High and on a phone page, and names every shader that a frame builds itself. It counts and does not time, so it can run on a busy computer. It also jumps to Helsinki Cathedral, and fails when something large in view stays left out for more than a second. It fails on a name that is not in its list, which was empty on 26 December 2026. In the Metro it only reports, because the few parts of trains and stations that come close before their shader is there differ from run to run. Before that a ride of four minutes on High built up to 40.

The first picture of a ride on a phone waits only for what it shows. `src/render/unseen.ts` draws the scene once at 390 points across, in one shader, and tells how many points each piece fills at most. `sift` in `src/render/hold.ts` leaves out what is hidden or fills under 40 points, unless it shares its shader with something in view. The ground, houses within 150 m and the player's own vehicle are never left out. The rest follows once the picture is open: first what fills most of the picture, measured again at once, after a turn of the head and every two seconds, looking through other trams because they drive on, one shader at a time, none in the half second after a touch, and what is far away only every two seconds while the tram drives. What is hidden within 30 m comes at once while the tram stands, because a crossing beside the stop shows as soon as it sets off. What else is hidden or tiny waits until the tram stands and then comes once a second, because each shader is a pause and a ride may never pass it.

An iPhone builds shaders one after another, about 0.13 s for each and 5 ms more for 1,000 characters (three first rides in December 2026). So give pieces that look alike the same shader. The format of a corner, one or two drawn sides, glass or solid, and a colour or a texture that is missing each make another one. `packPiece` in `src/render/packed.ts` gives landmarks, bridges and poles one format on phones, `packCopies` does the same for what is drawn many times, and what differs between two uses belongs in a number, as in `src/life/people/aboard.ts`. Whether a piece takes the sun's shadow (`receiveShadow`) makes another one too: the bellows of a tram took none, and Ultra built its largest shader, 0.75 MB of text, once more for them.

The browser keeps a shader that it has built and finds it by its text. All shaders share one block of numbers, and Three lists them by age. It makes those of the camera when a shader first asks for them, so lines 12 and 6 listed the same numbers in another order, and of 1,490 kB of shaders before the first picture of line 6 only 35 kB were those of line 12. `src/render/gpu/same-order.ts` lists them by kind and name, and 1,100 kB are the same (phone page in Chromium, 1 January 2027). A first ride on line 6 after one on line 12 then began after 12.1 s instead of 22.5 s on an iPhone 14 Pro Max, one ride each. So do not let the text of a shader depend on what was drawn before.

The blending of a material makes another shader as well. A street that got its finer form faded in over half a second, and an iPhone built every one of its shaders a second time for that, the stone houses alone in 1.9 s (31 December 2026). A phone therefore changes the form at once, as soon as it can be drawn (`StreetChanges` in `src/scene/street.ts`). In the first 50 s of line 12 that leaves 29 shaders after the first picture instead of 44.

Each ground tile with a Metro or railway opening has its own shader, because the outline is written into it. No warm-up can cover them all. Metal gets lost in long chains of `&&`, which are branches inside branches: with the outline of a station, one shader took 34 s on a busy Mac and 1 s without it. `gpu/openings.ts` therefore joins long lists of tests without branches, and the same shader takes 1.3 s (23 December 2026).

A Metro ride does not see the streets until the train leaves the tunnel. `prepareStreets` therefore readies houses, streets and trees behind the loading cover and starts holding, as a tram trip does. Without it the first picture outside built the shader of the houses. The walls of all tiles are packed alike, because small tiles in another format needed a shader of their own.

Three drops a shader with its last material. So what a tile draws anew at another level keeps its material: the ground, and the rocks beside a station, whose shader would otherwise be built again at every change, for 30 ms of script on a fast Mac (24 December 2026).

**Reads that lie far apart want a small picture.** The light that surfaces hand to each other (`gather` in `src/render/optics/steps.ts`) takes 34 looks around every point, up to a third of the picture away and in another direction for each neighbour. In the whole picture of 2560 × 1440 nearly every look waited for memory: 8.3 ms on a rainy night. The same looks into a copy of a quarter of the width and height take 2.1 ms, and the copy 0.1 ms (30 December 2026). Keep the light at half precision and the metres in a picture of their own at full precision. Metres at half precision draw rings on the walls, and light and metres together in four channels of full precision take 2.75 ms to read. Contact shade (`field`) reads the same copies for every look farther than 16 points away, and falls from 2.1 to 0.8 ms. The point that looks still takes its own place from the whole picture.

**Fewer points on Ultra.** Ultra draws three quarters of the points along each side and finds the rest in the pictures before (`optics/rebuild.ts`). GPU milliseconds for a picture of 2560 × 1440, as read from the canvas, measured alone on 30 December 2026: main at e623ed77e against the same with #2379. 5/6 of each side was timed earlier that day and took 1.6 to 1.9 ms more than 3/4.

| Scene | All points | 3/4 |
| --- | ---: | ---: |
| `street-rain-night` | 20.3 | 15.0 to 15.6 |
| `hero` at 4 s | 20.2 to 20.3 | 15.6 to 15.8 |
| `hero` at 9 s | 19.9 to 20.3 | 15.8 to 16.1 |
| `hero` at 14 s | 21.5 to 21.7 | 16.7 to 17.0 |

**Mirrors leave out what houses hide.** The street that panes, paint and wet ground mirror on Ultra is drawn again from the eye, half a view a frame. It used to draw all that stood in the view, also behind houses. Now `render/screen.ts` works out the skyline for these views as well, and passengers of the Central station rest while houses hide them. Medians of two runs each of `54cfd75a5` and this change, in the order old, new, new, old on 30 December 2026, at 2560 x 1440 in a browser of its own. The load of the computer lay between 11 and 20, so a difference under 1 ms says nothing.

| Script in a frame | Before | After |
| --- | ---: | ---: |
| Cab at noon, all | 23.6 and 25.8 ms | 22.5 and 22.2 ms |
| Cab at noon, mirrors | 6.0 and 6.6 ms, 342 draws | 5.5 and 5.5 ms, 273 draws |
| Wet stop at dusk, all | 20.5 and 19.5 ms | 20.9 and 18.6 ms |
| Wet stop at dusk, mirrors | 5.8 and 5.6 ms, 333 draws | 6.0 and 5.4 ms, 277 draws |

## When the graphics context is lost

Three cannot move the picture to a new device, so the game saves the trip, reloads the page and goes on there. It does so at most once a minute, and otherwise stops the clock and asks the player. In the background it waits until the player is back. If the whole page is killed, no handler runs, so a trip is saved when it starts and regularly afterwards.

## Close passengers on Ultra

On 30 December 2026 we compared `ee2fb4c1d` (before #2346) with `6079fe280` (through #2360) in Chromium 160 with WebGPU on a Mac. We held line 12 towards Laajasalo at 12:30 in clear winter weather, at 1,500 m in the aisle with all 68 seats occupied and at 245 m outside with 28 people along the platform. Ten people used close models inside and eight outside. The picture was 1,280 × 800.

After the streets and shaders settled, we alternated the two builds five times at each camera. Each sample used 25 warm-up frames and 80 timed frames. Times are milliseconds. The first two columns give the median of each build’s five medians. The last two use the differences within each pair, so the change can differ from subtracting the first two columns.

| View and timer | Before | After | Median change | Range of changes |
| --- | ---: | ---: | ---: | ---: |
| Saloon script | 22.4 | 22.6 | +0.7 | 0 to +0.9 |
| Saloon GPU | 19.07 | 19.60 | +0.72 | +0.33 to +0.85 |
| Stop script | 22.3 | 22.7 | 0 | 0 to +0.9 |
| Stop GPU | 15.86 | 16.06 | +0.26 | −0.07 to +0.53 |

GPU time rose in all five saloon pairs. The 95th percentile of the gap between frames was 33.4 ms throughout. At the stop the largest increases in a pair’s 95th percentiles were 3.4 ms of script and 3.34 ms of GPU time. Script and graphics work overlap.

This measures the whole scene. The browser ran alone in the queue, but the processor sampled 0% idle at the start. Saloon sunlight and winter trees changed between builds, and the number of triangles drawn across the scene varied between samples. The passenger meshes and pose tables occupied the same space in both builds, 11,605,492 bytes inside and 9,333,236 outside.

### Skin lighting and nearby drivers on High and Ultra

A second run on 30 December used the same cameras, the same sample lengths and Chromium 160 at 1280 × 800. We compared `1708e3ec7` with that build plus the changes to children, skin lighting, glances and drivers. Both builds predate the shop lighting change in #2375 and the final adjustment to the strength of the reflected light under hats and glasses. Two cars stood behind the tram, within seven metres of the camera. The two detailed heads on Ultra added two draws and 18,516 triangles, but the tram hid much of the cars. The stop result includes their movement and submission. It does not measure a close view through the windscreen.

| GPU time in ms | Before | After | Median paired change | Range of changes |
| --- | ---: | ---: | ---: | ---: |
| Ultra, 28 waiting | 11.93 | 12.06 | +0.13 | +0.13 to +0.20 |
| High, 28 waiting | 13.30 | 13.37 | −0.20 | −0.66 to +0.91 |
| Ultra, 68 seated | 12.78 | 13.04 | +0.33 | +0.26 to +0.79 |
| High, 68 seated | 13.63 | 13.70 | −0.07 | −0.39 to +0.20 |

The median paired change at the stop was within the budgets of 1.5 ms on Ultra and 0.5 ms on High. One High pair exceeded 0.5 ms. In the Ultra saloon the draw count differed by up to 514 calls between samples in a pair, so this includes changes to the surrounding scene. There were no missing GPU samples or missed draws. Frame gaps were not measured under load.

At 23:48 the same comparison used `e623ed77e` and the passenger changes through `99abcdcda` with the adjustments to the neck, nape and bag straps. This covered the new spread of lamplight on skin. It preceded the change to the roughness constant and the final poses at window seats. Both driver heads drew behind the tram on Ultra.

| GPU time in ms with lamps on | Before | After | Median paired change | Range of changes |
| --- | ---: | ---: | ---: | ---: |
| Ultra, 28 waiting | 13.24 | 12.98 | −0.26 | −0.33 to −0.26 |
| High, 28 waiting | 13.63 | 13.37 | −0.06 | −0.33 to 0.00 |
| Ultra, 68 seated | 13.83 | 13.57 | −0.20 | −0.26 to 0.00 |
| High, 68 seated | 13.24 | 12.98 | −0.06 | −1.57 to +0.07 |

All 40 samples had complete GPU timestamps and no missed draws. The High saloon had equal draw counts within each pair. The other views varied by up to 537 draws, so these numbers measure the whole scene. Frame gaps were not measured under load.

### Loose hair on Ultra

On 30 December 2026 we repeated the platform comparison in Chromium 160 with WebGPU on a Mac, from `b38bb92bd` to `78ea51edd`. We used clear summer weather at 12:30, 245 m along line 12 towards Laajasalo, with 28 people and the camera 3.64 m from the row at 1,280 × 800. Each of the eight close heads used the full 1,500 extra triangles. The six crowd pages and pose arrays took 9,333,236 bytes in both builds.

We alternated five pairs, warming up for 25 frames and timing 80 each time. All 800 frames returned GPU times. The median GPU time went from 12.39 to 11.93 ms. The median paired change was −0.33 ms, ranging from −0.52 to 0 ms, within the +0.3 ms target. The paired change at the 95th percentile was −0.07 ms, with one increase of 2.95 ms. One frame gap exceeded 25 ms in the new build. Whole-scene draw counts varied by up to 196 within a pair, so this does not establish a speed gain.

## Cab drives on a Mac

Street views skip other trains that are more than 15 m below the eye and over 310 m inside both tunnel ends. Their timetable goes on. Without this, a tram above a Metro train stalled while the train was built.

Other Metro trains are made in steps of a few milliseconds a frame, from 450 m away, and appear at 310 m. The detailed model starts at 130 m, or earlier when time runs fast, and replaces the coarse one at 86 m. The old model stays until the new one is whole. After a jump, trains in view are made at once.

One run each on the regional city on 21 December 2026 ([#529](https://github.com/emiliarepo/ratikka/pull/529)): memory after collection was 942 MiB on line 12 and 882 MiB on M1, and the longest frame gaps were 22.7 and 22.3 ms. Repeat with `python -m qa.driving_frames PACKAGE --long`.

## Detail on approach

With `opencv-python-headless` installed, run `python3 qa/turn.py browser .venv/bin/python -m qa.approach STAGE rise`. Repeat for `cabtram` and `walk`. The camera advances five film frames at a time by default. Use `--step 1` for every frame or `--clip FILE` for a recorded shot. The check aligns the previous image to the current one and reports the largest local brightness change and its position at 640 × 360. Occlusion, a passing vehicle or a caption can also score highly. Inspect both frames and repeat with `--hide trees`, `--hide buildings` or `--hide objects` to isolate the layer. The last columns distinguish tile revisions from outstanding work.

An offline shoot holds full detail across the opening camera move (390 m, about two tiles) and waits for street textures, queued tiles and shaders before saving. Player cameras use the distances in their graphics level.

## Tools

| Question | Command |
| --- | --- |
| Which frames stall on line 12? | `.venv/bin/python qa/traverse.py --quality 1 --speed 60`. Results go to `.local/traverse/` |
| What does ground cost? | `.venv/bin/python qa/terrain_cost.py` |
| Which triangles does no pixel show? | `.venv/bin/python qa/unseen.py STAGE`. Add `--at 12-0,3300,13,summer,cab` for another place, `--desktop` for a computer. It tells apart what is out of view and what something hides. Memory on a phone follows the triangles inside the view |
| What do sun shadows cost? | `.venv/bin/python qa/sun_cost.py` |
| How much memory does a long ride hold? | `.venv/bin/python qa/memory.py --end 5750` |
| Which frames stall near stations? | `.venv/bin/python -m qa.station_hitch STAGE --line M2`. Add `--slow 4` for touch, `--walk Kamppi` to come in from the street, or `--web OLD_WEB` for an older build |
| Is any station drawn before it is finished? | `.venv/bin/python -m qa.station_ready STAGE`. Add `--phone` for touch |
| Do stations still look the same after a rewrite? | `.venv/bin/python -m qa.station_hashes STAGE --against OLD_WEB` |
| Does the game go on after it loses the graphics card? | `.venv/bin/python qa/context.py` |
| Are textures uploaded twice? | `.venv/bin/python qa/streaming.py --check` |
| What does road traffic cost on the CPU? | `node qa/road-ride.mjs web/city 12-0` |
| Where does a frame go, by system, picture and garbage? | `.venv/bin/python -m qa.frame_budget STAGE cab`. Scenes: `cab`, `rush`, `rain`, `metro`, `train`. Add `--phone` for touch |
| Did the coming version get slower than the live one? | `.venv/bin/python -m qa.release_speed STAGE --before LIVE_WEB`, once for each release on a quiet Mac. It takes about fifteen minutes |
| Is a whole frame faster than in an older build? | `.venv/bin/python -m qa.frame_budget STAGE rain --against OLD_WEB` |
| Did a lighting change get slower? | `.venv/bin/python -m qa.immersion STAGE --against OLD_WEB` |

In `traverse.py`, **gap** is the time between two frame callbacks, **raf** is the browser's own timestamp and **main** is our work inside the frame. None of them is GPU time. The train position follows the clock, so a stall skips metres.

## Where the time goes

Open work is in the [performance issues](https://github.com/emiliarepo/ratikka/issues?q=is%3Aopen+label%3Aperformance).

Drawing calls inside Three.js take 34–39% of our work in a frame, simulation 17–25% and street life 9–20%.

**Rust and Wasm** gain little here. The [traffic comparison](region-traffic.md#rust-and-webassembly) ran 2.5 times as fast and saved 0.01 ms a frame. The simulation works on objects and maps, which copy badly. Look again only for typed-array loops on the main thread, such as vertex normals and tile panels.

## Known gaps

- Nobody has confirmed memory use, heat or a long journey on a physical phone. Startup and map crashes on iPhone are in [#719](https://github.com/emiliarepo/ratikka/issues/719), the crash during a ride in [#636](https://github.com/emiliarepo/ratikka/issues/636).
- The browser may omit GPU timers. Leave those frames out of GPU figures only.
- Comparing the Three.js renderer with Godot and Rust is in [renderers](renderers.md).
