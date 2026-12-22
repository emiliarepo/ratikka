# Carry an open branch across the folder moves

On 22 December 2026 most files moved, as the [cleanup plan](cleanup-plan.md) describes. A plain `git merge` of the new `main` into an older branch stops at dozens of files. One command moves your branch in the same way first, then merges. It takes about a minute.

1. Commit your work. Merge the last `main` before the moves and solve its conflicts, still under the old names:

   ```sh
   git fetch
   git merge d363e795
   ```

2. Take the newest script, and let it move your branch and merge `main`:

   ```sh
   git show origin/main:scripts/move.py > /tmp/move.py
   python3 /tmp/move.py carry
   ```

   If files are left to solve, both you and `main` changed them. Solve them and commit as in any merge.

3. Build and test as usual:

   ```sh
   npm ci && npm run build && npm run typecheck
   python3 qa/check_layers.py
   ```

What the script may say:

- **No rule places `src/x.ts`.** Your branch has a file or folder `main` never had. Add a line for it to the `src` table in `/tmp/move.py` and run it again. [Architecture](architecture.md#boundaries) says which folder it belongs in. Go back with `git reset --hard` to your last commit first if the script had already begun.
- **Unknown paths in code.** Your branch names a file that does not exist. Fix that line, commit and run it again.
- **No longer contains … exactly once.** Your branch changed one of the few settings the script edits by hand. Go back, put that line as it was, run it again and repeat your change.
- **Still names an old path.** A guide or a text of yours that the script could not place. Fix it by hand.

Old build output can stay behind in folders such as `web/view/`. Git ignores it and nothing loads it. Do not remove it with `git clean -X web`, which would also delete your city.

The new places for files that only open branches have, such as `src/gpu/` and `src/kaukojuna/`, are already in the table. Delete this guide and `scripts/move.py` when no older branch is left.
