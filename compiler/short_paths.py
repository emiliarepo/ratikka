"""Write `paths-short.rc`, the contents of a finished `paths.rc` in a form that is much smaller to load.

    python -m compiler.short_paths CITY

The game reads this file in place of paths.rc. Every tool still reads paths.rc, which stays as it is. The short file
holds the digest of the paths.rc it was made from, so the game ignores it when a later step changed the paths.
Adds the file to CITY/city.json, and to the release.json beside a stage. Checks that every value comes back.

Lists of numbers become whole numbers and differences. `src/core/short.ts` undoes this:

    {"~rows": [width, places, order, ...]}   rows of equal width, column by column, as differences of that order
    {"~corners": [places, count, ...]}       a flat list of points in space: each point once, then their numbers
    {"~runs": [value, count, ...]}           a list with long repeats
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

from .own_city import own_city

NAME = 'paths-short.rc'
PLACES = 6
# Below this many numbers the plain list is about as short.
LEAST = 12


def number(value):
    return type(value) in (int, float)


def whole(values):
    """These numbers without their decimals, and how many decimals that were. None if a value would change."""
    for places in range(PLACES+1):
        unit = 10**places
        found = [round(value*unit) for value in values]
        if all(a/unit == b for a, b in zip(found, values)):
            # A whole number has no sign at zero.
            return None if any(b == 0 and math.copysign(1, b) < 0 for b in values) else (places, found)
    return None


def differences(values, order):
    for _ in range(order):
        values = values[:1]+[b-a for a, b in zip(values, values[1:])]
    return values


def text(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def size(value):
    return len(text(value))


def rows(value):
    width = len(value[0])
    if not width or len(value)*width < LEAST or any(len(row) != width for row in value):
        return None
    found = whole([x for row in value for x in row])
    if not found:
        return None
    places, flat = found
    columns = [flat[k::width] for k in range(width)]
    return min(({'~rows': [width, places, order, *(x for column in columns for x in differences(column, order))]}
                for order in range(3)), key=size)


def corners(value):
    found = whole(value) if len(value) % 3 == 0 else None
    if not found:
        return None
    places, flat = found
    seen = {}
    order = [seen.setdefault(tuple(flat[i:i+3]), len(seen)) for i in range(0, len(flat), 3)]
    points = [x for k in range(3) for x in differences([point[k] for point in seen], 1)]
    return {'~corners': [places, len(seen), *points, *order]}


def runs(value):
    found = []
    for x in value:
        if found and found[-2] == x and math.copysign(1, found[-2]) == math.copysign(1, x):
            found[-1] += 1
        else:
            found += [x, 1]
    return {'~runs': found}


def shorten(value):
    if isinstance(value, dict):
        if any(key.startswith('~') for key in value):
            raise ValueError('A name in paths.rc starts with ~')
        return {key: shorten(item) for key, item in value.items()}
    if not isinstance(value, list) or not value:
        return value
    if all(map(number, value)):
        made = [runs(value), corners(value)] if len(value) >= LEAST else []
    elif all(isinstance(row, list) and all(map(number, row)) for row in value):
        made = [rows(value)]
    else:
        return [shorten(item) for item in value]
    plain = value if all(map(number, value)) else [shorten(item) for item in value]
    return min([plain, *filter(None, made)], key=size)


def add(values, order):
    for _ in range(order):
        total, summed = 0, []
        for value in values:
            total += value
            summed.append(total)
        values = summed
    return values


def restore(value):
    if isinstance(value, list):
        return [restore(item) for item in value]
    if not isinstance(value, dict):
        return value
    if '~rows' in value:
        width, places, order, *flat = value['~rows']
        count = len(flat)//width
        columns = [add(flat[k*count:(k+1)*count], order) for k in range(width)]
        return [[x/10**places for x in row] for row in zip(*columns)]
    if '~corners' in value:
        places, count, *flat = value['~corners']
        columns = [add(flat[k*count:(k+1)*count], 1) for k in range(3)]
        return [columns[k][i]/10**places for i in flat[3*count:] for k in range(3)]
    if '~runs' in value:
        flat = value['~runs']
        return [x for x, count in zip(flat[::2], flat[1::2]) for _ in range(count)]
    return {key: restore(item) for key, item in value.items()}


def same(a, b):
    """Equal in JavaScript, where 3 and 3.0 are one number but 0 and -0 are not."""
    if number(a) and number(b):
        return a == b and math.copysign(1, a) == math.copysign(1, b)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(same, a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return list(a) == list(b) and all(same(a[key], b[key]) for key in a)
    return type(a) is type(b) and a == b


def make(raw):
    """The short form of the bytes of a paths.rc."""
    paths = json.loads(gzip.decompress(raw))
    short = {'version': 1, 'of': hashlib.sha256(raw).hexdigest(), 'paths': shorten(paths)}
    if not same(restore(short['paths']), paths):
        raise ValueError('The short paths differ from paths.rc')
    return short


def save(city, files=None):
    """Write the short file of a city, and note it in the `files` of a release."""
    # The release check reads this module on a machine without the compiler's libraries.
    from .geo import write
    write(city/NAME, gzip.compress(text(make((city/'paths.rc').read_bytes())), compresslevel=9, mtime=0))
    meta = json.loads((city/'city.json').read_text())
    if NAME not in meta['extras']:
        meta['extras'].append(NAME)
        write(city/'city.json', text(meta))
    if files is not None:
        for name in ('city.json', NAME):
            files[name] = hashlib.sha256((city/name).read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=own_city, help='A folder of its own, not a link')
    city = parser.parse_args().city
    release = city.parent/'release.json'
    if release.exists():
        from scripts.city_release_v3 import marker
        from .geo import write
        files = json.loads(release.read_bytes())['files']
        save(city, files)
        write(release, marker(files))
    else:
        save(city)
    print(' '.join(f'{name} {(city/name).stat().st_size/1e6:.2f} MB' for name in ('paths.rc', NAME)))


if __name__ == '__main__':
    main()
