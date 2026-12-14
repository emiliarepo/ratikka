# Passenger camera · Ikkuna

The [journey lens](linssi.md) draws the view from the selected seat and follows the rider when standing, changing seats and using a door. `src/view/passenger.ts` owns the camera path. The section transforms come from the same fleet used to draw the tram.

## Findings and behaviour

- X54 seats 17 and 18 face the articulation. The old outward turn centred a grey ribbed partition. These aisle seats and their equivalents now look slightly inward through the gangway. The partition remains in peripheral view. Outer seats look past the short window jambs. The eye sits slightly farther forward on the cab-end panes crossed by the dotted livery.
- The Valmet's seat spacing and mullion spacing differ. For example, seat 6 used to look straight at yellow bodywork. Outer seats use a stronger turn towards the glass with separate angles at the two difficult rear posts. Native seat height, folding-seat orientation and high and low floor positions are retained. The sign of longitudinal gaze follows the cushion on both vehicles. A first-row aisle fallback can lean forward by 21 cm when the outer neighbour is occupied. No seat index is substituted.
- Each move starts at the displayed eye, rises above seated heads, uses the central aisle to change rows and lowers over the selected cushion. The eye is reprojected through the live articulated sections and Valmet treads every frame. Rotation eases the original angular difference against the live aim, so pointer deltas take effect immediately. Long journeys cost roughly 0.38 seconds per metre plus the rise, turns and settling time.
- The door path uses the actual portal side and the Valmet front entry offset. A misaligned approach lines up outside the body. Projecting beside the Valmet's high deck originally introduced a 55 cm vertical discontinuity in this approach. The outside segment now stays in the door's sill frame. A closing or departing duty cuts a pending crossing short. A new session or restore clears the path. Reduced motion skips transfers, walking bob and vehicle pulse.
- Camera state never changes the rider, vehicle or selected seat. The session owns occupancy, saves, door permission, walking and the immediate interaction target. Saving in transit restores the selected destination without resuming the camera animation.

## Reproduction

Use an existing built city, the project browser environment and the same timetable. For the optional comparison, preserve the pre-migration lens with `git show 8a33e5c:web/view/lens.js > .local/original-lens.js` after creating `.local`. Only the `before` run substitutes this file in the browser.

```sh
npm run typecheck
npm run build
node --test --test-concurrency=1 tests/{ikkuna,lens,interior,vaunu,valmet}.test.mjs
.venv/bin/python qa/ikkuna.py before  # optional
.venv/bin/python qa/ikkuna.py after
```

Append route keys to either browser command for a subset, using a distinct output directory label for partial candidate runs. The default run writes 83 PNGs and `poses.json` below `.local/captures/ikkuna/<label>/`. Compare files with the same name across runs. The JSON includes world eye and forward vectors, train distances, seat IDs, door traces in portal coordinates, sightline probes and timed motion traces. The QA script freezes the ordinary frame loop and drives the real game, vehicle transforms and lens at controlled intervals. Selected frames render through the production WebGL stage. The road dispatcher is temporarily detached during the matched moving replays because repeated timetable seeks can otherwise hold the tram at a crossing. Each replay must actually advance.

The camera uses 960 × 600, FOV preference 66°, summer clouds and quality 1. Start 12 seconds before the first continuing departure after 42,000 s, preferring an unflipped duty. Direct seat probes are diagnostic and include normally occupied indices. The moving choice uses the first free outer seat in section 1. Curves use the largest absolute curvature sampled at half-second intervals during seconds 6–160 with speed above 2 m/s.

| Route | Vehicle | Initial → selected seat | Curve s (m) | Speed (m/s) | Curvature (1/m) |
| --- | --- | --- | ---: | ---: | ---: |
| 12-0 | X54 660 | 3 → 16 | 99.195 | 3.600 | −0.05711 |
| 12-1 | X54 665 | 2 → 16 | 441.606 | 4.835 | +0.04368 |
| 13-0 | Valmet 109 | 3 → 18 | 157.953 | 2.997 | −0.04792 |
| 13-1 | Valmet 109 | 3 → 18 | 487.906 | 3.319 | −0.04993 |

Check `12-0-seat17`, `12-0-seat18`, `12-0-seat23`, `12-0-seat7`, `13-0-seat6` and `13-0-seat45` for the individual framing cases. Each route also has the following matched images.

- `default` and `curve` show the seated view at departure and on the moving bend.
- `rise` and `rise60` sample 4/15 and 16/60 seconds after standing. `standing` is at one second. `changing` and `changing60` are 1.6 seconds into the seat change, `selected` is at six seconds, `reduced60` is one reduced-motion step after standing and `sit` is 8/15 seconds into sitting again.
- `inside` starts 0.98 m from centre at the first open door, facing out at pitch −0.08. `threshold` and `outside` sample 3/15 and 8/15 seconds after alighting. `sill60` looks obliquely down at the same opening, turning −0.92 rad from outward and pitching −0.62 rad, 7/60 seconds into the move. Both forward exit and backward reboarding are also exercised using walking input.

## Local results and limits

The 12 dedicated camera checks cover every cushion's facing and anchor, both occupied-window fallbacks, moving frames, interruption and pointer input, long seat changes and every portal from both sides of the threshold, including a 1.3 m misalignment. The 1,461-tile city ran in Chromium 160 with WebGL 2 on ANGLE Metal on an Apple M1 Max.

| Per direction | Central rays reaching glass, original → candidate | Nine horizontal probes per seat, original → candidate |
| --- | ---: | ---: |
| X54, 34 windows and 2 first-row aisle seats | 26/36 → 36/36 | 263/324 → 309–310/324 |
| Valmet, 32 windows and 1 first-row aisle seat | 23/33 → 33/33 | 212/297 → 287/297 |

The probes span normalized screen x from −0.4 to +0.4 at mid-height. A clear ray must hit glazing and no other section mesh within 1.5 m. This checks vehicle geometry. Live people, adjacent sections and scenery are outside that metric.

The local run covered sightlines and doorway round trips in all four directions. The matched moving replay finished on 12-0, 12-1 and 13-0. The inbound 13 run stopped after the door checks. In the completed replays, the largest outward step at the first door fell from 0.750 to 0.228 m at 15 Hz and from 0.744 to 0.059 m at 60 Hz. Both exit and return sampled the opening with jamb clearance. Across 105 matched positions per seven-second moving replay the maximum difference between frame rates was 1.09 mm or less, below 0.001 mm in reduced motion. The exact seat and serialized rider survived restore at both rates and motion preferences. The moving eye was within 4 mm of its saved pose, allowing for the vehicle pulse. These are controlled sampling results, with no GPU timing claim.

The overhead X54 sign still crosses the upper view briefly as the rider stands, and some peripheral posts and printed dots remain visible. Long seat-plan journeys take several seconds. The session and action prompts switch immediately, so input can get ahead of the displayed move. A crowded platform or independently moving pedestrian can still overlap the camera. Guaranteed crowd clearance or a held door would require the caller to supply live actor clearances or coordinate a pending transfer with the session. No such hook was added. Physical touch devices, WebKit and unscripted crowd interactions remain unverified.
