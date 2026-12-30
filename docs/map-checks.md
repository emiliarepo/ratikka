# Check a finished map on GitHub

One command runs every check of a packed city that needs no browser, compares it with another city and gives one report. It needs no city, map or survey on your computer.

```sh
gh workflow run map-checks.yml -f city=REVISION                  # against the pinned city
gh workflow run map-checks.yml -f city=REVISION -f against=OTHER
gh workflow run map-checks.yml -f city=REVISION -f small=true    # after a small patch
gh workflow run map-checks.yml -f city=REVISION -f accept='bw1 bw2'   # houses that may be gone
```

`REVISION` is the SHA-256 of the city's `release.json`. The city has to be [in storage](web-edition.md#stage-without-switching-traffic), which switches nothing for players.

## What it does

1. **The first look** takes about three minutes. It stops if a tile or house disappears or if `qa.wall_feet` finds a new spike beside a retaining wall. Every 25 cm along the wall, the check compares the walking triangles from 36 cm to 2 m out on the low side. A raised point more than 40 cm above the lowest point on that section fails if it was within 40 cm before. Only sections wholly inside the tile count. `scripts/regional_bake.py` looks for the same right after compiling, and stops there. The first look also runs `qa/tile_edges.py`, `qa/bridge_room.py`, `qa/walls_beside_tracks.py` and `qa/streets_on_rails.py`, whose finds go into the report.
2. **Each check measures each city** in a job of its own.
3. **The report** compares the results and stands on the page of the run. It fails when something needs a look. That is not always a fault, so explain every one or fix it.

| Job | Runs | Worse when |
| --- | --- | --- |
| first look | the six above | something is lost, or a script fails |
| `network` | `qa/network.mjs` | it fails with something the other city does not have |
| `service` | `qa/ajot.mjs` | the same |
| `house-cuts` | `scripts/house_cuts.py` | the same |
| `wall-openings` | `qa/wall_openings.py` | it names a wall that the other city does not have |
| `rail-clearance` | `qa/rail-clearance.mjs` | it names a place that the other city does not have |
| `leaning-fronts` | `qa/leaning_fronts.mjs` | the walls of a house lean more than in the other city |
| `ways`, `land` | the groups of [`qa.world`](world-check.md) | its `--strict` fails |
| `quality` | `qa.city_quality` | its `--strict` fails |
| `streets` | [`qa.street_scan`](street-scan.md), on a Mac with Metal | something is new, other than a changed height |

GitHub sometimes has no Mac free and gives up after a quarter of an hour. The report then says "not run" for `streets`, and all other rows count as usual. Finish such a round on a Mac:

```sh
npm install --prefix .local/dawn webgpu@0.6.2   # once
PYTHONPATH=. python3 qa/turn.py heavy python -m qa.map_checks finish RUN
```

It takes the results of the run, measures here only what is missing and prints the whole report. `gh run rerun RUN --failed` asks GitHub for a Mac again.

Client tests, Metro walks and everything in a browser stay in [City checks](city-checks.md). Pictures stay with you.

## Kept results

A result is kept in the Actions cache under everything that it depends on: the files of the city that the check opens, its own code with all that it imports, the map data and the packages. So a published city is measured again only when one of these changed. Results from a run on `main` are there for every branch. GitHub deletes what nobody used for a week. The lists of published cities do not count, because every release makes them longer.

- `CHECKS` in [`qa/map_checks.py`](../qa/map_checks.py) names what a check never opens. The check runs without those files, so a wrong name there shows at once.
- A check that stops early has no result, and the report says so. It never counts as good.
- With `small`, `qa.world` and `qa.street_scan` measure only the changed tiles and those around them. The other checks always see the whole city. Run it once without `small` before you publish.

## On your computer

```sh
export PYTHONPATH=.
python -m qa.map_checks first NEW OLD --sources .local/sources/extent
python -m qa.map_checks run ways NEW .local/checks/new --sources .local/sources/extent
python -m qa.map_checks run ways OLD .local/checks/old --sources .local/sources/extent
python -m qa.map_checks report .local/checks/new .local/checks/old --sources .local/sources/extent
```

`NEW` and `OLD` are folders with `release.json` beside `city/`.

## The map and the survey

The checks read the mapped ways and the heights of the source cache. [`scripts/check_sources.py`](../scripts/check_sources.py) packs both into 565 MB, and `functions/checks` serves them. Heights are the blend of the compiler at every metre, rounded to a centimetre. The credits are in the `README.txt` of the set.

Pack a new set when the source cache changes, or the checks compare the city with an old map. Then upload it like a city and change `SET` in the script. All results are measured again after that.
