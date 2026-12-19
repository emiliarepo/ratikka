# Rebuilding the city from a clean checkout

For a first build, run `python3 scripts/setup.py` from the repository root. Start the game with `npm start`. Setup uses a local virtual environment and `npm ci`, which replaces installed packages in this checkout. Only the first build needs the network. A tested clean setup on Apple Silicon used Python 3.12 and Node 20. The standard cache for the week of 14 December 2026 used about 1.4 GB. Allow several GB of working space including dependencies and the output.

The default [central network](central.md) covers lines 1–13 and weekend services 1T and 5T. Setup acquires the northern, [southern](etela.md) and [central](kaari.md) surveys. The compiler builds the routes and their through services together. For a smaller build set `RATIKKA_LINES=12,13,11` before fetching and compiling. Use the same setting for the matching tests. [Platform geometry](kolmonen.md) and [the route guide](kierros.md) explain the two southern lines.

## Individual steps

To prepare dependencies yourself, use the same commands as setup.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
.venv/bin/python scripts/build.py --fetch
```

On Windows use `.venv\Scripts\python.exe` for the project interpreter. FFmpeg and ffprobe are optional for local play. Install FFmpeg with libmp3lame to render the original music. The build obtains public transport, road, rail, elevation and city geometry without private credentials. See the [data inventory](sources.md) and [northern extension](north.md).

| Need | Command from the repository root |
| --- | --- |
| Resume a first run after a download interruption | `.venv/bin/python scripts/build.py --fetch` |
| Recompile using prepared local inputs | `.venv/bin/python scripts/build.py` |
| Sample measured façade and roof colours | `.venv/bin/python scripts/build.py --colours` |
| Refresh derived map, fronts, traffic, boats and walking paths | `.venv/bin/python scripts/build.py --extras-only` |
| Check the current city | `.venv/bin/python -m compiler.validate` |
| Recompile the typed client only | `npm run build` |
| Check the client contracts | `npm run typecheck` |

Add `--mac` to build the local macOS app. The optional colour pass fetches additional tiles and runs the city compiler twice. It leaves local estimates in the input cache. Ordinary builds reuse those estimates if present. A first build without that pass uses the default palette. The independent game requires no logo file. A local unbranded marker is created on first build, and the static edition excludes the private asset.

## Refresh a separate tram bake

After `compiler.bake` finishes, keep the same `RATIKKA_LINES` and geodata settings. With the client already compiled, run `.venv/bin/python scripts/isolated_extras.py .local/trial` using your bake directory in place of `.local/trial`. The command needs symlink support. It stages the map, piers, fronts, traffic, walkers, marine fleet and optional signals in a temporary directory inside the bake. It installs the files after all compilers succeed and replaces `city.json` last. Keep the directory idle during installation.

Run this before adding Metro or packaging a release. To check the result, run `RATIKKA_OUT=.local/trial .venv/bin/python -m compiler.validate` with the same line profile. The helper leaves the standard build receipt unchanged.

## What to preserve

The acquisition code, survey controls, overrides, validation and game assets live in Git. Raw snapshots stay in `.local/sources`. The city tiles, network, atlas and dependent layers go to `web/city`. Rebuild them together after changing alignments, surfaces or wall geometry. A fresh cache chooses a complete service week available from HSL. To select a specific Monday covered by that snapshot use `--fetch --week YYYY-MM-DD`.

After validation, `.local/city-build.json` records the actual service week, route keys, number of trips, SHA-256 fingerprints of key input files and the runtime city file hashes. It lists just the current manifest's tiles. Obsolete files left from larger builds are excluded. Compare those records to distinguish source changes from changes in the compiled output. To refresh just this record run `.venv/bin/python scripts/receipt.py`.

Before restoring a full central legacy cache, run `python3 scripts/check_source_provenance.py /path/to/.local/sources`. This read-only JSON report distinguishes a receipt that differs from its pinned SHA-256 from an input or output that differs from the receipt, or a missing file. The report checks North, Etelä and Kaari together with their referenced municipal and OSM artifacts. Refetched bytes may reproduce the documented feature counts but still generate different receipts because they record retrieval times. A file that matches a new receipt does not establish that it matches the legacy edition. Restore the original chain and artifacts rather than replacing the expected hashes. The command does not download data or replace compiler validation.

A checksum cannot retrieve an old feed. To repeat a historical build, keep the same Git revision, tool versions, optional palette, input cache and receipt together outside the repository. Public feeds change shape, IDs and availability. Rerun the survey and boarding checks when updating them. Wall and roof estimates can change colours without changing the timetable, stop geometry or terrain.

## Clean checkout checks

The 14 December clean build used an independent environment, installed dependencies from scratch and downloaded the public sources. Mesh refinement now runs after the matching northern building index exists. The first four-direction run validated 1,071 tiles, 1,994 shared edges and 2,621 scheduled trips. Drive and Ride started in both directions of both lines with no optional decal installed. The map, route, timetable and service data matched the existing build. The standard build omitted the optional photographic palette.

Run `.venv/bin/python -m pytest -q tests/test_rebuild.py` for the fetch order, cached build and receipt tests. The browser check uses Playwright and needs its Chromium browser installed first.

```sh
.venv/bin/python -m playwright install chromium --no-shell
.venv/bin/python qa/multiline.py --profile desktop
```
