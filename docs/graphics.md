# Graphics

Use this when you change light, weather, reflections, trees or materials, or when something flickers. Frame cost and streaming are in [performance](performance.md). To take and check pictures, follow the [visual check skill](../.agents/skills/visual-check/SKILL.md).

## Quality levels

The settings are Light, Balanced, High and Ultra. `settings.quality` is 0, 1 or 2. Ultra keeps 2 and also sets `settings.ultra`, so code that asks for High still gets it. Touch devices start at Light.

| | Light | Balanced | High | Ultra |
| --- | --- | --- | --- | --- |
| Drawing | Direct | High dynamic range pass, 4× MSAA | The same | Up to 8.3 megapixels at twice the CSS resolution |
| Contact shade and light in the air | Off | A third of the resolution | Half | Half, over longer distances |
| Reflections in wet streets | Sky colour only | 288 × 162, every fourth frame | 384 × 216, every third | 1280 × 720, every moving frame |
| Film curve, lens, rain beads, weathered walls | No | No | Yes | Yes |
| Real grass blades, single leaves, windows that mirror the street | No | No | No | Yes |

A device without floating point colour or 4× MSAA falls back to direct drawing. The title and the sunset poster skip the High look on purpose. Expect Ultra to need two to three times the GPU time of High in the centre. On an M1 Max at 2880 × 1800 it took 43 ms in a noon cab and 54 ms on a rainy night street. The owner accepts 15 to 20 frames a second there. Keep the cost of new effects off Light and phones.

### Phones

A phone has no memory for the final pass, so its shaders do part of that work themselves:

- [`film.ts`](../src/render/film.ts) gives them the film curve of High, and `src/render/lighting.ts` the light balance of High.
- [`lamplight.ts`](../src/render/lamplight.ts) draws the pools of all lamps from above into one map of 256 × 256. The ground, walls, road paint and street furniture look their light up in it. A new street material takes part through `lampLit`. Stops and their platforms do too. People, animals, cars and street scenes take it through `streetLight`. Right under a lamp it lights little more than heads and shoulders, as a real lamp does; whoever sits in a tram or stands in a Metro station does not.
- In rain at night, the ground, platforms and the Pasila bridge mirror the six strongest lamps ahead as long streaks. It is the shader of High, fed with a few numbers in place of a texture. The glow around each lamp also widens in the wet air.
- **Farther off** that map ends, about 110 m ahead of the eye, and the maps of the far lamps below take over with the same pools, so nothing switches on or off as the tram gets near. On phones the near one of those has texels of 2.5 m and reaches 400 m. Lamps count from the moment their tile is loaded, not only while their posts are drawn.
- Sun shadows are on. People, animals and near cars cast them too, because whatever moves is drawn into the map every frame. Trees far enough away to be one card cast the shadow of a card that faces the sun. Fill light is lower, because nothing darkens the corners.
- **Light from the ground.** Only High works out the light that sunny ground throws back. On a phone the fill light from below is 2.7 to 3 times as strong in sunshine instead. Without it the shaded side of a tram is brown rather than yellow.
- **Glass.** A phone has no picture of the street to mirror. Under the sky, its panes mirror plain dark house fronts, because glass that mirrors only sky turns milky. Tram windows also let more of the inside through.
- **Rain.** The drops take their light from the map of the lamps, through `lampAir`. At night the wet air turns the sky greyer, and wet ground mirrors a little more of it.
- [`cadence.ts`](../src/render/cadence.ts) starts at twice the pixels of before and goes up to three times as many while the ride holds about 60 frames a second. It falls back within a second. A step that fails twice is over for the session.

All of it hangs on the sun shadows setting. Without them a phone keeps the earlier drawing size and road pattern. `steady.ts` leaves the shadows out below 27 frames a second. If that happens more than once, the next start leaves them out from the beginning, until a new version. A session that ends in a crash does the same.

