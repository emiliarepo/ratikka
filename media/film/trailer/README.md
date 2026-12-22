# The fast trailer

48 bars, 5,376 frames at 60 fps, 89.6 seconds, cut to [Virroitin](../virroitin/README.md). Every shot is a row in [shots.py](shots.py), so the film can be made again with another city or a newer client.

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

A beat is 28 frames. Camera keys are `[beat, x, y, z]` in the world, or metres ahead, right and up from the tram, the Metro train, a snow tractor or a maintenance car. Without `look` keys the camera looks along its own path. `whip` swings into and out of a cut, `pace` slows or stops the game, and `sky` changes the hour, weather and season.

| Bars | Part | |
| --- | --- | --- |
| 1–6 | `opening` | The pantograph rises, then the lights come on ahead of a flight from the harbour to the cathedral at sunset |
| 7–16 | `tour` | Vehicles, Helsinki Central, cab, a tram held up by the player, bridges, roads, houses, rock and photo mode |
| 17–22 | `build` | The city rises from the sea |
| 23–30 | `dive` | One take from the square to the train, then a few Metro stations and the ticket inspectors |
| 31–38 | `night` | One hanging lamp a beat in the rain, two eastern Metro stations, four stations of the airport line, Banaani grinding the rails and a silent disco |
| 39–46 | `seasons` | A year on one street, a fare dodger, a snow tractor and a sauna robe |
| 47–48 | `end` | Wordmark, address and map credits |

[effects.ts](../../../browser-tooling/media/film/trailer/effects.ts) has the rising city, the power cut and the lamps. [gag.ts](../../../browser-tooling/media/film/trailer/gag.ts) rides without a ticket and stretches each stunt to its beats. Its `wait` stands on the track until a tram rings. When the inspectors or a tram never come after a change of client, try another `seed` or hour. [live.ts](../../../browser-tooling/media/film/trailer/live.ts) is the camera operator.

The rising city, the power cut and the opening are title animation. Everything else is the game, with the camera, time and weather directed.

`cut.py` stops if any second has more than three large flashes. Watch the film as well: it cannot see a camera inside a wall. After a new city, check `dive`, which threads three escalators, a ticket gate and a train door, and the three `lamps` shots. A city without hanging lamps stays dark there. Such shots can be filmed by name in another city.
