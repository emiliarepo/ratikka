# Title and Pause

Local implementation for the 15 December menu request, including the follow-up for more prints and views. The public edition is tracked separately in [progress](progress.md).

The owner clarified that the title should stay in 3D throughout. Each live camera runs for 28 seconds, starting with the original bridge shot, then tracking from behind and looking down across the water. All three share the same tram, stage and streamed bridge span. The existing fade masks each cut. Only loading uses the five [travel prints](prints.md). It changes prints every 5.5 seconds and never waits on the next image. Reduced motion stops automatic changes.

The title stays inert behind Settings, Controls, Credits and What’s new. Closing restores the opener and the selected journey. On narrow portrait screens the sheet covers the menu. Use the D-pad to scroll history and B to return.

Pause opens on Resume. Plan a ride uses the same service picker and next departure as Ride along. It starts at the current service minute and nearest boardable stop, preferring the current platform when walking and the reverse direction at a terminus. Back discards the proposed ride and weather. Take a seat starts it. In short landscape windows scroll for the less frequent actions. The map and seat picker return to Pause when opened from there.

## Reproduce

With local city and score files installed, run these checks serially from the repository root. The Python environment needs Playwright Chromium and WebKit.

```sh
npm ci
npm run build
npm run typecheck
python3 qa/menu.py
python3 qa/gamepad.py
python3 qa/release_history.py
python3 qa/appearance.py
```

The menu check captures live shots one second into each camera move, dialogs and journey controls at desktop and phone sizes in `.local/captures/menu/{chromium,webkit}/`. It holds the loading UI at 47% to verify all five prints and the reduced-motion stop. Controller checks use standard-layout snapshots. Phone sizes exercise browser layouts and touch events. Hardware controllers and physical iPhones still need hands-on checks.
