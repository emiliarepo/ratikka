"""Check that no commuter train station writes by hand what stops people.

    python3 qa/check_collision.py

A post, bench or fence that is drawn in one place and blocked in another ends up
as an invisible wall, or as one that people walk through. Draw it with
`m.solid.axis`, `m.solid.beam` or `m.solid.post` instead: that also stops people.

LEFT holds the lines written before this rule. It may only shrink.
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
LEFT = '''
aviapolis.ts 2
canopy.ts 1
coast-parts.ts 1
haaga.ts 2
hiekkaharju.ts 1
kivisto.ts 1
koivukyla.ts 1
leinela.ts 1
myyrmaki.ts 1
north-main.ts 3
north-vantaa.ts 1
pasila-hall.ts 6
platform-fittings.ts 7
platform-roofs.ts 1
puistola.ts 2
tapanila.ts 2
west-vantaa.ts 2
'''


def by_hand(text):
    return [i for i, line in enumerate(text.splitlines(), 1) if BY_HAND.search(line)]


def check(files, left):
    """`files` maps names to source text, `left` maps names to the number of lines allowed."""
    problems = []
    for name, text in sorted(files.items()):
        lines, limit = by_hand(text), left.get(name, 0)
        if len(lines) > limit:
            problems.append(
                f'{FOLDER}/{name} stops people by hand in {len(lines)} places, and {limit} are allowed '
                f'(lines {", ".join(map(str, lines))}). Draw the thing with m.solid.axis, m.solid.beam or '
                'm.solid.post (src/town/ground/drawn-solids.ts), which also stops people, and leave the check out.')
        elif len(lines) < limit:
            problems.append(f'{FOLDER}/{name} has only {len(lines)} left. Write "{name} {len(lines)}" in LEFT '
                            'of qa/check_collision.py, or remove the line at 0.')
    problems += [f'Remove "{name}" from LEFT of qa/check_collision.py: the file is gone.' for name in sorted(set(left) - set(files))]
    return problems


if __name__ == '__main__':
    rows = [line.split() for line in LEFT.strip().splitlines()]
    left = {name: int(count) for name, count in rows}
    found = {path.relative_to(ROOT/FOLDER).as_posix(): path.read_text() for path in (ROOT/FOLDER).rglob('*.ts')}
    problems = check(found, left)
    print('\n'.join(problems) or f'No new hand-written collision in {FOLDER}, {sum(left.values())} old lines left.')
    sys.exit(bool(problems))
