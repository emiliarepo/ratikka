# Graphics

Use this when you change light, weather, reflections, trees or materials, or when something flickers. Frame cost and streaming are in [performance](performance.md). To take and check pictures, follow the [visual check skill](../.agents/skills/visual-check/SKILL.md).

## Add a graphics effect

1. Add a field to `Level` in [levels.ts](../src/render/levels.ts). Set it in every row. The first three steps use compact models. Steps 4, 5 and 6 are Balanced, High and Ultra in this guide.
2. Read `stage.level` when you draw. Only resources built once at startup use `initialLevel`. Touch screens start at step 2 and stop at 3. Computers start at 4 and stop at 6. A slow ride on a compact step can move down temporarily.
3. Compare both screen sizes with `python3 qa/turn.py browser .venv/bin/python -m qa.look STAGE --against OLD_WEB`. Add `--levels 2 2` to see the same step on both. See [visual checks](../.agents/skills/visual-check/SKILL.md) for the city and the pictures.

## Where things are

| Part | Code |
| --- | --- |
| Sky, clouds, water and its mirror | `src/render/daylight.ts`, `src/render/weather.ts`, `src/render/clouds.ts` |
| Sun, shade and showers | `src/render/lighting.ts`, `src/render/showers.ts` |
| Lit windows | `src/town/buildings/facade.ts` |
| The final pass: contact shade, sunbeams, bloom, lamps, lens | `src/render/optics` |
| Wet streets and tram glass | `src/render/rainlight` |
| Trees, seasons and grass | `src/town/flora` |
| Street reflections in windows on Ultra | `src/town/streets/furniture` |
| Shading of ordinary walls | `src/town/buildings/index.ts` |

## How the light works

