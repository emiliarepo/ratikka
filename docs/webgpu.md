# WebGPU

Three's `WebGPURenderer` draws everything. A browser without WebGPU gets the same renderer on WebGL 2. Shaders are written once, in Three's shading language (TSL). There is no GLSL and no second renderer.

A material with GLSL still draws, but plain: its `onBeforeCompile` hook is ignored. A `ShaderMaterial` draws in the flat colour of `userData.plain`, or not at all without one. `console.table(ratikka.stage.unported())` lists such materials in the scene. The list must stay empty.

| File | Holds |
| --- | --- |
| [display.ts](../src/render/gpu/display.ts) | The renderer, its start, faults and a lost device. `?webgl` in the address forces the fallback. Signs with `toneMapped=false` keep their colours here. |
| [nodes.ts](../src/render/gpu/nodes.ts) | `number`, `colour`, `pair`, `triple`, `four`, `matrix` and `flag` are values of the whole picture. `ownTexture`, `ownNumber` and `ownTriple` read the material that is being drawn. `steady` saves the work for things that stand still. |
| [lit.ts](../src/render/gpu/lit.ts) | `LitMaterial` (Lambert), `GlossMaterial` (Phong) and `SheenMaterial` (standard). Each takes a shape: code that runs after all light is in. |
| [precise.ts](../src/render/gpu/precise.ts) | `nearView` counts each shape from the eye. Single precision is off by 1 mm at 10 km from the origin, and thin details would flicker. |
| [openings.ts](../src/render/gpu/openings.ts) | `openings()` reads the `if(…)discard;` text of a station as a mask, `outside` makes one from planes and `cutOpening` puts it on a material. A word it does not know is an error. |
| [drawn.ts](../src/render/drawn.ts) | `drawnPicture` paints a canvas during the upload and empties it after. Use it for every canvas texture. |
| [warm.ts](../src/scene/warm.ts) | Builds the shaders of what the first picture shows. |
| [dress.ts](../src/render/dress.ts) | `dress` gives a plain Three material nodes and a shape, and keeps the object. Use it where a landmark or a station makes a material first and paints it later. |
| [passes.ts](../src/render/gpu/passes.ts) | `Pass` draws one node over a whole picture. `scenePicture` is a target for the city, `passPicture` and `numberPicture` are for passes. `look`, `pick` and `place` count from the lower left corner, as GLSL did. |
| [film.ts](../src/render/film.ts) | The film curve and its inverse. The light pass uses it, and phones have it as their tone mapping. |
| [lamplight.ts](../src/render/lamplight.ts) | Lamplight for phones only. `addLamplight` gives it to a shape and `lampLit` to a plain street material. |
| [unported.ts](../src/render/gpu/unported.ts) | The list of what still holds GLSL. |

## Port a material

Pick the ported file closest to yours and copy its shape.

| Your material | Copy |
| --- | --- |
| Swaying in the wind, moved in the vertex shader | [town/flora/blades.ts](../src/town/flora/blades.ts) |
| Unlit, own colour | [town/buildings/stone/display.ts](../src/town/buildings/stone/display.ts), and [sky.ts](../src/render/sky.ts) for a former `ShaderMaterial` |
| Lit, with its own paint and shine | [town/track/groove/index.ts](../src/town/track/groove/index.ts) |
| A polished floor, wall or ceiling that mirrors lamps and signs | [stations/metro/koivusaari/gleam.ts](../src/stations/metro/koivusaari/gleam.ts), a finish for `polished` or `gleam` in [platforms/gleam.ts](../src/stations/parts/platforms/gleam.ts) |
| A plain material of a landmark, with a pattern or a glow of its own | [town/landmarks/asema/light.ts](../src/town/landmarks/asema/light.ts) |
| Changes the finished light, such as glass or a glowing saloon | [vehicles/artic/shader.ts](../src/vehicles/artic/shader.ts) |
| One texture for each tile or vehicle | [town/buildings/shopfronts/index.ts](../src/town/buildings/shopfronts/index.ts) and [town/flora/shader.ts](../src/town/flora/shader.ts) |
| A pass over the whole picture | [render/optics/steps.ts](../src/render/optics/steps.ts) |
| Codes in instance colours, or a moved instance | [town/buildings/stone/display.ts](../src/town/buildings/stone/display.ts) and [town/ground/distant.ts](../src/town/ground/distant.ts) |

