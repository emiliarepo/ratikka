"""Put approved pieces into the game. Name new keys, because browsers keep a track for a year.

nice -n 15 .venv/bin/python media/score/install.py tango solo
"""
import argparse
from pathlib import Path
import re
import subprocess

from render import PIECES
from studio import FF, OUT, master
from check import FOLDER, ROOT, verify

AUDITIONS = ROOT/'.local/auditions'
# Game key, and the module in auditions/ that plays the piece.
APPROVED = dict(tango='tango', solo='solo', standing='standing', window='city', metro='metro', empty='empty', kantele='snow', escalator='escalator')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pieces', nargs='+', choices=[*APPROVED, *PIECES])
    FOLDER.mkdir(exist_ok=True, parents=True)
    for key in parser.parse_args().pieces:
        if key in PIECES:
            master(key, PIECES[key][0], PIECES[key][1]())
            source = OUT/(key+'.mp3')
        else:
            files = dict(re.findall(r"(\w+)='([\w-]+)'", re.search(
                r'^SONGS = .*', (ROOT/'media/score/auditions/desk.py').read_text(), re.M)[0]))
            source = AUDITIONS/(files[APPROVED[key]]+'.mp3')
            if not source.is_file():
                raise SystemExit(f'Render it first: media/score/auditions/render.py {APPROVED[key]}')
        subprocess.run([FF, '-y', '-loglevel', 'error', '-i', str(source), '-c', 'copy',
                        '-metadata', 'album=RATIKKA', str(FOLDER/(key+'.mp3'))], check=True)
        verify(key)


if __name__ == '__main__':
    main()