`PYTHONPATH=.:qa .venv/bin/python -m qa.phone_views STAGE` takes the pictures of a phone at fixed places. `--web` takes another build and `--look old` the earlier settings.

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
- **Contact shade.** It uses only what is on screen, within 1.45 m and 78 pixels, and fades from 42 to 105 m. There is no frame history, so camera cuts leave no trail.
- **Sky colours.** `src/render/daylight.ts` alone decides the colours of the sky, clouds and haze, in tables by the height of the sun in degrees, with one table for clear air, one for white nights and one for grey weather. Do not add colours by hour or season elsewhere. `rimmed` in `sky.ts` warms the side of the sun and puts a rose band opposite it. The dome, the haze, the sea and wet ground all call it, so they agree at the edge of the sky. Clear air adds its haze between 80 and 800 m, so the nearest streets keep their contrast. Only mist starts at the eye.
- **Sun and shade.** The second half of `daylight.ts` holds the strength and colour of the sun, the light of the shade and the exposure, by the height of the sun, for a clear and a closed sky. In clear weather above the low sun band, `streetSun` warms direct light, cools the shade and nearly doubles the ratio of sunlight to fill on High. Direct output keeps more of the even light to preserve wall colours. The bounce grid discounts sun reflected by the coarse paving map. Snow keeps its brighter bounce. Change that ratio there, not in `weather.ts`. Balanced uses the same sun and shade on computers without the extra surface detail or film pass. Summer evenings keep the plain light as the sun drops. Below the horizon the same midnight sun angle drives the sky and the fill light. The bright side of the horizon lights walls through the bounce grid. The lamp clock still follows the height of the sun. The sky update takes the real `date` only while the game follows today. Otherwise each season has a typical day, so that pictures stay repeatable.
- **Air.** With WebGPU on High and Ultra, `optics/mist.ts` fills a coarse grid of the next 260 m with sunbeams and low mist. The glow around lamps comes from `optics/lamps.ts`, because a cell is wider than a lamp. Low mist comes with misty weather and a low sun, and lies within a few metres of sea level. The even haze of the city stays in the last pass, because the sky already has it. Other browsers and Medium keep the beams of the shade pass. With WebGPU the edge of a shadow in the air is softer the further away the thing that throws it (`softSun` in `gpu/passes.ts`). A sharp one cuts the whole sky in two when the edge of a tower's shadow passes close to the eye, because most of the glow comes from the nearest 30 m.
- **Sky reflections.** On WebGPU, `sky-light.ts` draws a 256 × 128 half-float panorama when the light changes. The horizon, the band opposite the sun and its halo follow the sky. Snow brightens the lower hemisphere. Three reads one mip level by roughness for the specular lobe of standard materials. The directional light already supplies the sun itself. Diffuse light still comes from the hemisphere or the city grids.
- **Bounced light.** With WebGPU on a computer, `optics/bounce.ts` replaces the even light from above in the open air. Two grids of points around the eye hold the sky, sun and lamplight that arrive from each side, 2.5 m apart nearby and 10 m apart out to 320 m. Medium has the far grid only and mixes it half and half with the even light, because its colour curve turns deep shade into navy. Points trace 32 rays over maps from above (`optics/above.ts`), which also hold the real colours of the ground and the walls, 4 m to a square. Below a bridge or canopy each face of a point keeps a minimum of warm service light, so that a long covered track stays visible even where no ray reaches daylight. Light bounces on from turn to turn, because each ray also reads what the points held before. After a jump, new maps and a first look from every point take about 16 pictures, one part in each, and the even light stands in until then. A big change of light also makes all points look again. A sixteenth of the near points and a thirty-second of the far ones have their turn in each picture. Twice as many looked no different in a street, on a square, under trees, at night and during a ride on line 12. Points stay at fixed places in the city, so moving the eye changes nothing it already sees. Vehicles neither block nor colour this light, and headlights are left out, so nothing trails behind a tram. Put `userData.open` on a new landmark that people can walk or ride under. Others count as solid down to the ground.
- **Temporal edges.** On WebGPU Ultra the raw street view keeps the previous picture in half-float colour with distance in its fourth channel. The last camera projects the current surface back into that picture. For up to twelve nearby moving tram or train sections, the depth point inside the body follows the displacement of its section between pictures. The same displacement drives the shutter blur. A new duty or a missed frame clears the previous position. A depth test rejects newly visible surfaces. The four neighbours and centre bound the colour the surface can keep. The glass, rain and bloom come afterwards. Cuts, size changes and leaving Ultra discard history.
- **The eye.** With bounced light on High, the exposure follows the light ahead over about two seconds, between 0.78 and 1.25 times. Stations and tunnels keep a fixed exposure.
- **Rain and snow.** `src/render/showers.ts` wraps two cubes of drops around the eye, 30 m and 84 m wide. High has 36,000 drops, Ultra 60,000, phones 9,000, and Medium and Light 2,800. `optics/cover.ts` draws roofs, bridges and stop shelters from straight above every 12 m, only in rain or snow, and drops below them do not show. With WebGPU, lamps light the drops around them. On phones, Medium and Light, `src/render/wet-glass.ts` lays panes of clear glass with drops over the windows of the own car. High and Ultra bend the finished picture in each drop instead.
- **Lamps.** With WebGPU on a computer, `src/render/gpu/lamplight.ts` hands every lamp around the eye to all lit materials: street lamps, headlight beams, tail lamps, the windows of trams and the windows of shops, both generated ones and those with a real name on Kaisaniemenkatu and around it. Shops shut one by one between six and ten in the evening and keep a dim light on. Lamps are sorted into 8 m squares of the ground, 16 to a square, so a shader looks at only the few in reach. Wet ground also mirrors the 8 nearest lamps in line with the eye as long streaks, unless a house hides them. A full square keeps the lamps that are brightest there. On High the head of a street lamp is ten times brighter than white, and the bloom draws it as a star. The older pass still draws the round glow in the air around each lamp there, at half size, because the cells of the mist are too coarse for it. No lamp has its own shadow map. Phones and WebGL 2 keep the older pass on High, which lights the ground from scene depth, up to 160 lamps within 150 m.
- **Lamps far away.** Single lamps fade between 120 and 180 m from the eye. From there `src/render/gpu/far-lamps.ts` takes over with two maps of the ground that hold the added light of street lamps and the height of the lamps: a near one with texels of 4 m, and a wide one with texels of 16 m that reaches 2.5 km. Far light is 2.6 times as strong as the falloff of a single lamp gives, so that streets read as lines from above. The change comes in evenly between 150 and 450 m. The foot of a wall takes the light of the street in front of it, and roofs above the lamps stay dark. The maps are added up again as the eye moves on or tiles change, 200 lamps to a frame, and only a jump does it all at once. Lamps on tiles without posts show as small dots (`optics/lamp-dots.ts`), which the haze of the weather hides. Windows, trams and headlights are not in the maps.
- **Where the lamps are.** `lamps.rc` lists every street lamp of the region, and `compiler/lamp_places.py` makes it from the finished tiles. Until it has loaded, only the streets of loaded tiles are lit. The lamps on the poles of the wires, as on Kruunuvuorensilta, are in no register. `buildSupports` tells where their heads are.
- **Tunnels.** A crossing above the eye fades rain and lets the eye adapt to the dark. The bright exit keeps its exposure.
- **Clouds.** With WebGPU on High and Ultra, `src/render/clouds.ts` walks through a layer of cloud from 950 m up, 96 steps to a view, with five more towards the sun. It draws a picture of the whole sky, 1280 texels square, an eightieth in each frame. Finished pictures fade into each other, and each moves with the wind until it is replaced, so the drift stays steady in time-lapse. A new weather draws the sky in one go. The pictures hold how much sun and sky each cloud gets, not its colour, so `sky.ts` colours old and new pictures by the same light. A map of 9 km shows where clouds hide the sun, and the last pass takes that sun from whatever no house shades already. Bounced light does not know of it. Elsewhere the sky has the older clouds of six layers, and cover dims the sun everywhere at once.

