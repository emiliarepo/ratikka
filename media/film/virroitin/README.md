# Virroitin

Music and sound effects for the fast RATIKKA trailer: 63 bars, 7,056 frames, 117.6 seconds. 48 bars are written, and `REPEATS` in [score.py](score.py) plays 7–10, 11–14, 24, 33–34 and 39–42 twice. *Virroitin* is the pantograph. Everything is synthesised here. There are no samples.

```sh
.venv/bin/python media/film/virroitin/mix.py     # about 20 seconds
.venv/bin/python media/film/virroitin/check.py   # add earlier trailers as arguments to compare spectra
```

You need NumPy, SciPy, Pillow and FFmpeg. The audio goes to the ignored `.local/trailer-score/`:

- `virroitin-mix.wav`, 48 kHz 24-bit stereo at −14 LUFS
- `virroitin-drums.wav`, `-bass`, `-harmony`, `-lead` and `-effects`, all the same length. At unity gain they sum to the mix.
- `virroitin-preview.m4a`
- `cues.md`, the effects with frame numbers
- `check/`, spectrograms and measurements

## Grid

At 60 fps a beat is 28 frames or 22,400 samples, and a bar is 112 frames. Bar 1 beat 1 is frame 0. The frame of any position is `((bar - 1) × 4 + beat - 1) × 28`.

The score, `cues.tsv` and the table below count written bars. In the film, written bars 11–14 come 4 bars later, 15–24 come 8, 25–34 come 9, 35–42 come 11 and 43–48 come 15. `mix.py --cues` prints the frames in the film.

| Written bars | Music |
| --- | --- |
| 1–6 | The pantograph, contact hum and rail joints assemble a groove. Everything stops for the last half beat. |
| 7–16 | Full band in E. The game's opening call, A–D–E–B–A, is the hook. |
| 17–22 | The kit arrives a beat at a time, then a part at a time. |
| 23–27 | Filtered dive on a traction-motor bass. The last beat of 27 is left to the ticket reader. |
| 28–29 | Curling, with hold music and no swing |
| 30 | The stone lands and the band returns. |
| 31–38 | Half time, with one kantele note a beat for the lamps in 31–36, then a build. The last half beat is silent. |
| 39–42 | Finale |
| 43 | One hit, then nothing but the whistle |
| 44–46 | Landing, up a tone to F sharp |
| 47–48 | Last chord. The bell strikes on 47.3. |

## Move a sound

Edit `cues.tsv` and run `mix.py`. Each row has a sound, a bar, a beat from 1 to 4.99, a length in beats, a level in dB, a pan from −1 to 1, an optional note and a reverb send. `mix.py --cues` prints the frames without rendering. The names are the functions at the end of [tram.py](tram.py). The whistle is timed to end on the landing, so move them together. Lamp notes are in `LAMPS` in [score.py](score.py), because they are part of the tune.

The five stems share one limiter curve. Moving a cue leaves the other parts' notes alone but can change their gain slightly. If you duck or remove a stem, measure the new mix again.

## Files

- [score.py](score.py) holds every note and drum hit.
- [band.py](band.py) has the players. Bowed strings and kantele come from the game's [instrument studio](../../score/studio.py).
- [tram.py](tram.py) follows the bell, door chime, rail joint, motor and inspector sounds in the game's [tram](../../../src/audio/index.ts) and [Metro](../../../src/audio/metro/index.ts) engines.
- [mix.py](mix.py) balances, limits and exports. [check.py](check.py) measures.

The checks cover timing, level, spectrum, mono folding and clicks. They cannot tell whether it grooves. Listen before release.