- **Depth.** Depth is reversed and in floating point on every device. The card then skips hidden surfaces. In a browser without WebGPU and without `EXT_clip_control` it runs the other way, so ask `display.reversedDepthBuffer`. Copy the camera of a new picture of the city with `copyEye` and cull with `frustumOf`, both from `src/render/depth.ts`.
- **Tone.** High uses its own film curve instead of Three's neutral one, which turned blue shade into navy and night streets nearly black. `sky.u.film` holds its exposure, and zero means the neutral curve.
- **Sun shadows.** The detailed shadow map follows the camera in whole texels so edges do not crawl. A second map covers 920 m of buildings and bridges. It is redrawn after 48 m of travel or a visible change of sun angle, so it can be seconds old. Vehicles are left out of it for that reason, and distant trees cast nothing.
- **Contact shade.** It uses only what is on screen, within 2.15 m and 94 pixels, and fades from 42 to 105 m. There is no frame history, so camera cuts leave no trail.
- **Sky colours.** `src/render/daylight.ts` alone decides the colours of the sky, clouds and haze, in tables by the height of the sun in degrees, with one table for clear air, one for white nights and one for grey weather. Do not add colours by hour or season elsewhere. `rimmed` in `sky.ts` warms the side of the sun and puts a rose band opposite it. The dome, the haze, the sea and wet ground all call it, so they agree at the edge of the sky. Clear air adds its haze between 80 and 800 m, so the nearest streets keep their contrast. Only mist starts at the eye.
- **Sun and shade.** The second half of `daylight.ts` holds the strength and colour of the sun, the light of the shade and the exposure, by the height of the sun, for a clear and a closed sky. In clear weather above the low sun band, `streetSun` warms direct light, cools the shade and nearly doubles the ratio of sunlight to fill on High. Direct output keeps more of the even light to preserve wall colours. The bounce grid discounts sun reflected by the coarse paving map. Snow keeps its brighter bounce. Change that ratio there, not in `weather.ts`. Balanced uses the same sun and shade without the extra surface detail or film pass. Summer evenings keep the plain light as the sun drops. Below the horizon the same midnight sun angle drives the sky and the fill light. The bright side of the horizon lights walls through the bounce grid. The lamp clock still follows the height of the sun. The sky update takes the real `date` only while the game follows today. Otherwise each season has a typical day, so that pictures stay repeatable.
- **Daylight in streets.** The wall shader estimates the share of open sky from height above the pavement. Walls facing away from the sun receive warmer light near the lower storeys. When the street capture is off, a window near the eye traces the houses around it, and one farther away sees a row of five-storey houses 18 m across the street with the sky above them. This is a lighting approximation. Only Ultra traces the surrounding geometry. The ground shader reuses the contact channel in the edge grid for deeper shade at footprints and kerbs.
- **Low sun and overcast.** Sun height and wall direction control the warm band on upper storeys. Under cloud, the hemisphere gives more light from above and less from the street. The high clouds drift with the existing wind clock. A calendar date picks their patch of sky, and a fixed season always uses the same patch.
- **Contact on the street.** Nearby tiles batch lamp and parked car shadows together. The car patch follows the slope between the axles. Pedestrians carry a soft oval in their existing instance pool, which also moves it on the half step. These translucent shapes approximate contact on the ground even when direct shadows are off.
- **Air.** With WebGPU on High and Ultra, `optics/mist.ts` fills a coarse grid of the next 260 m with sunbeams and low mist. The glow around lamps comes from `optics/lamps.ts`, because a cell is wider than a lamp. Low mist comes with misty weather and a low sun, and lies within a few metres of sea level. The even haze of the city stays in the last pass, because the sky already has it. Other browsers and Balanced keep the beams of the shade pass. With WebGPU the edge of a shadow in the air is softer the further away the thing that throws it (`softSun` in `gpu/passes.ts`). A sharp one cuts the whole sky in two when the edge of a tower's shadow passes close to the eye, because most of the glow comes from the nearest 30 m.
- **Sky reflections.** On WebGPU, `sky-light.ts` draws a half-float panorama when the light changes, 256 × 128 on desktop and 128 × 64 on phones. The horizon, the band opposite the sun and its halo follow the sky. Snow brightens the lower hemisphere. Three reads one mip level by roughness for the specular lobe of standard materials. The directional light already supplies the sun itself. Diffuse light still comes from the hemisphere or the city grids.
- **Bounced light.** With WebGPU above step 3, `optics/bounce.ts` replaces the even light from above in the open air. Two grids of points around the eye hold the sky, sun and lamplight that arrive from each side, 2.5 m apart nearby and 10 m apart out to 320 m. Balanced has the far grid only and mixes it half and half with the even light, because its colour curve turns deep shade into navy. Points trace 32 rays over maps from above (`optics/above.ts`), which also hold the real colours of the ground and the walls, 4 m to a square. Below a bridge or canopy each face of a point keeps a minimum of warm service light, so that a long covered track stays visible even where no ray reaches daylight. Light bounces on from turn to turn, because each ray also reads what the points held before. After a jump, new maps and a first look from every point take about 16 pictures, one part in each, and the even light stands in until then. A big change of light also makes all points look again. A sixteenth of the near points and a thirty-second of the far ones have their turn in each picture. Twice as many looked no different in a street, on a square, under trees, at night and during a ride on line 12. Points stay at fixed places in the city, so moving the eye changes nothing it already sees. Vehicles neither block nor colour this light, and headlights are left out, so nothing trails behind a tram. Put `userData.open` on a new landmark that people can walk or ride under. Others count as solid down to the ground.
- **Temporal edges.** On WebGPU desktop High and Ultra the raw street view keeps the previous picture in half-float colour with signed camera-space depth in its fourth channel. The last camera projects the current surface back into that picture. On Ultra, up to twelve nearby moving bodies share a table. Tram and train sections come first, then cars, vans, buses and lorries on the local street network, nearest first. The depth point inside each box follows the translation of that body between pictures. A turning lorry uses one box for the whole vehicle. The same displacement drives the shutter blur. A new duty or a missed frame clears the previous position. A depth test rejects newly visible surfaces. The four neighbours and centre bound the colour the surface can keep. The glass, rain and bloom come afterwards. The first 1.2 metres, including the cab controls, use the current frame. Cuts, size changes and leaving High or Ultra for a lower step discard history.
- **The eye.** With bounced light on High, the exposure follows the light ahead over about two seconds, between 0.78 and 1.25 times. Stations and tunnels keep a fixed exposure.
- **Rain and snow.** `src/render/showers.ts` wraps two cubes of drops around the eye, 30 m and 84 m wide. High has 36,000 drops, Ultra 60,000, compact steps 9,000, and Balanced 2,800. `optics/cover.ts` draws roofs, bridges and stop shelters from straight above every 12 m, only in rain or snow, and drops below them do not show. With WebGPU, lamps light the drops around them. On steps 1 to 4, `src/render/wet-glass.ts` lays panes of clear glass with drops over the windows of the own car. High and Ultra bend the finished picture in each drop instead.
- **Lamps.** With WebGPU above step 3, `src/render/gpu/lamplight.ts` hands every lamp around the eye to all lit materials: street lamps, headlight beams, tail lamps, the windows of trams and the windows of shops, both generated ones and those with a real name on Kaisaniemenkatu and around it. Shops shut one by one between six and ten in the evening and keep a dim light on. Lamps are sorted into 8 m squares of the ground, 16 to a square, so a shader looks at only the few in reach. Wet ground also mirrors the 8 nearest lamps in line with the eye as long streaks, unless a house hides them. A full square keeps the lamps that are brightest there. On High the head of a street lamp is ten times brighter than white, and the bloom draws it as a star. The older pass still draws the round glow in the air around each lamp there, at half size, because the cells of the mist are too coarse for it. No lamp has its own shadow map. WebGL 2 keeps the older pass on High, which lights the ground from scene depth, up to 160 lamps within 150 m.
- **Lamps far away.** Single lamps fade between 120 and 180 m from the eye. From there `src/render/gpu/far-lamps.ts` takes over with two maps of the ground that hold the added light of street lamps and the height of the lamps: a near one with texels of 4 m, and a wide one with texels of 16 m that reaches 2.5 km. Far light is 2.6 times as strong as the falloff of a single lamp gives, so that streets read as lines from above. The change comes in evenly between 150 and 450 m. The foot of a wall takes the light of the street in front of it, and roofs above the lamps stay dark. The maps are added up again as the eye moves on or tiles change, 200 lamps to a frame, and only a jump does it all at once. Lamps on tiles without posts show as small dots (`optics/lamp-dots.ts`), which the haze of the weather hides. Windows, trams and headlights are not in the maps.
- **Where the lamps are.** `lamps.rc` lists every street lamp of the region, and `compiler/lamp_places.py` makes it from the finished tiles. Until it has loaded, only the streets of loaded tiles are lit. The lamps on the poles of the wires, as on Kruunuvuorensilta, are in no register. `buildSupports` tells where their heads are.
- **Tunnels.** A crossing above the eye fades rain and lets the eye adapt to the dark. The bright exit keeps its exposure.
- **Clouds.** With WebGPU on High and Ultra, `src/render/clouds.ts` walks through a layer of cloud from 950 m up, 96 steps to a view, with five more towards the sun. It draws a picture of the whole sky, 1280 texels square, an eightieth in each frame. Finished pictures fade into each other, and each moves with the wind until it is replaced, so the drift stays steady in time-lapse. A new weather draws the sky in one go. The pictures hold how much sun and sky each cloud gets, not its colour, so `sky.ts` colours old and new pictures by the same light. A map of 9 km shows where clouds hide the sun, and the last pass takes that sun from whatever no house shades already. Bounced light does not know of it. Elsewhere the sky has the older clouds of six layers, and cover dims the sun everywhere at once.