## Lens effects on High

`src/render/optics/cinema.ts` owns glare, rain beads and motion blur.

- Glare reads the visible part of the solar disc into one pixel. It fades with a 55 ms time constant and resets on camera cuts or fast turns.
- Motion blur uses a fixed 1/80 s shutter, so 15 and 60 Hz look the same. It is off on foot, in follow cameras and with reduced motion.
- Rain beads are placed in metres on the glass and stay put when you turn your head. Each wiper clears what its own mesh sweeps. A new wiper needs its kind in both `unwiped()` and `follow()`.
- Weathering on walls is noise in metres along the wall, so it needs no texture, and each octave fades before it reaches pixel size.
- `facade.ts` paints the depth of walls on Ultra. High, Medium, Light and phones have a shader and a table of windows without any of it, so they pay nothing. A tile is built with one or the other, and builds its walls again when Ultra goes on or off. Windows sit 24 cm into the wall and shop windows 30 cm. Sills, the cornice at the eaves and the edges of windows block only the sun, through `sunShare`, so a wall already in the shade gets no second shadow.
- The depth fades out between 95 and 138 m, before it switches off at 140 m, so nothing pops.
- Houses built before 1940 get a deep cornice. `houseInfo.y` holds the seed, plus 256 for a house on its own ground line, 512 for one whose ground line is only drawn, and 1024 for an old one.
- Just before the window cells of a wall, `houseInfo`'s table holds the size of a bay and a storey. Taken from the change across a pixel instead, it is too rough: the bars of deep windows get jagged edges, and the goods in a shop window break into dots.
- After the window cells of a wall, `houseInfo`'s table holds the ground line and then the eaves, 4 bytes a bay each. The survey cuts fronts into pieces and few of them end at a whole number of storeys, so a cornice hangs from that height. Gables, wooden houses and pieces with more wall above them have none.
- The granite at the foot of a wall has level courses. It ends at doors and shop windows.

