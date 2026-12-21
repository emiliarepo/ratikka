# Working on RATIKKA

RATIKKA is a Helsinki transit game. The Python compiler builds the city. The shared Three.js and WebGL 2 client simulates and renders it.

## Start here

- Resume from the [backlog](docs/roadmap.md), [known issues](docs/issues.md) and latest entries in [progress](docs/progress.md). Record owner requests, corrections and how to verify them. Keep changing priorities in the backlog.
- Check `git status -sb`. Preserve unrelated edits and use isolated worktrees for independent changes. Keep each pull request focused.
- Group related tasks into substantial assignments. Use at most four concurrent subagents plus the lead. Use GPT-6.3 Astra, normally low effort, medium for harder work and low for visual reviews. Only the traffic controller rewrite warrants high effort. Run GPU timings one at a time and watch memory pressure when builds overlap.

## Build and test

Run commands from the repository root with Node 20+, Python 3.11+ and a WebGL 2 browser. Choose the smallest check that exercises the change, then cover affected integrations.

| Task | Command |
| --- | --- |
| Install client dependencies and compile | `npm ci` |
| Rebuild and check TypeScript | `npm run build && npm run typecheck` |
| Run a focused client test after compiling | `node --test tests/releases.test.mjs` |
| Build a first city from open data | `python3 scripts/setup.py` |
| Recompile a prepared city | `.venv/bin/python scripts/build.py` |
| Run a focused compiler test | `.venv/bin/python -m pytest -q tests/test_railcross.py` |
| Check a compiled network and its duties | `node qa/network.mjs web/city` and `node qa/ajot.mjs web/city` |
| Play a prepared build | `npm start` |

Allow several GB for the first [city build](docs/rebuilding.md). Keep the same line profile for acquisition, compilation and route checks. Use a separate output tree for experiments. A partial build can overwrite a working city. Check test skips when a fixture is missing.

For full-city checks, prefer the [City checks workflow](docs/city-checks.md) over a local run: `gh workflow run city-checks.yml --ref BRANCH`.

## Edit the source

- Write strict TypeScript in `src/`, `tooling/` and `browser-tooling/`. Narrow input types and avoid explicit or implicit `any`. For example, edit `tooling/tests/releases.test.mts`, then build and run the generated test above. Leave emitted JavaScript in the build output. After `npm ci`, run `npm run ignores:sync` when adding, moving or removing TypeScript sources. Commit the updated `.gitignore`. Check with `python3 qa/check_ignores.py`. Sync stages compiler output in a temporary directory and leaves obsolete files visible for inspection.
- Keep acquisition scripts, licences, source hashes and overrides in [the source inventory](docs/sources.md). Preserve stable feature IDs. Record unavailable data and failed downloads.
- Ingest EPSG:3879 easting and northing in metres and N2000 heights. Convert to local coordinates before float32 packing. Fix alignment, surfaces, clearances and elevations in `compiler/`. Renderer details must leave compiled features in place.
- Prefer deterministic fixes that also cover ordinary off-route tiles. Reproduce a defect, test a comparable case that must stay unchanged, then verify the packed result. Preserve the [native comparison fixtures](docs/renderers.md) for a [future engine comparison](docs/engines.md#next-graphics-comparison).
- Select [encounters](docs/events.md) directly. Keep the private consultation and local notes out of the game.

## Verify and ship

- Render visual changes in the real client. Start with line 12 in both directions at 15 and 60 Hz simulation steps. Keep repeatable camera settings, report remaining defects and distinguish measurements from targets.
- Assign each Metro station to one agent from research through playable integration and visual verification. Keep platforms, train interfaces, halls, lifts, escalators, signs, all entrances, surrounding streets and terrain fits together. The same owner fixes issues found on the round trip from train to street and back. Record unresolved evidence or verification gaps before calling a station complete.
- Before modelling or revising any Metro or commuter train station, fetch its current diagram from [HSL’s station maps](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat). Use it as the source of truth for layout, entrances, platforms, transfers, lifts and accessible routes. Record the diagram link and date, and flag missing maps or conflicting evidence. Gather photos from multiple angles for each space. For Metro stations also follow the [station reference checklist](docs/metro-station-references.md). Include these requirements in every station build brief.
- On new routes inspect every stop and difficult stretch in both directions. Check cab, passenger, pedestrian and side-street views, bridge ends and grade separation. Fix clipping and broken paths first. Release playable increments through the normal selector without preview labels.
- Never edit, stage or publish the optional reference game in `.local/reference/ratikka`, its archive, assets, generated data or hosting configuration. RATIKKA must build independently. Keep raw downloads, commercial or unresolved assets, tool installations, screenshots, logs and compiled city bundles out of Git.
- Run `git diff --check` before committing and `python3 qa/check_tree.py HEAD` on every outgoing commit. Validate before merging. Update [progress](docs/progress.md) when work lands. Distinguish local results, merged changes and the public edition.
- When players would notice a change, add a note in [changes](changes/README.md). Leave the version, `src/ui/releases.ts` and `CHANGELOG.md` alone. To publish a version or hotfix, follow the [release skill](.agents/skills/release/SKILL.md) and the [web edition checks](docs/web-edition.md). Merging to `main` deploys the game to Cloudflare Pages; local city re-bakes sync separately to Cloudflare R2.
