# The next graphics push

A plan from 22 December 2026 for [#634](https://github.com/emiliarepo/ratikka/issues/634), which sets [Bike Around NYC](https://bikearoundnyc.com) as the bar for streets at eye height. It covers what makes that game convincing, what to build, one test corner and how the result spreads over the city.

The [state of the corner](#the-corner-as-of-23-december) lists what has been built since. **Costs marked "est." are estimates to test, not measurements.** We study the other game for look and general technique only. All code, textures and models we ship are our own or properly licensed.

## The short version

- **The first reading was mostly right.** Eye-height street level is where we lose most. But most of the gain comes from light, lit rooms and full kerbs. Modelled cornices and sills come late.
- **We already have distance haze and bounced light** on High ([src/render/optics/shaders.ts](../src/render/optics/shaders.ts)), so they need tuning, not building.
- **High has no spare GPU time.** The moving cab took 16.5 ms on an M1 Max, and 60 fps allows 16.7 ms. Each part must be nearly free, replace something or go to Ultra.
- **Test corner:** Kaisaniemenkatu and Vuorikatu, on line 12.

The five changes with the most gain for their cost:

| # | Change | Est. GPU, High | Est. memory |
| --- | --- | --- | --- |
| 1 | Warmer sun against cooler shade, calmer greens, longer dusk | 0 | 0 |
| 2 | Real-looking rooms behind shop windows, without curtains | 0.2–0.4 ms | 0, repaints a sheet we have |
| 3 | Asphalt repairs, cracks, manholes and stones that look raised | 0.3–0.6 ms | 1.4 MB |
| 4 | A lamp map on the ground, so squares glow from above | 0.1 ms | 0.4–2 MB |
| 5 | Parked cars, and people standing by lit shops | 0.2–0.5 ms | Under 1 MB |

## The corner as of 23 December

New shaders are written for WebGPU ([#993](https://github.com/emiliarepo/ratikka/pull/993)), not twice. Placement, data and timing work in both renderers and go to `main`.

| Issue | There today | Left to do | Where |
| --- | --- | --- | --- |
| [#679](https://github.com/emiliarepo/ratikka/issues/679) shop rooms | Generated shops have no curtains. They have a shallow painted room, the same for every trade. Named shops show a picture for their trade. [#1001](https://github.com/emiliarepo/ratikka/pull/1001) makes windows glow and shut one by one. | One room function for both kinds of front: back wall, floor, ceiling and one flat layer of goods. A shop kind for each front, from the map or from the building's seed. | WebGPU, on top of #1001 and #1009, which change the same files |
| [#680](https://github.com/emiliarepo/ratikka/issues/680) ground | Even asphalt, flat setts, wear in the wheel tracks of bridges only | A 512 × 512 wear picture drawn from a fixed seed: cracks, patches, worn paint. A lit edge for each sett from its joint. Covers from the register. | WebGPU, in `terrain.ts` |
| [#683](https://github.com/emiliarepo/ratikka/issues/683) kerbs | [#1091](https://github.com/emiliarepo/ratikka/pull/1091) places cars in real bays, bins and bollards | Standing people by lit shops, a lower number of cars on phones, a bake | `main` |
| [#685](https://github.com/emiliarepo/ratikka/issues/685) drying | [#1095](https://github.com/emiliarepo/ratikka/pull/1095) keeps a street wet after rain | A sky that clears by itself. The reflection of slopes and raised decks, from the height of the ground at each point instead of one level plane. | The sky on `main`, the reflection on WebGPU |
| [#687](https://github.com/emiliarepo/ratikka/issues/687) car paint | A sun highlight. On WebGPU, paint takes the light of near lamps too. | Mix in sky and horizon colour by the angle of view, from the colours that wet ground reads. No picture of the street. | WebGPU, the `paint` material in `src/life/people/kit.ts` |

**Order.** Car paint first, as it is one material and costs least. Then shop rooms, the ground, people by the shops and the reflection on slopes. Each step stops for a timing of the moving cab on High.

**Room in the budget.** All five together may add 1.0 ms: rooms 0.35, ground 0.35, kerbs 0.2, paint 0.1. Drying costs what rain costs, and nothing when dry. A part that needs more goes to Ultra.

**People by the shops.** They stand still, face the window and come from the existing walkers' budget, so no more people are drawn than today. A spot needs a lit named shop, 1.5 m of free pavement behind it and 2 m to any door, stop or crossing.

**Questions for the owner.** May a trip in rain clear up by itself, or only with live weather? The next step after the pictures of the corner depends on it.

## What the reference does

Times are seconds in the [reference video](https://x.com/anmoltukrel/status/2135147978532737435). We compared them with stills from our own trailer. The hours and places differ, so read this as direction, not measurement.

| Still | Why it convinces | Kind | Ours today |
| --- | --- | --- | --- |
| 6.5 s, doors from above | Frames, sills and steps stick out and cast shadows. The pavement has joints and stains. | Geometry, light | Sills and window depth are painted in the shader. The glass gets no shadow from its frame. |
| 10 s, bookshop | Deep frame, readable sign, goods behind the glass | Geometry, material | Generated shop windows get curtains and blinds |
| 12.5 s, rider up close | Soft shoulders, a neck, cloth folds | Geometry, animation | Rigid parts meet at visible joints |
| 18 s, aerial | Each block further away is paler. Small clouds are lit from one side. | Light, colour | Haze exists. Clouds are flat near the horizon. |
| 31 s, Chinatown | Sunlit road is warm grey, shade is blue. Both kerbs are full. | Colour, density | Sunlit asphalt is dark and bluish. Kerbs are empty. |
| 34 s, bridge | Peach horizon and blue ground, with no black. Each board differs. | Light, material | The autumn glow goes quickly |
| 36 s, Times Square | Car paint shows sky and signs. The road has tar lines and a manhole. | Material, density | Paint has only a sun highlight. Asphalt is even. |
| 38.5 s, cobbles | Each stone catches shop light on one edge | Material, light | Wet reflections are good. The stones look flat. |
| 40.5 s, shops at dusk | Bright rooms with depth, dark figures in front, a sky still blue | All of them | Warm windows, no rooms, nobody outside |
| 42 s, dusk aerial | Pools of light run to the horizon | Light | The street between the walls stays dark |

The 40.5 s still is the target. Very little of it is fine geometry. Light and colour give most for the work, followed by lit rooms, ground detail, density, geometry and character animation.

### Changes to the first order

| First order | Proposed | Why |
| --- | --- | --- |
| 1. Street level | Split: shop rooms second, geometry sixth | The shader already paints depth. The rooms are what is missing. |
| 2. Ground | Third | It fills the lower half of every cab view |
| 3. Light and colour | **First** | It costs nothing and changes how every later part looks |
| 4. People and cars | Split: more of them fifth, better ones last | An empty kerb shows in every view, a stiff shoulder only within about 10 m |
| 5. Small things | Together with density | The same data and instancing |

## Techniques and costs

### 1. Light and colour

- **Balance.** Adjust the sun, sky and ground colours in [src/render/weather.ts](../src/render/weather.ts) and the greens in [src/town/flora/seasons.ts](../src/town/flora/seasons.ts). In our stills, leaves are about twice as saturated as in the reference.
- **Lamp map.** For each active tile, add all lamps into a small map (96×96, one pixel for 2 m) and let the terrain shader read it. It fades in where the screen lamp pass fades out. It works at any height and with any number of lamps.
- **Not now:** baked light for the whole city. Sky openness alone would need about 165 MB raw for all 18,298 tiles.

### 2. Shop rooms and façades

- **Rooms.** One shared shader function finds where the view ray meets the walls of an imagined room. This is [interior mapping](https://joostdevblog.blogspot.com/2018/09/interior-mapping-real-rooms-without.html), which already ran on 2007 hardware. Add two flat layers inside, for goods and for people. Use it in generated shops, fitted fronts and stone fronts.
- **The curtain fault.** The curtain and blind lines in [src/town/buildings/index.ts](../src/town/buildings/index.ts) don't leave out shops. About two thirds of generated shop windows get curtains. Fix this first, it is tiny.
- **Window depth.** Work out the frame's shadow on the glass from the sun direction. No triangles.
- **Cornices, sills and door steps.** Instanced boxes within 45 m, as `src/town/buildings/stone/` already does. Est. 10,000 triangles and 2 draw calls per near tile.

### 3. Ground

- **Asphalt.** Repairs, cracks, tyre wear and worn paint from one 512×512 texture we draw ourselves, placed by world position and a stable seed. Blend it with the [detail normal method](https://blog.selfshadow.com/publications/blending-in-detail/).
- **Setts.** Give each stone a height, tilt and lit edge in the shader. Ultra adds a short [parallax search](https://learnopengl.com/Advanced-Lighting/Parallax-Mapping) of about 8 steps within 12 m. Don't move real geometry: the rails sit only about 35 mm above the ground.
- **Covers and gullies.** Draw them in the ground from the city's own points.
- **Flicker.** Fine lines must fade to their average before they get thinner than a pixel.

### 4. People and cars

- **Density.** Draw parked cars and standing figures as instances, within today's object limits.
- **Bodies.** One walker is now 2,988 triangles in 13 draw calls, counted from the compiled model. Keep our walking code and draw one skinned body, with its bones in a small texture ([GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering)). Est. 4 draw calls for all of them.
- **Car paint.** Reflect a simple sky and horizon colour, plus nearby lamps. Ultra can reuse the street view already drawn for windows. Est. 0.1 ms.

### 5. Small things

Bins, bollards, street cabinets, parking machines, bike racks and shop planters, instanced per tile. City data places the first four. Est. 2–4 draw calls per near tile.

### What each setting gets

| Part | Ultra | High | Balanced | Light and phones |
| --- | --- | --- | --- | --- |
| Colour and dusk | Yes | Yes | Yes | Yes |
| Shop rooms | Room, goods, people | Room and goods | Room only | Flat print, no curtains |
| Window shadow | Yes | Yes | Yes | No |
| Cornices and sills | 45 m | 30 m | No | No |
| Asphalt detail | Yes | Yes | Repairs only | No |
| Setts | Parallax | Lit edges | Lit edges | As now |
| Lamp map | Yes | Yes | Yes | Yes, half resolution |
| Parked cars and bystanders | Most | Most | Half | A few cars from the existing model |
| Skinned near people | Yes | Yes | Later | No |

Budget for everything together, est.: **High at most +1.0 ms after savings, Ultra +4 ms, Balanced +0.3 ms.** High must first win that time back, for example by drawing walkers in fewer calls. Phones get at most 1 MB more and no new geometry apart from the few cars. iPhone memory has never been confirmed on a real device, so a phone check comes before any phone release.

## The approved sky items

| Item | Cause today | Plan | Est. cost |
| --- | --- | --- | --- |
| **Dusk fades too fast** | In autumn, 21 minutes take the glow from about 0.75 to 0.3. A dark palette also comes in early. | Stretch the glow until the sun is 8° down, and give the sky its own slower darkness curve. Leave lamp and window times alone. | 0 |
| **Squares dim from above** | Not proven. Likely the limits in `src/render/optics/lamps.ts`: nearest 160 lamps, 150 m, fading from 57% of that. | Check that first, then the lamp map | 0.1 ms |
| **Streets dry at once** | "Wet" means "raining now" in `src/render/rainlight/index.ts` and `src/render/optics/lamps.ts` | Keep a wetness from 0 to 1, saved with the trip. Wets in about 2 minutes, then the film dries before the puddles, faster in sun and wind. [Wet surfaces](https://seblagarde.wordpress.com/2013/03/19/water-drop-3a-physically-based-wet-surfaces/) get darker and smoother. | As rain now, about 2 ms on High while wet |
| **Flat clouds** | 6 samples per pixel | Draw a sky map with 24–32 samples plus light samples, spread over 16 frames, and cross-fade two maps. The [Horizon clouds](https://advances.realtimerendering.com/s2015/The%20Real-time%20Volumetric%20Cloudscapes%20of%20Horizon%20-%20Zero%20Dawn%20-%20ARTR.pdf) also spread work over 16 frames. | 0.2–0.4 ms, 8.4 MB. High and Ultra only |
| **Sparse winter twigs** | The bare spray is only 5 branches with 3 lines each | Paint 2–3 finer orders of twigs, and [keep their coverage in small mipmaps](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/) | 0, no new triangles |

- **Rain never clears during a trip.** A trip keeps its sky, so a wet sunset also needs a "clearing" weather that ends the rain. Live weather could start a trip wet from the last hour's rain. We haven't checked that field in the FMI feed.
- **Twigs can't use alpha to coverage.** Foliage alpha is already a marker for the lamp pass.
- **Clouds and twigs wait for the flicker fix**, which changes the same files.

## Data

| Need | Source | What it gives | Missing |
| --- | --- | --- | --- |
| Shops | OpenStreetMap, ODbL, 13 December extract | 6,230 shops, 5,907 named, 3,493 with opening hours. Also 3,643 cafés, restaurants, pubs, pharmacies and banks. | Width, window layout, interior |
| Doors | OpenStreetMap | 53,593 entrances, 576 marked as shop | Door style |
| Ground type | City street register (YLRE), CC BY 4.0 | Asphalt, slab and sett areas, kerb areas | Cracks and repairs |
| Covers and furniture | YLRE points | 33,177 manholes and gullies, 10,201 cabinets, 5,397 bollards and barriers, 3,599 bins, 550 parking machines | Planters, bike racks |
| Benches, bike parking | OpenStreetMap | 8,714 and 5,425 | |
| Parking places | City layer `Pysakointipaikat_alue` | Where cars may stand | Not inspected yet |
| Façade style | Building register | Year and wall material | Cornice shape |

- **By rule:** shop kind and room, sign text, opening hours, cornice type by year and material, wear, furniture, parked cars.
- **By hand:** landmark fronts, and shops the rule can't place on a wall. Today 28 shops on 26 buildings are hand-reviewed.
- **In the bake:** which wall each shop belongs to, covers, furniture, parking. Also separate round and square setts, which [compiler/layout.py](../compiler/layout.py) merges today. That changes the material list and needs a new city.
- **In the client:** rooms, wear, light, lamp map, wetness, clouds, twigs.
- **Signs:** use plain lettering for names. Don't copy logos.

## The corner

**Kaisaniemenkatu and Vuorikatu** (60.1722 N, 24.9478 E). Line 12 passes in both directions beside the Kaisaniemenkatu stop, and the carriageway changes from setts to asphalt here. Buildings from 1908, 1928, 1929, 1930 and 1985 stand together, with a café, restaurants, a hobby shop and a second-hand shop. The register has 10 gullies, 5 barriers, 2 bins and 2 parking machines.

| Alternative | For | Against |
| --- | --- | --- |
| **Unioninkatu 45** | Six small shops in one 1924 building, and a real night photo | Mostly asphalt, few setts |
| **Siltasaarenkatu 8–10** | Best kerb data, photos from July 2026, a 1909 Jugendstil block | Wide and supermarket-led, few setts |

### Reference photos

Links only. Don't commit the photos or use them as textures.

| Place | Photo | Taken | Licence |
| --- | --- | --- | --- |
| Corner, day | [Along the street, setts and shopfronts](https://commons.wikimedia.org/wiki/File:Kaisaniemenkatu_in_Kluuvi,_Helsinki,_Finland,_2024_July_%E2%80%93_02.jpg) | 28 Jul 2024, 12:39 | CC BY 2.0, Pete |
| Corner, winter day | [Tram 09](https://commons.wikimedia.org/wiki/File:Tram,_Helsinki,_20250201_-_09.jpg), [tram 10](https://commons.wikimedia.org/wiki/File:Tram,_Helsinki,_20250201_-_10.jpg), [side street](https://commons.wikimedia.org/wiki/File:Fire_truck,_Helsinki,_20250201_-_11.jpg) | 1 Feb 2025 | CC BY-SA 4.0, AleWi |
| Corner, wet setts | [Setts meet asphalt](https://commons.wikimedia.org/wiki/File:Kaisaniemenkatu_-_panoramio_(4).jpg), also [2](https://commons.wikimedia.org/wiki/File:Kaisaniemenkatu_-_panoramio_(2).jpg) and [3](https://commons.wikimedia.org/wiki/File:Kaisaniemenkatu_-_panoramio_(3).jpg) | 24 Apr 2012 | CC BY-SA 3.0, jampe |
| Corner, lit shops | [Kaisaniemenkatu 6](https://commons.wikimedia.org/wiki/File:Ouva_Kallion_Vakuutusyhti%C3%B6_Pohjan_talo_vuodelta_1930.jpg), colours are filtered | 27 Sep 2017, 18:48 | CC BY-SA 4.0, ACS69 |
| Near the corner, dim rain | [Bus 615](https://commons.wikimedia.org/wiki/File:Volvo_8500_Helsinki_Route_615.JPG) | 22 Dec 2013 | CC BY-SA 4.0, Jacek Rużyczka |
| Unioninkatu, wet evening | [01](https://commons.wikimedia.org/wiki/File:Unioninkatu_Helsinki_2022-09-16_01.jpg), [02](https://commons.wikimedia.org/wiki/File:Unioninkatu_Helsinki_2022-09-16_02.jpg) | 16 Sep 2022, 18:42 | CC0, Leonhard Lenz |
| Unioninkatu 45, night | [Front](https://commons.wikimedia.org/wiki/File:Suomi100_Unioninkatu_45_2.jpg) | 5 Dec 2017, 21:28 | CC BY 4.0, Htm |
| Siltasaarenkatu, day | [Pavement](https://commons.wikimedia.org/wiki/File:Siltasaarenkatu_eastern_sidewalk_and_ramp_(Hakaniemi,_Helsinki,_Finland)_July_15,_2026.jpg), [Paasitalo](https://commons.wikimedia.org/wiki/File:Paasitalo_office_and_retail_building_(Siltasaarenkatu_12,_Helsinki,_Finland)_July_15,_2026.jpg) | 15 Jul 2026 | CC BY 4.0, Lasse Keskinen |
| Siltasaarenkatu, low sun | [Tram 07](https://commons.wikimedia.org/wiki/File:Hakaniemi,_Tram_-_20250626_-_07.jpg), [tram 09](https://commons.wikimedia.org/wiki/File:Hakaniemi,_Tram_-_20250626_-_09.jpg) | 26 Jun 2025, 21:03 | CC BY-SA 4.0, AleWi |

**Gap:** we found no free photo of the chosen corner after dark. Own photos at clear dusk, late evening and after rain would settle the light. Until then, use the Unioninkatu night photo.

### Fixed views

Take the same views before and after each package with [qa/immersion.py](../qa/immersion.py), and join them with `qa/pair_sheet.py`. Positions are local metres. `qa/immersion.py` names them `corner-*`, `back-*`, `shop-*`, `setts-*`, `above-*` and `cab-corner*`. Its `--sky` option repeats a view at another hour, weather and season.

| View | From → to | When |
| --- | --- | --- |
| `corner` | 94, 1.7, −210 → 202, 8, −315 | Noon, autumn 19:06, clear 22:48, rain 22:48, winter noon |
| `back` | 146, 1.7, −318 → 94, 5, −210 | Noon, autumn 19:06 |
| `shop` | 110.9, 1.7, −264.3 → 103.1, 5.7, −268.7 | Noon, autumn 19:06 |
| `setts` | 120, 0.6, −262 → 94, 3, −210 | Low sun, autumn 19:06, rain |
| `above` | 70, 48, −160 → 175, 6, −300 | Autumn 19:06, clear 22:48 |
| Cab | 12-0 at 300–330 m, 12-1 at 7,344 m | Noon, rain 22:48, moving |

## Work packages

Each is one pull request. The order puts free gains first and keeps packages that share a file apart.

| # | Package | Main files | High budget | Done when |
| --- | --- | --- | --- | --- |
| 0 | Views, GPU timings and memory before any change | `qa/immersion.py` | None | Three repeated timings agree |
| 1 | Colour balance and dusk | `src/render/weather.ts`, `src/town/flora/seasons.ts` | 0 | Glow still visible 40 minutes after sunset. Noon is warm in sun and cool in shade. |
| 2 | Shop rooms, no curtains | `src/town/buildings/shopfronts/`, `src/town/buildings/stone/display.ts`, `src/town/buildings/index.ts`, `src/town/buildings/windows.ts` | 0.4 ms | You can tell a café from a clothes shop at 8 m |
| 3 | Ground detail | `src/town/ground/terrain.ts`, `src/town/streets/crosswalks/` | 0.6 ms | Setts read as raised at dusk, and moving views don't shimmer more |
| 4 | Lamp map | `src/scene/city.ts`, `src/town/ground/terrain.ts`, `src/render/optics/lamps.ts` | 0.1 ms | The square glows in `above`, with no visible join at the fade |
| 5 | Parked cars, bystanders, bins and gullies | `compiler/space.py`, `src/scene/street.ts`, `src/life/walkers/` | 0.5 ms | Both kerbs are in use, and stops and doors stay clear |
| 6 | Window shadows, near cornices and sills | `src/town/buildings/index.ts`, `src/town/buildings/stone/` | 0.3 ms | The wall reads as deep from the side, without popping |
| 7 | Slow drying and clearing rain | `src/render/rainlight/`, `src/render/weather.ts`, `src/render/optics/lamps.ts` | 0 when dry | A wet street reflects a sunset, then dries |
| 8 | Clouds and twigs, after the flicker fix | `src/render/weather.ts`, `src/town/flora/atlas.ts` | 0.4 ms | Clouds have a lit and a dark side, and twigs don't flicker |
| 9 | Near people and car paint | `src/life/people/`, `src/life/walkers/` | Saves draws | No visible joints at 5 m |

These budgets add up to 2.3 ms, more than the 1.0 ms allowed. That is deliberate: they are ceilings, and the savings have to come from somewhere. If they don't, parts move to Ultra in this order: cornices, sett edges, clouds.

**Decide after package 4.** Show the owner the moving before and after views. If light, rooms and ground already close most of the gap, shrink packages 6 and 9.

### Stop or change course

- High goes over the package's budget, or the moving cab over 16.7 ms: move the part to Ultra, or drop it.
- `qa/immersion.py --motion` shows more shimmer: fix it before continuing.
- Phone memory rises more than 1 MB: leave the part out on phones.
- Nobody can tell the moving before and after apart: drop the part.
- Rooms look repeated: add room kinds, not geometry.

## Over the whole city

1. **Works everywhere at once:** packages 1, 4, 7 and 8, window shadows, asphalt wear, sett edges and the curtain fix. They follow data every tile already has.
2. **Needs one new bake:** place each shop on the nearest ground-floor wall, with its width from neighbouring shops and window bays. Add covers, furniture, parking and the two sett types in the same bake.
3. **Needs a style table:** cornice and sill type by building year and wall material.
4. **By hand:** landmark fronts and shops the rule rejects.

Check the rule on an ordinary street off line 12 as well as on the corner. A shop with no clear wall gets no sign.

## Biggest risks

- **High has almost no GPU time left**, and no cost here has been timed. The Mac must be idle for that.
- **iPhone memory** is close to its limit and unmeasured on a device.
- **Fine detail flickers.** We have no frame history to hide it.
- **New shader versions can stall the first frame.** They must join the warm-up list, and the rain code's hooks in the terrain shader must survive.
- **Shops change.** Names from the map go stale between bakes.
