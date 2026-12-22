"""Put a cut of the trailer in storage, where /film/ serves it. It stays unlinked until the front page names it.

    .venv/bin/python scripts/upload_film.py trailer-3.mp4 trailer-3-phone.mp4

Needs the R2 variables of sync_city_r2.py. A stored film is never replaced: a new cut gets a new number,
which src/ui/landing/index.ts then names.
"""
import argparse
from pathlib import Path
import re

if __package__:
    from .city_release import require
    from .sync_city_r2 import storage, store
else:
    from city_release import require
    from sync_city_r2 import storage, store


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('films', type=Path, nargs='+')
    films = parser.parse_args().films
    for film in films:
        require(re.fullmatch(r'trailer-\d+(-phone)?\.mp4', film.name), 'Name it trailer-N.mp4 or trailer-N-phone.mp4')
        # The index has to come first, or a browser fetches the whole film before it starts.
        head = film.read_bytes()[:4_000_000]
        require(b'moov' in head and (b'mdat' not in head or head.index(b'moov') < head.index(b'mdat')),
                film.name + ' needs -movflags +faststart')
    config = storage()
    for film in films:
        store('film/' + film.name, film.read_bytes(), config)
        print(f'{film.name}: {film.stat().st_size:,} bytes stored')


if __name__ == '__main__':
    main()
