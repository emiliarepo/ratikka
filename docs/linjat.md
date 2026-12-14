# Line selection

In public version 3, 14 December 2026.

The owner found line selection hard to discover. In Drive, Ride along, Explore on foot and City map, the line buttons and All lines stay above scrolling content. The amber ring identifies the selected playable line. The headsign shows the origin and destination. Reverse changes direction when a matching service exists. The first three playable lines get shortcuts, with the current line always included. All lines offers every direction and a network overview.

## Acceptance checks

- Use the keyboard to open All lines, dismiss it with Escape, then reverse twice. Check that the selected journey survives a map-only preview and the network overview.
- Check every direction against the loaded network. The local music build has 53 route keys and **30 distinct line labels**. The requested 31st label is absent from that bundle. The directory uses the full catalogue. The overview keeps the existing simplified bundled paths.
- At H0303, use At this stop to inspect another direction. Only matching platform codes appear. Browsing leaves the running session intact. Walking still requires a successful ground check. Only confirmation starts a walk or boards a tram.
- Check desktop at 1440 × 900 and touch at 390 × 844 and 844 × 390. Inspect the fitted route after changing lines, the local camera when opening City map, and the platform view after searching H0303.
- Run `node --test tests/linjat.test.mjs tests/finder.test.mjs`, `.venv/bin/python qa/linjat.py` and `.venv/bin/python qa/finder.py` in the integrated checkout. Browser captures go to `.local/captures/linjat/` and `.local/captures/finder/`. A separate local check delayed animation callbacks by 80 ms while reversing line 12 twice.

## Limits of this build

The original layout test used an atlas-only fixture for the two northern lines. Run `qa/multiline.py --profile all` for the integrated journey checks on every direction in the installed city.
