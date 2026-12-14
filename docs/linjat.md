# Line selection

Drive, Ride along, Explore on foot and the live map share one line directory. The field shows the selected number, starting point and destination. Open it for one searchable row per line. The adjacent arrows reverse the trip. A stop code that exists in just one direction selects that direction. At a shared platform, the connections list still shows the individual boarding directions.

Lines 1 and 5 show weekday service. The weekend variants 1T and 5T show Saturday and Sunday. When planning with a custom time, choosing one of these variants adjusts the day if necessary and keeps the selected hour. Helsinki time and running trips keep their clock. A later departure day is printed beside the next tram.

On a phone, the sheet opens without raising the virtual keyboard. With a mouse or trackpad, typing works immediately. Arrow keys move through the results, Enter selects and Escape closes. Keyboard focus returns to the opener when dismissed.

## Acceptance checks

- Use the keyboard to open the line field, dismiss it with Escape, then reverse twice. Check that the selected journey survives a map-only preview and the network overview.
- Check every direction against the loaded network. Current coverage includes a single row for each distinct line label.
- At H0303, use At this stop to inspect another direction. Only matching platform codes appear. Browsing leaves the running session intact. Walking still requires a successful ground check. Only confirmation starts a walk or boards a tram.
- Check desktop at 1440 × 900 and touch at 390 × 844 and 844 × 390. Inspect the fitted route after changing lines, the local camera when opening City map, and the platform view after searching H0303.
- Run `node --test tests/linjat.test.mjs tests/finder.test.mjs`, `.venv/bin/python qa/linjat.py` and `.venv/bin/python qa/finder.py` in the integrated checkout. Browser captures go to `.local/captures/linjat/` and `.local/captures/finder/`. A separate local check delayed animation callbacks by 80 ms while reversing line 12 twice.

## Limits of this build

The original layout test used an atlas-only fixture for the two northern lines. Run `qa/multiline.py --profile all` for the integrated journey checks on every direction in the installed city.
