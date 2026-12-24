# The trailer

*Vuoroväli* runs for 48 bars, 2,688 frames at 30 fps, 89.6 seconds. [interval.py](interval.py) has every shot, caption and the 30-second cut. Places are named by stop, so another city moves most of them. World coordinates and routes inside buildings have to be checked by eye.

```sh
.venv/bin/python media/film/next/vuorovali.py cut short
.venv/bin/python media/film/trailer/pantograph.py --width 1920
.venv/bin/python media/film/next/models.py .local/trailer/next/blend/models
.venv/bin/python media/film/next/final.py STEP --city CITY --width 1920
```

`CITY` is a release folder with `release.json` and `city/`. Run the steps in this order: `check`, `film`, `wire`, `town`, `phone`, `atlas`, `cut` and `files`. `wire` also needs `--opening .local/trailer/1920/shots/pantograph.mp4`. `film`, `phone` and `atlas` stop after a few minutes with exit code 3 while something is left. Run them again until they return 0. Everything is written to `.local/trailer/next/`.

You need a Mac: FFmpeg uses its video engine for the clips and Blender uses Metal. Run a browser or Blender, not both.

| File | |
| --- | --- |
| [film.py](film.py) | Films shots, one picture of each with `glance` or four with `stills`, and joins them |
| [final.py](final.py) | All steps to the finished files, which get x264 |
| [look.py](look.py) | Finds black, frozen, jumping and flashing pictures, and draws sheets |
| [words.py](words.py) | Captions and the end card |
| [vuorovali.py](vuorovali.py) | The music, played by the band of [Virroitin](../virroitin/README.md) |
| [miniature.py](miniature.py), [models.py](models.py) | The city and its vehicles as small models for Blender |
| [model.py](model.py) | What the two renders share |
| [phone.py](phone.py), [atlas.py](atlas.py) | The phone in the hand, and the map that ends the film |

For another film, start with `interval.py` and run it with the city. It prints the cue sheet and finds cameras inside houses, cuts off the beat and captions on top of each other. Then look at `film.py --city CITY glance` before filming anything whole. Watch the finished film too: no script sees that a street looks empty.

A finished film gets a new number and goes to storage as described in [web edition](../../../docs/web-edition.md).
