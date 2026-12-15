# Metro escalator pair

Import `createEscalator`, `escalatorHeight` and `escalatorSpeed` from
`src/metro/escalator/index.ts`. All distances are local metres.
`createEscalator({run, rise, width, quality})` accepts a horizontal run of 4–100 m,
a positive rise of 0.30–0.63 times that run, at least 2.4 m total width and
`'light'` or `'high'`. Attach its `group` at the lower landing. Call
`update(seconds)` with absolute simulation time, including any signed time
offset. Call `dispose()` when unloading.

The walking surface starts at (0, 0) and finishes at (run, rise) in the XY
plane. Both combs and the curved transitions fit inside that interval.
Use `escalatorHeight(x, run, rise)` for the continuous foot level, including
the flat approaches outside the interval. Each physical tread follows the
profile at its centre. Carry a standing rider by
`Math.sign(z) * escalatorSpeed(run, rise) * dt` along X while on the run.
This gives 0.65 m/s along the central slope. Centre the uphill lane at
+width/4 and the downhill lane at −width/4. The stationary skirts occupy
0.16 m on each side of each lane. Allow extra room for the walker radius.
The host supplies the surrounding floor, lighting and tunnel.

## Replay

After `npm run build`, run `.venv/bin/python qa/metro_escalator.py`.
The isolated WebGL scene uses the metro eye height of 1.66 m, the metro
key and fill lights and two plain floor slabs. It checks signed belt phase,
tread spacing and height, riser coverage, endpoint bounds and camera
continuity. It renders a 14 m ride at 15 frames per simulated second and
samples the 4 m and 100 m cases at six viewpoints. Both simulation rates
run every movement tick. The 72 PNG pairs must match exactly. Inspect
`.local/captures/metro-escalator/` for the 15 Hz views. Indices 0–5 cover
approach, boarding, early ride, midpoint, arrival and exit.

On the M1 Max headless Chromium run all pairs matched. The pair used three
draws plus two for the test slabs. The 14 m pair used 6,460 triangles in
Light and 7,436 in High. These checks cover the kit alone. Station lighting,
wall clearances and movement across the street and hall boundaries need
verification in the host.