## A day in a minute

`src/scene/hours` flies the camera out of the player's window, lets 24 hours pass and brings it back. `Day` is a camera like that of photo mode, so the journey stands still.

- Nothing in it may change the session. Vehicles near the street follow a copy, `hours.shown`, which inherits from the session. `python3 qa/turn.py browser .venv/bin/python -m qa.ride STAGE day-saloon` films it at a fixed step and prints `home`, how far the last picture is from the seat. It has to be zero.
- `pace.ts` owns time. Whatever moves with the day (sun, clouds, sea, timetable) reads it and is back where it was at the end. The clouds and the timetable go back a day at 03:42, when hardly anything runs.
- `core/exposure.ts` keeps the light of vehicles in places 12 m apart along the tracks. Each place holds the share of the time for which a vehicle covered it, so the light is the same at 15 and 60 Hz, a tram that waits is bright, and one that runs is a thin streak. Lines on the same track share places.
- `render/trails.ts` draws them as ribbons that are never thinner than a pixel and pay for that with their strength. Houses hide most streets from above, so a second, softer layer without a depth test lets the glow of a street rise over the roofs. Cars are a stream of light on every busy road, by the hourly traffic of `life/traffic/flow/day.ts`. `roads.ts` leads each stream straight on across the crossings.
- `way.ts` chooses the view by rule from any seat: out of the nearest free window, up where the street is open, then up to 1.2 km back so that the busiest lines run towards the sea with the player's own place in the middle. `city.heart` keeps the streets around the seat loaded meanwhile. Nothing streams during the flight, and the way home is ready. On steps that draw fewer houses whole, and on phones, the camera stays lower and nearer (`roomFor`).
- `SkyTime.over` is a look over the whole city. It thins the air, takes in more light of windows and street lamps at night, and shows a dot for every lamp, because the posts are too thin from up there.
- A clear day gets the clouds of fair weather from `fairSky`, which grow in the forenoon and thin out at night. Every other weather stays as it is.
- Every window lights and goes dark at a time of its own, from the tables in `render/lit-windows.ts`. The street uses the same times, so what is lit from above is lit from the pavement.

