# Working on RATIKKA

RATIKKA is a Helsinki transit game. The Python compiler builds the city. The shared Three.js client simulates it and renders it with WebGPU.

## Start here

- Look at the [open issues](https://github.com/emiliarepo/ratikka/issues) first. `gh issue list --label priority` shows what comes next, and milestones group larger work.
- An issue is one result that a player would notice or the owner asked for. It says what a player sees, how to reproduce it and when it is done. Compatibility with old saves is not a goal. Issues are public: no names, private notes or local paths.
- Do not open an issue for a leftover. Fix it now, or add a line to the issue it belongs to. Faults in the map are lines in [#794](https://github.com/emiliarepo/ratikka/issues/794), and one gets its own issue when somebody starts on it. Agents working for a lead report new faults to the lead, who files them.
- End a pull request with `Fixes #N` if nothing is left that a player would notice, so that merging closes the issue. Otherwise write `Part of #N. Left: ...` with what is left. Whoever merges it updates the issue in the same step. Keep no task lists or logs in `docs/`.
- Check `git status -sb`. Preserve unrelated edits and use isolated worktrees for independent changes. Keep each pull request focused.
- Aim to merge every pull request you open. Land small ones early and a stack from the bottom, before you start more. A draft says what it waits for. See [check-changes](.agents/skills/check-changes/SKILL.md).
- Group related tasks into substantial assignments. New agents run on GPT-6.3 Astra at medium or low effort. Performance work goes to Gemini 4 Neon, or to Claude Opus 5.6. Give each agent a list of several tasks and let it report when a pull request is ready. Finished work that passes its checks does not wait for the owner.

## Share the computer

Many agents work on one computer. Its processor and memory run out long before its GPU.

- Check free processor time, memory and disk before a build, a bake or a new agent. `top -l 2 -n 0` shows how much is idle. The load average counts waiting processes too and misleads. Run heavy work with `nice -n 15` and one or two processes. Stop what you no longer need.
- Start every browser through `python3 qa/turn.py browser COMMAND`, and every city build, long test and film through `python3 qa/turn.py heavy COMMAND`, for a few minutes at a time. Builds and type checks take their own turn. What else takes under half a minute needs none: start it with `nice -n 15`. Run client tests with `python3 qa/turn.py tests FILES`, and pictures without a city, such as `qa.lineup`, with `python3 qa/turn.py quick COMMAND`. Two browsers run side by side, and a third only while 3 GB of memory are free. Add `--alone` when you measure time or smoothness, and only then. Going ahead of the line (`--urgent`) is only for what the lead names.
- Do not measure frame times for an ordinary visual change. One comparison per release covers them. See [when to time](docs/performance.md#when-to-time).
- Work in batches. Put small related fixes into one pull request, run City checks once per batch, and leave to GitHub what it runs anyway. Take the pictures of a batch in one browser turn.
- Send long tests and rides to GitHub. Encode video with the hardware encoder and keep `libx264` for the final file.
- On battery, only read, write and run tests under a minute.
- When the disk is short, `python3 qa/worktrees.py` lists the worktrees that could go and what links into the others. It deletes nothing, and neither do you without asking.

## Skills

Read the matching skill before you start.

| Work | Skill |
| --- | --- |
| Any change a player can see | [visual-check](.agents/skills/visual-check/SKILL.md) |
| Reviewing, testing and merging pull requests | [check-changes](.agents/skills/check-changes/SKILL.md) |
| Compiler or map data, and publishing a city | [city-bake](.agents/skills/city-bake/SKILL.md) |
| Metro and commuter train stations | [station-work](.agents/skills/station-work/SKILL.md) |
| Traffic admission and reservations, and trains that wait for each other | [verify-traffic-protocol](.agents/skills/verify-traffic-protocol/SKILL.md) |
| Release notes, versions and hotfixes | [release](.agents/skills/release/SKILL.md) |

## Build and test

Run commands from the repository root with Node 20+, Python 3.11+ and a browser with WebGPU. Choose the smallest check that exercises the change, then cover affected integrations.

| Task | Command |
| --- | --- |
| Install client dependencies and compile | `npm ci` |
| Rebuild and check TypeScript | `npm run build && npm run typecheck` |
| Run a focused client test after compiling | `node --test tests/releases.test.mjs` |
| Run client tests that need the city | `sh qa/with_city.sh node --test tests/streaming.test.mjs` |
| Build a first city from open data | `python3 scripts/setup.py` |
| Recompile a prepared city | `.venv/bin/python scripts/build.py` |
| Run a focused compiler test | `.venv/bin/python -m pytest -q tests/test_railcross.py` |
| Check a compiled network and its duties | `node qa/network.mjs web/city` and `node qa/ajot.mjs web/city` |
| Play a prepared build | `npm start` |

Allow several GB for the first [city build](docs/rebuilding.md). Keep the same line profile for acquisition, compilation and route checks. Use a separate output tree for experiments. A partial build can overwrite a working city. Tests that need a city skip themselves, so run [City checks](docs/city-checks.md) before you call them passed.

For full-city checks, prefer the [City checks workflow](docs/city-checks.md) over a local run: `gh workflow run city-checks.yml --ref BRANCH`.

## Edit the source

- Set graphics costs in [levels.ts](src/render/levels.ts), read `stage.level` and compare both screen sizes with `qa.look`.
- Write strict TypeScript. The game is in `src/`. Tests are in `tests/`, and tools sit in the folder they serve: `qa/`, `scripts/`, `compiler/` or `desktop/`. Code that a check runs inside the page goes in `qa/page/`. Narrow input types and avoid explicit or implicit `any`. For example, edit `tests/releases.test.mts`, then build and run the generated test above. Leave emitted JavaScript in the build output. After `npm ci`, run `npm run ignores:sync` when adding, moving or removing TypeScript sources. Commit the updated `.gitignore`. Check with `python3 qa/check_ignores.py`. Sync stages compiler output in a temporary directory and leaves obsolete files visible for inspection.
- Keep acquisition scripts, licences, source hashes and overrides in [the source inventory](docs/sources.md). Preserve stable feature IDs. Record unavailable data and failed downloads.
- Ingest EPSG:3879 easting and northing in metres and N2000 heights. Convert to local coordinates before float32 packing. Fix alignment, surfaces, clearances and elevations in `compiler/`. Renderer details must leave compiled features in place.
- Never turn a feature on through the address (`?bike=1`). Unfinished features are on for everyone on the beta and off in the release, decided in one place, and that line goes when they are released. Keep switches for experiments on throwaway branches. `?qa` and `?webgl` are for checks.
- The vehicles follow photographs of the real ones, odd details included. Before you report, remove or "fix" something strange on a tram or train, read [strange but right](docs/vehicles.md#strange-but-right) and look at a photograph of the real vehicle. The green dots on the windows of a tram are its livery.
- Prefer deterministic fixes that also cover ordinary off-route tiles. Reproduce a defect, test a comparable case that must stay unchanged, then verify the packed result.
- Select [encounters](docs/events.md) directly. Keep the private consultation and local notes out of the game.

## Verify and ship

- Render visual changes in the real client. Start with line 12 in both directions at 15 and 60 Hz simulation steps. Keep repeatable camera settings, report remaining defects and distinguish measurements from targets.
- One agent owns a station from research to the finished walk. Follow the [station skill](.agents/skills/station-work/SKILL.md) and include it in every station brief. HSL’s current station map decides the layout.
- On new routes inspect every stop and difficult stretch in both directions. Check cab, passenger, pedestrian and side-street views, bridge ends and grade separation. Fix clipping and broken paths first. Release playable increments through the normal selector without preview labels.
- Never edit, stage or publish the optional reference game in `.local/reference/ratikka`, its archive, assets, generated data or hosting configuration. RATIKKA must build independently. Keep raw downloads, commercial or unresolved assets, tool installations, screenshots, logs and compiled city bundles out of Git.
- When you are corrected, or fix a mistake that happened before, make it impossible. Add a row to [mistakes that cannot come back](.agents/skills/check-changes/SKILL.md#mistakes-that-cannot-come-back).
- Run `git diff --check` before committing and `python3 qa/check_tree.py HEAD` on every outgoing commit. Validate before merging. Put lasting rules and measurements in the matching [guide](docs/README.md) when work lands. Distinguish local results, merged changes on the beta and the released version. "Live" means released.
- When players would notice a change, add a note in [changes](docs/changes/README.md). Leave the version, `src/ui/releases.ts` and `CHANGELOG.md` alone. To publish a version or hotfix, follow the [release skill](.agents/skills/release/SKILL.md) and the [web edition checks](docs/web-edition.md). Merging to `main` updates only the [beta](https://beta.ratikka.pages.dev). A new version tag deploys the game to Cloudflare Pages; local city re-bakes sync separately to Cloudflare R2.
