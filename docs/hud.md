# Journey signs and controls

The world shows the trip: cab desks, saloon displays and platform signs. The screen repeats it only for outside cameras, where the upper left sign carries the line, distance and stop name and a gauge carries the speed. The scorecard appears at the end of a driven line.

One prompt offers one action, such as **E** Ride lift. `src/ui/prompt.ts` picks it for trams, Metro, commuter trains and walking, in this order: lift, board, wait, drive, sit, stand, doors, step out, continue. It names an action that works now and shows nothing otherwise. Add a mode by reporting what it can offer to `choose`. Do not draw a second hint.

The key follows the player's keyboard layout. After gamepad input the prompt shows the pad button. On touchscreens the prompt is the button, while doors sit beside the pedals. At a stop the driver's prompt goes from Open doors to Step out, then to Close doors when they apply power.

Run after building the client and city.

```sh
npm run build
npm run typecheck
node --test tests/guidance.test.mjs
.venv/bin/python qa/hud.py chromium
.venv/bin/python qa/hud.py webkit
.venv/bin/python qa/controls.py
.venv/bin/python qa/multiline.py --profile all
.venv/bin/python qa/lento.py
```

The layout test measures the actual DOM and every called stop from the loaded city. It exercises door opening, stepping out and boarding again. It checks a 320-pixel portrait and 320-pixel-high landscape layout through tablet widths. On the six-direction city both engines cleared 87 stop visits at six sizes. The full journey checks cover each direction in desktop, portrait and landscape layouts.

The phone checks run on Mac with emulated touch. They do not measure device memory, sustained thermal performance or physical button reach. Long names can wrap, with Finnish compound boundaries preferred when space is tight.
