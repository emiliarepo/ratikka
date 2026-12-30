"""Compare two reports of qa/leaning_fronts.mts. Fails when a house leans more than it did.

    python qa/leaning_fronts.py NEW.json OLD.json
"""
import json
from pathlib import Path
import sys

MORE = 1  # Square metres of wall, times the sine of the lean


def compare(new, old):
    """Houses that lean more, and those that lean less, as (house, before, after), the largest change first."""
    after, before = ({house['id']: house for house in houses} for houses in (new, old))
    lean = lambda houses, name: houses[name]['drawn'] if name in houses else 0
    rows = [(after.get(name) or before[name], lean(before, name), lean(after, name)) for name in before.keys() | after.keys()]
    rows.sort(key=lambda row: (-abs(row[2]-row[1]), row[0]['id']))
    return [row for row in rows if row[2] > row[1]+MORE], [row for row in rows if row[2] < row[1]-MORE]


def main(new, old):
    new, old = (json.loads(Path(name).read_text()) for name in (new, old))
    worse, better = compare(new, old)
    for name, of in (('drawn', 'drawn'), ('in the map', 'survey')):
        print(f'{name}: {sum(h[of] for h in old):.0f} m² before, {sum(h[of] for h in new):.0f} m² now')
    print(len(better), 'houses lean less,', len(worse), 'lean more')
    for house, before, after in worse:
        print(f"{house['id']} {house['address']}: {before:.1f} before, {after:.1f} now, at {house['x']:.0f},{house['z']:.0f}")
    return bool(worse)


if __name__ == '__main__':
    raise SystemExit(main(*sys.argv[1:]))
