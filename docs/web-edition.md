# Web edition

## Deploy the game

GitHub Actions deploys the client, audio and Cloudflare Pages Function to the `ratikka` Pages project whenever a commit lands on `main`. The function serves `/city/*` from the `ratikka-city` R2 bucket, so a code deploy does not include or re-upload the city bundle.

The deploy workflow packages a city-free static build with `scripts/package_site.py --no-city`, publishes it to Pages, then checks the home page, credits page, R2 city manifest, one compiled tile and the Open Graph image. CI runs on pull requests and checks the TypeScript build, compiler tests, generated-file hygiene and city-independent Node tests.

## Publish a city re-bake

Build the city locally from the prepared source cache. See [rebuilding the city](rebuilding.md) for the full input and compiler process. A complete build writes `web/city/`.

Sync the packaged and elevation-verified bundle directly to R2:

```sh
R2_BUCKET=ratikka-city \
R2_ENDPOINT="https://bb57bdc2cb27b7a350e456153ab9d53e.r2.cloudflarestorage.com" \
AWS_ACCESS_KEY_ID="$(security find-generic-password -s ratikka-city-r2 -a AWS_ACCESS_KEY_ID -w)" \
AWS_SECRET_ACCESS_KEY="$(security find-generic-password -s ratikka-city-r2 -a AWS_SECRET_ACCESS_KEY -w)" \
.venv/bin/python scripts/sync_city_r2.py
```

The script packages the city, compares packed tile elevations with `web/city/tiles`, then uploads the bundle under `city/` in R2. The Pages Function serves the new manifest and tiles immediately. On macOS, this project's R2 credentials are stored in the login Keychain under service `ratikka-city-r2`, with accounts `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Do not commit credentials or put them in project files.

To stage the client locally without deploying, run:

```sh
.venv/bin/python scripts/package_site.py --no-city --out .local/cloudflare
```

## Verify the public edition

The canonical address is [ratikka.emiliarepo.dev](https://ratikka.emiliarepo.dev/). The home page includes Open Graph metadata and the 1,200 × 630 [line 12 postcard](../web/identity/ratikka-helsinki.png). After a deploy, verify the page, its metadata image, `/data.html`, `/city/city.json`, and at least one referenced `.rc` tile from the live origin. The deploy workflow performs these checks automatically.

The credits page offers the installed city files as a TAR archive. The browser verifies the attribution notice and the bundle contents before download. Preserve the service week and attribution dates when source data changes. OpenStreetMap data is under ODbL 1.0; municipal, HSL and national source credits list their CC BY 4.0 terms.

## Release history

For each public release, prepend a dated entry to [the game history](../src/ui/releases.ts), update the package version and lockfile, and run `npm run changelog` to refresh [CHANGELOG.md](../CHANGELOG.md). Check `node --test tests/releases.test.mjs` and `.venv/bin/python qa/release_history.py` against the playable game. Keep work in progress in the [roadmap](roadmap.md).
