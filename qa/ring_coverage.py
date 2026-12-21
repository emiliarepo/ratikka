"""List rail boarding coverage, keeping provisional geometry distinct from finished stations."""
import argparse
import gzip
import json
from pathlib import Path


def coverage(ring, paths):
    order = list(dict.fromkeys(stop['name'] for stop in ring['routes']['I']['stops']))
    served = {}
    for key, route in paths['routes'].items():
        if route.get('vehicle') != 'sm5':
            continue
        for stop in route['stops']:
            served.setdefault(stop['name'], {}).setdefault(route['line'], set()).add(stop['platform'])
    if set(served)-set(order):
        raise ValueError(f'Unexpected rail stations {set(served)-set(order)}')
    both, remaining = [], []
    for name in order:
        calls = served.get(name, {})
        if set(calls) == {'I', 'P'}:
            both.append((name, *(sorted(calls[line], key=int) for line in 'IP')))
        else:
            remaining.append(name)
    return both, remaining


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ring', type=Path)
    parser.add_argument('city', type=Path)
    args = parser.parse_args()
    with gzip.open(args.city/'paths.rc') as stream:
        both, remaining = coverage(json.loads(args.ring.read_text()), json.load(stream))
    print(f'{len(both)}/{len(both)+len(remaining)} stations with both scheduled calls')
    print('Station\tI\tP')
    for name, i, p in both:
        print(name, '/'.join(i), '/'.join(p), sep='\t')
    print(f'{len(remaining)} remaining')
    print(', '.join(remaining))
    print('Check boarding, access and street coverage separately.')


if __name__ == '__main__':
    main()