## Lens effects on High

`src/render/optics/cinema.ts` owns glare, rain beads and motion blur.

- Glare reads the visible part of the solar disc into one pixel. It fades with a 55 ms time constant and resets on camera cuts or fast turns.
- Motion blur uses a fixed 1/80 s shutter, so 15 and 60 Hz look the same. It is off on foot, in follow cameras and with reduced motion. Opaque mapped signs and displays write 2 in the fourth channel of the HDR image. Coverage ends at 1 and visible points have negative camera-space depth. Both temporal accumulation and the shutter skip these signs, including samples taken along the shutter path.
- Rain beads are placed in metres on the glass and stay put when you turn your head. Each wiper clears what its own mesh sweeps. A new wiper needs its kind in both `unwiped()` and `follow()`.
- `glass.ts` holds everything that is true of any window. Two panes mirror a seventh of the light straight on and all of it along the wall. Each casement leans a little, and old glass is wavy. A room has a few hundredths of the light outside, so it is dark by day. `lampShare` is the one number that brings its lamps out as the street gets dark. Never make a window brighter in any other way.
- `masonry.ts` holds what walls are made of on High and Ultra: granite, plaster, concrete and the joints between stones. A `Face` gives the change of the paint, the lean of the surface and its roughness. Show a joint, a ledge or a pier with its lean and with the sun it shuts out, never with a dark line. Contact shade under a ledge stays below a half.
- Every detail of a wall must end in its own mean before it is smaller than a pixel. Grains fade in `clear`, joints use the box filter in `cut`, and windows the one in `repeated`. `tests/masonry.test.mts` checks both filters.
- Dirt has a cause: spray and salt in the lowest metre, soot under eaves and at the ends of sills, algae on the north side.
- On desktop High and Ultra, `facade.ts` traces a view through the sash to the first side, floor, ceiling or back wall of a room. Lights, curtains and blinds belong to the bay. Shop interiors have their own fittings. Simpler steps skip this room geometry and the extended wall table. Crossing that boundary rebuilds the walls. A basement can put the first band of stone above storey zero, so count from the local ground line. Sills, the cornice at the eaves and the edges of windows block only the sun, through `sunShare`, so a wall already in the shade gets no second shadow.
- The depth fades out between 95 and 138 m, before it switches off at 140 m, so nothing pops.
- Houses built before 1940 get a deep cornice. `houseInfo.y` holds the seed, plus 256 for a house on its own ground line, 512 for one whose ground line is only drawn, and 1024 for an old one.
- Just before the window cells of a wall, `houseInfo`'s table holds the size of a bay and a storey. Taken from the change across a pixel instead, it is too rough: the bars of deep windows get jagged edges, and the goods in a shop window break into dots.
- After the window cells of a wall, `houseInfo`'s table holds the ground line and then the eaves, 4 bytes a bay each. The survey cuts fronts into pieces and few of them end at a whole number of storeys, so a cornice hangs from that height. Gables, wooden houses and pieces with more wall above them have none.
- The granite at the foot of a wall has level courses. It ends at doors and shop windows.
- The rooms behind shop windows are drawings in `shopfronts/room.ts`. Every solid shape there gets its light and dark side from one place, so draw flat colours. People stand in the second row, only in open shops, and not on phones.

