# RATIKKA for macOS

This AppKit app runs the release web game in WKWebView with WebGL 2. The Godot Metal probe is a separate experiment. The wrapper uses the installed WebKit and the host CPU architecture. Build on a Mac with a current Xcode toolchain and macOS SDK. The deployment target is macOS 14.

## Local build

From the repository root, prepare the complete offline web tree including index.html, vendored modules, city data and other runtime assets. Then run

```sh
native/macos/build.sh
codesign --verify --strict build/RATIKKA.app
open build/RATIKKA.app
```

The two optional arguments are the web directory and output directory, defaulting to web and build. A successful build replaces RATIKKA.app in that directory. The script generates the original tram icon, copies the supplied tree and ad hoc signs the local app. It skips hidden entries, links, node_modules, cache, __pycache__, logs and source maps. Keep everything else in the input directory release-ready. The script neither downloads assets nor checks their licences.

## Runtime

The app loads ratikka://app/index.html through WKURLSchemeHandler. No server starts. Keep imports and fetches relative to the bundle. The response policy allows local assets, inline scripts and styles, Blob workers, data URLs and WebAssembly. External navigations are cancelled. Gzip files arrive as bytes for DecompressionStream. The handler serves whole files, without range requests. Large city payloads still need profiling.

Window geometry uses AppKit frame autosave. The normal WebKit store persists localStorage under the stable origin. The web view gets initial keyboard focus, mouse movement and native display scaling. Use Control-Command-F for full screen. Start audio or resume AudioContext inside a user gesture.

## Hidden QA

Run the executable directly with an explicit PNG destination in an existing directory. The window stays off screen and uses temporary storage. Snapshot mode captures the 1280 × 800 point initial view five seconds after navigation. A hidden page uses timer callbacks for requestAnimationFrame because WebKit otherwise pauses it. Game code that separately pauses on document.hidden can still stop. Use visible runs for timing, input and sound checks.

```sh
mkdir -p .local/mac
build/RATIKKA.app/Contents/MacOS/RATIKKA --snapshot "$PWD/.local/mac/start.png"
```

The optional synthetic fixture is local and untracked. To repeat its checks when present, run

```sh
native/macos/build.sh .local/mac/fixture .local/mac/test
.local/mac/test/RATIKKA.app/Contents/MacOS/RATIKKA --smoke --snapshot "$PWD/.local/mac/result.png"
```

A smoke page sets window.__ratikkaSmoke to a string starting with `PASS ` after its checks. Other nonempty strings fail. The timeout is 90 seconds. The release page needs no hook for snapshot mode.

On macOS 27 the fixture rendered a yellow WebGL rectangle on teal at 2× scale, with a Three.js import map, JSON and binary fetches, gzip decoding, Blob module worker and storage checks. Pixel readback was RGBA (255, 191, 0, 255). Asset MIME tests used placeholders. The fixture has no route camera or game assets. Both line 12 directions, lower frame rates, visible controls, fullscreen transitions and gesture audio remain unverified.

## Packaged game verification

The shipping index supports two automated WebKit runs in a hidden, non-persistent profile. The first loads the title, 689-cell city and X54 cabin. The second selects a scheduled journey, chooses a passenger seat, takes over the cab, alights, boards the same tram, closes the doors and drives away. A lower or higher number of cells is allowed on future versions. The actual GL status and tile failure list are checked before the driving capture.

```sh
mkdir -p .local/mac
build/RATIKKA.app/Contents/MacOS/RATIKKA --smoke --snapshot "$PWD/.local/mac/title.png"
build/RATIKKA.app/Contents/MacOS/RATIKKA --journey --snapshot "$PWD/.local/mac/cab.png"
```

Both modes passed with the integrated app on the development M1 Max. Each used the packaged city and 2× WebKit rendering. The journey used simulated controls and muted sound. Hidden windows require a timer substitute for display callbacks. Do not compare these timings against real display refresh.
