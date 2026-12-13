# Bridge surfaces in motion

**Local study, 14 December 2026.** The owner reported moving road texture artefacts between central Helsinki and Hakaniemi. Acceptance checks are a stable deck in both directions at 15 and 60 Hz simulation steps, daylight and rain views through the expansion joints, and unchanged [landing and rail checks](landings.md). The study uses an isolated copy of the lighting worktree. No main branch, public edition or packaged game change is implied.

## What moved

**Pitkäsilta** carries line 12. The banks used world-space asphalt and a wet reflection pass. The deck repeated a fine three-metre canvas in station coordinates and never received those reflections. In the reverse rain view the reflected skyline stopped at the expansion joint. The effect looked especially abrupt as the camera crossed it. The original dash and edge paint was separate geometry 6 mm above the slab. The captures did not establish a collision with the terrain or persistent depth fighting on this bridge.

The proposed finish carries the street aggregate through each joint and eases into quieter wear over six metres. It samples in local city metres. Paint is filtered across the pixel on the deck itself. The centre pair, broken lane separation, cycle boundary and wheel wear are visual estimates. The railheads, bridge surface and physical expansion joints stay in place. The compiled approaches one metre from either end have a 7 roadway, 24 cycleway and 23 footway. Local 2026 Helsinki aerial tiles 1_-4 and 3_-5 were checked for lane patterns only. No imagery is included.

**Hakaniemensilta** is the separate curved road east of the tram bridge. Its old deck fragment shader sampled an unfiltered grid of hashed 24 mm cells. Replacing the grid alone left a conspicuous travelling mesh in sunshine. Disabling only slab shadow casting eliminated it. The double-sided upper skin was casting into its own shadow footprint. Casting from the back faces retains the lower slab shadow over the path. On the fixed daylight road crop the new result matched the disabled-caster control pixel for pixel in all ten frames. The underpass still shows a shaded area.

The asphalt now follows the street palette. Two lanes each way are drawn using a smooth approximation to the space between YLRE faces 646536, 646537, 646585 and 646588. The fit uses ten-metre slices oblique to the street, since the stored straight axis misses the south curve. Widths, dash cadence and paint termination are estimates. Check these against a current street survey before treating them as precise. No new driving or walking data is inferred.

**Other joins.** The old UV distance along the entire width came from the centreline. At the outer 12.2 m offset on Merihaansilta, successive edge lengths ranged from 0.73 to 1.21 times the centre step. World-space staggered paving removes that scale variation. Merihaansilta and Finkensilta still show a change of paving unit or colour on some approaches. Painted lines end at the deck boundary, some railings shimmer at distance, and a wire shadow crosses Pitkäsilta. The reflection probe assumes a local plane, so reflected objects can drift on long grades. Snow cover, complete approach marking continuity and surveys of the other ends remain open.

## Reproduction

Run from the study checkout with the same compiled city, Three.js and Chromium as the lighting build.

```sh
.venv/bin/python qa/deck_motion.py .local/captures/deck --shared
node qa/decks.mjs web --strict
node qa/headways.mjs web --strict
node --test tests/*.test.mjs
.venv/bin/python -m pytest -q tests/test_approaches.py tests/test_secondary.py
```

The optional view names are `pitka enter exit hakan hakanend meri finken under`. The QA scene uses the real track, weather, city, optics and rainlight, with no vehicle or HUD. Each sweep has five frames at 10 m/s, 960 × 600, 56° vertical field, summer 15:00. Direction 0 is clear, direction 1 rainy. The first four views use both step rates, the rest 15 Hz. These are deterministic camera increments, not measured display frame rates. Chromium used ANGLE Metal on an Apple M1 Max. Both strict checks, 43 Node tests and five Python tests passed.

For the clear `hakan` sweep take the 8-bit grayscale crop x [380,535), y [290,375). Subtract the mean of four immediate axial neighbours from each interior pixel. Average the absolute change of that residual across four consecutive frame pairs. At 15 Hz the original measured 1.904 and the final 0.850. At 60 Hz the original measured 2.342 and the final 0.700. This screen-space check includes genuine motion. The controlled shadow comparison is more informative than the magnitude alone.

## Integration boundary

The study's primary patch includes the common finish, line 12 deck and QA sweep. The separate secondary patch targets `web/decks/index.js`, where this build actually implements the other crossings. Apply it after the primary patch to include the shadow fix. Neither patch modifies the compiler, gameplay, stage, city or reflection pass.

The `--shared` QA option demonstrates two recommended renderer connections. Pass the existing weather object to both `createBridges(paths.bridges,weather)` and `otherBridges(paths,weather)` in CityView. In rainlight, register each unique material tagged with `material.userData.deckFinish` under `city.layers.bridges` once through the existing `terrain(material)` hook. This shares the existing projection without another render pass. Without these connections the primary fallback uses sky tint in rain and the secondary fallback stays dry. The standalone run omits `--shared`. Recheck the wet views after integrating, especially if the rainlight shader hook changes.
