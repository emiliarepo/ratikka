# Scene batches and line 12 bridges

This batch preserves the shared scene construction API, both directions of rail fitting, and the original packed geometry. The same modules are used on all lines in the game and by the geometry checks.

## Using the modules

- Import from `view/mesh.js` in TypeScript. `Point` is the mutable core route triple. A `Vertex` can also be a readonly triple or a rim with extra numeric fields. Batch methods read the first three coordinates. `LinePose` takes the position and tangent of a route pose. Distances are local metres. Keep coordinates in double precision until the batch creates Float32 attributes.
- `Batch.mesh` and `Batch.add` return null for an empty index list. A populated mesh retains the supplied material type. Its `userData.dispose()` releases geometry. A named group's hook calls direct children's hooks and clears the group. Register cleanup on nested groups and keep shared material disposal with the owner.
- `DeckProfile` extends the spatial bridge shape with optional compiled rows and rail heights. `RenderBridge` adds the name and pier stations. A cable bridge requires a pylon. `fitBridges` accepts spans with the four route chainages and returns both rail heights at each station. Previously fitted spans retain their identity. `deck` needs only the box and quad methods for the clearance checks.
- Standalone bridges own their generated grain texture. When weather uniforms are supplied the caller owns the noise texture. The secondary deck finish accepts Lambert materials while main spans use standard materials.

## Acceptance checks

Run `npm run typecheck`, `npm run build` and `node --test tests/mesh.test.mjs tests/railings.test.mjs`. These checks need no city cache. With the compiled local city, run `node qa/decks.mjs` to compare terrain against both ends of each span.

The isolated comparison matched all six bridges byte for byte across 36 meshes, 456,488 vertices and 684,732 indices, including positions, colours, normals and both UV channels. Station profiles and lateral section results matched for compiled rows, fitted fallback and unfitted fallback. Recomputing both directions of rail heights matched exactly. A separate 92,000-vertex scene batch matched as well. Node checks do not exercise Canvas texture painting, shader compilation, physical devices or frame timing.
