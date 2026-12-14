# Optional Windows and Linux packages

The portability experiment runs the committed web game in a sandboxed Electron window. It leaves the Mac client, browser edition, game dependencies and platform defaults alone. These local ZIPs are unsigned. Owner approval and a rights review are required before distribution.

## Build and inspect

Prepare the vendor directory and a complete [city bake](city.md) in the root checkout. Use Python 3, Git and curl from the repository root. No npm installation is needed for the wrapper.

```sh
python3 native/desktop/package.py
python3 native/desktop/package.py --smoke
```

The first command produces `.local/desktop/RATIKKA-win32-x64.zip` and `.local/desktop/RATIKKA-linux-x64.zip`. Extract each into its own folder and launch `RATIKKA.exe` or `./ratikka` as a regular user. Keep executable permissions on Linux. Use a graphical session with working GPU drivers, Chromium libraries and sandbox support. A sandbox startup failure on a target machine needs investigation before release. Never disable the sandbox.

Both commands accept `--revision <commit>` for the tracked web source. The wrapper comes from the current checkout. The root checkout supplies the compiled city and vendored Three.js even when the revision comes from another worktree. Match them to that revision. Commit new game files before testing them. The packager reads the site script's vendor and base bundle lists, accepts only declared piers, traffic and walkers RC extensions, selects indexed tiles and reviewed models, and excludes the private vehicle mark and superseded model 401. It skips test entry points. Staging never recursively copies a web directory or uses the old game.

The desktop launcher, shell and smoke sources are strict TypeScript under `tooling/native/desktop`. The normal build emits the existing `native/desktop/*.cjs` paths. Packaging selects the launcher and smoke sources from the same Git revision as the browser payload, falling back to the tracked CommonJS files for older revisions.

[Electron 45.7.0](https://github.com/electron/electron/releases/tag/v45.7.0) is pinned by platform SHA-256 in [package.py](../native/desktop/package.py). Check fresh official release digests for all three platforms when upgrading. Downloads are cached under `.local/desktop/` and verified before each use. The packager replaces the default demo with `resources/app`, retaining Electron and Chromium notices at the ZIP root, Three.js and both font licences in the game tree, and the map attribution and database offer in `web/data.html`. The extracted database is directly available under `resources/app/web/city`. The build reads back the archive index and every entry, checks SHA-256 against its input, verifies x86-64 PE or ELF headers and Linux executable bits, and records the source commit and asset hashes in `resources/app/assets.json`.

## Local checks and remaining work

The second command requires Apple silicon and ditto. It runs the same shell with a temporary profile, muted audio and invisible windows. It uses the game's QA query, clicks Drive and Launch, swaps termini on the second run, reads WebGL pixels, saves cab captures locally and tests keyboard pause. Console refusals for deliberately forbidden origins are expected. The production URL is `ratikka://app/index.html`. The local scheme serves manifest entries only. Gzip RC bytes reach the game untouched. Only the local credits page can open a child window. External links stay inert.

On 13 December 2026 the root city and web commit `8ba90f9` produced 798 assets including 689 tiles, without extensions. Both ZIPs passed readback (873 Linux entries and 874 Windows entries). On the Mac the title, credits index, module worker, gzip fetch, both line 12 cab starts and pause passed. Ctrl+P and Cmd+P left the game running. Plain P paused it. Both starts showed 32 active tiles with zero failed tiles and nonuniform framebuffer pixels without a GL error. The repeatable views are Drive at 17.32 from Rautatientori and the same setup with Swap from Yliskylän keskus. The offscreen frame limits are 60 and 15 respectively. These are brief start checks, with no measured journey performance. The captures still show abrupt paving changes and sparse street activity.

The shell permits pointer lock only in the game. Hidden and offscreen Chromium rejected the document before requesting permission. Test actual click capture, Escape, focus recovery, shortcuts, audio, saves, downloads and sustained driving in both directions on physical Windows and Linux desktops. Neither target has run here. The web tram SVG is packaged but native executable icons remain stock. Check the sandbox, licence obligations and builds with fresh extension data before considering a release.
