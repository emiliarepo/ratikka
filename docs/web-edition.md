# Web edition

## Shared links

The canonical address is [ratikka.emiliarepo.dev](https://ratikka.emiliarepo.dev/). The HTML head supplies Open Graph and large-image card fields without running the client. The only PNG in the source allowlist is the [line 12 postcard](../web/identity/ratikka-helsinki.png). It combines the original [Ilma print](../web/prints/ilma.svg), [wordmark](../web/identity/ratikka.svg) and bundled Manrope face. The 1,200 × 630 illustration is separate from the game's startup assets.

After publication fetch the root page and the absolute image it advertises with no cookies. Verify the served bytes against the packaged illustration. Messaging apps may keep an older preview in their cache.

## Release history

For each public release, prepend a dated entry to [the game history](../src/ui/releases.ts) and update the package version and lockfile. Run `npm run changelog` to refresh [CHANGELOG.md](../CHANGELOG.md). Check `node --test tests/releases.test.mjs`, then run `.venv/bin/python qa/release_history.py` against the playable game. Keep work in progress in the [roadmap](roadmap.md). A Sites revision and a game version use separate numbers.

## Package the game

The public test build has its own Sites project, deployment checkout and URL. Leave all earlier projects alone. Source reviews and GitHub merges do not publish a game.

Build the current checkout as described in the README. Keep the staging repository and every archive outside the source tree or under ignored local storage. Use the existing project ID in its local hosting configuration. To assemble the static edition and verify its data offer locally, run the following from the root with the ID set in `PROJECT_ID`.

```sh
.venv/bin/python scripts/package_site.py "$PROJECT_ID"
node qa/packed_elevations.mjs web/city/tiles .local/sites/helsinki/dist/city/tiles
.venv/bin/python qa/web_edition.py .local/sites/helsinki/dist
.venv/bin/python scripts/push_site.py .local/sites/helsinki --message "Publish RATIKKA <version>"
```

The ChatGPT Sites remote enforces a 64 MiB per-push limit. `scripts/push_site.py` automatically splits staged additions, updates and deletions in `.local/sites/helsinki` into deterministic commits under 40 MiB and pushes each batch in order.

The expanded city exceeded the 256 MiB Site archive limit with the compiler's ordinary centimetre grids. The web packager encodes the same terrain with [lossless bit planes](city.md#web-tile-heights) when the selected client includes the decoder. Check all tile keys, decoded heights and unmodified fields before publication. For tiles with stair landings the check also compares the final ground after the usual landing correction.

The assembler reads game code from Git, the installed Three.js modules with their licence, the open runtime data and the two used municipal landmark models. Local vehicle contours, raw feeds, film or illustration studies, orthophotography, source wrappers, QA code, unused services and the earlier simulator are excluded. Compare against the local exclusion hashes when present. The private source and release archives stay away from GitHub.

The credits panel and atlas link to `data.html`. The offer contains every installed file in `city`. The browser packages them in an uncompressed TAR container with a readable notice. The RC files in it are already gzip-compressed. Direct file links work independently. [OpenStreetMap's attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) and [ODbL section 4.6](https://opendatacommons.org/licenses/odbl/1-0/) cover the notice and data offer. The municipal, HSL and national source credits list dates, links and changes under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the service week and attribution dates current if the source inputs change.

The test opens the data page, downloads the TAR, checks the licence text, verifies every file byte-for-byte against the staged city, then performs an interactive journey. Pass `--url` with the approved live origin for the same checks against a publication. Keep the reference checkout untouched. Local saves are origin-specific. A Sites session has separate preferences and progress from the loopback server and Mac app.

## Cloudflare Pages & GitHub Actions CI/CD

The repository ships two GitHub Actions workflows:

- **CI (`.github/workflows/ci.yml`)** — runs on every pull request and push to `main`: builds and typechecks TypeScript, validates `.gitignore` and `qa/check_tree.py HEAD`, and runs the city-independent Node and Python unit tests.
- **Deploy to Cloudflare Pages (`.github/workflows/deploy-cloudflare.yml`)** — runs on every push to `main` (and via manual `workflow_dispatch`): pulls the compiled `city/` bundle from Cloudflare R2, stages the static edition with `scripts/package_site.py --target cloudflare` (including Cloudflare `_headers` caching rules), deploys to Cloudflare Pages via Wrangler, and verifies `/`, `/data.html`, `/city/city.json`, and the Open Graph PNG byte-for-byte.

### One-time setup

1. **Cloudflare Pages project:** Create a Pages project (default name `ratikka`, Direct Upload) and attach your custom domain `ratikka.emiliarepo.dev`.
2. **Cloudflare R2 bucket:** Create an R2 bucket (e.g. `ratikka-city`) and an R2 API token with Object Read & Write permissions.
3. **GitHub repository secrets** (`Settings → Secrets and variables → Actions → Secrets`):
   - `CLOUDFLARE_API_TOKEN` (Cloudflare Pages: Edit permission)
   - `CLOUDFLARE_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_ENDPOINT` (`https://<account-id>.r2.cloudflarestorage.com`)
4. **GitHub repository variables** (`Settings → Secrets and variables → Actions → Variables`):
   - `R2_CITY_BUCKET` (e.g. `ratikka-city`)
   - `CLOUDFLARE_PAGES_PROJECT` (optional, defaults to `ratikka`)
   - `CLOUDFLARE_LIVE_URL` (optional, defaults to `https://ratikka.emiliarepo.dev`)
5. **Upload the compiled city once** (and whenever you re-bake `web/city/` locally):

```sh
chmod +x scripts/sync_city_r2.sh
R2_BUCKET=ratikka-city \
R2_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com" \
AWS_ACCESS_KEY_ID="..." \
AWS_SECRET_ACCESS_KEY="..." \
./scripts/sync_city_r2.sh
```

To stage a local Cloudflare build without uploading, run:

```sh
.venv/bin/python scripts/package_site.py --target cloudflare --out .local/cloudflare
```
