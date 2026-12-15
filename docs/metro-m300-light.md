# M300 tunnel light

The aim is to see motion from the passenger seat without losing the view through the glass. The leading car samples the alternating left and right lamps in [the bore](../src/metro/bore/index.ts) along the rail. The warm patch falls to zero six metres from the lamp. The two ceiling strips reflect faintly in fixed side windows. Both effects use the existing meshes. The reflection assumes a seated eye and continuous strips. Riders and moving door panes keep their original materials.

## Integration

After the train pose and station light are known, call the following once per frame on the player's model. Use zero when leaving the saloon or handing off a model that remains visible.

```ts
own?.model.saloonLight(quality === 'high' && view === 'saloon' ? 1 - light : 0)
```

The existing station fade controls the whole leading car. The calculation uses its centre plus the vertex's forward offset. Keep the 18 m spacing and alternating side in sync with the tunnel fixtures. The model does not check individual lamps omitted near portals. This hook is optional and disabled by default.

## Checks on the five-station fixture

Run `npm run build`, `node --test tests/metro-m300.test.mjs` and `.venv/bin/python qa/metro_m300.py`. The latter switches the materials with all left doors open and checks clearance and resource release over six train lifetimes.

Local headless Chromium comparisons used the first leg from each end at 11:05, the [view fixture](../browser-tooling/metro-views.mts) and a temporary call to the hook above. Capture the departure stop with the doors open and the moving midpoint from the cab, passenger seat and seat turned toward the window by 1.1 radians. Compare a second render of the same frozen scene with the hook enabled. The regular client only draws once.

- At 960 × 540 and 390 × 844, the passenger fields of view were 66° and 76°. All 64 paired images matched across 15 and 60 Hz simulation. Light, cab and open-door images matched with the hook on and off.
- In High the desktop midpoints used 43 and 28 calls from the seat and 51 and 18 looking out the window. The three-second clips sampled each direction at 15 fps with 60 Hz simulation. All 154 on/off pairs had equal draw, triangle, geometry and texture counts.
- Two additional shader programs compiled on first use. Far detail allocated none. The isolated renderer returned to zero tracked programs, geometries and textures after each disposal. GPU timings were outside this check.
