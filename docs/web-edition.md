# Web edition

## Release history

For each public release, prepend a dated entry to [the game history](../src/ui/releases.ts) and update the package version and lockfile. Run `npm run changelog` to refresh [CHANGELOG.md](../CHANGELOG.md). Check `node --test tests/releases.test.mjs`, then run `.venv/bin/python qa/release_history.py` against the playable game. Keep work in progress in the [roadmap](roadmap.md). A Sites revision and a game version use separate numbers.

## Package the game

The public test build has its own Sites project, deployment checkout and URL. Leave all earlier projects alone. Source reviews and GitHub merges do not publish a game.

Build the current checkout as described in the README. Keep the staging repository and every archive outside the source tree or under ignored local storage. Use the existing project ID in its local hosting configuration. To assemble the static edition and verify its data offer locally, run the following from the root with the ID set in `PROJECT_ID`.

```sh
.venv/bin/python scripts/package_site.py "$PROJECT_ID"
.venv/bin/python qa/web_edition.py .local/sites/helsinki/dist
```

The assembler reads game code from Git, the installed Three.js modules with their licence, the open runtime data and the two used municipal landmark models. Local vehicle contours, raw feeds, film or illustration studies, orthophotography, source wrappers, QA code, unused services and the earlier simulator are excluded. Compare against the local exclusion hashes when present. The private source and release archives stay away from GitHub.

The credits panel and atlas link to `data.html`. The offer contains every installed file in `city`. The browser packages them in an uncompressed TAR container with a readable notice. The RC files in it are already gzip-compressed. Direct file links work independently. [OpenStreetMap's attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) and [ODbL section 4.6](https://opendatacommons.org/licenses/odbl/1-0/) cover the notice and data offer. The municipal, HSL and national source credits list dates, links and changes under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the service week and attribution dates current if the source inputs change.

The test opens the data page, downloads the TAR, checks the licence text, verifies every file byte-for-byte against the staged city, then performs an interactive journey. Pass `--url` with the approved live origin for the same checks against a publication. Keep the reference checkout untouched. Local saves are origin-specific. A Sites session has separate preferences and progress from the loopback server and Mac app.
