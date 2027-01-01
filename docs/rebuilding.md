# Rebuilding the city

Use Python 3.11 or newer and Node.js 20 or newer with npm. Run commands from the repository root. Allow several GB for dependencies, sources and output. Setup creates or reuses `.venv`, installs Python dependencies, runs `npm ci` and calls `scripts/build.py --fetch`. This replaces installed npm packages and writes to `web/city`. Use a separate checkout if you need to keep a working city.

## Choose a line profile

For a first build without the pinned southern surveys, use the [northern network](surveys.md#north-lines-11-and-13).

```sh
export RATIKKA_LINES=12,13,11
python3 scripts/setup.py
npm start
```

Keep the same environment for acquisition, compilation and route checks. The [compiler](../compiler/geo.py) accepts these exact lists in order.

| `RATIKKA_LINES` | Survey |
| --- | --- |
| `12` | Original Helsinki data |
| `12,13` or `12,13,11` | North |
| `12,13,11,2,3` | [Etelä](surveys.md#etelä-southern-centre) |
| Unset or `12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8` | [Kaari](surveys.md#kaari-the-default-central-network), the default central network |
| Central list followed by `,15` | [Regional extent](surveys.md#line-15-and-the-metro-corridor) |

For the default build, unset `RATIKKA_LINES`. Etelä checks the North manifest hashes and Kaari checks the Etelä hashes. Both audits read `.local/sources/pubirata/routes.json`. Setup does not generate that file. With matched rails and HSL inputs, run `.venv/bin/python compiler/sources/pubirata/build.py` to prepare [PUB-0](surveys.md#spårakoff-circuit). Live downloads can differ from the pinned snapshots. Check the [source cache](#what-to-preserve) before rebuilding. With a complete matching cache, use the cached build below to avoid repeating acquisition.

## Individual steps

To install dependencies and fetch inputs manually, select the profile first.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
.venv/bin/python scripts/build.py --fetch
```

On Windows use `.venv\Scripts\python.exe` for the project interpreter. The [music](sound.md#music) comes with the repository. The build obtains public transport, road, rail, elevation and city geometry without private credentials. See the [data inventory](sources.md) and [northern extension](surveys.md#north-lines-11-and-13).

| Need | Command from the repository root |
| --- | --- |
| Resume a first run after a download interruption | `.venv/bin/python scripts/build.py --fetch` |
| Recompile using prepared local inputs | `.venv/bin/python scripts/build.py` |
| Sample measured façade and roof colours | `.venv/bin/python scripts/build.py --colours` |
| Refresh derived map, fronts, traffic, boats and walking paths | `.venv/bin/python scripts/build.py --extras-only` |
| Add the minimap's small map to a finished bake | `.venv/bin/python -m compiler.minimap CITY` |
| Cut the full map of a finished bake into squares, after the line above | `.venv/bin/python -m compiler.map_squares CITY` |
| List the street lamps of a finished bake, for the light of far streets | `.venv/bin/python -m compiler.lamp_places CITY` |
| Cut the far view of a finished bake into squares. The game reads no other form | `.venv/bin/python -m compiler.far_view CITY` |
| List the houses of a finished bake for the far city and the view from above, after the line above. `scripts/build.py` and `scripts/stage_region.py` do this too | `.venv/bin/python -m compiler.far_houses CITY` |
| Check that this list belongs to the city | `.venv/bin/python -m qa.far_houses CITY` |
| Add optional regional relief after the last edit to the far squares. Updates `CITY/horizon.rc` and the adjacent stage’s `release.json` if present. Add `--out FOLDER` to write just a trial index there | `.venv/bin/python -m compiler.region_relief CITY` |
| Check the current city | `.venv/bin/python -m compiler.validate` |
| Recompile the typed client only | `npm run build` |
| Check the client contracts | `npm run typecheck` |

Use `--extras-only` only with an existing bake. It replaces the list of layers in `city.json`. Repeat the same `--metro` selection if you need to keep Metro. The default build omits Metro. `--metro` packs the timetable, track and platforms, but the game only opens the Metro in a city that also has the [published station rooms](web-edition.md). Run `--fetch` or `--colours` separately from `--extras-only`.

The optional colour pass fetches additional tiles and runs the city compiler twice. It leaves local estimates in the input cache. Ordinary builds reuse those estimates if present. A first build without that pass uses the default palette. The independent game requires no logo file. A local unbranded marker is created on first build, and the static edition excludes the private asset.

## Refresh a separate tram bake

Use `RATIKKA_OUT=.local/trial .venv/bin/python -m compiler.bake` with prepared inputs and a fresh output directory. Avoid `--limit` for this workflow. The full `scripts/build.py` command writes extras and receipts against `web/city` even if you set `RATIKKA_OUT`.

After the bake finishes, keep the same `RATIKKA_LINES` and geodata settings. With the client already compiled, run `.venv/bin/python scripts/isolated_extras.py .local/trial` using your bake directory in place of `.local/trial`. The command needs symlink support. It stages the map, the small map for the minimap, piers, fronts, traffic, walkers, marine fleet and optional signals in a temporary directory inside the bake. It installs the files after all compilers succeed and replaces `city.json` last. Keep the directory idle during installation.

Run this before adding Metro or packaging a release. To check the result, run `RATIKKA_OUT=.local/trial .venv/bin/python -m compiler.validate` with the same line profile. The helper leaves the standard build receipt unchanged.

## Pictures on Windows

The picture tools also run on Windows with a graphics card, without WSL and without administrator rights. You need Git, Node 20+, ffmpeg for films, and Python 3.11+ from the Microsoft Store, which brings the name `python3`. Use Git Bash from the repository root:

```sh
npm ci
python3 -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m playwright install chromium
mkdir -p .venv/bin && cp .venv/Scripts/python.exe .venv/bin/
python3 scripts/fetch_city.py .local/stage/city && mv .local/stage/city/release.json .local/stage/
cmd //c 'mklink /J web\city .local\stage\city'
python3 qa/turn.py heavy .venv/bin/python qa/browser.py
```

The copy into `.venv/bin` makes the commands of all guides work as written. The last line names the graphics card that WebGPU found. Expect the maker and family, such as `nvidia ampere`, and never `swiftshader`. Chromium keeps the card without a window.

A worktree needs its own `npm ci`. Make junctions to the `.venv` and the city of the main checkout with `mklink /J`, and give the picture tools the full path of the shared `.local/stage`. Remove a junction with `rmdir`, never with a recursive delete, before you remove its worktree.

- `qa/turn.py` lets three browsers run side by side. On an RTX 3060 with 12 GB, a Ryzen 5 5600X and 32 GB of memory, a job with two Ultra pictures took 59 s alone, 83 s with two at once, 113 s with three and 141 s with four (30 December 2026). Four left 2 GB of memory and filled the card.
- Type checks took more memory than browsers: five at once held 12 GB (31 December 2026). With `--checkers 2` one build of the client needs 2.1 GB and 34 s of processor time instead of 2.9 GB and 42 s. The npm scripts take a `build` turn, two at a time. With under 3 GB free no third browser starts, and a build waits while three other jobs run. Inside another turn and on GitHub a build starts at once.
- On Windows `chromium()` in `qa/browser.py` keeps compiled shaders between jobs, in `.local/browsers` of the main checkout. Chromium holds 6 MB of them and the game needs about 36 MB, so it gets room for 256 MB. Two Ultra pictures then took 150 and 118 s of processor time instead of 236 and 189, and 101 and 81 s on the clock instead of 106 and 87, beside other jobs (31 December 2026). The first page of a browser finds the shaders. A page that is open beside it does not, so close one before you open the next. Nothing else outlives a job. The switch `d3d_skip_shader_optimizations` made the same job slower, and Vulkan gives no adapter.
- `qa.immersion` stops when the game got WebGL 2 twice instead of WebGPU, so such a picture is never taken for a real one.
- Turns also set `PYTHONUTF8=1` and find the `sh` of Git. Set `PYTHONUTF8=1` yourself for a tool that you start without a turn.
- To compare two computers by numbers, give `qa.immersion` and `qa.saloons` the same `--day`, `--width` and `--height`. Two runs on one computer still differ, because the game clock starts while the page loads. Measure that first. Rain and leaves differ most.
- `qa/worktrees.py`, `qa/map_checks.py`, `qa/ci_city.py`, `qa/mutate_traffic.py`, `qa.world` and the tools that measure memory still need macOS or Linux.

## Bake a few tiles

A full bake spends about an hour and a half before its first tile, mostly on shaping and painting the whole region. To try a compiler change on a few tiles, keep the sources in an indexed file and compile only the area:

```sh
.venv/bin/python scripts/area_store.py .local/area.sqlite     # once per source update, 2 GB
.venv/bin/python scripts/area_bake.py STAGE .local/trial --base REVISION --at pasila=-1034,-3848,1
```

`--at` takes a local point or a tile name, then a radius in tiles. Repeat it for more places. `REVISION` is the commit that baked `STAGE`.

The script compiles the area twice, with the compiler of that commit and with your working tree, and puts the difference on top of the finished stage. Ground that a later step replaced, such as railway beds, authored places and Metro cuts, stays as it is. Without a compiler change no file changes. `stage_region.py` keeps the files that its last steps replaced in `STAGE/before`. With that folder a trial also runs ramps, walls, house feet and guard rails again, on blocks of 4 by 4 tiles around the change, so it looks like the finished city. Without it, old walls and ramps stay where they were. `.local/trial` is a complete stage that shares all other files with `STAGE` through links. The client opens only digests it knows. `python -m qa.immersion .local/trial --trial --view NAME=X,Y,Z,TOX,TOY,TOZ` takes a picture of a trial without changing the client. The result of the old compiler is kept for the next try.

Bridges change only where they reach into an area, because the script knows too little about those further out. It stops without a `release.json` and names every house, bridge or tile whose change found no place in the stage, for example because a later step gave a house another shape. Look at each one, then name those that may stay with `--leave`.

Where a new rule makes one place worse and the rule cannot wait, add the place to `compiler/overrides/restored_places.json`. `scripts/restore_ground.py STAGE CITY before` then puts the ground of an older city back in a circle on the packed stage. The steps that make ramps and walls change that ground again, so `after` does the same after the last of them, with the walls. The list can also take a bridge from the older city, straighten one that dips, or raise the ground where a bridge ends with a lip over it. Each place waits for a rule, so take it out when the rule works.

Use `stage_region.py --restore-from CITY` to run both passes around the last steps of a regional build. Check the reported rough edges before accepting the stage. The `after` pass restores ground and walls before fitting junctions and stair edges inside the circles. Its edge check reads the result of that fit. A cone copied from an older city can otherwise undo the fix. Compare the ways and the street scan on the changed tiles and their neighbours, then run `python -m qa.way_surface CITY STREET_SCAN.json` with the matching scan and its adjacent NumPy file. Inspect each rise over 25 cm against the approaches. Check stairs, decks and wall edges in the game because ground heights alone cannot identify the surface that carries the player.

For a finished stage, run `scripts/restore_ground.py STAGE CITY finish` once on a copy before adding regional relief. The source city supplies complete bridges, including missing spans, and buildings on matching footprints. A fitted building brings its skyline and wall cuts from that same city. If the meshes disagree, find a source with the same footprint and a matching pair before restoring the building. The stage keeps its checked parking and lamps. The command adjusts their heights and refreshes the lamp index and short paths. Check the ends of adjoining bridges, tile edges, rail clearance and closed ways before accepting the copy.

After regional relief, use the unpacked `city` directory of `c8f556c6` as PREVIOUS_CITY. Run both passes in order on the same writable copy. The first protects 23 places. The second keeps four more banks and then restores the ground and retaining walls of 81 tiles from the unpacked `city` directory of `21f43c22` (WALL_CITY), with its `release.json` beside it. The final repair keeps the surveyed shoreline and moves current plants and props with the ground. It stops if the ground or wall faces have changed since the repair was checked. Compare the changed tile and its neighbours before removing or updating that repair.

```sh
python scripts/restore_ground.py STAGE PREVIOUS_CITY ways
python scripts/restore_ground.py STAGE PREVIOUS_CITY banks --walls-from WALL_CITY
```

The `93488413` package used `8989dc35` for the ground at Parkkitie and Ilmala. The final wall fit ran again without the path buffer. Where walls and shelves matched, the previous fit could be reused. Eight small areas kept the previous ground and walls after inspection, including the shore near Kaapelitehdas. The [wall check](map-checks.md) still flagged 436 samples along 64.58 m of wall against `8989dc35`. The largest rise was a sloping grass bank. All 19,262 tiles met at their edges.

The `8989dc35` package kept seven western tiles from `d26b4353` because fitting paths to the ground cut pits up to 100 m deep.

The `d26b4353` package used the in-build restoration passes and kept one tile from `99ebf5af`. Levelling the parking aisle at Malminkartano left a 2.32 m step on the adjoining driveway. For this package only, `tiles/-23_-50.rc` and its inventory hash came from the released city. All eight neighbouring tiles matched the release. Both centre walks passed again, and all 19,262 tiles met at their edges.

### Lay only the ground of the whole region

A trial shows the places that you chose. A new rule for the ground can still close a path anywhere else. So before a full bake, lay the ground of the whole region on top of the last bake:

```sh
.venv/bin/python scripts/ground_bake.py LAST_BAKE .local/ground --workers 5
```

It runs every pass that writes heights, and takes houses, paving and plants from `LAST_BAKE`. The result is a bake of its own. Give it to `stage_region.py`, then compare the stage with the published city with [`qa.world`](world-check.md). Without a compiler change it returns the heights of `LAST_BAKE`, except that a bake from before 26 December 2026 did not save the paving that the smoothing of soil reads. On top of such a bake, compare two runs of this script with each other. It cannot show new paving, new houses or moved rails.

With `--streets .local/streets.bin` the first run stops when the streets are solved, about half of the time, and the same command goes on from there. The file takes several GB. Remove it when the compiler changes.

Some things need a full bake: the far horizon, lamps, traffic and walking routes, and rules that read ground more than 380 m away.

## The regional city

Before switching to the first map with yard stairs, release the client that accepts a wall and a stair way as the two sources (`w…`, `w…`). Version 3.4.0 rejects the entire tile when the first source is a wall. Keep its map available to older clients. The new reader also accepts the existing municipal stair and way pairs (`s…`, `w…`).

The published city covers the whole Metro, the Ring Rail loop, the coast line to Kauklahti, the main line north and long-distance trains. It starts from the central list followed by `,15`.

1. Assemble the wider map with `.venv/bin/python compiler/sources/extent/build.py --regional`, in a separate writable copy of the source cache. Sheets, limits and hashes are in the [source inventory](sources.md#regional-metro-and-ring-rail-bake).
2. Fetch the [land cover](sources.md) and run `.venv/bin/python compiler/sources/lamps/fetch.py`. The bake skips missing lamps without a warning.
3. Run `.venv/bin/python scripts/regional_bake.py .local/region-next --against LIVE/city`. It stops after the bake when a tile or a house of the published city is gone. Look at each, and go on with `--from extras` when it may go. It sets the line profile, fetches the building register, the roof heights of Espoo and the upright walls of the houses, bakes, builds the extras and runs the checks. A file of roof heights from an older version of the script is fetched again, which takes about five minutes. The walls are 155 MB the first time and take about three minutes, later 1.5 minutes. For a bake without this script, run `python compiler/sources/buildings/fetch.py`, `python compiler/sources/roofs/fetch.py` and `python -m compiler.leikkaus` first. Without them about 11,000 houses get a guessed height and 8,000 lean. Land cover, streets, ground, tiles and lamps are spread over `--workers` processes, three by default. The workers share the loaded city with the first process. Choose fewer when memory is short. A shape that cannot be joined no longer ends the bake: the log and `audit.json` list it as a fault, and `python qa/bake_holes.py RAW CITY` refuses a city that has a hole beside a line. It stops when disk or memory runs short. Use a second checkout for it, because the compiler loads modules while it runs and must not see edits.
4. Run `npm run build` so the compiler can read the current station plans. Add the railways and pack the city. `LIVE` is the published stage. `SHEETS` holds the three northern MML sheets, normally `.local/sources/extent/raw`. `ring.json` comes from `.venv/bin/python -m compiler.ring_rail`.

```sh
.venv/bin/python scripts/stage_region.py .local/region-next LIVE .local/regional-next \
  --ring .local/ring.json --pbf .local/sources/osm/Helsinki.osm.pbf --terrain .local/sources/extent/raw \
  --hsl .local/sources/hsl/hsl.zip --long-distance .local/long-distance.json
```

The script runs `ring_city`, `regional_rail`, `under_tracks` and `over_tracks` in that order. With `--hsl` it then runs `coast`, which adds the trains of the coast line and the main line, and `--long-distance` adds [the long-distance trains](sources.md#long-distance-trains). For the wider map the PBF is the joined extract in `.local/sources/extent/osm`. `--ground` gives `regional_rail` the bake from before the passenger tracks were cut in, because the other tracks take [their heights](coast-line.md#the-profile) from uncut ground, and `under_tracks` lowers tunnel roofs and bridge slabs that would stand in the way of a train, and `over_tracks` lifts street and path bridges to 5 m above the rails. `--work` with an earlier work folder reuses these steps. Keep the bake: a later change to tracks, bridges or paths then needs only this step, about ten minutes.

After the track clearance pass, `scripts/walk_space.py` reads the openings and stairs that the client builds from the regional paths. It checks shrubs both as individual plants and as beds, clears lamp posts from openings and joins exposed stair feet to the paving. It also widens slivers of paving on bare ground between opposing road decks. Run it before gathering the lamp index. When checking a station, look both ways at the floor and the ceiling on Ultra. To tell a fixed obstruction from another pedestrian, repeat a short walk without people and compare the contacts.

Before writing the short paths, staging fits tram cross-wires to the first wall at 8.05 m above the track within one support spacing (35 m). Where there is no wall it checks pole sites against the finished ground, tracks, paths, platforms and traffic turns. To fit a stage that still has unresolved spans, run `.venv/bin/python scripts/wire_anchors.py STAGE NEW_STAGE`. The output shares the tiles with the source and regenerates both path files and their digests. Check the reported unresolved rows and compare `square-noon` and a narrow street in both stages.

Fourteen tiles keep the ground and buildings of the published stage, because the client's Metro rooms were fitted to them. [Commuter rail](commuter-rail.md) describes what the railway steps add.

Comparing, approval and publishing are in the [city bake skill](../.agents/skills/city-bake/SKILL.md).

### Restart a raw bake

Pass `--checkpoints .local/raw-steps` to `scripts/regional_bake.py` or `python -m compiler.bake` from the first run. Give each job its own private folder outside the source data and the city. Let the command create it. These files contain Python pickles. Only reuse files you created yourself. Allow space for the ground grids, geometry, one set of tiles and a temporary copy of the largest step.

After an interruption use the same checkout, inputs, line profile, limit and checkpoint folder with a **fresh output**. For the regional script start at `--from bake`. The compiler rebuilds the initial terrain, service and routes, then prints the last saved step it can reuse. It saves land cover, path gaps, outer streets, narrow paving, relief and placements, buildings, tiles, deck joins, lamps, parking and verges. It writes the height record, horizon and final audit again. A step interrupted halfway starts again from the preceding complete result.

Changes to the input files, compiler, client geometry, line profile or extent invalidate the saved work. A damaged file invalidates its step and those after it. Use `--refresh-hsy` with the HSY cache to force fresh fits and skip checkpoint reads. Keep the source files and compiler unchanged during the run. Checkpoints never go in the city pack.

### Reuse fitted land cover

Pass `--hsy-cache .local/hsy-fits` to `scripts/regional_bake.py` or `python -m compiler.bake` to save fitted HSY patches outside the city. Use the same folder on the next bake. Both runs check the source files and rebuild the spatial indexes. A change to a patch, nearby cover, a building, a street or a slope can cause a whole group to be fitted again. A road crossing several tiles stays in one piece. The log gives the number of patches reused and the time spent reading and writing the cache.

Add `--refresh-hsy` to refit every patch and replace the saved results. Omit both options to run without the cache. To compare the outputs, use the same revision, inputs and line profile in two new output folders, one with reuse and one without. `diff -qr FRESH REUSED` should print nothing. The focused check in `tests/test_hsy_cache.py` compares packed ground bytes across a tile edge, including after a neighbouring tree changes.

## Where the time goes

Measured on 22 and 23 December 2026 on an M-series Mac that other work shared, with three workers. Times from the clock are longer on a busy computer, so compare CPU time.

| Step | Time | What it spends it on |
| --- | --- | --- |
| Full bake of the regional city | 104 min | About 210 min before the work was spread over workers |
| – network, ground and bridges | 18 min | One process |
| – land cover | 26 min | Shapes, three processes |
| – path gaps, outer streets and paving | 10 min | One process |
| – painting and planting | 21 min | Masks and distances |
| – buildings | 3.5 min | |
| – tiles | 16 min | Street lines first, in one process, then three |
| – road joins and lamps | 8 min | |
| Large map | 16 min | 82% reads the land cover. This part now has three processes |
| Traffic and walking routes | 21 min | One process each. They run beside each other after the large map, whose squares go into the list of files that they hash |
| Stage | 23 min | 35 CPU min for walls, 11 for ramps, 9 for the first packing, 3 for house feet |
| Release check, network and duties | 4 min | |

Moving this work to the GPU does not pay. Filling shapes and work on whole grids take 14 to 18% of painting, and shape geometry has no GPU library on a Mac. The gains come from work that repeats, from steps that can run side by side, and from tiles that did not change.

Ramps, walls and house feet keep what they made of each tile in `.local/stage-cache.sqlite`, up to 3 GB. A later stage uses a result again if the code of the step, the tile, its neighbours and the map near it are all the same. Every run also computes 12 of the reused blocks again and stops if one differs. `RATIKKA_STAGE_CACHE` names another file, for example to share it between checkouts, and an empty value turns the reuse off.

## What to preserve

The acquisition code, survey controls, overrides, validation and game assets live in Git. Raw snapshots stay in `.local/sources`. The city tiles, network, atlas and dependent layers go to `web/city`. Rebuild them together after changing alignments, surfaces or wall geometry. A fresh cache chooses the first complete service week available from HSL. To select a specific Monday covered by that snapshot use `--fetch --week YYYY-MM-DD`.

After validation, `.local/city-build.json` records the actual service week, route keys, number of trips, SHA-256 fingerprints of key input files and the runtime city file hashes. It lists just the current manifest's tiles. Obsolete files left from larger builds are excluded. Compare those records to distinguish source changes from changes in the compiled output. To refresh just this record run `.venv/bin/python scripts/receipt.py`.

Before restoring a full central legacy cache, run `python3 scripts/check_source_provenance.py /path/to/.local/sources`. This read-only JSON report distinguishes a receipt that differs from its pinned SHA-256 from an input or output that differs from the receipt, or a missing file. The report checks North, Etelä and Kaari together with their referenced municipal and OSM artifacts. Refetched bytes may reproduce the documented feature counts but still generate different receipts because they record retrieval times. A file that matches a new receipt does not establish that it matches the legacy edition. Restore the original chain and artifacts rather than replacing the expected hashes. The command does not download data or replace compiler validation.

A checksum cannot retrieve an old feed. To repeat a historical build, keep the same Git revision, tool versions, optional palette, input cache and receipt together outside the repository. Public feeds change shape, IDs and availability. Rerun the survey and boarding checks when updating them. Wall and roof estimates can change colours without changing the timetable, stop geometry or terrain.

## Verification

The 14 December 2026 clean build of lines 12 and 13 used Python 3.12 and Node 20 on Apple Silicon. The source cache for that week took about 1.4 GB. Mesh refinement now runs after the matching northern building index exists. The first four-direction run validated 1,071 tiles, 1,994 shared edges and 2,621 scheduled trips. Drive and Ride started in both directions of both lines with no optional decal installed. The map, route, timetable and service data matched the existing build. The standard build omitted the optional photographic palette.

Run `.venv/bin/python -m pytest -q tests/test_rebuild.py` for the fetch order, cached build and receipt tests. The browser check uses Playwright and needs its Chromium browser installed first.

```sh
.venv/bin/python -m playwright install chromium --no-shell
.venv/bin/python qa/multiline.py --profile desktop
```
