# The recorder

Films the running game one picture at a time. The [trailer](../next/README.md) is made with it, and the next one can be: write shots with [shots.py](shots.py) and pass them to [film.py](../next/film.py). The shots of the 2.3 trailer, which first used it, are in the history of this folder.

- [shots.py](shots.py) writes a shot. A beat is 28 frames at 60 a second. Camera keys are `[beat, x, y, z]` in the world, or metres ahead, right and up from the tram, the Metro train, a snow tractor, a maintenance car, a poster or somebody on the pavement.
  - Without `look` keys the camera looks along its own path.
  - `whip` swings into and out of a cut, `pace` slows or stops the game, and `sky` changes the hour, weather and season.
  - `run` and `open` drive the filmed tram and its doors by hand. `passes` starts the shot just before a timetable train goes by.
  - `glide` makes one sweep of its keys. Raise `turn` for calmer bends, and keep `corner` small so that the path stays clear of walls.
- [live.ts](live.ts) is the camera operator. After a shot, `touched` lists what the camera ran into.
- [gag.ts](gag.ts) rides without a ticket and stretches each stunt to its beats. It also films the page itself, controls and all. When the inspectors never come after a change of client, try another `seed` or hour.
- [effects.ts](effects.ts) has the rising city and the power cut, as node materials.
- [shoot.py](shoot.py) opens the page with its clock stopped, always on Ultra, so a slow computer gives the same film. The address holds `?direct`, so every shape is drawn anew, and the recorder waits for each shader instead of leaving a shape out.
- [pantograph.py](pantograph.py) renders the opening of the 2.3 trailer in Blender with Metal. It keeps the frames it has. `--fresh` starts again.

These scripts reach into the game past its types, so a renamed field shows up only when a shot is filmed. Try one shot of each kind after a larger change of client.