## Reflections

Wet ground mirrors one level plane at the height under the eye. Tram glass mirrors one plane at the nearer side of the nearest tram. Both leave out the surface that receives them. The module adds code to existing materials at named points, so if you reshape a terrain or glass shader, keep those points or the patch is skipped.

Ultra's window reflections draw the street along six axes into one flat texture and refresh two views a frame. Writing the faces of a cube texture instead took about 30 ms a frame in Chrome on an M1 Max.

## Trees

Trees near the camera are full models, middle ones are three slices that face the eye and distant ones are a single picture. The city decides again after 34 m of movement, so full trees stay close even while a tile is loaded. Seasons change the leaves, and winter removes the grass blades. The compiler maps tree genera from the city register to the nearest model. All tree artwork is drawn by our own code.

On Ultra `flora.detail` paints the same picture again with single leaves and forked twigs, so it takes no more memory or triangles. Leaves in the shade take green light from the leaves around them, most towards the sun. Their edges fill a share of the four samples of a pixel (alpha to coverage), because a twig thinner than a pixel is otherwise there in one frame and gone in the next. Making far twigs thicker instead made crowns heavy and did not calm them. The picture's alpha still has to say "foliage" to the lamp pass, so a constant in the blending writes it. The other levels have a shader without any of this, because it took about a millisecond a frame among trees.


## Scanned ground

