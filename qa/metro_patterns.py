"""Report the pinned service week with python -m qa.metro_patterns [hsl.zip]."""
import argparse
from collections import Counter
import hashlib
from pathlib import Path
from zipfile import ZipFile

from compiler.metro import CACHE, compile_patterns, require, selection


def pinned_patterns(path):
    spec = selection(False)
    with path.open('rb') as file:
        require(hashlib.file_digest(file, 'sha256').hexdigest() == spec['gtfs'], path)
    with ZipFile(path) as feed:
        return compile_patterns(feed, spec['week'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('feed', type=Path, nargs='?', default=CACHE/'hsl/hsl.zip')
    patterns = pinned_patterns(parser.parse_args().feed)
    shared = set.intersection(*({c['station'] for c in p['calls']} for p in patterns.values()))
    print(f"{selection(False)['week']} | {len(patterns)} patterns | {len(shared)} shared stations")
    for ids, pattern in sorted(patterns.items()):
        calls = pattern['calls']
        branch = [c['fi'] for c in calls if c['station'] not in shared]
        counts = Counter((r['line'], r['fi']) for r in pattern['runs'])
        for (line, headsign), count in sorted(counts.items()):
            print(f"{calls[0]['fi']} → {calls[-1]['fi']} | {line} {headsign} | "
                  f"{count} runs | {len(ids)} calls | {', '.join(branch)}")


if __name__ == '__main__':
    main()
