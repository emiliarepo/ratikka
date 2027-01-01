# Keskiyö

Three sketches of music for a trailer that counts down to midnight. Everything is synthesised here. There are no samples.

```sh
.venv/bin/python media/film/keskiyo/sketches.py        # or only a, b or c
.venv/bin/python media/film/keskiyo/check.py a         # add a WAV to compare spectrum and onsets
```

You need NumPy, SciPy, Pillow and FFmpeg. The audio, the piano rolls and the spectrograms go to the ignored `.local/keskiyo/`. Parts whose notes did not change are not played again.

| Sketch | Beat, pictures at 60 fps | Keys | Band |
| --- | ---: | --- | --- |
| [Kipinä](kipina.py) | 21 | D minor to D major | Broken beat, kantele, low strings, horns |
| [Kello](kello.py) | 26 | F minor to A flat major | Four to the floor, brass, the bell and the door chime |
| [Yövuoro](yovuoro.py) | 28 | A minor to C major | Humppa: accordion, upright bass, brushes, a whistle, then everybody |

Each has a quiet opening, a drop, a turn to winter, a hush, ten hits, one beat of silence and midnight. Five hits last two beats and five last one, so that the silence fills the fourth bar.

- [players.py](players.py) has the instruments. The band and the tram come from [Virroitin](../virroitin/README.md).
- [desk.py](desk.py) reads the notes, sets every part to a measured loudness, mixes and limits.
- [check.py](check.py) measures level, width, spectrum, onsets, hits, silences and semitones between parts. It cannot tell whether a tune is good. Listen before release.