On WebGPU phones, Balanced desktops and higher settings, paved ground and walls take their grain and relief from [scans](sources.md#scanned-materials). `src/render/materials.ts` owns them.

- **Loading.** `loadScans` fetches 3.3 MB after the first picture. Phones and Balanced fetch 0.76 MB and upload one array per frame. The five 512 px colour and 256 px slope layers take 2,184,800 bytes in BC7 including mipmaps, plus 262,144 bytes for wheel tracks. These figures exclude driver overhead. Until then, and wherever the fetch fails, the `scanned` uniform is 0 and the drawn ground shows. Materials that use the scans go through `steady(material, scanned)`, or parked ones keep the old look.
- **Packing.** `colour.ktx2` holds colour and height, `slope.ktx2` the slope in two channels. ETC1S ruins fine slopes, so those use UASTC at half the size.
- **Colour.** A scan gives only grain: every layer averages .30 linear, and the city's own swatch sets the tone.
- **Repeats.** `setts` blends two shifted samples by height along a slow pattern. Slabs pick one of the 36 scanned slabs for each slab of the city. Every scan lies slightly askew to the tiles.
- **Gradients.** Take `dFdx` and `dFdy` before any branch and pass them to `scan`. Inside a branch they are undefined and the edges of tiles show.
- **Walls.** Brick, plaster and the stone base use height for roughness and damp patches. The slopes bend the normal in the plane of the wall. Window reveals and cornices interrupt the relief. On Light, scan reads end at 42 m for walls and 53 m for ground.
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
- **Detail.** The nearest 10 people within 5 m get 6,300 triangles on average, the next 26 within 24 m get 2,300, and everybody else gets 930. On phones and Light it is 3 and 10, in smaller meshes. A new scene starts with plain bodies and gets its details in the next updates. After that one body is built per update, the closest first.
- **Clothes over clothes.** Two layers of cloth never bend quite alike, so what lies under other clothes is not made: trousers and legs start 3 to 6 cm above the hem that covers them. Skirts, dresses and long coats hang from the leg that is furthest forward in front and from the one furthest back behind, through the four `drape` bones in `clay.ts`. `node qa/clothes.mjs` poses every outfit at every level of detail and counts what comes through.
- **Drawing.** `skin.ts` holds all the shader code. People at one level of detail share a mesh, and each has one row of a texture with place and bones. Bicycles, phones and caps are instanced.
- **Aids.** `aidOf` in `aid.ts` gives some old people a walking stick, and some people on street walks a pram or a wheelchair. Street walks have no stairs. `life/walkers/wheels.ts` holds the way of a pram and a wheelchair through the middle door of a tram to the free bay across from it. It is drawing only, so the timetable never waits for them. In a Valmet the bay is where the three folding seats are. They are up, and nobody can choose them, in the trams where none of the three is taken (`foldedUp` in `vehicles/valmet/interior.ts`). The other Valmets take no wheels. In the Metro, `life/metro-exchange/wheels.ts` does the same at one door of the front car and one of the rear car, on every platform with room beside those doors. In commuter trains, `life/walkers/train-wheels.ts` does it at the inner door of the third car, beside the accessible toilet. Both share `life/walkers/rollers.ts`. Long-distance trains have steps and take nobody with wheels. Other people in stations only get sticks or nothing. Old people and small children walk slower.
- **Metro.** Platforms, doors, trains and scenes share one crowd, `metro-crowd/bodies.ts`, under an even light. A scene gives the points of the hands in metres for somebody of 1.76 m, and `metro-crowd/rig.ts` draws what they hold.
- **Encounters.** `life/encounters/company.ts` holds the cast of all scenes. A role keeps its id, so it is the same person every time. Things in hand were made for shoulders at 1.24 m, and `fitted` scales them to the person. `Dress` in `people/index.ts` lists gowns, suits, overalls, kits and vests, and `worn` puts something on the head.
- **Room for a scene.** `keepClear` in `clear.ts` hides bystanders, for example in the lane of the curling exit.

`python -m qa.lineup` draws a row of people without a city in a few seconds. `python -m qa.people STAGE` takes pictures in a tram, in an I train and at a stop.

## Sun shadows

The sun map has two layers, in `src/render/shadows.ts`. Buildings, trees and other still things are redrawn every few frames. Whatever moves is drawn into a copy of that map every frame. One texel of the 1024 map of phones is 15 cm wide. Its soft edge calms the walls of moving trams, and is narrower on level ground that stands still, or a person would cast no visible shadow. A moving body that looks up its shadow from an earlier frame flickers, so add the group of anything that moves and casts a shadow to `stage.shadows.moving`.

Light and phones update cars and people in every second frame. `src/life/people/glide.ts` moves what is drawn in the frame between, so nothing on the street should be drawn from an update alone.

## Checks

`.venv/bin/python -m qa.immersion STAGE` takes the High and Ultra review views. Add `--against OLD_WEB` to alternate timings with another build, and `--motion` for shimmer on line 12. Look at day, dusk, night, rain and snow, and at Light as well as High.

Ask the graphics card through [`qa/graphics.py`](../qa/graphics.py), not through a WebGL context. `install(page)` gives a page `graphics` with pixels, counts of draws and shaders, graphics time and a lost device, on WebGPU and on the WebGL 2 fallback alike. `kit(page, url)` opens an empty page for a check without the city. Add `?webgl` to an address to test the fallback. Errors and the size of the picture are in `stage.gl`. An older build to compare with has to use the same renderer, so take one from after the move to WebGPU.

## Known limits

- On Medium, Light, phones and WebGL 2, clouds cast no local shadows and look flat near the horizon. In rain and snow they close into one deck with soft light and dark patches.
- Thin wires and fine leaves can shimmer, also at the edge of the shadow map.
- Wet ground on a slope or a raised deck mirrors the wrong strip of sky or looks dry. The wet square looks too glossy under trees.
- Reflections leave out most people, cars and some landmarks. The mirrored bridge breaks up on rough water.
- Tree-lined streets are very dark at midnight.
- Bounced light can leak through a wall that is thinner than the grid, and shelters at stops do not shade it.
- Glass without depth uses the depth of whatever is behind it.