The rails show the usual case. Before, a hook replaced two chunks of Three's shader:

```ts
const material=porcelain(),weather=new T.Vector2()
material.customProgramCacheKey=()=>'ura-1'
material.onBeforeCompile=shader=>{
  shader.uniforms.railWeather={value:weather}
  shader.fragmentShader=profile+shader.fragmentShader
    .replace('#include <color_fragment>','')
    .replace('#include <normal_fragment_maps>',finish+'\nspecularStrength*=gloss;')
}
```

Now the paint is a node, and the shine is a shape that reads a value the paint has left behind:

```ts
const wet=number(),gloss=property('float','railGloss')
const paint=Fn(()=>{
  const ink=varying(attribute<'vec3'>('color','vec3')),colour=vec3(ink).toVar()
  If(ink.b.lessThan(-1.5),()=>{gloss.assign(.02)})   // one branch of several
  return colour
})()
const material=new GlossMaterial(light=>{light.directSpecular.mulAssign(gloss)})
material.colorNode=paint
```

| GLSL hook | TSL |
| --- | --- |
| `color_fragment`, `map_fragment` | `colorNode`. Its alpha counts too. |
| `discard` | `maskNode`, true where the surface stays |
| `begin_vertex` | `positionNode` |
| `lights_fragment_end`, `opaque_fragment` | The shape of a material in `lit.ts`. `seen` changes the sum, as `outgoingLight` did. |
| `totalEmissiveRadiance+=` after the lights | `light.directSpecular.addAssign` in a shape |
| `uniform` for the whole picture | `number()` and its kin. They are `{value}` objects, so the code that sets them stays. |
| `uniform` for one tile or vehicle | A field on a subclass of the material, read with `ownNumber` |
| `texture2D(t,uv,bias)`, `textureLod`, `textureGrad`, `texelFetch` | `.bias()`, `.level()`, `.grad()`, `.load()` |
| `flat varying` | `varying(x).setInterpolation('flat','first')` |

Rules that keep it fast and small:

- **Share the nodes.** Make them once at the top of the file and give the same objects to every material of a kind. Three then builds one shader. Nodes made for each tile cost a build for each tile. Even one `mix(...)` in the function that makes a tile's material is such a node, and its build stops the picture for about 35 ms. `tile-shaders.test.mts` guards ground and houses.
- End a node with `.toVar()` when it is used more than once or assigned to. Write branches with `If` and loops with `Loop` inside `Fn`. An early `return` becomes `If`/`Else`.
- **Return `steady(material)`** when what the material holds of its own never changes after the first picture, as for ground, houses and rails. Three otherwise prepares each of its objects in every frame. Name textures that are painted again in place: `steady(material,atlas)`. Do not use it for lamps, screens or a vehicle's own daylight.
- Send only the used part of an instance buffer (`addUpdateRange`) and hide a mesh without instances.
- Only move the shader. Leave geometry, attributes and the code that sets values alone.
- To test a rule inside a shader, put the rule in a function that returns an expression, and ask it with `valueOf` from [tsl-value.mts](../tests/tsl-value.mts). See [shop-windows.test.mts](../tests/shop-windows.test.mts).

## Check it

Keep the `web/` folder of a build of main. STAGE is a folder with `city/` and a reviewed `release.json`. Run one browser at a time.

| Check | Command |
| --- | --- |
| Compare pictures with main | `.venv/bin/python -m qa.webgpu_views STAGE --before MAIN_WEB line12-outside line12-rain hall-kamppi` |
| Ultra, or without lamps, reflections and film | add `--quality 3` or `--plain` |
| The same on the fallback | add `--webgl` |
| Flicker on moving bodies | `.venv/bin/python -m qa.moving_flicker STAGE --settings high ultra` |
| Line 12 both ways, then a crashed graphics process | `.venv/bin/python -m qa.webgpu_drive STAGE`, and again with `--phone` and with `--webgl` |
| Cost against main, in alternating runs | `.venv/bin/python -m qa.webgpu_cost STAGE --before MAIN_WEB` |

