"""Compare the candidate themes on paper: range, leaps, how often the rhythm returns, and dissonance held on strong beats.

These numbers did not choose. They caught mistakes, and the reasons for each choice stand beside the notes.
"""
import importlib
import sys

from desk import NAMES, SONGS, Song, tokens


def clashes(name, least=.45):
    """Semitones and minor ninths held between two parts, longest first. Some are meant, such as the tango's sigh."""
    Song.remix = True
    song, _ = importlib.import_module(name).play()
    notes = [n for n in song.log if n[3]]
    found = []
    for i, (part, start, hold, key, beat, _) in enumerate(notes):
        for other, start2, hold2, key2, *_ in notes[i+1:]:
            together = min(start+hold, start2+hold2)-max(start, start2)
            if part != other and together > least and abs(key-key2) in (1, 13):
                found.append((round(together, 2), beat//song.beats+1, f'{part} {NAMES[key % 12]}{key//12-1}', f'{other} {NAMES[key2 % 12]}{key2//12-1}'))
    for together, bar, a, b in sorted(found, reverse=True)[:22]:
        print(f'  bar {bar:3.0f}  {together:4} s  {a} against {b}')


def main(names):
    for song in names or SONGS:
        module = importlib.import_module(song)
        beats = 5 if song == 'snow' else 4
        for label, text in getattr(module, 'CANDIDATES', {}).items():
            notes = [(at, keys[0], length) for at, keys, length, _ in tokens(text, beats) if keys]
            keys = [k for _, k, _ in notes]
            steps = [abs(b-a) for a, b in zip(keys, keys[1:])]
            bars = [tuple(round(at % beats, 2) for at, *_ in notes if at//beats == bar) for bar in range(8)]
            top = max(keys)
            print(f'{song:6} {label:8} {len(notes):3} notes, range {max(keys)-min(keys):2} semitones, steps {sum(s <= 2 for s in steps)/len(steps):4.0%}, '
                  f'leaps over a fifth {sum(s > 7 for s in steps)}, top {NAMES[top % 12]}{top//12-1} in bars {sorted({int(at//beats)+1 for at, k, _ in notes if k == top})}, {len(set(bars))} rhythms in 8 bars')
        clashes(song)


if __name__ == '__main__':
    main(sys.argv[1:])