## Reflections

Wet ground mirrors one level plane at the height under the eye. Tram glass mirrors one plane at the nearer side of the nearest tram. Both leave out the surface that receives them. The module adds code to existing materials at named points, so if you reshape a terrain or glass shader, keep those points or the patch is skipped.

Ultra's window reflections draw the street along six axes into one flat texture and refresh two views a frame. Writing the faces of a cube texture instead took about 30 ms a frame in Chrome on an M1 Max.

The sea uses the existing slope texture for wind waves and, on desktop, a second swell crossing them. The displacement of the reflected image depends on the distance from the water to the reflected object. A bridge support should meet its reflection at the waterline in calm and rough weather.

On High, the Metro platform projects the reflected eye ray onto the side of each nearby train. The two end car centres determine the side plane and the length. The window band is approximate. At Helsinki Central, the upper openings of the long hall feed both the sunlight on the floor and the reflected window image. The wayfinding signs keep their own unlit material.

## Trees

Trees near the camera are full models, middle ones are three slices that face the eye and distant ones are a single picture. The city decides again after 34 m of movement, so full trees stay close even while a tile is loaded. Seasons change the leaves, and winter removes the grass blades. The compiler maps tree genera from the city register to the nearest model. All tree artwork is drawn by our own code.

On desktop High and Ultra `flora.detail` paints the same picture again with single leaves and forked twigs, so it takes no more memory or triangles. Broadleaf leaders fork from lower branches, with the original endpoints and the same clearance around passing trams. Snow rests on the upper faces of boughs. Leaves in the shade take green light from the leaves around them, most towards the sun. With multisampling their edges fill a share of the samples of a pixel (alpha to coverage), because a twig thinner than a pixel is otherwise there in one frame and gone in the next. Making far twigs thicker instead made crowns heavy and did not calm them. The picture's alpha still has to say "foliage" to the lamp pass, so a constant in the blending writes it. The other levels have a shader without any of this, because it took about a millisecond a frame among trees.


On desktop, snow uses the road wear mask for compressed grooves and banks. Footprints are procedural marks fixed to the pavement and crossing surfaces. They do not track individual walkers. Diffuse sky and direct sun light the same snow surface.

## Scanned ground