Every check that opens Chromium with `chromium()` of `qa/browser.py` fails at the end if the graphics card refused a shader or dropped a batch of drawing. The game itself goes on after that, only without part of its picture.

The sheet in `.local/webgpu` shows main, this build and the difference, brightened four times. Black means equal. Add your own view to `VIEWS` when your material is not in one. `--unported` prints the list and `--shader NAME` writes the shader that Three made for a named object. `faults` counts what the graphics driver complained about, and `late` the shaders built while the picture stood still. Both must stay at zero.

Work and look at pictures with WebGPU only. The WebGL 2 fallback is a rescue for browsers without WebGPU: it has to run, not to match. Do not take its pictures for each change or tune a look for it. City checks walk the Metro doors on it. If a new effect fails there, leave the effect out on the fallback.

A mean difference of about 2 of 255 is normal. Blending now happens in linear light and tone mapping at the end, so edges, haze and glass differ a little.

## Traps

**Silent: nothing complains, but the picture is wrong**

- **`material.onBeforeRender` is never called.** Three calls it for objects only. Use the object's, or `drawnPicture`.
- **`toneMapped=false`** is ignored by all but `MeshBasicMaterial` and `SignMaterial` in `display.ts`.
- **`vertexColors` multiplies after `colorNode`.** Read `attribute('color','vec3')` in the node and leave `vertexColors` off. Instance colours multiply too. Assign white to `instanceColor` in `positionNode` when they hold codes.
- **Constants fold.** `0/0` in a branch that never runs is still an error in WGSL: `cannot be represented as 'f32'`.
- **Colour runs before light.** Pass a value on with `property('float','name')`.
- **`instanceof MeshPhongMaterial`** is false for a node material. Code that groups materials by class then skips it. See `userData.panels` in [panels.ts](../src/render/panels.ts).
- **`normalNode`** must build on `normalViewGeometry`. `normalView` would refer to itself.
- **`smoothstep(a,b,x)` with a above b** has no defined result. Write `1-smoothstep(b,a,x)`.
- **`customProgramCacheKey`** does not see a shape or a value baked into a class. `lit.ts` adds a number for the shape.
- **Fog.** Three adds it even to a material with its own `fragmentNode`. Set `fog=false`.
- **Dithering** is gone.

**Shadows**

- `shadowMap.render`, `customDepthMaterial` and global `clippingPlanes` are gone. Shadows go through the node in [shadows.ts](../src/render/shadows.ts), and cuts need a `ClippingGroup`.
- The shadow uses the `positionNode`, `maskNode` and colour alpha of the material itself. `frame.material` is then the shadow's own material, so `nodes.ts` looks at the object instead.
- Three paints the whole colour of a transparent material into the shadow to learn its alpha. `Display` skips that without `alphaTest`, and gives all shapes with the same mask one shader.
- The sun map has only a depth. Its target has no `texture`.
- After a change to a texture that all materials share, call `display.rebind()`. Three otherwise keeps the destroyed one: `Destroyed texture used in a submit`.

**Pictures of the city from another eye**

- Draw them into a `scenePicture`. Three builds all shaders again for another format, sample count or kind of depth, or for other lights or another fog.
- Its texture is marked as linear light, like the picture that Three makes for the screen. With another mark the two share one entry for each shape, but throw out each other’s shader, so every drawing of a mirror orders the city’s shaders again. On phones, which leave out a shape until its shader is ready, such shapes never come. `gpu-one-picture.test.mts` and the `shaders` City check guard this.
- `tiltNear` cuts away what lies behind a mirror. It needs no `ClippingGroup`, so shapes keep their shaders. Hide the surface that shows the picture, as [platforms/reflection.ts](../src/stations/parts/platforms/reflection.ts) does. A target cannot be read while it is drawn.
- Shaders also depend on the lights in the scene. A scene that `display.ahead` prepares for needs its lights in it at that moment, and not only while it is drawn.
- Copy the eye with `copyEye`. `Camera.copy` forgets the reversed depth, and Three then undoes your changes to the projection. Call `display.adopt(camera)` if you read its projection before the first picture.
- Depth with samples can only be read with `.load()`. `metresOf` gives the two numbers that turn it into metres.
- Call `display.rebind()` after a resize of a target that `steady` materials read. To change what they show, copy into the same texture.
- To prepare shapes while frames go on, call `display.ahead`. It builds their shaders, uploads all they need and says when it is `done`. Paint drawn pictures with `paintAhead` first, or the upload paints them in one go. `prime.ts` and `hold.ts` use it.
- Leaves write an alpha of 0.01, so that lamps light a crown as a volume. Everything solid writes 1. The last step to the screen ignores alpha for that reason: Three would divide by it, and glass in front of a tree would change its colour.

