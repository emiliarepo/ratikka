# Test rides on a real iPhone

[`qa/phone.mts`](../qa/phone.mts) rides by itself on an iPhone that hangs on a cable, and writes down what happened. It uses `safaridriver` and `devicectl`, which come with macOS and Xcode. Nothing is installed on the phone.

## Before the first run

On the phone, turn on **Settings › Apps › Safari › Advanced › Web Inspector** and **Remote Automation** there. On iOS 18 and older, Safari is directly under Settings. Set **Display & Brightness › Auto-Lock** to Never, or to the longest time it offers (the test then asks Safari to keep the screen on), connect the cable, unlock the phone and trust the Mac. On the Mac, run `safaridriver --enable` once.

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
| `outside` | Line 12 from outside on a winter night, then a minute at 4× |
| `reload` | Reloads in the middle of a ride and continues it |

### The first ride and the next ones

iOS seems to keep the shaders it has built. The first ride after an update builds them all, and Safari draws nothing meanwhile: on 30 December 2026 one ride waited 16 times for 0.5 to 1.2 s at 4×, and the next one on the same version not once. A player gets the first ride, so measure that one:

```sh
node qa/phone.mjs --device UDID --runs 1 --only outside --first
```

Each run then rides twice. Before the first ride every shader gets a number that this phone has never seen, too small to change the picture. The second ride uses the same number. Report both, and never compare the first ride of one version with a repeated ride of another.
| `outside` | Line 12 from the outside on a winter night: a minute at 4× while a finger turns and tilts the view |

The `outside` part is the heaviest ride for the graphics memory. Safari ends the graphics of a page at about 300 MB, and the picture then stays black. Use it for changes to shapes, pictures, shaders or the sharpness.

After each run, even a failed one, the driver asks Safari to open `about:blank`, waits two seconds and closes the session. This gives WebKit time to let go of the game before the next run.

If Safari loses the session, the tool keeps the last loading steps it saw. It opens the address once more on the same test phone and checks the game’s saved record for that exact visit. A new automation session may have empty storage. In that case the last step in the log is the last one Safari sent before disconnecting. A lost session alone does not establish that the phone ran out of memory.

One run of all parts takes about ten minutes. After a fault the tool opens the page again and goes on with the next step.

## Compare two versions

1. Connect the test phone with a cable to a USB port of the Mac, unlock it and trust the Mac. Settings as [before the first run](#before-the-first-run). Low Power Mode off, brightness at the middle, no case, and at least half a battery. Disconnect every other phone.
2. Find its UDID with `xcrun devicectl list devices`.
3. Run one command, and leave the phone alone until the table appears, about a quarter of an hour:

```sh
npm run build
node qa/phone.mjs --device UDID --runs 5 --compare 'https://406a4400.ratikka.pages.dev/,https://beta.ratikka.pages.dev/play/,https://beta.ratikka.pages.dev/play/?webgl'
```

The first address is release 2.3.0, the second is the beta, and the third is the beta without WebGPU. Any addresses that open the game itself will do. Newer versions keep it under `/play/`, behind a front page. Cloudflare Pages keeps the address of every release, and the log of the workflow run that released it names it.

Each version starts from the same saved trip in the cab of line 12 at 16:00, with the same settings and full power. They take turns, and the order turns round each time.

| Number | Meaning |
| --- | --- |
| Whole frame | The time from one picture to the next. 16.7 ms is 60 pictures a second, which is the most that Safari shows. 33 ms is 30. |
| Script | The game's own part of that, on the processor. It tells how much room is left when both versions reach 16.7 ms. |
| Graphics | What drew the picture. `usual` is WebGL 2. Older versions do not say, and also use WebGL 2. |

The middle of all rounds comes first, then the fastest and the slowest. A difference smaller than that spread means nothing. Look at the pictures beside the table, one from each round, to see that all versions show the same.

- The time of the graphics chip alone cannot be read. If the whole frame is much longer than the script, the chip or the browser is what takes the time.
- On a phone without WebGPU, compare only the first two. A version that does not start is named below the table, and the others go on.
- All addresses get the city that is published now, so only the code differs. Sun shadows are on in all of them, although 2.3.0 left them out on phones.
- If the last rounds are slower than the first, the phone got warm. Let it cool for ten minutes and run again.

## Read the result

`.local/phone/TIME` holds a table of all runs. Each run has a folder with a picture of every step, `log.txt` with the lines of the game's own record, and `steps.json`. New reports from the phone about memory or WebKit go to `reports`. They also name other apps that ran, so keep them on this Mac.

| Verdict | Meaning |
| --- | --- |
| `killed` | The page is gone and its record ends without a word. The system ended it, mostly for memory. |
| `script error` | The game wrote down an error or showed one. |
| `graphics lost` | The page lost its graphics and said so. |
| `session lost` | Safari or the cable gave up. That can be a crash of Safari itself. The run ends. |
| `errors on the page` | The step went well, but something complained. See `log.txt`. |

`log.txt` also lists for each step:

- every change of the size of the picture
- the most that the page asked the graphics card to hold, by kind. Shaders and the browser's own needs are not in it.
- the shaders that took longest, with the length of their code in the corner and the pixel part. A Mac makes the same ones, so the length tells which it is.
- the longest waits, and how much of each was script. A long wait without script is nearly always a shader.

The table also has frames a second, the slowest frame in twenty and the longest gap. `log.txt` says whether the page drew with WebGPU or WebGL 2. A report about memory gives what the page held when it was ended.

## What this cannot show

- **Heat.** The parts are short, and the cable charges the phone. A long ride in the hand gets hotter and slower.
- **Other tabs and apps.** Automation opens a clean window alone. Players have other tabs open, which leaves less memory.
- **Old saves, settings and caches.** Every run starts with empty site data and loads the city anew.
- **Touch.** It presses buttons and turns the view in `outside`, but does not pinch or drive. It does not turn the phone, lock it or switch apps.
- **Errors before the page has loaded.** Those of the game are in its record, but others are missed.
- **Sound.** Nobody listens.
