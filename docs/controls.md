# Tram controls

Press **P** to pause or resume. In Pause, use the up and down arrows to move between actions. Press **Enter** to choose one or **Esc** to go back. Use **Tab** and **Shift+Tab** to move between menu controls.

## Walk, ride and drive

| Where you are | What to do |
| --- | --- |
| At a stop | Press **T** near the stop to wait for the next tram. Walk through an open door or press **E** beside it. |
| In the aisle | Use **W A S D** to move. Look down at a free seat and press **E** to sit, or press **K** to choose a seat. |
| In a seat | Press **E** to stand. At a stop, face an open door and press **E** again to step out. |
| Riding | Press **X** to cycle through 1×, 2×, 4× and 8× speed. Press **Q** to take the controls at normal speed. |
| Driving | Close the doors with **Space**. Once they shut, hold **W** or **↑** for power. Hold **S** or **↓** to brake, or **F** for emergency braking. Ring the bell with **B**. |
| At the platform marker | Stop within 10 m of the marker. Press **Space** to open the doors. To change direction, stop, close the doors and press **R**. |

See the [X54 desk](desk.md) for mouse and touch controls or the [gamepad guide](gamepad.md) for controller bindings.

## Cameras and map

On a tram, press **C** to cycle views. Choose **1** for the driver, **2** for a window seat, **3** for the aisle, **4** to follow, **5** for trackside or **6** for the front window. Drag to look around. Scroll or pinch to zoom. Press **V** to reset the view.

Press **H** to hide or restore instruments. Open the city map with **M** or press **G** to explore in [Bird mode](lento.md) while the journey stays paused.

## Walking and looking around

Use **W A S D** to move, **Shift** to run and the left and right arrows to turn. Press **1** for first person, **2** to follow or **C** to switch. On touchscreens, move with the left pad and drag elsewhere to look.

Click the scene to capture the mouse or drag to look without capture. Switching cameras releases the mouse. If the browser releases it, the game pauses. The browser may use the first **Esc** to dismiss its mouse capture banner. Press **P** to pause directly.

See [walking and follow camera](walking.md) for how the camera handles walls and stairs.

## Accessibility and comfort

In **Settings → Controls**, adjust **Field of view**, **Look sensitivity** or **Invert vertical look**. The gamepad has separate speed and inversion settings. Turn on **High contrast instruments** or **Control hints** to make prompts easier to follow.

**Reduce camera motion** removes the walking bob and skips [passenger camera transitions](ikkuna.md). For bilingual stop names and street dialogue, enable **Show speech captions** in **Settings → Sound**. Captions appear only while speech plays. See [sound settings](sound.md) for volume and mute controls.

## Input and movement

The canvas requests pointer lock on primary mouse release after a click within four CSS pixels. Only a fresh gesture can capture the mouse. Relative movement applies directly to the lens at 0.0024 radians per reported unit at default sensitivity. The browser and OS can affect the units. Keep the eligibility predicate in Controls and the camera mapping in Lens when extending this to another walking mode. Keep release and key clearing on each role transition.

Keyboard turns and travel use the same 120 Hz clock. The velocity response takes about 56 ms to cover 63% of a speed change and 38 ms on release. Travel counts actual displacement after collision checks. Reduced motion disables footsteps in the camera and the follow camera's delayed extension. The camera always shortens immediately when blocked.

## Reproducing the checks

After building the client, run `node --test tests/stride.test.mjs`, then `.venv/bin/python qa/controls.py` in the Playwright environment with the compiled city present. Add `--webkit` for WebKit. Captures go under the ignored `.local/stride` directory. The opening camera uses stop index 3, service time 56880 and a 1280 × 800 viewport. Chromium exercises both line 12 directions, limiting the second direction to at most 15 rendered frames per second.

The simulated paths matched at 15, 24, 30, 50, 60, 90, 120 and 144 Hz in both turn directions. On Chromium 160 with ANGLE Metal, a 90-unit horizontal move turned the camera 0.216 radians. Playwright WebKit on Apple GPU exposed the API but declined capture. Dragging remained available. A physical Safari pointer-lock grant remains unverified.

At Hakaniemi, the first-person prompt sits above the wait action. In follow view a stop sign can partially obscure the walker. The ground query does not represent every narrow prop or shelter pane. The follow camera only avoids obstacles that query reports.
