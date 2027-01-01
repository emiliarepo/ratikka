# Web edition

## Deploy the game

GitHub Actions deploys the client, audio and Cloudflare Pages Function to the `ratikka` Pages project when a [version is released](../.agents/skills/release/SKILL.md). Merges to `main` only update the [beta](https://beta.ratikka.pages.dev), which has its own saves and settings. To deploy a version again, or to go back to an earlier one, run the workflow by hand on its tag: `gh workflow run deploy-cloudflare.yml --ref v2.3.0`. That works from 2.3.0 on. The function serves `/city/*` from the `ratikka-city` R2 bucket, so a code deploy does not include or re-upload the city bundle.

Both deployments first record which shaders the first picture of a phone needs (`ready-shaders.yml`) and put the lists into the package with `scripts/add_shaders.py`. If a recording fails, the game is deployed with the lists that are there, and the first ride on a phone only starts later.

A Pages release is a **pair**: the tagged app commit and the content digest in `deploy/city.sha256`. The client and data page take the same pin from their own packaged HTML, never from a mutable “current” manifest. Earlier commits without a pin and native/offline builds continue to use `/city/*`. All startup, map, download and streaming requests for a pinned build stay under `/city/r/<digest>/`. Unknown revisions and missing objects do not fall back to legacy files.

Client-only versions leave both files in `deploy/` unchanged. The game and the data page identify the deployed Git commit in `ratikka-app` and its source tree in `ratikka-metro-source`. The source digest excludes the two release pins to avoid a circular dependency.

The city has separate provenance. `ratikka-city` identifies the inventory. `ratikka-city-producer` identifies the source tree that produced the Metro companion. The browser and Pages preflight check that producer against the companion’s `core.appSourceSha256`. The current city came from commit `aeeddbe650c8fedeebba86375db040012278d9c4`. Its source digest matches the companion in geometry20. Earlier releases without a producer pin require the packaged tree itself to match.

## The front page

Players arrive at the front page `/` and the game is at `/play/`. In `web/` the game keeps `/`, so local play and the checks open it without a detour. `package_site.py` moves both pages when it packages the site:

| In `web/` | Published at |
| --- | --- |
| `index.html` | `/play/` |
| `landing/index.html` | `/` |
| `news.html`, `data.html`, `again/index.html` | the same place |

- **Write addresses that work at every place.** The game page and links in its scripts start with `../`, which is right at `/`, `/play/` and in the desktop apps. The front page starts everything with `/`.
- **One address holds one player's saves.** Saves and settings belong to the origin, so the move kept them. A new hostname would not.
- **Old doors still lead to the game.** A home screen icon, `?qa` and `?depth` go straight on to `/play/`.
- **A second game in a tab gets a process of its own.** Safari on an iPhone gives no memory back within one process, not even that of a plain page after a reload, and closes a page above about 1.5 GB. On an iPhone or iPad the second game therefore passes through `/again/`, whose `Cross-Origin-Opener-Policy` makes Safari change the process. It waits until two seconds after the old game was left, because graphics memory that was not let go by then stays too. The game itself must not send that header, or leaving it cuts it off. `no-store` keeps the old game from waiting for the Back button.
- **Nothing of the game loads before Play.** The page fetches its map, then the houses around the trip, and each picture one stop ahead.
- The desktop apps ship without the front page and its news.

The trip is in [`src/landing`](../src/landing/trip.ts). `trip.ts` holds the stops, the camera and the changes between lines, and `tests/landing.test.mts` follows it to the end and fails when anything jumps in sight. After a new city moves a line or a stop of the trip, redraw its map and commit the result:

```sh
.venv/bin/python scripts/landing_map.py web/city
```

The page loads nothing of the trailer before somebody presses it. The film is too large for Pages and Git, so it lives in the same R2 bucket as the city, and `functions/film` serves it. Store a new cut under a new number with the same credentials as a [city](#prepare-a-complete-city-local-only), name it in `src/landing/index.ts`, and make `trailer.webp` and `trailer-small.webp` from a frame of it:

```sh
.venv/bin/python scripts/upload_film.py trailer-3.mp4 trailer-3-phone.mp4
```

## Scripts in the packaged site

`package_site.py` joins the compiled modules into the files in `dist/app`, using [esbuild](https://esbuild.github.io/) through `scripts/bundle.mts`. The desktop apps use the same files. `web/` stays one file per module for local play and tests.

- **Splits follow the code.** Each `import()` and each worker becomes a file of its own, so there is no list to keep. Write a worker address as `new URL('./name.js',import.meta.url)`, or the bundler cannot find it.
- **Names change with contents**, so browsers keep `/app/*` for a year. The HTML names the files and is checked on every visit.
- **Keep `web/404.html`.** Without it Pages answers a missing script with the home page and status 200, and a browser would keep that for a year under the script's name.
- The live check compares every script in `dist/app` with the deployed one.

## Prepare a complete city (local only)

The published [Metro](metro.md) runs from Tapiola to Itäkeskus. Use the complete 16-station city and its matching Metro companion for release checks. The local `--metro koivusaari` compiler only builds the earlier ten-station section. Copying its `metro.rc` into a newer city breaks the pairing.

Run these checks with the prepared city in `web/city` and the matching 14 December 2026 service week.

```sh
export RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15
npm ci
node qa/network.mjs web/city > .local/network.json
node qa/ajot.mjs web/city
node qa/metro_service.mjs web/city/metro.rc
node qa/corridor_review.mjs web/city 12-0 12-1 15-0 15-1 > .local/corridors.json
.venv/bin/python scripts/sync_city_r2.py
```

The last command packages the committed client and local complete city, compares every packed height and writes a sorted file-digest inventory outside Git at `.local/cloudflare-r2-sync/release.json`. Its SHA-256 is the revision. No credentials or upload are needed. Check the compiler receipt, compare old/new cells and service, verify the Line 12 ramps, the returning Line 15, every metro entrance and both directions, and review the game in motion before promotion.

## Check flicker before release

After compiling the client and preparing the city, run these checks from the repository root.
Use the regional candidate's city directory for the last command when testing a new bake.

```sh
node --test tests/metro-classic.test.mjs tests/ikkuna.test.mjs
.venv/bin/python qa/depth_ties.py --fleet --cluster-limit 20
.venv/bin/python -m qa.temporal_flicker
.venv/bin/python -m qa.city_flicker web/city --sample 8 --fail-above 100 > .local/city-flicker.jsonl
```

The fleet check flags connected patches at 880 × 510. The city check counts all suspect pixels per view, including unstable redraws. These are review thresholds for Chromium on Metal. Inspect magenta depth ties and orange unstable pixels in `.local/captures/city-flicker`. Replay a flagged view with `--tile=1_-4 --kind east`. For complete coverage use `--sample 0 --shard INDEX TOTAL` for every zero-based shard. Keep different runs in separate `--out` folders. The zoom test compares the static map layer. Live markers and touch gestures still need separate checks.

## Check the regional candidate offline

Set `REGION` to the prepared directory with compact `city/`, the archived
`trunk/` and four Metro JSON supplements. Choose a new output directory.
The packager leaves the source files and previous stages untouched.

```sh
npm ci
python3 scripts/city_release_v3.py "$REGION" .local/regional-v3
python3 scripts/sync_city_r2.py --prepared-v3 .local/regional-v3
```

Both commands must print
`93488413f1f03896457379a8b90f6d9d9e726531766765154db974f6d93100b3`
for the 29 December candidate. The first copies only public files, compares
all compact tiles byte for byte and decodes each with the client. The second
rechecks every file against the inventory and rejects staged symlinks.
Neither command needs credentials. For staging after qualification, repeat the V3 check with `--upload "$REV"` and the R2 credentials below. Only the exact reviewed digest is accepted. The uploader writes the inventory last.

The 21 December city `f1a77fb76f8a85f436e9ecf68ec59a7c8e4eb6a68be72812d55b5838417fbd29`
was the first regional package. Its successor `b051242118ac7e9b64cc5082553c671f8310754b95c6e996f941e8474fd8ee73`
comes from [regional ground](regional-ground.md). Check it with the second
command and its own directory.

The 2.3.0 city `bee17157fe236121a3ef0657defc145a9306a1a69aef1c582a8d75bfa8c42bb4`
adds bridges, banks and clear railways. Follow [the rebuilding guide](rebuilding.md) and check it the same way.

The 2.8.0 city `4bcb20421c49c2af1dd3a3b9f03fbbf05eccd03d9fcf89b61ab12c391362f206`
adds the coast railway to Kauklahti, long-distance trains and level streets. Check it the same way.

Its successor `cedde5beee65ed691a2047c6814445cb516c6f4a3804d1deca1b3aab8dd6f352`
opens streets, tunnels, stairs and passages through houses. Check it the same way.

The 2.14.0 city `7b2e49795a45f4014d10125c92f45b2fa483adb46973c83c8b7f0c799b574cf9`
adds missing bridges, opens path tunnels and holds the far view in squares. Check it the same way.

The 2.14.1 city `628552475ccb87f15f475d13e9e843fe2f78a7ce71fb9efbdf9897a8ce4da530`
is that city with `scripts/patch_metro.py`, which takes ground, houses and bridges off the open Metro tracks. Check it the same way.

The stage holds `release.json` beside `city/`. The marker is compact,
sorted UTF-8 JSON with `format` equal to 3 and `files` mapping paths
relative to `city/` to SHA-256 digests. Serve these paths and the marker
under one revision root. The city manifest retains its tram count.
The timetable adds 747 P and 728 I trains. The inventory also covers
`service.rc`, the four supplements and the original V2 archive subset under
`trunk/`. That subset has its own inventory, manifest, Metro, companion and
nine guard tiles. Its producer remains the original V2 producer.

The check covers entrances supplied in the data. The western extensions
define their entrances in the client. Verify those in the game separately.
The production route must support the new paths before the existing Pages
preflight can check them. The staging and promotion steps below apply to
earlier release formats.

## Stage without switching traffic

Only after approval, run the uploader against the **same reviewed directory**, using the printed 64-character SHA-256 as `REV`. The example reads credentials from macOS Keychain. Keep them out of scripts, logs and Git.

```sh
R2_BUCKET=ratikka-city \
R2_ENDPOINT="https://bb57bdc2cb27b7a350e456153ab9d53e.r2.cloudflarestorage.com" \
AWS_ACCESS_KEY_ID="$(security find-generic-password -s ratikka-city-r2 -a AWS_ACCESS_KEY_ID -w)" \
AWS_SECRET_ACCESS_KEY="$(security find-generic-password -s ratikka-city-r2 -a AWS_SECRET_ACCESS_KEY -w)" \
.venv/bin/python scripts/sync_city_r2.py --upload "$REV"
```

Each PUT uses `If-None-Match: *` and every object is read back and compared. The uploader creates the completion marker `city/r/<digest>/release.json` last. On interruption, rerun with the same digest. A different existing object fails closed. Keys are never overwritten. Staged data can be read publicly by its content URL but is not selected by any app until promotion.

### What storage keeps

Storage is free up to 10 GB, and a map takes about 1.1 GB. These stay:

- the live map, the one before it for a rollback and open tabs, and the next one that is staged
- the trunk, `TRUNK` in [`city_release_v3.py`](../scripts/city_release_v3.py), which many tests load
- the `city/*` keys without a revision, for clients from before revisions
- the newest data of the map checks under `checks/`, which `functions/checks` serves. Players never load it

Older maps may be deleted with the owner's OK. A tab that still runs a version with such a map then loses its tiles, and that version cannot be deployed again. Nothing else is ever deleted, and never `city/r/` as a whole.

To see which maps are unused, list the folders under `city/r/` in the Cloudflare dashboard and compare them with the pins of the versions, the newest first:

```sh
git fetch --tags origin
git show origin/main:deploy/city.sha256
for tag in $(git tag -l 'v*' --sort=-v:refname); do echo "$tag $(git show "$tag:deploy/city.sha256" 2>/dev/null)"; done
grep '^TRUNK' scripts/city_release_v3.py
```

The first two different digests of that list of versions stay, with the pin on `main` and those of open pull requests that switch the map.

## Promote and roll back

For a new V2 city, use the reviewed producer checkout. Run `python3 scripts/sync_city_r2.py --prepared-v2 "$STAGE" --approval-receipt "$RECEIPT"` before adding `--upload "$REV"`. The stage contains `city/` and `release.json`. Both runs check the independent approval digest and the producer against HEAD. Detached candidate qualification also requires the publishing tree to match.

1. Commit both pins together. Write the lowercase inventory digest to `deploy/city.sha256`. Write `<inventory digest> <producer digest>` on one line in `deploy/metro-release.sha256`. Use one space. For a V3 city the producer digest is `PRODUCER` in `scripts/city_release_v3.py` and stays the same. `python3 -m qa.check_city` refuses any other. Keep generated files out of Git. Packaging reads only committed pins.
2. Run the exact client packaging and production-route preflight below from that commit. They do not publish. CI repeats these checks before invoking Wrangler. A missing completion marker, wrong digest, missing western tile, eight-stop metro, mixed service week or missing HRI layer blocks the deploy.
3. Merge only the reviewed pair, then release a version. Players get the new city with that version. CI checks the exact HTML app and city IDs, client loaders, OG card, pinned bundles and legacy tile access after deployment. Independently smoke-test cold and already-open clients, Drive/Ride in both directions and a late tile load on the canonical domain.
4. To roll back, deploy the previous version tag or revert the **entire paired release**, then verify both HTML revision IDs and the old game. Do not roll back by changing R2 contents.

```sh
python3 scripts/package_site.py --no-city --out .local/cloudflare
python3 scripts/city_release.py https://ratikka.emiliarepo.dev
# Only after that version reaches production, from its tag:
python3 scripts/city_release.py https://ratikka.emiliarepo.dev --live
```

## Verify the public edition

"Public" and "live" mean the released version, not the beta. The canonical address is [ratikka.emiliarepo.dev](https://ratikka.emiliarepo.dev/). The home page includes Open Graph metadata and the 1,200 × 630 [line 12 postcard](../web/identity/ratikka-helsinki.png). After a deploy, verify the page, its metadata image, `/play/`, `/news.html`, `/data.html`, `/city/city.json`, and at least one referenced `.rc` tile from the live origin. The deploy workflow performs these checks automatically.

The credits page offers the installed city files as a TAR archive. The browser verifies the attribution notice and the bundle contents before download. Preserve the service week and attribution dates when source data changes. OpenStreetMap data is under ODbL 1.0; municipal, HSL and national source credits list their CC BY 4.0 terms.

## Release history

The web edition, the notes and the desktop apps all come from the same version tag. Versions are tagged releases with notes and [desktop downloads](desktop.md). Player-visible pull requests add a note under [changes](changes/README.md), and the [release skill](../.agents/skills/release/SKILL.md) turns those notes into a version. Work in progress is in the [issues](https://github.com/emiliarepo/ratikka/issues).
