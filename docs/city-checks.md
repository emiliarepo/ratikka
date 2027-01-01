# Full-city checks on GitHub

The [City checks](../.github/workflows/city-checks.yml) workflow runs the slow checks against the public city pinned in `deploy/city.sha256`. Use it instead of loading the city on a shared Mac. Push your branch, then start it:

```sh
gh workflow run city-checks.yml --ref BRANCH                  # everything except street views
gh workflow run city-checks.yml --ref BRANCH -f suite=client  # or regional, world, metro, ui, mac
gh workflow run city-checks.yml --ref BRANCH -f suite=views \
  -f stations='Finnoo Kaitaa' -f views='-9000,8,1200,-9020,6,1180'
gh run list --workflow city-checks.yml --branch BRANCH
gh run download RUN_ID -n street-views
```

The branch must contain the workflow, so merge `main` into older branches first. A new run of the same suite on the same branch cancels the previous one.

| Suite | Runs | Runner |
| --- | --- | --- |
| `regional` | `qa.regional_selector` with `--coast` in four parts, `--rooms` in two, `--legacy` and `--shaders` | Ubuntu, SwiftShader |
| `metro` | `qa/metro_rides.mjs`, `qa/metro_transfers.mjs` and `qa/metro_entrances.mjs`: whole Metro rides, changes to the other line and to the trams, and every open entrance walked between train and door, every lift ridden to each of its floors, and the walls along the ways. Two jobs run them side by side with `qa/side_by_side.py` | Ubuntu, no browser |
| `world` | The doors and vehicle clearance of [`qa.world`](world-check.md). It only reports | Ubuntu, no browser |
| `client` | The files in `tests/` that can need a city, in three shards. The checks of the pull request run all the others | Ubuntu, no browser |
| `tiles` | `qa/read_tiles.mjs` in six parts: every tile of the city read as Ultra does, with its kerbs traced. A tile that throws or gives no answer in 20 seconds fails | Ubuntu, no browser |
| `passages` | Compare simulated traffic at Hesperian puisto, Mäkelänkatu and Runeberginkatu with weekday counts at 08:00, noon and 16:30. Each job runs `qa/passage_counts.mts` on one street. | Ubuntu, no browser |
| `platforms` | The first noon ride in each direction with people waiting on platforms, phone traffic and a 4× ride. | Ubuntu, no browser |
| `departures` | Four noon departures each way on 2, 3, 4, 9 and 11. Compare the same vehicle IDs and count waits over a minute per hour of driving. | Ubuntu, no browser |
| `junctions` | Replay eight pairs of rides that exposed queues at junctions. Keep both directions in the same process, as in `traffic`. Also fail on a nearby hold over a minute. | Ubuntu, no browser |
| `cab` | [Count visible cars](region-traffic.md#cars-ahead-of-the-driver) once a second on three approaches. Add `-f cab_base=COMMIT` to run a second client on the same city. Download the pictures and samples from `cab-traffic-<before or after>-<street>`. | Ubuntu, Chromium |
| `traffic` | `qa/wait_circles.mts` on every tram line both ways at 07:30, 08:00, 12:00, 16:30 and 17:15 (140 rides), and `qa/cars_in_view.mts` at 16:30 and 8x. Both ride with the cars of the tram streets and of all other roads. The check fails on a missed arrival, a tram touching a road user, a wait circle lasting 20 seconds or a tram held for five minutes. It reports the longest nearby hold on each ride. The totals of each ride are in the job summary. Not part of `all` | Ubuntu, no browser |
| `ui` | `qa/hud.py` and `qa.missing_part` in Chromium and WebKit, `qa/tramdle_card.py`, `qa.lost_graphics` and `qa.inspectors --cover` in Chromium | Ubuntu, SwiftShader. WebKit has no WebGPU there and takes the fallback |
| `mac` | What needs a real graphics chip, or WebKit with WebGPU: `qa.regional_selector --ring`, `qa/menu.py` in Chromium and WebKit, `qa/ride_pace.py` and `qa.reload` in WebKit, a short `qa.moving_flicker` and `qa.phone_walls` in Chromium | macOS, Metal |
| `doors` | `qa.metro_walks --complete` walks every open Metro entrance in the running game, from the street onto a train and back. One job finds the ways, then 20 parts walk them and take pictures ahead and back at 480 × 300. Runs on request. `-f stations='Rastila Kontula'` takes some stations. | Ubuntu, SwiftShader, on the WebGL 2 fallback |
| `views` | `qa.metro_outer_views` for the named `stations` and `views` | Ubuntu, SwiftShader |

**A missing Mac.** GitHub often has no Mac free and gives up after a quarter of an hour. `What the Mac found` then warns that the round is not complete and prints the command that asks again. All other jobs count as usual. A fault that the Mac did find fails that job.

**Which client tests run.** `node qa/city_tests.mjs` names them. It takes each file that can skip a test, and each that names a city itself or through a helper. So a new test needs no entry anywhere. On a branch without a pull request nothing has run the others, so open one or run `node --test tests/*.test.mjs`.

`--shaders` opens a phone page by the water at Nihti, on lines 12 and 11, and waits until nothing is left out of the picture. In the 30 pictures after that, no shape may stay out and none may have its shader built again and again.

`--coast` walks the coast line stations with the player's own movement: from every platform to the street, on all stairs, and in and out of every lift. There and at Helsinki it also walks through the train doors of every track, boards a train and gets off again. It looks at what is drawn too, because railings, glass and masts do not all stop the player: a fence between a platform and its train fails the check. It passes at once in a city without coast trains. `--part 2/4` takes every fourth station and track, beginning with the second.

Each browser job draws with WebGPU, like the game of a player, and records the graphics card in the log and run summary. On Ubuntu that is SwiftShader, which draws on the processor. Chromium offers it only with the flags of `GPU` in [`qa/browser.py`](../qa/browser.py). macOS reports Metal on an Apple Paravirtual device. Neither gives valid frame times or matches a real GPU driver, so measure performance and depth ties on a Mac. `qa.moving_flicker` measures shadows that lag behind a moving body, which any GPU shows. Run all its shots on a Mac when you change shadows, vehicles or traffic. `qa.phone_walls` compares the colours of five Metro stations on a phone using WebGPU.

When `qa.missing_part` or the Continue step of `--legacy` waits in vain, [`qa/story.py`](../qa/story.py) prints what the page shows, its last errors and the steps of its sessions. The Continue step also counts the frames drawn meanwhile. When the missing file or reload check fails, `qa/mac_graphics_log.sh` prints what macOS wrote about the graphics chip, as a virtual Mac sometimes resets it.

## Client tests with the city on your computer

Many client tests skip themselves until a variable names the city. The workflow and your computer set all of them with the same script:

```sh
sh qa/with_city.sh node --test tests/streaming.test.mjs tests/metro-transfer.test.mjs
```

It needs the pinned city as `web/city` and the previous release as `.local/geometry20`, or wherever `RATIKKA_GEOMETRY_DIR` points. It stops when one is missing. In a worktree, link both to a copy that you have, or download them:

```sh
python3 scripts/fetch_city.py .local/desktop/city
python3 -m qa.ci_city .local/desktop/city .local/ci/stage --trunk .local/geometry20
```

Run every test file that names a function you changed, and look at the number of skipped tests. A test that needs a new variable gets it in `qa/with_city.sh`.

## Recorded behaviour

Two client tests compare the build with recorded results in `tests/baselines/`. They are for clean-ups that must not change the game.

| Test | Records |
| --- | --- |
| `baseline-rooms.test.mjs` | A hash of the meshes of every Metro room, street door, platform and tunnel at light and high quality, and of the commuter railway |
| `baseline-rides.test.mjs` | Fixed walks, rides and drives by tram, commuter train and Metro at 15 and 60 Hz. Each second gives one row with position, speed, doors, passenger, other traffic and the prompt on offer. Each minute is one hash |

They leave out the street traffic, the picture and anything drawn by the page. Both need the pinned city and skip for any other. Locally, `RATIKKA_STAGE` can name the folder that holds `release.json` and `city/`.

When a ride differs, write its rows with both builds and compare them:

```sh
TRACE_BASELINES=/tmp/before node --test tests/baseline-rides.test.mjs   # then /tmp/after with the other build
diff -r /tmp/before /tmp/after
```

If the change is wanted, or the pinned city is new, link that city as `web/city`, record again with `RECORD_BASELINES=1` and commit `tests/baselines/`. A pull request that should change nothing never touches that folder.

### What the stations put into the city

`qa.station_wiring` compares two builds in the real page, about a minute for each setting. It stands on the platform of all 30 Metro stations and hashes what is within 400 m: meshes, places, materials with their shader code, ground levels and replaced buildings. Use it when you move code between `scene/` and `stations/`. Record the old build from another worktree first:

```sh
PYTHONPATH=.:qa python -m qa.station_wiring "$STAGE" --web ../old/web --out .local/before.json
PYTHONPATH=.:qa python -m qa.station_wiring "$STAGE" --out .local/after.json --against .local/before.json
```

Repeat both with `--quality 0` and with `--quality 1 --phone`.

## Runners and fixtures

Each client shard ends with a table of skipped tests and the fixtures their files name. The setup supplies the pinned city and the previous public release, which many Metro tests use as `RATIKKA_GEOMETRY_DIR`. It also supplies the four Metro branch files. Seven tests still skip. They need `.local/sources` or `.local/captures`, so run those on a machine that has them. `tests/city-skips.txt` counts them for each file, and the run fails when a count changes. Give a new test data that this setup has, and never the exact hash of an archive that only one machine keeps. Lower the count when you repair an old one.

Standard runners are free for this public repository. Larger runners are always billed, so never use a `-large`, `-xlarge` or GPU label. The account can run 20 jobs at once, at most five on macOS, for up to six hours each. A matrix with more than eight parts runs eight at a time (`max-parallel: 8`), so that the required checks of other pull requests can start. This workflow uses two macOS jobs so that a release can still build. The repository has 10 GB of cache and 500 MB of artifact storage. Only runs on `main` save the city, once per digest. For any other city one job downloads it and hands it to the rest. Street views are kept for one day.