**Buffers and textures**

- WebGPU has no vertices of three 8-bit or 16-bit values. An interleaved buffer needs a spare fourth value. Three pads separate attributes by itself, but not half floats. Half floats need the browser's `Float16Array`: `Float16BufferAttribute` falls back to whole floats without it. `render/packed.ts` then leaves the light of a station as it is.
- At most eight vertex buffers. An `InstancedMesh` needs room for its matrix among them.
- Derivatives: take `fwidth`, `dFdx` and `dFdy` before any `If` that can differ within a triangle. Inside one they are undefined where its two sides meet, and single pixels along kerbs flicker in a picture that stands still. The shaders of `main` did the same and got away with it. Three turns the browser's own warning off. If the value belongs to one side only, work it out for both, as `filling` in `town/ground/shader.ts` does. Branches on a uniform or on a number of the whole triangle are safe.
- A plain texture read inside such a branch is no better, because it measures its own derivatives to choose a mipmap. Give it `.level()` or `.grad()`, as `grown` in `town/ground/shader.ts` does.
- Three writes a variable that only `.grad()` reads at that reading, inside the branch, even after `.toVar()`. Declare it with a value and `assign` the derivative, as the mark on the Artic does.
- Three would record a render bundle for every smaller copy of every picture, about 700 by the end of a start. `render/gpu/mipmaps.ts` draws them plainly instead. WebKit makes a Metal indirect command buffer of each bundle, and with them the graphics chip of GitHub's virtual Macs hung when the page was reloaded after a ride: in 13 of 16 runs, and in none of 11 with plain draws. Whether real Macs and iPhones do that is not known. Our own recordings (`record.ts`) alone did not cause it.
- `Data3DTexture` gets no mipmaps. Sample level 0 and fade fine detail with `fwidth`.
- A depth picture that no target owns gets the samples of the canvas, and a shader then cannot compare it. One that belongs to another target keeps its old size. Make both with `lightMap`.
- Call `compileAsync` through `display.alone` or `display.ahead`, which fill one order at a time.
- The fallback asks about a program until it is linked, also after it was deleted. `keepWhileLinking` deletes it afterwards.
- A canvas without a drawn picture cannot be copied: `Browser fails extracting valid resource from external image`.
- A frame that needs a new shader builds it with the blocking call, and Chrome builds those one after the other. The first start of version 2.11 needed about 110. Behind the loading cover draw with `display.together`, which orders all that a picture lacks at once, and wait with `untilWhole`. That gives up when no shader is ordered and none arrives for eight seconds, so one lost shader does not hold every journey up. Maps that are kept from one frame to the next can have holes from such a picture: draw them again in `display.kept`. Phones normally prepare the first view with `compileAsync`.
- Three fills new buffers with `writeBuffer` since 0.188. The phone no longer needs a wrapper around `createBuffer` to avoid waiting for earlier shaders in Safari.
- The `repeat` and `offset` of a texture count only where its node has no place of its own. With `sample(uv())` Three ignores them since 0.188, and all shop signs lost their names. Leave the place out, or use `textureMatrix`.
- Three keeps one node for `map` for all materials and fills it in as it builds. A shader has to be built in one go, as Three does since 0.188, or a frame in between could swap the texture. WebGPU then says `unresolved value 'nodeUniform2_sampler'`.
- `compileAsync` uploads everything visible. Outside a frame that includes far stations, about 400 MB.
- Depth is reversed: near is 1 and far is 0. In the fallback it may be the other way, so ask `renderer.reversedDepthBuffer`.
- `src/render/gpu` replaces and calls private parts of Three, so its version is pinned. `tests/gpu-three.test.mts` names each of them and fails when one is missing or the version changes.

**Fallback on WebGL 2**

