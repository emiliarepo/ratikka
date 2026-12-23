---
name: check-changes
description: Review finished RATIKKA pull requests, test them together and merge them. Use when one or more pull requests are ready, or before merging anything that touches rendering, stations, traffic or the compiler.
---

# Test pull requests together, then merge

Changes that pass alone can break each other. Test the exact combination that `main` will hold.

**Work in batches.** Put small related fixes into one pull request. Run City checks once for a batch, not for each change, and do not repeat locally what GitHub runs. A visible change still needs its picture, and a change to stations, traffic or the compiler still needs its focused tests with the city.

## Keep few pull requests open

An open pull request costs everybody: it goes stale, conflicts and gets checked again.

- **Look first.** Run `gh pr list --search "WORDS"`. If an open pull request covers the same files or fault, add your commit there or ask its owner.
- **At most three open for each agent**, stacks included. Finish, hand over or close one before you open a fourth. Small fixes of one area share one.
- **A draft needs a reason.** Its text has one line `Waiting for: ...` that names the picture, run, decision or pull request. Mark it ready when that is done, and tell the lead the head and the evidence once.
- **Stack no more than two deep.** If the parent changes, merge it into the child the same day.
- **Your conflict is yours.** Merge `main` as soon as yours conflicts, before you ask for a review or start City checks.
- **Close what does not win.** An experiment without a measured gain, or work that another branch contains, is closed the same day with one sentence. The branch stays.
- **Changes for the next city go into one shared branch**, not into a pull request each. The one who bakes owns it.

`python3 qa/open_prs.py` lists the open ones that break these rules. The lead runs it each day and before a release.

## Review and merge

1. Read each diff and its report. Check that the pull request does what the owner asked, that player-visible work has a `docs/changes/` note, that nothing outside its scope moved, and that it ends with `Fixes #N` for each issue it solves completely.
2. Combine them on a throwaway checkout in your own worktree:

```sh
git fetch origin && git switch --detach origin/main
git merge --no-edit origin/BRANCH_A origin/BRANCH_B   # merge one at a time if this conflicts
npm run build && npm run typecheck
```

3. Run the combined check in the background. It takes one to two minutes and needs a stage folder, see [visual-check](../visual-check/SKILL.md).

```sh
nice -n 15 env PYTHONPATH=.:qa .venv/bin/python -m qa.regional_selector "$STAGE" --rooms --legacy
```

It must end with `failed []` and list all stations, gates, western rooms and `12-0`, `12-1`. It checks that routes and doors work. It does not check how anything looks.

4. Run the focused tests of every changed area at the same time. Compiler changes also need their pytest files, since this city does not contain them yet.
5. Look at the before and after pictures, and take your own if the views miss the risky part.
6. Merge with `gh pr merge N --merge`, or add `--auto` while checks are pending. `--auto` fails with "clean status" once checks are green, so drop it then. For a stack, merge the base, run `gh pr edit N --base main`, then merge the next.
7. Confirm that each pull request reports `MERGED` and that `git diff HEAD origin/main` is empty. If it is not, `main` differs from what you tested. Check that the solved issues closed, and open one for each defect that remains.

Merging updates the [beta](https://beta.ratikka.pages.dev). Players get the change with the next [release](../release/SKILL.md). Changes to `compiler/` stay invisible until a [new city](../city-bake/SKILL.md) is published. Say so when you report.

Never merge with a failing check, force-push `main`, or change `deploy/` as part of ordinary work.

## Mistakes that cannot come back

When a mistake happens twice, stop it in the code or a type. If that cannot work, add a check whose error names the fix, and prove that it fails on the old mistake. Remove a row when nothing can break its rule any more.

| Rule | What enforces it |
| --- | --- |
| A city can bring a new file without a release of the route first | `functions/city/[[path]].js` lists no names under a revision. `tests/city-release.test.mts` asks for a made-up one |
| The files of a city are named only in `scripts/city_release_v3.py` | The client and `package_site.py` read the inventory. An unlisted file fails the packaging |
| A new pinned city brings its reviewers and baselines in the same pull request | `python3 -m qa.check_city`, in CI |
| Every test file runs in CI | CI names no test files, and lists the skipped tests in its summary |
| A test that needs a city runs in City checks | `qa/city_skips.mts` fails when a file skips more tests than `tests/city-skips.txt` allows. The list may only shrink |
