# Line 12 rail and ride checks

Run with Node 20.18 or newer from the checkout. Supply a complete, trusted web directory containing both the runtime and compiled city. The tool executes that runtime and resolves Three.js from the web vendor directory or the QA checkout's installed dependency.

```sh
node --test tests/headways.test.mjs
node qa/headways.mjs web
node qa/headways.mjs /path/to/other/web --strict
```

Standard output is one JSON object. A completed scan sets `ok` and lists results by direction. Strict mode exits 1 on blocking failures. Missing inputs, unsupported tiles and invalid numbers abort the scan. Use a completed bake so all cells belong to the same build.

## Reading the report

- `s` is horizontal distance in metres from the extended route origin. Each stop covers the interval halfway to its neighbours. Failures within 0.5 m of each other for one metric share a row with the worst sample and its nearest stop at the start of the row.
- `terrainMm` and `deckMm` give the highest surface relative to the rail datum. Positive values mean burial. The reflective top sits 1 mm higher and the inner check lip 13 mm lower than datum. The gate requires at least 13 mm below datum across all probes. Terrain and decks are tested independently even where both exist.
- `lod` counts longitudinal stations with insufficient terrain clearance at 1, 2 and 4 m mesh spacing. Only the first count blocks. A station counts once even if multiple offsets fail. Terrain peak detail gives signed lateral metres, positive to the right. Deck detail also includes the source way.
- Each stop's `jumpMm` lists the largest absolute displacement error at 60 and 15 Hz respectively. The expected displacement integrates the two bounding speeds by the trapezoid rule. Changes of acceleration within a frame can give small nonzero values. The ride checks also compare the passenger's position with the same scheduled vehicle in live traffic and verify terminal arrival.
- `peaks` locates route-wide extremes. Car detail uses zero-based X54 section indices from the front. `curvaturePerM` is absolute smoothed curvature, whose reciprocal gives radius in metres.

## Coverage and regression limits

The sweep includes the extended ends, switches and terminals. It subdivides each rendered path segment at most every 0.19 m of chainage and interpolates its endpoint normals like the track stripes. Nineteen lateral probes cover both head edges and centres, gauge faces, check lips and intervening ground. Each terrain cell uses the same two triangles as the renderer, including the diagonal on coarser meshes. The deck check captures fitted paving, track and expansion-joint quads from the bridge builder and includes compiled supplementary crossing faces. It requires a deck inside declared bridge spans with a 1 m allowance at their ends. It does not inspect decorative objects, branch rails, or GPU visibility.

The following are regression thresholds chosen for this check, not surveyed design limits.

| Metric | Limit |
| --- | ---: |
| Horizontal distance error / chainage step | 1% |
| Sideways step against the route tangent | 12 mm |
| Change in segment heading | 0.1 rad |
| Smoothed radius | ≥14 m |
| Absolute grade | 7% |
| Section centre distance error / chainage step | 8% |
| Section yaw rate per metre | 0.09 rad/m |
| Relative yaw at articulation | 0.5 rad |
| Joint separation or front end position error | 2 mm |
| Ride displacement residual | 1.5 mm |
| Longitudinal / lateral acceleration | 1.25 / 1.6 m/s² |
| Reverse motion or rider to NPC disagreement | 0.001 mm |
| Terminal error | 1 mm |

One scheduled trip per direction uses the first departure between noon and 13:00 in the service week, falling back to the first available run. It runs at normal speed with fixed frame times. This isolates position discontinuities from wall-clock rendering stalls. X54 section lengths and rail offsets mirror the current vehicle and stripe definitions and need rechecking if those models change.

## PR 8 baseline

On the original local city at f225cdf, the sweep covered 46,177 outbound and 45,631 inbound stations. Near terrain failed at both ends of Pitkäsilta in both directions and outbound near Korkeasaari. The latter peaked 22.04 mm above datum at 2,975.65 m. The fitted deck surface stayed at least 31.41 mm below datum. No scheduled ride jumped or diverged from traffic. Across both directions the largest displacement residual was 0.076 mm at 60 Hz and 1.242 mm at 15 Hz, rounded upward. Re-run the gate on each rebuilt city.

When `paths.rc` includes the operating turns, the sweep follows the same
two running paths as the playable fleet, including the complete diagonal at
Yliskylä. Compare the incoming and departing world poses when the scheduled
trip ID changes. Vehicle identity must survive that change. Older city files
use the original point-to-point reference check.
