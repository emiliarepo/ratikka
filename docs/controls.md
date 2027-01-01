# Controls

Use this to look up a key, or when you change input, the cab desk, walking or Bird mode. The first half is for players.

## Keyboard and mouse

Press **P** to pause or resume. In menus the arrow keys move to the control in that direction. Press **Enter** to choose one or **Esc** to go back. Use **Tab** and **Shift+Tab** to move between menu controls.

### Walk, ride and drive

| Where you are | What to do |
| --- | --- |
| At a stop | Press **T** near the stop to wait for the next tram. Walk through an open door or press **E** beside it. |
| In the aisle | Use **W A S D** to move. Look down at a free seat and press **E** to sit, or press **K** to choose a seat. |
| In a seat | Press **E** to stand. At a stop, face an open door and press **E** again to step out. |
| Riding | Press **X** to cycle through 1×, 2×, 4× and 8× speed. Press **Q** to take the controls at normal speed. |
| Driving | Close the doors with **Space**. Once they shut, hold **W** or **↑** for power. Hold **S** or **↓** to brake, or **F** for emergency braking. Ring the bell with **B**, and switch the wipers of a tram with **Z**. On a [shift](interface.md#driver-shifts), press **T** to skip a long wait. When the wheels slip, press **E** or the gamepad’s main button to [sand the rails](events.md#winter-on-the-street). |
| On a city bike | Press **E** at a rack to take a bike, and at a rack with room to return it. Elsewhere, stop and press **E** to get off and push. Pedal with **W**, brake with **S**, steer with **A** and **D** and ring with **B**. On a touchscreen, the stick pedals, brakes and steers. A wheel can catch in a tram rail at a shallow angle: when the handlebars wobble, steer away. |
| Ticket | Press **L** at a stop or on board to buy one, or to show it to an [inspector](events.md#ticket-inspectors). **E** and the gamepad’s main button also work while the prompt offers it. |
| At the platform marker | Stop within 10 m of the marker. Press **Space** to open the doors. To change direction, stop, close the doors and press **R**. |

See the [X54 desk](#x54-drivers-desk) for mouse and touch controls or [gamepad](#gamepad) for controller bindings.

### Cameras and map

On a tram, press **C** to cycle views. Choose **1** for the driver, **2** for a window seat, **3** for the aisle, **4** to follow, **5** for trackside or **6** for the front window. Drag to look around. Scroll or pinch to zoom. Press **V** to reset the view.

Press **H** to hide or restore instruments. Open the map with **M** or a click on the minimap to look around, change the trip or board another tram, or press **G** to [rise above the city](#the-view-from-above) while the journey goes on.

### Walking and looking around

Use **W A S D** to move, **Shift** to run and the left and right arrows to turn. A turn by keys eases in and out within 0.1 s; the mouse and a gamepad turn at once. Press **1** for first person, **2** to follow or **C** to switch. On touchscreens, move with the left pad and drag elsewhere to look.

Click the scene to capture the mouse or drag to look without capture. Switching cameras releases the mouse. If the browser releases it, the game pauses. The browser may use the first **Esc** to dismiss its mouse capture banner. Press **P** to pause directly.

### Accessibility and comfort

In **Settings → Controls**, adjust **Field of view**, **Look sensitivity** or **Invert vertical look**. The gamepad has separate speed and inversion settings. Turn on **High contrast instruments** to make prompts easier to read.

Boarding, sitting down and taking the controls move the view in at most 0.7 seconds in trams, trains and the Metro. The controls answer at once, and looking around stops the turn. The same length is set for all of them in `src/core/glide.ts`.

**Reduce camera motion** removes the walking bob and the sway of a ride, and skips passenger camera transitions. For bilingual stop names and street dialogue, enable **Show speech captions** in **Settings → Sound**. Captions appear only while speech plays. See [sound settings](sound.md) for volume and mute controls.

## X54 driver's desk

In Drive, select the driver camera with **1**. Drag on the windscreen to look down and left. Hold the lever and drag up for power or down for braking. Releasing it returns the lever to the middle. **V** restores the forward view.

| Control | Action | Keyboard |
| --- | --- | --- |
| Lever on the left | Drag up for power, down to brake | W / S |
| Key with a bell | Ring bell | B |
| Key with two arrows | Change ends when stopped with the doors closed | R |
| Green and red door buttons | Toggle doors | Space |
| Knob on the right | Start or stop the wipers | Z |
| Red button on a yellow plate | Hold for emergency braking | F |

The bell has a key on both wings of the desk. The driver’s hands also move the lever and press the switches when you drive with the keyboard, a gamepad or the touch pedals, and the door buttons stay lit while a door is open. The wipers follow the weather until you turn their knob. The other trams have the same controls in places of their own. On a small screen, pinch on the windscreen to zoom before using the smaller keys. Hovering shows a native tooltip with the keyboard equivalent.

## Gamepad

The browser must expose a connected controller with a standard layout, four axes and at least sixteen buttons. If needed, press and release a button to let the browser detect the pad. Centre both sticks and release the triggers before setting off. The first compatible controller in browser order controls the game.

### Bindings

Letters refer to the standard face positions. A is south, B east, X west and Y north. On a PlayStation-style pad these correspond to cross, circle, square and triangle.

| Context | Controls |
| --- | --- |
| Menus | D-pad or left stick moves focus. Left and right change a selection, slider or time in five-minute steps. Otherwise focus moves to the nearest control in the direction pressed. A activates a button or toggle. X presses the main button, such as Drive. B, Menu or View goes back. |
| Journey | Menu pauses. View opens the map. A uses the current interaction, such as boarding, standing, sitting or stepping out. |
| Driving | RT applies power and LT brakes. Hold B for emergency braking. X operates the doors. LB changes direction when stopped with the doors closed and RB rings the bell. Click the left stick to skip a long wait on a shift. |
| Riding | X opens seat selection. LB takes the controls and RB cycles journey speed. B starts the return trip at the end of the line. Use the left stick in the aisle. |
| Walking | Left stick moves. Hold the left stick button to run. X waits for a tram near a stop. Either shoulder button toggles instruments. |
| Camera | Right stick looks around. Click it to centre. Y changes view. D-pad up and down zoom, left toggles instruments and right enters Bird mode. |
| View from above | Left stick moves and right stick turns. The light nearest the middle of the picture shows its line. A falls into it and Y returns. |
| Bird mode | Left stick flies, RT climbs and LT descends. Hold the left stick button for fast movement. A toggles cruise, X toggles orbit, RB changes pace and Y returns. |
| Photo mode | Flies like Bird mode. A saves a photo, X toggles orbit, RB changes pace, D-pad left hides controls and Y returns. |

Settings → Controls includes a gamepad switch, independent look speed and vertical inversion, and an A/X swap during play. Menu bindings stay fixed. Use another input device to re-enable a disabled gamepad. Free text search still needs text input. A browser may require a trusted mouse, touch or keyboard gesture for audio or fullscreen.

## The view from above

Press **G** during a journey, or choose **Bird** in Pause. The camera leaves the seat and rises until all of Helsinki lies below. The journey goes on meanwhile, and a tram that you drive brakes and stops. With **Reduce camera motion** it cuts to the top and back instead.

Every light that moves is a tram, a train or a Metro train of the timetable. Point at one to see its line, its next stop and how late it is. Click, tap or press the door key to fall into a tram or a commuter train. **G** or **Esc** brings you back to your own seat, wherever it is by then. Drag to look around, use **W A S D** to move and the wheel to come closer. You cannot enter the Metro and long-distance trains from here yet.

Phones, and cities without the list of houses (`houses.rc`), have Bird mode instead.

## Bird mode

Freeze a journey to explore the streamed city from above. Leave Bird mode from anywhere to return to the same point in your journey.

Choose **Bird** in Pause or press **G** during a journey. Your journey and its sound pause. Press **G**, **Esc** or **Return to journey** to resume. **P** and **M** return directly to Pause and the map. The sun button previews a summer evening without changing your trip time or saved weather.

| Control | Flight |
| --- | --- |
| Drag, wheel or pinch | Look around and zoom |
| WASD or left pad | Move horizontally, even while looking straight down |
| R / F or touch arrows | Rise and descend |
| Shift / Alt or tap the speed label | Fast and slow flight. Tap to cycle Glide, Fast and Slow |
| Space or Cruise | Start level flight or stop to hover. Backward cancels cruise |
| O or Orbit | Circle the tram when framed, otherwise the ground ahead. Move forward to close in, sideways to steer and vertically to change the angle |
| V or double-click | Centre on the nearby journey or ease toward the horizon farther away |
| H | Hide or restore flight controls |

## Photo mode

Choose **Photo** in Pause or press **N**. The journey pauses and the camera flies as in Bird mode, starting from your view or, from inside a vehicle, just ahead of it. The sun button opens the time of day, season, weather and lens for the picture. They never touch the journey or your settings.

Press **Space**, **A** on a gamepad or the camera button to save a PNG without the interface. **Share** appears where the browser can share image files. **H** or the crossed eye hides the controls. Press **H** again or tap the picture to bring them back. **N**, **Esc** or **Return to journey** resumes the trip.

Photo mode is not available inside the Metro.

## A night in 15 seconds

Choose **A night in 15 seconds** in Pause or in Photo mode. Dusk falls, the camera leaves through the window and rises over the roofs, and the city passes from dusk to dawn below you. The clock counts the trams and trains on the move, and the blue line is the tram you sit in. The hours of darkness are those of your journey's season, or of today if the game follows the real one. The journey stands still, and you are back in the same seat at the same second. From Photo mode it starts and ends with your picture.

**N**, **G**, **Esc** or **Return to journey** brings you home early, in about two seconds. Move the mouse or tap the picture to see the buttons. **Save the film** keeps the night as a video, upright on a phone and wide on a computer, small enough to send. It appears if your browser can write films.

It needs open sky, so Pause does not offer it in a tunnel, in a station below the ground or in the Metro.

## A year in 30 seconds

Choose **A year in 30 seconds** in Photo mode on High or Ultra. You sit on the bench of a stop near you, the one with the most trees behind its rails, and a whole year goes by from midsummer to midsummer. **Save the film** keeps it as a video with its sound. Your journey waits meanwhile, and **Return to journey** brings you back to it.

## Through the years

Choose **Through the years** in Photo mode on High or Ultra. The houses around you go back one by one, each in the year it was built, until the tram runs through open country, and then the city goes up again. From a seat in the tram you ride along. If you have moved the camera, it stays there, or goes along with the tram from high up. Move the mouse to see the slider, and drag it to stop in any year. **Space** lets time run on. **Save the film** keeps it as a video. Your journey waits meanwhile.

## How the flying camera works

The camera uses the existing streaming budget and leaves the original session, cab, timetable and lens controls in memory. The save remains a journey. A distant return holds the last image while the original area streams back in. Orbital targets are fixed while simulation time is paused.

The chase view rides below the contact wire and up to 3.1 m to the right of the track, so that neither wires nor masts cross the tram. All outside cameras ask `scene/clearance.ts` what is in the way. Walls, roofs and trams shorten the arm. Poles, signs, masts and trees never do: the camera drifts to a line with fewer of them, and Bird mode slides round them and passes over or under the contact wires. Span wires and small building details are not checked.

In an upright picture the outside eye stands 9.5 m from the nearer end of a vehicle, whatever its length, and the horizon lies 9% lower than the middle. The front then fills more than a third of the width and stands above the controls, with houses instead of paving in the rest of the picture. `orbit` and `sink` in `scene/lens.ts` hold these numbers for every tram and train, on foot and at a Metro platform. `tests/lens.test.mts` measures the picture for each vehicle.

## How input works

`src/ui/controls.ts` reads the keyboard, mouse and touch, and `src/ui/gamepad` reads a pad once per frame. Trams and the Metro take the same axes. [`src/travel/driver-controls.ts`](../src/travel/driver-controls.ts) owns the door and brake rules for both, while each vehicle keeps its own acceleration, speed limit and door motor. The axes object is reused each frame, so copy it before keeping a history.

The canvas requests pointer lock on primary mouse release after a click within four CSS pixels. Only a fresh gesture can capture the mouse. Relative movement applies directly to the lens at 0.0024 radians per reported unit at default sensitivity. The browser and OS can affect the units. Keep the eligibility predicate in Controls and the camera mapping in Lens when extending this to another walking mode. Keep release and key clearing on each role transition.

Keyboard turns and travel use the same 120 Hz clock. Nine tenths of the speed come within 130 ms, walking or running, and a stop takes about 130 ms without a creep at the end. Pictures come between two ticks, so the eye and the figure add the part of the next step that has passed. Travel counts actual displacement after collision checks. Reduced motion disables footsteps in the camera, the follow camera's delay and the glide between the two views. A camera behind a walker, beside a tram or in orbit eases in before a wall arrives and shortens at once only when the wall is already in the way.

A turn uses the midpoint heading for travel. Forward and sideways input share one speed limit. The touch stick blends in over the outer fifth of its radius.

**Gamepad.** The stick dead zone is 16% and triggers start at 5%. The stronger pedal input wins across devices. After blur, disconnect or a switch between play and menus, a held input must return to neutral before it acts again, so a stuck accelerator cannot block a fresh brake press. The gamepad never makes keyboard events or asks for pointer lock.

**Desk.** [`createDesk`](../src/vehicles/desk/index.ts) turns a pointer into a ray in the cab's own coordinates and picks triangles in the existing meshes. The nearest moving part wins, and the moulding blocks hidden keys. Changing the cab geometry or finish IDs means rechecking the envelopes in [parts.ts](../src/vehicles/desk/parts.ts). The simulator still decides whether the tram may move, change ends or open doors.

**Things in the way.** [`Solids`](../src/town/ground/solids.ts) leads the player round benches, bins, racks, poles, trunks, parked cars and other people. It only refuses steps that go deeper into something, so a player who starts inside can always leave, and people let the player through after 0.6 s of pushing. Pedestrians bend their fixed paths round the same furniture. The body of a tram stops the player at its side and nose, moving or not. Station platforms hand over their own benches, bins and posts.

**On the track.** [`StepAside`](../src/travel/step-aside.ts) keeps the player out of trams, commuter trains and the Metro outdoors. Up to a second before contact the player stumbles to the nearest free, walkable place, for preference off the rails and off the road. Nobody can step in front of a vehicle that arrives within a second. The search avoids everything the vehicles sweep in the next seconds, walls, furniture, water and drops. Only a vehicle that appears on top of the player moves them at once. Trams ring, brake and wait first, see [street traffic](traffic.md). The city adds a dry [remark](../src/core/remarks.ts), at most every 12 seconds and never the same twice in a row. Reduced motion keeps the camera level.

**The walk of the player.** [`Gait`](../src/core/gait.ts) follows the walk and never steers it. The head movement, the figure, its shoes and the sound of each step read this one state, so change a rhythm there and nowhere else. It has the shown place, the phase of the steps, the way the body faces, and the floor averaged over two treads, which makes a stair a ramp for the eye. A shoe stays in its place in the world until its next step, chooses a whole tread, and one last step ends a stop. Whoever moves without asking to is carried by a lift or an escalator and takes no steps. A walk goes at 1.8 m/s with steps of 0.84 m, about 129 a minute: the brisk walk of somebody with a train to catch. A run goes at 5.6 m/s with steps of 1.75 m. Between them, on a stick, a brisk walk ends at 2.2 m/s and the run begins. The body has weight: the knees give at every step, the upper body stays back at a start and goes on at a stop, the eyes drop to a kerb or stair ahead, and after a long run the breath shows for about ten seconds. Everybody else on the street uses the simpler gait in `life/people/body/pose.ts`.

**Follow camera.** It stays back a little while the player sets off, turns or stops, and looks ahead along the walk for corners. Changing between the eyes and the camera behind takes 0.4 seconds, and the walk goes on.

**Bird mode.** The session, cab and timetable stay in memory. The save remains a journey.

## Checks

| Need | Command |
| --- | --- |
| Movement and response at several frame rates | `node --test tests/stride.test.mjs` |
| Desk, pad and Bird mode logic | `node --test tests/{control-desk,gamepad,kahva,lento}.test.mjs` |
| Real browser input without a city | `.venv/bin/python qa/control_inputs.py` |
| Walking and cameras in a city | `.venv/bin/python qa/controls.py`, with `--webkit` for WebKit |
| Pad and Bird mode in a city | `.venv/bin/python qa/gamepad.py` and `.venv/bin/python qa/lento.py` |

## Known gaps

- Physical gamepads, pointer lock in Safari and mobile Safari have not been tried by hand.
- The A/X swap is the only gamepad remapping.
- The desk grip sits below the default view, some wing keys are partly hidden, and the small symbols give little help on touch screens.
