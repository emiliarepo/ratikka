"""Copy a finished city and give only its Metro room, without a bake.

    RATIKKA_GEODATA=.local/sources/extent python scripts/patch_metro.py LIVE OUT

LIVE is a whole stage and stays as it is. OUT gets hard links to its files, and new files for what changes.
"""
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler import short_paths  # noqa: E402
from scripts import metro_room, train_room  # noqa: E402
from scripts.area_bake import Trial  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.stage_region import FROZEN  # noqa: E402


def files(stage):
    return json.loads((stage/'release.json').read_bytes())['files']


def main(live, out):
    old = files(live)
    Trial(live, out).seal()
    opened, houses, decks = metro_room.apply(out, keep=FROZEN)
    slabs, _ = train_room.apply(out)
    new = files(out)
    if short_paths.NAME in new and new['paths.rc'] != old['paths.rc']:
        (out/'city'/short_paths.NAME).unlink()
        short_paths.save(out/'city', new)
        (out/'release.json').write_bytes(marker(new))
    changed = [n for n in new if new[n] != old.get(n)]
    for name in changed:
        if hashlib.sha256((out/'city'/name).read_bytes()).hexdigest() != new[name]:
            raise SystemExit(f'{name} does not match its sum')
        if name in old and hashlib.sha256((live/'city'/name).read_bytes()).hexdigest() != old[name]:
            raise SystemExit(f'{name} changed in the city that must stay as it is')
    print(len(opened), 'tiles opened, houses put above the track:', *houses, 'and bridges changed:', *decks, *slabs)
    print(len(changed), 'files changed,', round(sum((out/'city'/n).stat().st_size for n in changed)/1e6, 1), 'MB:', *changed)
    print('release', hashlib.sha256((out/'release.json').read_bytes()).hexdigest())


if __name__ == '__main__':
    main(*(Path(a).resolve() for a in sys.argv[1:3]))
