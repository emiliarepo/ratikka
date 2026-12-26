"""Check that no commuter train station writes by hand what stops people.

    python3 qa/check_collision.py

A post, bench or fence that is drawn in one place and blocked in another ends up
as an invisible wall, or as one that people walk through. Draw it with
`m.solid.axis`, `m.solid.beam` or `m.solid.post` instead: that also stops people.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
FOLDER = 'src/stations/rail'
# A list of blocked boxes, a function in the list of barriers, or a place compared with the drawn things.
BY_HAND = re.compile(
    r'\bsolids?\.push\(|\bbarriers\.push\(\(|'
    r'\b(?:blocked|posts|columns|benches|shelters|solids?|blocks|walls|fences|railings)\b[^;]*\.some\([^;]*\bMath\.(?:abs|hypot)\(')


def by_hand(text):
    return [i for i, line in enumerate(text.splitlines(), 1) if BY_HAND.search(line)]


def check(files):
    problems = []
    for name, text in sorted(files.items()):
        lines = by_hand(text)
        if lines:
            problems.append(
                f'{FOLDER}/{name} stops people by hand (lines {", ".join(map(str, lines))}). '
                'Draw with m.solid.axis, m.solid.beam or m.solid.post (src/town/ground/drawn-solids.ts) '
                'to stop people at the drawn shape.')
    return problems


if __name__ == '__main__':
    found = {path.relative_to(ROOT/FOLDER).as_posix(): path.read_text() for path in (ROOT/FOLDER).rglob('*.ts')}
    problems = check(found)
    print('\n'.join(problems) or f'No hand-written collision in {FOLDER}.')
    sys.exit(bool(problems))
