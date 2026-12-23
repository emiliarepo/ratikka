# The fast trailer

63 bars, 7,056 frames at 60 fps, 117.6 seconds, cut to [Virroitin](../virroitin/README.md). Every shot is a row in [shots.py](shots.py), so the film can be made again with another city or a newer client.

```sh
.venv/bin/python media/film/virroitin/mix.py
.venv/bin/python media/film/trailer/pantograph.py --width 1920
.venv/bin/python media/film/trailer/shoot.py --city CITY --width 1920
.venv/bin/python media/film/trailer/cut.py --width 1920
```

`CITY` is a release folder with `release.json` and `city/`. Add `--web WEB` to use another client build. Leave out `--width` for a quick 960 × 540 version. The film and a sheet with one frame a second are written to `.local/trailer/WIDTH/`.

- Film some shots with `shoot.py --city CITY drop dive`, or a part with `--part tour`. A shot is filmed again only when its row, the recorder, the city or the width has changed, so an interrupted run carries on. After changing the client, use `--force`.
- `pantograph.py` runs Blender with Metal. It keeps the frames it has. `--fresh` starts again.
- Rendering is always on Ultra with a fixed step, so a slow computer gives the same film. Run a browser or Blender, not both.

## Shots

A beat is 28 frames. Camera keys are `[beat, x, y, z]` in the world, or metres ahead, right and up from the tram, the Metro train, a snow tractor, a maintenance car or somebody on the pavement. `path` stands beside any line, and `play` calls up a scene from `src/life/sketches`, and `passes` starts the shot just before a timetable train goes by. Without `look` keys the camera looks along its own path. `whip` swings into and out of a cut, `pace` slows or stops the game, and `sky` changes the hour, weather and season.

| Bars | Part | |
| --- | --- | --- |
| 1–6 | `opening` | The pantograph rises, then the lights come on ahead of a flight from the harbour to the cathedral at sunset |
| 7–24 | `tour` | Vehicles, Helsinki Central, a Pendolino at speed, two stations of the coast line, four street scenes at once, a pigeon and its judges, a brass band, boarding a tram from the map, driving, a sauna raft, four kinds of building, rock, a motorway and photo mode |
| 25–30 | `build` | The city rises from the sea |
| 31–38 | `dive` | One take from the square to the train, then the ticket inspectors from the question to the curling stone |
| 39–46 | `night` | One hanging lamp a beat in the rain, stations of the Metro and the airport line, East Pasila and four night scenes at once |
| 47–58 | `seasons` | A year on one street, planets of light, Lucia, four Lux works, a fare dodger, a snow tractor and the title screen |
| 59–60 | `end` | Wordmark, address and map credits |

The film needs WebGPU. The address holds `?direct`, so every shape is drawn anew, and the recorder waits for each shader instead of leaving a shape out. [effects.ts](effects.ts) has the rising city and the power cut. [gag.ts](gag.ts) rides without a ticket and stretches each stunt to its beats. Its `board` opens the map in the page and presses a tram and the Ride button. Its `wait` stands on the track until a tram rings. When the inspectors or a tram never come after a change of client, try another `seed` or hour. [live.ts](live.ts) is the camera operator. The `panels` are filmed like other shots, and `cut.py` joins them into the split pictures.

The rising city, the power cut and the opening are title animation. Everything else is the game, with the camera, time and weather directed.

On a Mac the video engine makes the clips and the cut at 80 Mbit/s. Make the two files for the web from the cut, one after the other:

```sh
ffmpeg -i trailer.mp4 -c:v libx264 -crf 20 -maxrate 24M -bufsize 48M -pix_fmt yuv420p -c:a copy -movflags +faststart trailer-5.mp4
ffmpeg -i trailer.mp4 -vf scale=1280:-2 -c:v libx264 -crf 24 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart trailer-5-phone.mp4
```

`cut.py` stops if any second has more than three large flashes. Watch the film as well: it cannot see a camera inside a wall. After a new city, check `dive`, which threads three escalators, a ticket gate and a train door. `glide` in shots.py makes one sweep of its keys: raise `turn` for calmer bends, and keep `corner` small so that the path stays clear of walls.
