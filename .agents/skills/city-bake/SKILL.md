---
name: city-bake
description: Rebuild RATIKKA city data, compare it with the published city and publish it. Use for compiler or source data changes, new map data, and any change to deploy/city.sha256.
---

# Rebuild and publish the city

The published city is immutable and players depend on it. The owner has approved publishing finished cities without asking each time, as long as every check passes, the pictures have been looked at and the game stays playable. **Ask first if a check fails, if any place gets worse than the live city, or if something published would be changed or removed.** Agents working for a lead never publish. The lead does.

## 1. Try a few tiles

Prove a compiler change on a handful of tiles before a full bake. [Bake a few tiles](../../../docs/rebuilding.md#bake-a-few-tiles) shows how to do it in minutes on top of a finished stage. Set `RATIKKA_OUT` to a new folder in your worktree. Never write into `web/city`, a stage folder or another agent's bake. Trial areas can look right while a rule breaks places elsewhere, so before a full bake also [lay the ground of the whole region](../../../docs/rebuilding.md#lay-only-the-ground-of-the-whole-region) and run `qa.world` on it. Prefer a rule that fixes the whole city over a patch for one place, and include ordinary tiles that must stay the same.

For ground or wall changes, include the eight tiles in `qa.ground_trial.CELLS` and their neighbours in the trial. Run `python3 qa/turn.py heavy .venv/bin/python -m qa.ground_trial TRIAL/city LIVE/city` before the regional bake. It checks the railway cutting, walls below bridges, a bank in Pasila, the Ilmala steps, two footways and an ordinary street. It stops for missing stretches of railway wall over 5 m, new spikes over 1 m at wall feet, bridges that leave too little room above trains or trams compared with live, and ways newly blocked in the [street scan](../../../docs/street-scan.md). Use the same mapped ways as that scan. This check needs no graphics chip. Run again with `--cells` for other trial tiles.

**When several compiler changes ship together, try them together.** Changes that are good alone can close a path when they meet.

1. Merge all of them into one branch and bake about 50 places with it: the places each change should fix, the worst places of the last city, stations, bridges, and ordinary streets.
2. Run the checks from step 3 below on the same tiles of the trial and of the published city, and compare only those.
3. Walk every way that was open and is now closed or narrower. A closed way at a station, a stop, a railway, a main road or a named cycle route stops the map. Look at pictures of lost walls near paths.
4. Fix the rule. If that cannot wait, [keep the place as it is](../../../docs/rebuilding.md#bake-a-few-tiles) in `restored_places.json`, and list it with its cause in [#794](https://github.com/emiliarepo/ratikka/issues/794).
5. Bake the whole city only when nothing in the trial is worse than live.

**A clean trial does not prove the whole city.** In December 2026 eight places outside the trial were worse than live. Look over the first finished city for closed ways, for ways that became steep and for mounds that stand alone, before the long checks. Also check each kept place again. In that bake 24 of 52 were no longer needed.

## 2. Bake everything

1. Merge every compiler change that should ship. A second full bake costs more than waiting for one.
2. Refresh sources only when needed. Check for silently cut downloads and record hashes in [the source inventory](../../../docs/sources.md).
3. Follow [the rebuilding guide](../../../docs/rebuilding.md) with the regional line profile, which ends in `,15`. Use the same profile for every step. Run it with `nice -n 15`, `--workers 5`, single-threaded BLAS and one bake at a time. Three workers took at most 12.4 GB on a Mac with 34 GB. Watch memory with five.
4. Run `scripts/regional_bake.py` from a second checkout with a finished `npm run build`. It bakes, builds the extras and runs `compiler.validate`, `qa/network.mjs` and `qa/ajot.mjs`. For a long raw bake add `--checkpoints .local/raw-steps` from the start. Restart with `--from bake`, a fresh output and the same private checkpoint folder. See [rebuilding](../../../docs/rebuilding.md#restart-a-raw-bake). Repeat the later steps with `--from extras`. It stops when the bake lost a tile or a house of the city given with `--against`. Check that the log has a "Street lamps" line.
5. Run `scripts/stage_region.py` with the published stage. It adds the railways, keeps the tiles that Metro rooms were fitted to and writes `release.json`. Then run both QA scripts on the new `city` folder too, because the railway steps change the ground and lift bridges.
6. Before the long steps, run `qa/tile_edges.py STAGE/city --most 2` and `qa/bridge_room.py STAGE/city LIVE/city`. They take a minute. The first finds ground that differs between two neighbouring tiles. The second finds bridges that leave a track less room than the live city does. Repeat both on the finished city, then without `--most`.
7. Take every `network.mjs` failure seriously. In December 2026 it was the only check that saw an earth bank across the line 15 tracks.
8. On the final stage, after ramps, walls and restorations, link its `city` directory as `web/city`. Run
   `sh qa/with_city.sh node --test tests/metro-branch-clearance.test.mjs tests/metro-west-clearance.test.mjs tests/metro-bore.test.mjs`.
   Then run `node qa/scene_places.mjs web/city` and
   `sh qa/with_city.sh node --test tests/encounters-city.test.mjs tests/kohtaukset-city.test.mjs tests/city-bikes.test.mjs tests/ring-ways.test.mjs tests/approaches.test.mjs`.
   They find what the game itself puts into the city and the new map now stands in the way of. Move it in the same release.
   Confirm that no test skipped. The network sweep does not drive the M300 through the 28 tunnel mouths.
   If a later pass filled a cutting, run `scripts/patch_metro.py` into a fresh stage, check both branches again and compare the affected mouth in the client before pinning the new inventory.

## 3. Compare

Upload the city, then run all of the following checks on GitHub with one command. It compares with the live city, reports in one place and stops early when houses are lost:

```sh
gh workflow run map-checks.yml -f city=REVISION
```

[The guide](../../../docs/map-checks.md) says what each job means. The list below says what to explain in each result. Client tests, sizes and pictures are not part of the command.

- Run [`qa.world`](../../../docs/world-check.md) on the new city `--against` the published one. Explain every severe kind that grew and every end of a bridge that closed, and look at the worst places in the game.
- Run [`qa.street_scan`](../../../docs/street-scan.md) on both cities, the new one `--against` the published one. No house may have a `wall not drawn`. No `earth on a track` may be new. Read the first list, ways that were free and have a step now, and look at each near a line. Then look at the largest new finds of each kind. `way raised` and `way lowered` are only changes: check the map source, a mapped tunnel or bridge, before you call one a fault.
- Run `qa.city_quality` on the published and new city with `--baseline` and `--strict`. Explain every lost tile, building or model.
- Run `node qa/rail-clearance.mjs NEW/city` and the same on the published city. It lists every bridge, wall, building, platform and bank of earth that reaches into an I or P train. Explain every new place.
- Run `qa/wall_openings.py NEW/city`. It lists every street, path and stair that a retaining wall blocks, and fails if there is one.
- Run `qa/walls_beside_tracks.py NEW/city LIVE/city`. It fails when retaining walls beside tracks have gone.
- Run `python qa/streets_on_rails.py NEW/city LIVE/city`. It fails when a street lies on the rails of the Metro or a train where the live city has none.
- Run `scripts/house_cuts.py NEW/city`. It fails if a house names the wrong triangle for a wall that it shares with its neighbour, which takes walls away.
- Run every client test with the new city linked as `web/city`. GitHub has no city, so it skips the tests that walk through station doors and over bridges.
- Compare file count, total size and the largest tiles. A bigger city slows phones.
- Take [matching pictures](../visual-check/SKILL.md) of the places you meant to fix, every Metro entrance, line 12 both ways and a few untouched streets.

## 4. Package

`scripts/city_release_v3.py` accepts one known city. For a new one, update its `CANDIDATE`, and its cell and supplement counts or producer if they changed, in a reviewed commit. A file that older cities lack goes into `OPTIONAL` there and nowhere else. Then package and check without uploading, as [the web edition guide](../../../docs/web-edition.md) describes. Run the flicker checks there and the [combined check](../check-changes/SKILL.md) on the new stage.

The far view of a stage is in squares. `stage_region.py` cuts them at the end. Every city is pinned to its client, so a client that needs new data goes into the same pull request as the city that has it.

## 5. Publish

1. Check line 12, the ring line, every Metro entrance and old saves on the exact digest. Compare its pictures with the live city using the same client.
2. Upload that digest following the web edition guide. Credentials stay in the Keychain. The upload can be resumed, and never replaces existing files.
3. Open a pull request that changes both files in `deploy/` together, with the baselines recorded again. `python3 -m qa.check_city` names what is missing. Wait for its checks and merge it.
4. [Release a version](../release/SKILL.md), because players get the city only with a new version. Then check the live site, one late tile and an already open tab. To roll back, deploy the previous version tag. [What storage keeps](../../../docs/web-edition.md#what-storage-keeps) says which older cities may go.
5. Tell the owner what changed, with pictures, the size change and the defects that remain. Tick the lines in [#794](https://github.com/emiliarepo/ratikka/issues/794) that the city fixed, add new faults there, and close the issues it solved.