- It reads the image of every texture in every frame. `drawnPicture` paints during an upload only.
- A compute shader has no filter for shadow maps. `sunAt` in `optics/mist.ts` loads four texels and weighs them.
- A compute shader cannot read and write the same half float picture. `optics/bounce.ts` keeps its light in a buffer and copies it to the picture in a second step.
- `toReadOnly()` changes the buffer node itself, also for the shader that writes it.
- A shader that throws away every pixel fails with `missing fragment shader outputs`.
- Three declares byte and short attributes as whole numbers but binds them as decimals. `Display` corrects this.

**Frames**

- Three counts several frames in one animation callback as one, so shadows and light colours would stand still. `stage.frame` calls `display.beginFrame()`. Code that calls `display.render` by itself must do so too.
- On a phone, no frame may show the player's own vehicle with parts left out. The loading picture stays up to 8 s for anything that is missing, and up to 20 s for the own vehicle (`display.missedOwn`). When the vehicle changes in play, or a commuter train is first seen from inside, `render/settle.ts` keeps the last picture until the new one is ready, for about 4 s at most.
- Behind the loading cover a computer orders all shaders of a picture at once (`display.together`). On a phone the default WebGPU path uses Three’s `compileAsync` for the first view. Three limits itself to 16 pipelines in flight. Under the cover the phone then prepares nearby shapes in groups of 64. Many use the same pipeline. On line 12 this used nine concurrent builds in the nearby pass, up from three in groups of four. The smaller in-ride batches stay unchanged.
- `info.render.calls` counts passes. Draws are in `info.render.drawCalls` and shaders in `info.memory.programs`.
- Three cannot recover a lost device. The game saves the journey, or notes the one it was still preparing, reloads the page and goes on there, at most once a minute (`core/comeback.ts`). When a tab loses WebGPU in plain view a second time, it starts again at once: a phone with the lightest graphics, and a computer, or a phone that loses those too, with WebGL 2, for an hour in that tab. After that it asks. A phone remembers for a week how far it had to step down (`createLessons` in `core/strain.ts`), in every tab, so it does not lose the graphics on each visit. Changing the picture in Settings forgets the lighter graphics, but not WebGL 2. On WebGL 2 a new visit draws all the player chose. Safari can lose its graphics process without telling the page. It then refuses to start any work, and `noticeDeath` in [device.ts](../src/render/gpu/device.ts) treats that as a loss. The new page says in one line that the graphics stopped. In Settings, the session log ends such a session with "lost its graphics", and `graphics lost before` counts them on this device.

## Speed so far

Line 12 at a stop, 1200 × 750, High, with lamp light and reflections, on an M-series Mac. Medians of four runs by turns on 22 December 2026, with the lowest and highest run. `whole` ends when the graphics card is done. Repeat with `qa.webgpu_cost`.

| ms a frame | `main` | WebGPU | Fallback |
| --- | --- | --- | --- |
| Script, outside | 6.8 (6.5–7.1) | 8.1 (7.8–8.6) | 8.8 (8.4–9.3) |
| Script, cab | 6.4 (6.3–6.8) | 8.2 (7.4–8.5) | 8.5 (8.3–8.6) |
| Script, night rain | 5.6 (5.5–5.7) | 7.0 (6.8–7.2) | 7.4 (7.1–7.6) |
| Whole, outside | 19.5 (18.9–20.0) | 19.6 (18.0–20.6) | 19.3 (19.0–19.8) |
| Whole, cab | 17.5 (15.4–19.0) | 17.9 (17.3–18.6) | 18.3 (18.1–18.6) |
| Whole, night rain | 20.9 (18.6–22.3) | 18.1 (17.1–19.3) | 17.5 (16.5–17.9) |
| Longest script in the first 40 frames, outside | 34 (30–49) | 37 (22–39) | 80 (36–85) |

## Memory

