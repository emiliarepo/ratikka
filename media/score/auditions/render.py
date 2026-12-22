"""Render auditions. nice -n 15 .venv/bin/python media/score/auditions/render.py tango [--bars 5 13]"""
import argparse
import importlib
import json
import pickle
import time

import numpy as np
from desk import OUT, SONGS, Song, filt, master, mix


def small(x):
    """Mono at 24 kHz, enough to judge pitch, level and overlap of a part."""
    return filt(x.mean(1), 9500, order=4)[::2].astype(np.float32)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('songs', nargs='+', choices=SONGS)
    parser.add_argument('--bars', nargs=2, type=int, help='First bar and the bar to stop before')
    parser.add_argument('--remix', action='store_true', help='Reuse the last performance of these bars and apply new mix settings')
    parser.add_argument('--score', action='store_true', help='Only read the notes: check bar lengths and list ranges')
    args = parser.parse_args()
    Song.remix = args.remix or args.score
    (OUT/'check').mkdir(parents=True, exist_ok=True)
    for name in args.songs:
        began = time.time()
        module = importlib.import_module(name)
        song, settings = module.play(tuple(args.bars) if args.bars else None)
        if args.score:
            for part in song.parts:
                keys = [n[3] for n in song.log if n[0] == part]
                print(f'{part:16} {len(keys):5} notes, keys {min(keys, default=0)} to {max(keys, default=0)}')
            print(f'{name}: {song.seconds(song.bars*song.beats):.0f} s to the last bar line')
            continue
        file = SONGS[name]+(f'-bars-{args.bars[0]}' if args.bars else '')
        store = OUT/'check'/f'{file}-played.npz'
        if args.remix:
            with np.load(store) as kept:
                for part, y in kept.items():
                    song.parts[part].dry = y.astype(np.float32)
            with open(OUT/'check'/f'{file}.pickle', 'rb') as f:
                song.log = pickle.load(f)['log']
        else:
            np.savez(store, **{part: x.dry.astype(np.float16) for part, x in song.parts.items()})
        played = time.time()
        x, stems = mix(song, **settings)
        x = master(file, module.TITLE, x)
        with open(OUT/'check'/f'{file}.pickle', 'wb') as f:
            pickle.dump(dict(log=song.log, stems={k: small(v) for k, v in stems.items()},
                             bars=[song.seconds(b*song.beats)-song.origin for b in range(song.bars+1)]), f)
        print(json.dumps(dict(notes=len(song.log), playing=round(played-began), mixing=round(time.time()-played))))


if __name__ == '__main__':
    main()
