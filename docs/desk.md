# X54 driver's desk

In Drive, select the driver camera with **1**. Drag on the windscreen to look down and left. Hold the grip and drag up for power or down for braking. Releasing it returns the command to neutral. **V** restores the forward view.

| Control | Action | Keyboard |
| --- | --- | --- |
| Plus and minus between the screens | Hold for power or braking | W / S |
| Amber key or round amber button | Ring bell | B |
| Blue key or outer rocker | Change ends when stopped with the doors closed | R |
| Green key or round green button | Toggle doors | Space |
| Round red button | Hold for emergency braking | F |

The wing keys repeat power, doors, bell and brake, starting at the inside of the forward row. Each successive row starts one action later so amber always rings the bell. These assignments are game shortcuts. The existing controls and touch pedals remain available. On a small screen, pinch on the windscreen to zoom before using the smaller keys. Hovering shows a native tooltip with the keyboard equivalent.

## Integration

Create one `createDesk(stage, name => app.action(name))` from [the desk module](../src/desk/index.ts) in Controls. Forward a playing canvas pointer to `down(event)` before starting a camera drag, unless a camera gesture is already underway. Forward `move(event)` before dragging. Both return true when consumed. Call `up(event)` for up, cancel and lost capture, `leave()` on pointer leave and `clear()` on input reset. Skip the canvas reset when `double(event)` is true. Call `sample(axes)` after reading keyboard and pedal inputs and before calculating the forward axis.

Picking transforms the camera ray into the active end body's coordinates. The envelopes in [the parts module](../src/desk/parts.ts) identify triangles in the existing paint and glow batches once per end. The nearest hit on the moving triangles wins, with the moulding and switch bases blocking hidden keys. Press and hover update the existing vertex attributes. The lever rotates around its boot and follows the combined input, including keyboard commands. The simulator still decides whether the tram can move, change ends or open doors.

## Repeatable checks

Start at stop index 3, 15:48, summer clouds, vertical FOV 66°. Use 1440 × 900 on 12-0 and 844 × 390 with touch on 12-1. From the default driver view ring the bell, open and close the doors, wait for closure and change ends. Set lens yaw to 0.75 and pitch to −0.62 radians for the grip view. Drag up, then down until stopped. Release and check neutral. Reset the view and change ends again. Repeat at a reduced frame rate. Check that dragging empty space still looks around and leaving the cab during a press releases it.

The grip is below the default framing. Some wing keys are partly concealed by the shelf or grip. The small engraved symbols alone give little guidance on touch devices. Rotary knobs remain decorative and the wipers follow weather. Changes to the cab geometry or finish IDs require rechecking the vertex envelopes.