- Three sends every `BufferAttribute` marked `DynamicDrawUsage` whole in each picture, even when nothing has changed. `src/render/gpu/uploads.ts` waits for `needsUpdate`, as WebGL does. With 60 people and 40 cars that is 30 KB a frame instead of 4.3 MB, counted in Node on 23 December 2026.
- Three keeps its record of a drawn shape, with all arrays, until the **material** goes. Our materials are shared, so every tile ever visited stayed in memory. `src/render/gpu/forget.ts` lets the record go with the shape and keeps the shader for the next tile.
- `dispose` of a geometry destroys the buffers of all its attributes, also those that other geometries use. WebGL uploads them again, but a recording still points at the old ones: "used in submit while destroyed". Take shared attributes off first, as `drop` in `life/winter/banks.ts` does.
- WebGL 2 may read no more than 16 pictures in a shader, and the program then fails to link. WebGPU does not complain, so run `qa.regional_selector STAGE --rooms` for the ground of the stations: GitHub has no WebGPU and takes the fallback there.
- A picture of the scene has four samples of 12 bytes for each pixel. Give it its size when it is first drawn, as the mirror does, so that it costs nothing while its effect is off.
- What is built ahead is uploaded too, though it may never come into view. On phones `src/render/gpu/idle.ts` takes shapes off the card that were not drawn for 30 seconds, and all of them when a trip changes. Their shaders stay, and Three uploads them again when they are next in view. The city hears nothing of it: a `dispose` event would also drop its pictures and materials.
- The signs of one Metro station take 60 to 110 MB. `IdlePictures` in the same file takes pictures that the page paints off the card once they were not in view for 15 seconds (30 on a computer) and the eye is 300 m from where it last saw them. A material whose picture is gone counts as new: the approach to a station paints and uploads it from 450 m, a part at a time. What a shader reads besides the maps of its material, such as a sign that shines in a floor, is learned from the bindings. In a sealed tunnel only the halls of the nearest station are drawn, so its neighbours upload nothing.
- What `metro-approach.ts` prepares and what the picture may draw must be the same range. A hall between the two went up in one frame at 245 m: 37 MB on a phone.
- Whatever goes to the card travels as a copy, and Safari counts the copies for its graphics process until the card has done the work sent with them. On phones `src/render/gpu/sending.ts` sends new shapes and pictures in an even stream, faster on a fast train. What the player reaches within three seconds goes at once, and so does everything after a jump of the camera. Three's `_attributes.get` opens an empty entry for what it does not know, and disposing that fails later. Ask with `has`.
- The card of a phone keeps all corners in view for each frame it has not finished, and Safari sets no limit to how many. On an iPhone 14 Pro Max four to seven waited in a busy street, and the memory of the graphics process outside our own shapes and pictures followed them: about 0 MB with one, 40 to 80 MB with several. `src/render/gpu/queue.ts` leaves a picture out while two wait. With one, `onSubmittedWorkDone` comes too late to keep the card busy, and the rate falls to 7 pictures a second (29 December 2026). When you measure the rate on a phone, count pictures: `requestAnimationFrame` keeps its 60 while pictures are left out.
- Three widens whole numbers of 16 bits to 32 for WebGPU. `keepNarrow` in `uploads.ts` sends them as they are when a vertex fills whole steps of four bytes. That halves the places and bones of people.
- The four samples of a pixel are not kept after a picture (`storeMultisampledColorBuffer`). Chrome 146 and later then gives them no memory on phones. Safari cannot do that yet. A target that is drawn on again without clearing has to ask for its samples.
- Glass needs the half floats of the canvas. `rg11b10ufloat` takes half the memory, but has no alpha, so WebGPU refuses it for the soft edges of leaves. Whatever adds light to such a picture needs `premultipliedAlpha`, or the whole pass is dropped.
- `qa.trip_memory` changes trips through the map as a phone and counts every byte on the graphics card. Use at least three rounds: the first fills caches, and the later ones must return to the same count. It does not count the canvas itself, which on `main` holds the four samples. It leaves out samples that the browser keeps on the chip.
- As a phone in the second round, on 23 December 2026, after rides to Hakaniemi and Kivistö: 169 and 143 MB, against 190 and 175 on `main` and 229 and 203 before these changes. In a browser that has to store the samples, add 15 MB.

After three rounds, at 420 × 746 on Light, in MB (graphics card / script arrays):

| | WebGPU | `main` |
| --- | --- | --- |
| Walk, Korkeasaari | 172 / 367 | 148 / 349 |
| Ride, Hakaniemi | 217 / 427 | 185 / 405 |
| Ride, Kivistö | 191 / 364 | 168 / 345 |
| Walk, Keilaniemi | 183 / 366 | 160 / 347 |

