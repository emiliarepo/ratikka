# Journey signs and controls

The upper left sign uses the line number, a location or distance and a single stop name. At a platform it switches to the actual stop and its code. The physical speedometer stays visible in the cab. The separate speed gauge follows the driver into external views. On touchscreens a small speed limit sign keeps the limit legible. The next-stop bar follows travelled distance.

Open doors, close doors and return use the same space. The door interlock takes precedence over movement hints. Walking passengers get an arrow to an open door and a distance. Bird mode keeps the same edges and button sizes, with its own flight actions. The menu and loading posters are unchanged.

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

The layout test measures the actual DOM and every called stop from the loaded city. It exercises door opening, stepping out, a directed boarding button and boarding again. It checks a 320-pixel portrait and 320-pixel-high landscape layout through tablet widths. On the six-direction city both engines cleared 87 stop visits at six sizes. The full journey checks cover each direction in desktop, portrait and landscape layouts.

The phone checks run on Mac with emulated touch. They do not measure device memory, sustained thermal performance or physical button reach. Long names can wrap, with Finnish compound boundaries preferred when space is tight.
