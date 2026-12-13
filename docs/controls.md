# Walking and looking around

Click the scene while on foot to turn with the mouse. Press P to pause or resume. Escape pauses on the first key the game receives. The browser may use the first Escape to dismiss its pointer-lock banner. Releasing the pointer through the browser also pauses. If you prefer drag look, just drag without clicking first. Press 1 for first person, 2 to follow, or C to switch. A camera switch releases the pointer. The cab keeps its cursor for the desk.

Drag to look without capturing the pointer. This also works when the browser denies capture. On touchscreens, move with the left pad and drag elsewhere to look. Use W A S D to move, Shift to run and the left and right arrows to turn. V levels the view and restores zoom. Settings include sensitivity, vertical inversion, reduced camera motion and control hints.

## Input and movement

The canvas requests pointer lock on primary mouse release after a click within four CSS pixels. Only a fresh gesture can capture the mouse. Relative movement applies directly to the lens at 0.0024 radians per reported unit at default sensitivity. The browser and OS can affect the units. Keep the eligibility predicate in Controls and the camera mapping in Lens when extending this to another walking mode. Keep release and key clearing on each role transition.

Keyboard turns and travel use the same 120 Hz clock. The velocity response takes about 56 ms to cover 63% of a speed change and 38 ms on release. Travel counts actual displacement after collision checks. Reduced motion disables footsteps in the camera and the follow camera's delayed extension. The camera always shortens immediately when blocked.

## Reproducing the checks

Run `node --test tests/stride.test.mjs`, then `python3 qa/controls.py` in the Playwright environment with the compiled city present. Add `--webkit` for WebKit. Captures go under the ignored `.local/stride` directory. The opening camera uses stop index 3, service time 56880 and a 1280 × 800 viewport. Chromium exercises both line 12 directions, limiting the second direction to at most 15 rendered frames per second.

The simulated paths matched at 15, 24, 30, 50, 60, 90, 120 and 144 Hz in both turn directions. On Chromium 160 with ANGLE Metal, a 90-unit horizontal move turned the camera 0.216 radians. Playwright WebKit on Apple GPU exposed the API but declined capture. Dragging remained available. A physical Safari pointer-lock grant remains unverified.

At Hakaniemi, the first-person prompt sits above the wait action. In follow view a stop sign can partially obscure the walker. The ground query does not represent every narrow prop or shelter pane. The follow camera only avoids obstacles that query reports.
