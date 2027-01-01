# Keskiyö

Music for a trailer that counts down to midnight: *Yövuoro*, 61 bars, 6,832 pictures, 113.87 seconds, and two sketches that were not picked. Everything is synthesised here. There are no samples.

```sh
.venv/bin/python media/film/keskiyo/sketches.py        # or only a, b or c, which is Yövuoro
.venv/bin/python media/film/keskiyo/check.py a         # add a WAV to compare spectrum and onsets
```

You need NumPy, SciPy, Pillow and FFmpeg. The audio, the piano rolls and the spectrograms go to the ignored `.local/keskiyo/`. Parts whose notes did not change are not played again.

| Piece | Beat, pictures at 60 fps | Keys | Band |
| --- | ---: | --- | --- |
| [Kipinä](kipina.py) | 21 | D minor to D major | Broken beat, kantele, low strings, horns |
| [Kello](kello.py) | 26 | F minor to A flat major | Four to the floor, brass, the bell and the door chime |
| [Yövuoro](yovuoro.py) | 28 | A minor to C major | Humppa: accordion, upright bass, brushes, a whistle, then everybody |

In Yövuoro the last tram of the year has a driver who whistles. The town picks up the tune, and at 23:59 the driver has forgotten how it goes on. [form.py](form.py) holds its parts, cuts, hits and stops, and the render writes them to `cues.json` in seconds and pictures. Cuts fall on whole oom-pahs of 28 pictures. Move a part there first, then its bars in the score.

Each piece has a quiet opening, a drop, a turn to winter, a hush, ten hits, one beat of silence and midnight. Five hits last two beats and five last one, so that the silence fills the fourth bar.

- [players.py](players.py) has the instruments. The band and the tram come from [Virroitin](../virroitin/README.md). The whistle and the trombone play a whole phrase on one breath.
- [desk.py](desk.py) reads the notes, sets every part to a measured loudness, mixes and limits.
- [shorter.py](shorter.py) joins whole bars of the finished render to a shorter piece of 64.4 seconds. `SHORT` in form.py says which. `cut.py --form short` in [next](../next/README.md) cuts the pictures to it.
- [check.py](check.py) measures level, width, spectrum, onsets, hits, silences, semitones between parts and loud notes that repeat without a change. It cannot tell whether a tune is good. Listen before release.

Yövuoro is approved and its lengths are final. Change the tools only if the mix stays the same.
