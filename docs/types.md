# Strict TypeScript migration

The complete simulation core, street surface decoding, timetable, shared-track protection, seat and driving physics, soundtrack and vehicle sound, line directory, UI primitives, map palette, bridge railings and selected renderer utilities use strict TypeScript. JavaScript still supplies most 3D models, the renderer and UI host.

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
node qa/ajot.mjs web/city --13-only
```

With a six-route city, omit `--13-only` for the service gate and rerun `tests/saattue.test.mjs` against that city. Those checks exercise shared track and platform behavior. They do not establish release readiness.
