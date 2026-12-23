# Test rides on a real iPhone

[`qa/phone.mts`](../qa/phone.mts) rides by itself on an iPhone that hangs on a cable, and writes down what happened. It uses `safaridriver` and `devicectl`, which come with macOS and Xcode. Nothing is installed on the phone.

## Before the first run

On the phone, turn on **Settings › Apps › Safari › Advanced › Web Inspector** and **Remote Automation** there. On iOS 18 and older, Safari is directly under Settings. Set **Display & Brightness › Auto-Lock** to Never, connect the cable, unlock the phone and trust the Mac. On the Mac, run `safaridriver --enable` once.

The tool only accepts the two models that are kept for tests. It stops at any other, also when it cannot tell the model. Do not write a UDID, the name of a phone or a report from one into Git, an issue or a pull request.

## Run

```sh
npm run build
node qa/phone.mjs --device UDID --runs 3
```

`xcrun devicectl list devices` shows the UDIDs. It lists every phone this Mac knows, so take care which one you copy. Give another address with `--url`, and only some parts with `--only map,reload`. Do not unlock, lock or touch the phone during a run.

| Part | What it does |
| --- | --- |
| `ride` | A minute as a passenger at 1× |
| `fast` | A minute at 8×, then back |
| `map` | Opens and closes the map five times during the ride |
| `reload` | Reloads in the middle of a ride and continues it |
| `shadows` | Two minutes with `?shadowturns`, where the address knows it |

One run of all parts takes about ten minutes. After a fault the tool opens the page again and goes on with the next step.

## Read the result

`.local/phone/TIME` holds a table of all runs. Each run has a folder with a picture of every step, `log.txt` with the lines of the game's own record, and `steps.json`. New reports from the phone about memory or WebKit go to `reports`. They also name other apps that ran, so keep them on this Mac.

| Verdict | Meaning |
| --- | --- |
| `killed` | The page is gone and its record ends without a word. The system ended it, mostly for memory. |
| `script error` | The game wrote down an error or showed one. |
| `graphics lost` | The page lost its graphics and said so. |
| `session lost` | Safari or the cable gave up. That can be a crash of Safari itself. The run ends. |
| `errors on the page` | The step went well, but something complained. See `log.txt`. |

The table also has frames a second, the slowest frame in twenty and the longest gap. `log.txt` says whether the page drew with WebGPU or WebGL 2. A report about memory gives what the page held when it was ended.

## What this cannot show

- **Heat.** The parts are short, and the cable charges the phone. A long ride in the hand gets hotter and slower.
- **Other tabs and apps.** Automation opens a clean window alone. Players have other tabs open, which leaves less memory.
- **Old saves, settings and caches.** Every run starts with empty site data and loads the city anew.
- **Touch.** It presses buttons, but does not drag, pinch or drive. It does not turn the phone, lock it or switch apps.
- **Errors before the page has loaded.** Those of the game are in its record, but others are missed.
- **Sound.** Nobody listens.
