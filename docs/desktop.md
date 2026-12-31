# Desktop previews

The macOS, Windows and Linux downloads run the web game from local files in a sandboxed [Electron](https://www.electronjs.org/) window. They use the same client, renderer and pinned city as the web edition, so there is one game to maintain. The downloads are unsigned. They target Apple silicon, Windows x64 and Linux x64, draw with WebGPU (with a WebGL 2 fallback) and do not update themselves, but the menu offers a newer release.

[The release workflow](../.github/workflows/release.yml) builds and publishes them. The [release skill](../.agents/skills/release/SKILL.md) covers the whole process. [INSTALL.md](../desktop/INSTALL.md) holds the steps shown to players.

## Build locally

macOS packaging needs a Mac with Xcode 26 or newer. Commit first, because the site is packaged from Git.

```sh
npm ci
python3 scripts/package_site.py --no-city --out .local/site
python3 scripts/fetch_city.py .local/desktop/city
python3 desktop/package.py --site .local/site/dist --city .local/desktop/city --smoke
```

`fetch_city.py` downloads the city named in `deploy/city.sha256` from the public site, about 20,100 files and 1.1 GB, and checks each file against the signed-off inventory. Repeating it fetches only what is missing. The packager checks the inventory again. ZIPs go to `.local/desktop/out`. Use `--target` to build one platform.

`--smoke` needs Apple silicon. It plays the staged files in an invisible, muted window with a temporary profile: title, line 12 cab in both directions at 60 and 15 Hz, pause, credits and blocked network access. Captures are saved as `.local/desktop/cab-*.png`.

## How it runs

- The shell serves only files listed in `resources/app/assets.json` from `ratikka://app/`. A content security policy and a request filter block the game’s network access, except for today’s [weather](interface.md#now-in-helsinki) from `opendata.fmi.fi` and the real trains from `rata.digitraffic.fi`. Only the project, Tramdle and download links open a browser.
- At startup the shell asks GitHub for the latest release and the menu shows an **Update to** link for this system’s download. Nothing about the player is sent.
- The renderer keeps Chromium’s sandbox and has no Node access. Never disable the sandbox.
- On Windows [main.cts](../desktop/main.cts) gives Chromium room for 256 MB of compiled shaders. It keeps 6 MB otherwise, and the game needs about 36 MB. The second start of the packaged app on an RTX 3060 then compiled no shader instead of 45, used 33 s of processor time instead of 62 and showed the first picture after 19 s instead of 24 (one run each). macOS and Linux keep Chromium’s own limit and are not measured.
- Pointer lock and fullscreen are allowed in the game window. F11, or Control-Command-F on a Mac, toggles fullscreen.
- Saves live in the app’s own profile and are separate from browser saves.
- Electron is pinned by SHA-256 in [package.py](../desktop/package.py). Update all three digests from the official release together.
- Electron and Chromium notices ship with each download. Map attribution, the database offer, Three.js and font licences ship in the game.
- The launcher, shell and smoke sources are strict TypeScript in `desktop`.
