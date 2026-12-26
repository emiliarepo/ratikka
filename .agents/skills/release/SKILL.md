---
name: release
description: Write RATIKKA release notes, prepare and publish a version, or make a hotfix release. Use for changelog entries, version bumps, tags, desktop downloads and release branches.
---

# Release RATIKKA

`main` is the trunk and is always playable. Merging updates only the [beta](https://beta.ratikka.pages.dev). A release is a tagged point on `main`. It updates the web edition and adds notes and desktop downloads. Release small versions often, so that fixes do not wait.

## In every pull request players would notice

Add `docs/changes/<slug>.md` with one plain sentence per line, as described in [docs/changes/README.md](../../../docs/changes/README.md). Say what a player can now see or do. Do not edit `src/ui/releases.ts`, `CHANGELOG.md` or the version. Separate files keep parallel pull requests from conflicting.

## Publish a version

1. Start from a current `main` with green CI. Create a branch such as `prepare-2.3.0`.
2. Run `npm run release -- minor`. Use `patch` for fixes only, `minor` for new places, vehicles or features, and `major` only when the owner asks. The script moves the notes into `src/ui/releases.ts`, sets the version, refreshes `CHANGELOG.md` and deletes the used files.
3. Edit the new entry in `src/ui/releases.ts` down to the three to six changes players care about most. Merge related notes. Run `npm run changelog` again.
4. Run `node --test tests/release.test.mjs tests/releases.test.mjs` and `.venv/bin/python qa/release_history.py`. Pack the site with `python3 scripts/package_site.py --no-city --out DIR`. Then start this build with the city that is live: `RATIKKA_STAGE=STAGE node --test tests/baseline-rooms.test.mjs` and `python3 qa/turn.py browser .venv/bin/python -m qa.phone_walls STAGE`. GitHub's pull request checks have no city, so they pass even when the game cannot start.
5. Optional: run the Release workflow by hand on the branch. It builds the same downloads as artifacts and publishes nothing.
6. Open the pull request and merge it once CI is green. The merge starts the Release workflow, which creates the tag `v2.3.0`, deploys the web edition from it and publishes the notes. The three downloads join the release when their build is done. Check that run, the live site and the release page. Run `python3 qa/open_issues.py` and close what the release finished. The desktop job needs a Mac from GitHub, which cancels it after 15 minutes without one. Re-run it then.

Never create or move a release tag by hand. Never reuse a version.

## Hotfixes and release branches

Fix on `main` and release a patch. That is the normal route.

Cut `release/2.3` from tag `v2.3.0` only if `main` holds work that cannot ship yet. Merge the fix into `main` first, cherry-pick it to the branch, then prepare the patch there. Pushing the version change to `release/2.3` publishes its tag and downloads, and the web edition too unless a higher version already exists. Copy the release entry back to `main`.

A new city needs its own approved upload first. Follow [the web edition guide](../../../docs/web-edition.md).
