# Verifying a western Metro extension

A service replay is not a station or release check. Use a disposable checkout, build with Node 20 and install the repository Python + Playwright dependencies. Run `npm ci`, `npm run build`, `npm run typecheck` and `node scripts/vendor.mjs`.

## Inputs and identities

Provide the actual `metro.rc` files in `.local/metro-ruoholahti`, `.local/metro-koivusaari`, `.local/metro-keilaniemi` and `.local/metro-aalto` (or give their parent with `--archives`). Include all predecessors through the requested target. Do not copy a newer pack over an older fixture. The explicit pack hashes, stop order, platform codes, boarding sides, street IDs and service week are in [the gate](../qa/metro_corridor.py). See [the rail sources and limits](metro-west-next.md).

## Two different results

1. **Rail only**: `python qa/metro_corridor.py rail-only aalto` checks the archive chain, every short-to-long and same-pack save pair, timetables, full-week separation, rides, manual approaches, delayed runs and transfers in **empty** platform geometry. It does not open a station or launch the city. Both 1× and 4× are driven in the simulation. The live cab is limited to 1×; the 4×/15 Hz stress driver anticipates a powered frame at 90 m berths. A separate [late-command test](../tooling/tests/metro-further-west.test.mts) checks the original 5.596 m overshoot still keeps doors closed.
2. **Playable rehearsal**: `python qa/metro_corridor.py playable koivusaari` uses the real local `web/city`. Use a matching explicit target, e.g. `keilaniemi` or `aalto`, once those stations exist. For a raw rehearsal mount the verified full HRI city in a disposable checkout with only that target's metro.rc substituted locally. Never edit the original data. The raw manifest is checked, not the digest of every raw tile. The lightweight exports in the rail fixture directories do **not** substitute for the full outdoor city. The gate requires real profiles, routes to each deck, signed street thresholds, a hall associated with each route, station obstacles, the full service audit, escalator motion and clearance at both quality levels, walk-in and walk-out checks on every entrance at 15/60 Hz and desktop/phone HUD checks. For an installed compacted city the full inventory must match the reviewed `--pin`, any committed pin and the same target. This checks local data; run the independent [release gates](web-edition.md) before considering any public change.

Keilaniemi requires Line 15 street keys and both real transverse stair
junctions: A↔F and B↔G. The 12-stop rehearsal also tests through-running:
alight at Keilaniemi, reboard the same westbound service and travel to
Aalto-yliopisto. The Aalto test checks 24 door positions at both platform
ends, eastbound boarding and the prohibition against westbound boarding
at the preview boundary. Run `python qa/metro_checkpoint.py --previous-city
<complete-prior-city>` against each prior playable archive to verify an
actual moving Continue checkpoint in the browser in addition to the automated
serialized migration matrix. Never mount a partial rail fixture as a city.

Only the final JSON status with the requested scope and target is a positive result. An intermediate rail report or screenshot is not enough. The checks never set a pin, upload a city, deploy code or modify saved games in a user browser. They do write private QA captures under `.local/captures`. Check the captured approaches, bank, lobby and reverse views against current public plans and photos. Map fidelity, covered public entrances and access to neighbouring galleries require a separate human review.

## Stop conditions

- Unknown archive, missing predecessor, different digest, mismatched pin, changed existing duty or moved landing: stop and reconcile the source, not the assertion.
- A station may have a route but no rendered boarding or walking model. Do not call it playable until the full scene and real browser checks pass. If a hallway needs a turn, use walking and looking rather than teleporting through it.
- A 13-stop corridor is intentionally blocked until an approved Tapiola berth, level and western reversal exist. Register the new source fingerprint, exact modeled entrance IDs, directional rows, layout counts and additional doors to sample. Exercise 8→13, 10→13, 11→13, 12→13 and 13→13 as well as the existing matrix. An inventory review and the checks in `scripts/city_release.py` remain separate requirements; never reuse the ten-stop digest.
