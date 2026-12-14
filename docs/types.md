# Strict TypeScript migration

The simulation core, surface decoding, timetable, shared-track protection, seat and driving physics, audio, line directory, controls, map, cameras and parts of the renderer already use strict TypeScript.

## Remaining work

Finish the rewrite in small, independently releasable changes. At [the PR #55 merge](https://github.com/emiliarepo/ratikka/commit/f4aad996ad88cf26592ba32d5e31e08708feef37), Git tracked 191 TypeScript implementations and two declaration files under `src/`, plus 103 JavaScript files under `web/`. Of those 103, 39 are in `web/landmarks/`. Count tracked files to see what remains after a build.

1. Convert `web/ui/` and `web/life/` alongside their callers. Retire `src/ui/title.d.ts` and `src/life/index.d.ts` as their implementations land. Check menu, boarding and passenger interactions.
2. Convert the remaining scene, traffic, track, building and landmark modules in groups. Compare geometry, disposal, motion and rendering with matched fixtures. Keep the engine comparison independent of this work.
3. Finish the application entry point and any remaining client code. Move first-party JavaScript tooling, QA and tests to checked TypeScript with equivalent runnable commands. Keep Python city compilation and external libraries outside the rewrite.

For client completion, a clean checkout should build every first-party browser module from typed sources. Check `git ls-files 'web/*.js'` for leftovers, remove temporary declarations and run the checks below. Keep the browser, Mac and Sites packages on the same sources.

## Source and build

- Edit the files under `src`. Write relative imports with the browser's `.js` extension. Maintain the directory layout in the output.
- `npm ci` installs the locked TypeScript and Three.js declarations. The prepare step installs the vendor modules and compiles the browser sources. Run `npm run build` after edits. `npm start` builds before starting the local server.
- Run `npm run typecheck` to check the application and the compile-only contracts under `types`. Tests exercise the actual emitted client. Avoid casts that bypass a runtime check, diagnostic suppression and explicit or implicit `any`. Prefer a validated `unknown` at file and persistence boundaries.
- When converting a module, remove its tracked JavaScript and ignore its generated path. A clean checkout must regenerate the module with `npm ci`. Unconverted code continues to load the same public URL.
- The Mac bundle compiles the local source. The Sites and desktop packagers compile a clean copy of the requested commit, outside the live client. They reject duplicate source and generated modules.

## What callers can rely on

- Pass decoded paths as `unknown` to `routesFrom`. It validates version 1, route names, distances, finite XYZ samples, positive speed limits, ordered stops, optional metadata, bridge ranges and connector flags. Keys can name new lines. Check membership before indexing a route selected externally. The constructor also supports trusted, internally generated geometry for duty routes.
- `Route` preserves extra compiler metadata. Its interface exposes only the checked subset. The connector flag subtracts one from the published stop count for a physical loop after the final revenue stop. The inbound Nihti service exercises this case.
- Pass the decoded timetable to `new Timetable(routes, data)` after building the intended routes. Only selected feed routes are checked. Synthetic feeds may omit the version. An explicit version must be 1. Calendar dates and trip IDs are required for weekly runs. Bare `RunningChart.bind` inputs need only arrivals and departures. Both arrays must contain one finite value per published stop. Repeated and after-midnight times are valid.
- `Trip` contains published times. `BoundRun` adds physical arrival and departure arrays, including any connector. Weekly `Run` adds the route key, day and identity. `Sample` represents motion and doors at an instant. `Departure` keeps the scheduled and simulated departure separate.

See [tile loading and collision](tiles.md), [traffic and vehicle duties](vuorot.md), [driving and the interior](sisus.md), and [persistent session validation](session.md). Bridge fitting, scene creation and controller dispatch still exchange some unchecked data through JavaScript.

## Acceptance checks

Build, check the compile-only contracts and run `node --test tests/*.test.mjs`. The six RC tests run without a city. They cover sparse or malformed arrays, non-finite numbers, invalid metadata, bridge and connector shapes, dates, duplicates and extra physical stops. Keep the route and service gates below for data-dependent checks.

```sh
node qa/network.mjs web/city
node qa/headways.mjs web --strict
node qa/ajot.mjs web/city
```

Use the full playable network for release checks. Reserve `--13-only` for a focused run on lines 12 and 13. Those checks exercise shared track and platform behavior. They do not establish release readiness.

## Node tooling

Checked Node entrypoints live under `tooling/` and emit to their original `scripts/`, `qa/` or `tests/` paths. `npm run build` emits the tooling as well as the browser client; `npm run typecheck` checks both configurations. Keeping the generated `.mjs` commands preserves Node 20 support without a TypeScript runtime loader. After a build, `node --test tests/local-tooling.test.mjs` checks the HTTP server and Three.js vendor command without needing city data.

The coplanar audit remains available as `qa/coplanar.mjs` after a build. Its checked source models each triangle and reported intersection explicitly. The tooling config inherits the DOM declarations required by Three.js types, although this audit runs without a browser. `node --test tests/coplanar.test.mjs tests/redi.test.mjs` checks the audit independently and through a landmark caller; the two driven REDI checks skip without the local alignment survey CSVs.

The standalone web resolver also compiles from strict TypeScript to `qa/waychecks/web.mjs`, which the network and headway checks still register. After building, `node --test tests/waycheck-web.test.mjs` loads a temporary standalone bundle in Node, resolves its vendored Three.js, and checks that the hook does not affect a neighboring directory.

The coastcheck CLI builds to the existing `sources/coastcheck/joins.mjs` path. It still loads the caller-selected compiled web tree. Run `node --test tests/coastcheck.test.mjs` after building to exercise reciprocal walking across packed tile seams, a coverage boundary and the existing JSON output modes.

The speed-report counterfactual still runs as `node sources/speeds/timing.mjs` after building. It reads the report on standard input and compares the existing game running chart without changing the speed profile or city. `node --test tests/speed-timing.test.mjs` checks both directions and the assertion that a reviewed speed profile cannot change the baseline.