17 to 19 MB of the difference on the card are the pictures that `main` keeps in its canvas. The rest are shapes near the stop, which WebGPU uploads before they come into view.

## What WebGPU makes possible

The measured share comes from a profile of line 12 on 22 December 2026, on a very busy Mac and before the packages above. A frame outside has about 680 draws. Three spends 5.2 ms of script on them, or 7 to 8 µs each, where WebGL spent about 2 ms. No single step stands out, so only fewer draws help. The gains are estimates until somebody measures them.

| Idea | What it needs | First estimate |
| --- | --- | --- |
| Culling of static tiles in a compute shader, with indirect draws | Merged materials. Recorded draws are there already, see below. | Streets can be seen from further away |
| Ambient occlusion | Depth and normals after the main pass, at half size | Depth in doorways, under vehicles and trees. 0.5 to 1.5 ms of graphics time. |
| Temporal anti-aliasing | Motion vectors for instances, vehicles and leaves | Quiet wires and twigs. Can replace four-fold sampling, so close to free, but ghosting needs work. |

Lamps came first, since dusk and wet streets gain most. See [graphics](graphics.md#how-the-light-works). They sit in one floating point picture and not in a storage buffer, so WebGL 2 could read them too. On 22 December 2026 they took no more than 0.2 ms more graphics time than the old pass on a wet street at 2448 by 1530, and 0.35 ms of script, on an M1 Max busy with other work. The glow in the air is all that is left of the old pass, at half size.

A lamp with a direction (`ahead` in `Lamp`) is a beam, and one with `WINDOW` added shines out of a wall. A new vehicle uses `headlight()`. Light that a material adds after `setupLights` darkens with its wet film, so the streaks go into the property `lampGleam`, which is added last.

What the ported materials already make cheap:

| Effect | Ready | Still to do |
| --- | --- | --- |
| Mist and light shafts | `optics/mist.ts` fills a grid of 160 × 90 × 64 cells in one compute pass. The sun maps light each cell. | Mist in high places: it lies near sea level now |
| Dense rain and snow | `showers.ts` moves 36,000 drops on High in the vertex shader. `optics/cover.ts` maps roofs, bridges, stop shelters, station rooms, railway stations with their canopies, and rail bridges (marked with `userData.roof`) from above, and ends each drop there. Drops outside the picture, nine in ten, fold up before they look up a roof or a lamp. Near a station it does so on every quality. Vehicles move, so they are not on that map: `dry.ts` gives the shader the bodies of the 16 nearest trams and trains, and no drop falls inside one. A new kind of vehicle calls `keepDry`. | Drops that wait on leaves |
| Lying snow | Banks and roof edges take their shape in the vertex shader from one noise picture. | Depth from a map, so that ploughs, feet and wheels leave tracks |
| Wet streets | `wetPaving` covers the ground. Quays, piers and the building site have their colour in one node each. | The same film on those, on bridge decks and on platforms |

`speck` and `grain` in [grain.ts](../src/render/gpu/grain.ts) give the noise that many of the old shaders carry a copy of. Use them in packages 4 and 5.

## Recorded draws

`src/render/gpu/record.ts` records the draws of what stands still in a square of 200 m and lets WebGPU repeat them. Three still culls and sorts, so tiles, levels of detail and `hold.ts` need to know nothing about it. A shape joins after eight pictures without a change.

- Only opaque shapes take part, and none with an `onBeforeRender` of their own. Shapes with the same `renderOrder` are drawn and recorded together, so the orders follow each other as in Three. With an order of its own, a shape also has to test and write depth. A material needs `steady` if Three would otherwise prepare it in every frame.
- Three keeps one record of a draw for all pictures of one kind, such as the street and what mirrors see of it. Each picture then undoes what the one before found out, and no shape that is in both is ever recorded. `ownRecords` in [own-records.ts](../src/render/gpu/own-records.ts) gives each scene picture records of its own on a computer. The shaders stay shared. A picture that is thrown away and not drawn again for 120 frames lets go of its records. A phone keeps Three's way, as records take memory.
- Three's `BundleGroup` does not fit. It draws all around the eye, misses hidden or swapped children, and is drawn after the glass, which then disappears.
- A check of each shape that Three does itself still runs, so a recorded draw costs about half of a direct one. That saves 0.3 ms of script in a cab and 0.5 ms outside, measured by turns in one page on 22 December 2026.
- Trams at a stop only join because their materials are `steady`. What moves goes the short way below. Fewer parts in each tram help there.
- [shut.ts](../src/vehicles/artic/shut.ts) draws the shut doors of an X54 or X34 as one with the body, all but the glass, which takes 86 → 54 and 53 → 37 parts. Body and leaves stay as parts of the same buffers, for open doors and for shadows. They change places through `layers`, because a changed `drawRange` would escape the recording.

## Shapes that only moved

`src/render/gpu/moved.ts` keeps what Three found out about each draw. When nothing but the place of a shape and its own numbers has changed, it fills those in and draws. All else takes Three's full path: the first draw of each shader in a picture, another material, geometry or shadow setting, an inside-out shape, skins, groups and shadows. Repeated shapes, such as people and cars, go the short way too: only the lists of their places and colours are sent, and only when those have changed. Three keeps a shader for each set of lights, fog and kind of target, so one that is in use in this picture fits all of those. A texture painted anew in every picture, such as that of the lamps, takes the full path once for each shader and the short way after that.

- It is written for one version of Three and turns itself off with any other. `tests/gpu-moved.test.mts` then fails and names what to read again. Do not just raise the number.
- That test draws the same street both ways on a graphics card made for Node, `tests/fixtures/gpu-card.mts`, and compares the pipeline, buffers and textures of every draw after some hundred kinds of change. Add a line there for a new kind, and check that it fails without the guard it is for. Use a pair of shapes: the first draw of each shader always takes the full path and hides the fault.
- What Three prepares in every picture, as its material is not `steady` or its lists are marked `DynamicDrawUsage`, also goes the short way when it stands. The recorder still hears that it changed. It would otherwise record the square, find the shape changed and start again.
- Eight moving trams with 689 draws take 2.7 ms of script instead of 4.5 in Node, measured on a busy machine on 23 December 2026. Nothing is gained for what stands still.

## What the houses hide

`src/render/screen.ts` leaves out of the picture what stands wholly behind the houses. It works this out in the frame being drawn, so nothing appears late and no answer from the graphics card is needed.

- [blocks.ts](../src/render/blocks.ts) finds a few upright blocks that lie wholly inside each house, from the triangles the house is drawn with. Walls, courtyards, passages and slopes are outside them. A line of sight through a block has to cross the house.
- A house counts only once its own mesh has been drawn, which `hold.ts` knows. A tile that still loads, or that a station replaces, hides nothing.
- The main eye and the street views for mirrors leave things out. `shadows.ts` calls `showAll` before it reads any caster.
- The pass for near panes and the picture share one eye. The picture takes over the places and the hidden shapes that the pass has just worked out (`Display.again`), and the pass skips whatever lies past its reach.
- One repeated shape stands for copies all over the street, so Three always draws it. A strip of a street view leaves it out when none of its copies is within. Mark such a shape with `spreadOut` in [spread.ts](../src/render/gpu/spread.ts) and give the metres its shader may move it.
- A shape that its shader places needs a `boundingSphere` of its own, as for Three's culling. Skinned, batched and moving instanced shapes are always drawn.
- Each shape is drawn once before it may be hidden, so that it is ready when it comes into view.
- It is off on phones, where it hides little and costs as much as it saves.

The 40th percentile in one page, on and off by turns, on 23 December 2026 on a busy Mac (load 36 to 96), line 12 while moving:

| Off → on | Draws | Script, ms | Whole, ms |
| --- | --- | --- | --- |
| Night rain | 834 → 448 | 12.4 → 10.8 | 30.3 → 24.6 |
| Rush hour | 765 → 449 | 12.3 → 11.3 | 29.2 → 23.5 |
| Cab | 550 → 486 | 12.7 → 12.6 | 23.5 → 24.1 |
| Metro M1 | 400 → 355 | 9.4 → 9.6 | 19.1 → 19.5 |
| Phone page, rain | 350 → 278 | 36.2 → 36.1 | 41.9 → 42.3 |
