# WebGPU

The game moves from WebGL 2 to WebGPU on the branch `webgpu`. Three's `WebGPURenderer` draws everything. A browser without WebGPU gets the same renderer on WebGL 2. Shaders are written once, in Three's shading language (TSL). There will be no second set in GLSL.

A material that is not ported still draws, but plain: its `onBeforeCompile` hook is ignored. A `ShaderMaterial` draws in the flat colour of `userData.plain`, or not at all without one. `console.table(ratikka.stage.unported())` lists what is left in the scene.

| File | Holds |
| --- | --- |
| [display.ts](../src/gpu/display.ts) | The renderer, its start, faults and a lost device. `?webgl` in the address forces the fallback. |
| [nodes.ts](../src/gpu/nodes.ts) | Uniforms of the whole picture. |
| [direct.ts](../src/gpu/direct.ts) | Stands in for `src/optics` until its passes are ported. |
| [unported.ts](../src/gpu/unported.ts) | The list of what still holds GLSL. |
| [sky.ts](../src/view/sky.ts) | The first ported material, and the model to copy. |

## Port a material

`sky.ts` was a `ShaderMaterial`. A line of its GLSL and the same line now:

```glsl
col=mix(col,horizon,min(.91,mist*.93)*exp(-h*2.));
```

```ts
col.assign(mix(col,horizon,min(.91,u.mist.mul(.93)).mul(exp(h.mul(-2)))))
```

- Values in `sky.u` are nodes with a `.value`. The code that sets them stays as it was, and shaders use them directly.
- End a node with `.toVar()` when it is used more than once or assigned to. Write branches with `If` and loops with `Loop` inside `Fn`.
- Remove the GLSL when the port is done. The list of unported materials then gets shorter by itself.

## Compare the pictures

Keep the `web/` folder of a build of main, then run

```sh
.venv/bin/python -m qa.webgpu_views STAGE --before MAIN_WEB line12-cab line12-outside
```

The sheet in `.local/webgpu` shows main, this build and the difference, brightened four times. Black means equal. `--unported` prints the list, `--webgl` tests the fallback and `--shader NAME` writes the shader that Three made for a named object. `faults` counts what the graphics driver complained about and must stay at zero.

## Traps

- **Three 16-bit or 8-bit values.** WebGPU has no such vertex format. An interleaved buffer needs a spare fourth value. Three pads separate attributes by itself.
- **Fog.** Three adds it even to a material with its own `fragmentNode`. Set `fog=false`.
- **Depth.** The range is reversed: near is 1 and far is 0. A vertex node that places something at the far end must write 0. In the fallback it may be 1, so ask `renderer.reversedDepthBuffer`.
- **Textures with depth** (`Data3DTexture`) get no mipmaps. Sample level 0 and fade fine detail with `fwidth`.
- **Several frames in one animation callback.** Three counts them as one, so shadows and light colours would stand still. `stage.frame` calls `display.beginFrame()` for this. Code that calls `display.render` by itself must do so too.
- **Shadow pass.** `shadowMap.render`, `customDepthMaterial` and global `clippingPlanes` are gone. Shadows go through the node in [shadows.ts](../src/view/shadows.ts), alpha in a shadow comes from the material's own nodes, and cuts need a `ClippingGroup`.
- **Counters.** `info.render.calls` counts passes. Draws are in `info.render.drawCalls` and shaders in `info.memory.programs`.
- **A lost device.** Three cannot recover. The game saves the journey and offers to reload.
