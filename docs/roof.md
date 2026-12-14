# Upper storeys and standing seams

The old renderer treated every near-vertical surface like a street façade. At the Mikonkatu corner of Yliopistonkatu 7 (b741129) this put half a row of apartment windows into a tapering 23.9 × 1.5 m strip of copper between two sloping roofs. At Mikonkatu 11 (b744152) it gave an elevated enclosure fragments of wall finish.

[Roof classification](../src/view/roof.ts) uses the combined area and height range of each vertical plane in the existing wall pass. Narrow high strips and wedges get the same metal as the adjacent roof. A short rooftop casing gets a darker solid finish. A rectangular setback wide enough for a full storey gets a complete attic row. A broad ground-floor plane keeps its original bays even when triangulated. The shader lays filtered seams down the pitch and avoids drawing ribs on flat caps. It reuses existing attributes. There is no new mesh, texture or draw call.

## Verification

Run the normal build and typecheck, then run `node --test tests/roof.test.mjs` and `node qa/roof.mjs`. The latter reads the current packed city and counts actual geometry in cells intersected by service routes. In the 30-direction city, 1,382 of 3,058 ordinary surveyed buildings have at least one vertical triangle receiving a roof finish. The 9,609 classified faces include 8,159 strips or wedges and 1,450 casing triangles. Twelve building records have a Mikonkatu address. These are counts of the material rule firing, not an estimate of previously visible errors.

The matched WebGL set uses 844 × 474, clear summer weather and eight points from z = −300 to 246 in 78 m steps. Set x = −36 + 0.08z. For each sign d = ±1, look from (x − 21d, 60, z + 51) towards (x + 35d, 26, z) with vertical field of view 66° at noon. Also look from (x, 46, z + 78) towards (x, 25, z − 32) at 70°, 10.5 h. The clearest case is d = +1 at z = −66. Both directions of line 12 were also exercised in the game at 8×.

The rule changes material placement only. Survey ridges remain angular. Actual dormers and plant rooms can have similar dimensions, and small genuine windows may be omitted. Buildings where an unbroken wall runs all the way to a pitched gable still share the main façade layout. Recheck against the source before changing any silhouettes.
