# Same-archive Forum, Ruoholahti and University pilots

Private app integration from verified Central D/K joint base `f9189807`:

- Forum G's west/east leaves and Mannerheimintie H share one physical
  component. The two G approaches cut just the exact lower frontage of
  `b739801`; the separate D canopy `b784838`, neighbouring `b831677`,
  protected H building and original walls remain independently owned.
  The new branch requires the verified D/F/Sokos link.
- Ruoholahti A and B share one hall leading by stairs/escalators to the
  actual packed deck. Ground opening: only the exact office shell
  `b745638`. This is `b53db8c` only. The provisional lift
  implementation `0fa30fc` was **not** imported or enabled.
- University A (Vuorikatu/Kaisa House) and B (Vilhonkatu) share the
  fitted below-ground hall and actual platform landing. Only the exact
  A-owned landmark shell aperture opens; B cuts only the exact recess
  owner `b741008`. University C/D/E/F/G and all
  accessibility routes outside this pilot remain unqualified.

The scenario enables all 23 expected pilot door IDs at once using the
exact, read-only 16-station city revision
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The original archive HTML, city chunks, packed alignments, and the
loopback/exact-manifest gate remain unchanged. The local client overlay
uses the latest compiled JS. The original published ground/blocker
fixture is a **different**, frozen revision
`f2bb179038a4726b3c9b1f70a539b876762e5bf0370c220d94548d45d9739b04`;
do not replace one by the other.

```sh
# ORIGIN is the actual loopback-only exact archive relay.
python qa/metro_forum_gh_cross.py "$ORIGIN" --combined
python qa/metro_ruoholahti_public.py "$ORIGIN" A --combined
python qa/metro_university_shared.py "$ORIGIN" --route a-b --combined
python qa/metro_central_cross_exit.py "$ORIGIN" --combined
python qa/metro_street_threshold.py "$ORIGIN" --preview --combined --width 1320 \
  --door n256203377 --require-depth --require-state
```

Every `--combined` command verifies the full live portal registry
before starting. Passing these normal keyboard routes shows functional
continuity on the tested browser, not physical-phone/Safari support,
completion of all 16 stations, lift accessibility, or photo-perfect
appearance. Never publish this fixture or use it as a release approval.


The combined 1320 px Forum G East → H test completed 23 waypoints
through the actual underground joining corridor, not down to the
platform. Across the two thresholds the largest step was 5.503 cm, with
no yaw/pitch step, no main-frame depth clear and no all-actor-suppressed
draw in 500 sampled near-door views. The exact original separation,
roads, timetable and fleet objects remained live; game time advanced
68.673 s. This validates the distinct G and H street thresholds in one
route, not every Forum door or a Metro-to-rail interchange.


## Joint browser results

| Normal Explore route | Reached | Measured points | Largest doorway step | Sampled street draws |
| --- | --- | ---: | ---: | ---: |
| Forum G East → H | Shared lower hall and H pavement | 23 | 5.503 cm | 500 |
| Ruoholahti A → B | Archived platform at −22 m and B pavement | 30 | 3.666 cm | 407 |
| University A → B | Archived platform at −22 m and B pavement | 29 | 3.737 cm | 411 |
| Central A → B | Archived platform at −22 m and outer Kaivokatu pavement | 23 | 3.768 cm | 500 |
| H → H | Actual descent (0.337 m) and same pavement | Threshold only | 3.956 cm | 285 |

Every run mounted all 23 expected physical doors, kept the same
surface separation state, and had no doorway yaw/pitch steps,
main-frame depth clears, suppressed street groups, or game/shader
errors. Ruoholahti monitored both thresholds and verified the −22 m
height against the active station before choosing the real alternate
exit. University and Central verified the same. The only 404 recorded
by Ruoholahti's network observer was `vehicle-mark.json`, an optional
local-mark resource that the immutable city route intentionally rejects
(see `tooling/tests/city-release.test.mts`).

The local browser app's `main.js` SHA-256 was
`338007f2c646f6004d3c391f60e8d3252dc1587d721544eb0472064045416acb`.
Build/typecheck and 73/73 focused exact tests passed, with no fixture
skips. No production, GitHub, main, or archive files changed. The joint
Forum passes cover the physical shared-hall cross-exit and H's exact
threshold; the earlier full Forum platform proofs are separate tests,
not reruns on this combined client.
