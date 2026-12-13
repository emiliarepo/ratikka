# Optional ground edges for line 12

The compiler reuses the [ground inputs](ground.md), [municipal inventory](helsinki-sources.md) and [track geometry](rails.md) already in Space. No additional downloads or changes to feature IDs, heights, collision or navigation. The renderer changes the material selected between ground sample centres and shades contact and bevels. A bevel has no physical rise.

## Bake

In `compiler/bake.py` import `from .edges import compile_edges`. In `tile`, immediately before packing the ordinary tile, use

```py
raw.update(compile_edges(space, i, k, factor, surface))
```

For separate files, pack the returned dictionary when nonempty and merge into the **matching** tile before material creation. Rebuild whenever the source layers, ground painting or material IDs change. The crossing stream depends on the exact ground bytes. Factor 1 returns an empty dictionary. Old tiles need no migration.

## Detailed terrain shader

In `web/view/terrain.js`, import `{edgeGLSL,edgeUniforms}` from `../edges/index.js`. The helper owns no renderer objects. In `surface`, after creating the land texture and before assigning `onBeforeCompile`, use

```js
const extra = far ? {} : edgeUniforms(tile)
const pixels = extra.rcEdges?.value
const edgeMap = pixels ? arrayTexture(pixels.data,pixels.width,pixels.height,T.RGBAFormat) : null
if (edgeMap) extra.rcEdges.value = edgeMap
mat.customProgramCacheKey = () => far ? 'horizon-2' : edgeMap ? 'city-ground-edges-1' : 'city-ground-3'
```

Replace the previous cache key assignment. Use unsigned normalized RGBA8, no colour conversion, no mipmaps, no Y flip, nearest filtering. The existing arrayTexture defaults work. Inside `onBeforeCompile`, add `Object.assign(shader.uniforms,extra)`. Preserve the existing vertex and far uniform setup. Replace the fragment assignment with

```js
const prefix = far ? 'uniform vec2 extent; uniform sampler2D excluded;\n' :
  edgeMap ? '\n#define RC_EDGES\n' + edgeGLSL : ''
shader.fragmentShader = head + prefix +
  shader.fragmentShader.replace('#include <color_fragment>',far ? farFragment : fragment)
```

In the detailed fragment insert this immediately after the current float id lookup, before swatch selection or any material-specific branch. Pass groundUV in texels, without adding the guard offset.

```glsl
#ifdef RC_EDGES
  float rcAO, rcBevel;
  rcResolve(groundUV,id,rcAO,rcBevel);
#endif
```

Immediately before `diffuseColor.rgb=albedo;` in that fragment use

```glsl
#ifdef RC_EDGES
  albedo *= (1.-rcAO)*mix(1.,rcBevel,nearBlend);
#endif
```

Keep these names distinct from other weather or lighting uniforms. Dispose once per material, including LOD replacement.

```js
mat.userData.dispose = () => { mat.dispose(); map.dispose(); edgeMap?.dispose() }
```

`decodeEdges(tile)` returns null or a fresh `{data,width,height}` descriptor. It accepts raw Base64 or hydrated ground bytes. `edgeUniforms(tile)` wraps that descriptor in `rcEdges.value` or returns an empty object. Call only one of these per material and avoid retaining duplicate decoded copies. One 578² texture costs 1,336,336 bytes on the GPU plus its CPU backing. The shader fetches four RGBA samples and only fetches the four additional ground IDs near edges or bevels. If memory is constrained, enable this shader variant only for the closest terrain LOD and inspect the transition.

## Sampling and storage

A square connects four RC texel centres. Two anisotropic rasterizations scan original polygons along horizontal and vertical centre links using 33 equal steps per link, approximately 1 cm apart. They reproduce stable drawing priority, rail-bed exclusions and the island grass override in Space.textures. The ordinary surface supplies every endpoint. A two-crossing square draws the chord joining its crossings. A narrow mapped curb or exposed rail bed can retain both intersections on a single link. Ambiguous junctions use a centre fan. Features wholly between equal neighbouring IDs may disappear. Very small corners can be clipped and complex junctions can show wedges. The ID switch is hard and may alias at grazing angles.

The optional Base64 `edges` field contains these four consecutive planes, each row-major.

1. One byte per unequal horizontal pair, beginning at its left sample, excluding the last column.
2. One byte per unequal vertical pair, beginning at its top sample, excluding the last row.
3. Contact occlusion in units of 1/64, run-length encoded as byte pairs of value and length minus one, ending at exactly 578² samples.
4. Bevel proximity in the same run format. Zero means absent. For positive codes the distance in metres is `0.48 * (1 - code / 128)`. The shader supplies the sign from road IDs.

Codes 1–33 give a crossing at (code − 0.5)/33. Codes 34–133 and 134–233 encode two crossings for a curb and rail bed respectively. Subtract the range base and use the tens and ones digits as indices of ten equal bins, sampled at their centres. Decoding interleaves RGBA and inserts zero for missing links. Only links with both endpoints in the shared guard band must match between neighbours.

Bevel shading uses the distance to road or road-sett boundaries with pavement, granite, setts or mapped curb. It fades at endpoints and excludes buffered tracks (2.7 m), platform polygons (1.1 m), decks (0.8 m) and mapped zebra locations (half road width plus 3 m). Underlying mapped materials remain visible. Missing crossing records and ambiguous public-space classifications can still produce inappropriate decorative edges. Contact uses the final building footprints including holes and soft radial masks for registered trees and placed furniture. It excludes zebra paint and procedural understory. The building distance grid can show soft steps. Check for double darkening with the final lighting and shadows.

## Local verification

Fourteen factor-3 cells sampled the centre, island, water and eastern streets. Extra standalone JSON compressed with gzip level 5 totalled 401,385 bytes, median 39,481 and range 467–54,529. Per-cell compilation with an already built Space took 11–240 ms, median 182 ms on the test machine. This excludes Space construction, compression and disk writes. Raw and hydrated JS decoding agreed on 218,092 unequal links including 4,884 double crossings. All 11 tested joins matched on shared links and both contact and bevel guard bands. No positive bevel sample fell within 2.69 m of a track centreline or 1.09 m of a platform in these cells.

Chromium WebGL2 on Apple M1 Max rendered adjacent tiles using the detailed terrain fragment, deterministic noise and a flat top-down test plane. Reproduce with 1000 × 650 pixels, +X right, +Z down, camera 2 m above the plane. Compare the GPU material ID at each pixel against an independent rasterization of the original polygons at the viewport resolution. Selected mismatch rates follow.

| Centre X, Z (m) | Width (m) | Ordinary ground | With edges |
|---|---:|---:|---:|
| 0, −110 | 11 | 1.446% | 0.023% |
| 4067, 77 | 16 | 2.534% | 0.199% |
| −57, −188 | 14 | 2.949% | 0.129% |
| 3868.167, 77.5 | 15 | 4.414% | 0.431% |
| 2053.167, −807.167 | 14 | 3.278% | 0.490% |

The diagonal paving join is continuous and the thin median curb no longer breaks into triangles. Residual errors were most apparent at narrow rail-bed ends and multi-material corners. These are sample comparisons, not survey accuracy. The isolated harness does not exercise final lighting, moving cameras, streamed LOD changes, mixed-factor boundaries or either full service direction. After integration inspect both directions at normal and lower frame rates before merging.
