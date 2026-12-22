"""Original RATIKKA score. Run from the project root with python media/score/render.py."""
import argparse
from studio import master
from journeys import bay, frost, harbour


PIECES = {
    'bay': ('Selkävesi', bay),
    'frost': ('Pakkasaamu', frost),
    'harbour': ('Iltasatama', harbour),
}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pieces', nargs='*', help='Track keys, default all')
    args = parser.parse_args()
    for name in args.pieces or PIECES:
        title, perform = PIECES[name]
        master(name,title,perform())