Where the level enables scans, paved ground and walls take their grain and relief from [scans](sources.md#scanned-materials). `src/render/materials.ts` owns them.

- **Loading.** `loadScans` fetches 3.09 MB after the first picture. WebGPU steps 2 through 4 fetch 0.84 MB and upload one array per frame. The six 512 px colour and 256 px slope layers take 2,621,760 bytes in BC7 including mipmaps, plus 524,288 bytes for wheel and foot traffic. These figures exclude driver overhead. Until then, and wherever the fetch fails, the `scanned` uniform is 0 and the drawn ground shows. Materials that use the scans go through `steady(material, scanned)`, or parked ones keep the old look.
- **Walls.** Brick, plaster and the stone base use height for roughness and damp patches. The slopes bend the normal in the plane of the wall. Window reveals and cornices interrupt the relief. On compact steps, scan reads end at 80 m for walls and 53 m for ground.
- **Packing.** `colour.ktx2` holds colour and height (roughness on galvanized steel), `slope.ktx2` the slope in two channels. ETC1S ruins fine slopes, so those use UASTC at half the size.
- **Colour.** A scan gives only grain: every layer averages .30 linear, and the city's own swatch sets the tone.
- **Repeats.** `setts` blends two shifted samples by height along a slow pattern. Slabs pick one of the 36 scanned slabs for each slab of the city. Every scan lies slightly askew to the tiles.
- **Gradients.** Take `dFdx` and `dFdy` before any branch and pass them to `scan`. Inside a branch they are undefined and the edges of tiles show.
- **Rain.** The height channel and the joints set the water line on paving. Only the part above water bends the reflected street by the slope of each stone. A uniform array holds the palette to leave a texture slot for the environment.
- **Paint.** `markSetts` marks paint that lies on setts by setting its blue to 0, and `src/town/streets/paint.ts` puts the blue back. Such paint wears off high stones and skips the joints.
- **Snow.** Ground and paint share `snowCover`, so a line never lies on top of the snow. Pavements are a trodden sheet, about 90% white. Carriageways keep a layer between the wheels. A 128 m map follows the camera in whole metres. It uses the same lane widths as road paint and leaves out decks. The ruts fade into an even layer before the map ends.

## Flicker

Two faces in the same place fight for the same pixels, and which one wins changes as the camera moves. Fix the geometry. Do not hide it with a depth offset or a draw order.

- Give every opaque face one owner. Trim the other face, or leave a real gap.
- One millimetre is not a gap. At 46 m one depth step is about 1.9 mm, and a stop plate 1 mm in front of its carrier flickered. The plate now fills a hole in its frame.
- Keep parts that move separately in separate batches.
- Text needs mipmaps and anisotropy.
- Distant models and survey shells of the same building must never draw together.

| Look for | Command |
| --- | --- |
| Overlapping faces inside models | `node qa/overlaps.mjs`, `node qa/coplanar.mjs` |
| Two colours in one place on a vehicle, also in CI (`tests/flush.test.mts`) | `node qa/flush.mjs m300 artic` |
| Depth ties along a route or in stations | `.venv/bin/python qa/depth_ties.py`, `qa/station_depth.py` |
| Light that jumps on moving vehicles and people | `.venv/bin/python -m qa.moving_flicker CITY` |
| Pixels that change while the camera creeps | `.venv/bin/python qa/temporal_flicker.py`, `qa/city_flicker.py` |

A tie in these reports can be hidden or intended. Confirm it in motion before you change anything. Software rendering on GitHub does not show the same ties as a real GPU.

## People

People everywhere come from [`life/people/body`](../src/life/people/body/figure.ts).

- **Who.** `look.ts` turns the id of a person into age, height, build, skin, face, hair and clothes. The clothes have their own dice and follow the season, so the same id keeps the same face.
- **Body.** `figure.ts` and `head.ts` make one closed mesh per person in code. `pose.ts` bends it with 27 bones. Knees, elbows, hips, shoulders, waist and neck have a bone at half the bend, which keeps their thickness.
- **Detail.** The nearest 10 people within 5 m get 6,300 triangles on average, the next 26 within 24 m get 2,300, and everybody else gets 930. On compact steps it is 3 and 10, in smaller meshes. A new scene starts with plain bodies and gets its details in the next updates. After that one body is built per update, the closest first.
- **Clothes over clothes.** Two layers of cloth never bend quite alike, so what lies under other clothes is not made: trousers and legs start 3 to 6 cm above the hem that covers them. Skirts, dresses and long coats hang from the leg that is furthest forward in front and from the one furthest back behind, through the four `drape` bones in `clay.ts`. `node qa/clothes.mjs` poses every outfit at every level of detail and counts what comes through.
- **Drawing.** `skin.ts` holds all the shader code. People at one level of detail share a mesh, and each has one row of a texture with place and bones. Bicycles, phones and caps are instanced.
- **Aids.** `aidOf` in `aid.ts` gives some old people a walking stick, and some people on street walks a pram or a wheelchair. Street walks have no stairs. `life/walkers/wheels.ts` holds the way of a pram and a wheelchair through the middle door of a tram to the free bay across from it. It is drawing only, so the timetable never waits for them. In a Valmet the bay is where the three folding seats are. They are up, and nobody can choose them, in the trams where none of the three is taken (`foldedUp` in `vehicles/valmet/interior.ts`). The other Valmets take no wheels. In the Metro, `life/metro-exchange/wheels.ts` does the same at one door of the front car and one of the rear car, on every platform with room beside those doors. In commuter trains, `life/walkers/train-wheels.ts` does it at the inner door of the third car, beside the accessible toilet. Both share `life/walkers/rollers.ts`. Long-distance trains have steps and take nobody with wheels. Other people in stations only get sticks or nothing. Old people and small children walk slower.
- **On the street.** Nobody comes or goes in the picture within 88 m, unless a house hides the place. People who are in view keep their place in the budget, their errand and their company, and only a jump of the camera changes the street at once. Strangers look 3.6 s ahead: they pass each other and the player at the side with the most room, slow down behind somebody slower, and wait where there is no room (`life/walkers/manners.ts`). Their speed and direction come from the way they really moved, so feet do not slide. About one in five adults walks with somebody.
- **Metro.** Platforms, doors, trains and scenes share one crowd, `metro-crowd/bodies.ts`, under an even light. A scene gives the points of the hands in metres for somebody of 1.76 m, and `metro-crowd/rig.ts` draws what they hold.
- **Encounters.** `life/encounters/company.ts` holds the cast of all scenes. A role keeps its id, so it is the same person every time. Things in hand were made for shoulders at 1.24 m, and `fitted` scales them to the person. `Dress` in `people/index.ts` lists gowns, suits, overalls, kits and vests, and `worn` puts something on the head.
- **Room for a scene.** `keepClear` in `clear.ts` hides bystanders, for example in the lane of the curling exit.

`python -m qa.lineup` draws a row of people without a city in a few seconds. `python -m qa.people STAGE` takes pictures in a tram, in an I train and at a stop.

## Sun shadows

The sun map has two layers, in `src/render/shadows.ts`. Buildings, trees and other still things are redrawn every few frames. Whatever moves is drawn into a copy of that map every frame. One texel of the 1024 map on compact steps is 15 cm wide. Its soft edge calms the walls of moving trams, and is narrower on level ground that stands still, or a person would cast no visible shadow. A moving body that looks up its shadow from an earlier frame flickers, so add the group of anything that moves and casts a shadow to `stage.shadows.moving`.

Compact steps update cars and people in every second frame. `src/life/people/glide.ts` moves what is drawn in the frame between, so nothing on the street should be drawn from an update alone.

## Checks

`.venv/bin/python -m qa.immersion STAGE` takes the High and Ultra review views. Add `--against OLD_WEB` to alternate timings with another build, and `--motion` for shimmer on line 12. Look at day, dusk, night, rain and snow, and at step 2 as well as High.

Ask the graphics card through [`qa/graphics.py`](../qa/graphics.py), not through a WebGL context. `install(page)` gives a page `graphics` with pixels, counts of draws and shaders, graphics time and a lost device, on WebGPU and on the WebGL 2 fallback alike. `kit(page, url)` opens an empty page for a check without the city. Add `?webgl` to an address to test the fallback. Errors and the size of the picture are in `stage.gl`. An older build to compare with has to use the same renderer, so take one from after the move to WebGPU.

## Known limits

- On steps 1 to 4 and WebGL 2, clouds cast no local shadows and look flat near the horizon. In rain and snow they close into one deck with soft light and dark patches.
- Thin wires and fine leaves can shimmer, also at the edge of the shadow map.
- Wet ground on a slope or a raised deck mirrors the wrong strip of sky or looks dry. The wet square looks too glossy under trees.
- Reflections leave out most people, cars and some landmarks. The mirrored bridge breaks up on rough water.
- Tree-lined streets are very dark at midnight.
- Bounced light can leak through a wall that is thinner than the grid, and shelters at stops do not shade it.
- Glass without depth uses the depth of whatever is behind it.
