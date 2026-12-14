# Line selection

Drive, Ride along, Explore on foot and the live map share one line directory. Press the destination field or All lines to open it. Direct shortcuts select a playable service. The separate arrow reverses its direction. Search by line number, Finnish or Swedish stop name, destination or stop code. A numeric line number matches the complete label. Results group playable routes ahead of map-only directions. Whole network opens the geographic overview. At this stop restricts the list to departures from the selected platform.

On a phone, the sheet opens without raising the virtual keyboard. With a mouse or trackpad, typing works immediately. Arrow keys move through the results, Enter selects and Escape closes. Keyboard focus returns to the opener when dismissed.

## Acceptance checks

- Use the keyboard to open All lines, dismiss it with Escape, then reverse twice. Check that the selected journey survives a map-only preview and the network overview.
- Check every direction against the loaded network. Current coverage includes 53 route keys and **30 distinct line labels**.
- At H0303, use At this stop to inspect another direction. Only matching platform codes appear. Browsing leaves the running session intact. Walking still requires a successful ground check. Only confirmation starts a walk or boards a tram.
- Check desktop at 1440 × 900 and touch at 390 × 844 and 844 × 390. Inspect the fitted route after changing lines, the local camera when opening City map, and the platform view after searching H0303.
- Run `node --test tests/linjat.test.mjs tests/finder.test.mjs`, `.venv/bin/python qa/linjat.py` and `.venv/bin/python qa/finder.py` in the integrated checkout. Browser captures go to `.local/captures/linjat/` and `.local/captures/finder/`. A separate local check delayed animation callbacks by 80 ms while reversing line 12 twice.

## Limits of this build

The original layout test used an atlas-only fixture for the two northern lines. Run `qa/multiline.py --profile all` for the integrated journey checks on every direction in the installed city.
