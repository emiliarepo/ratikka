"""Check in a second that everything that must follow the pinned city does.

    python3 -m qa.check_city

A new city changes both pins in deploy/, the reviewed cities of the packager and the client,
and the recorded results in tests/baselines/. City checks would notice only hours later.
"""
import json
from pathlib import Path
import re
import sys

from scripts.city_release_v3 import PRODUCER, reviewed_cities

ROOT = Path(__file__).resolve().parents[1]
CLIENT = 'src/stations/metro/admission/release.ts'


def check(root, reviewed):
    pin = (root/'deploy/city.sha256').read_text().strip()
    rows = re.search(r'reviewedRegional:readonly string\[\]=\[(.*?)\]', (root/CLIENT).read_text(), re.S)
    client = set(re.findall(r'[a-f0-9]{64}', rows[1])) if rows else set()
    problems = [f'{city[:8]} is reviewed in only one place. Add it to both reviewed_cities() in '
                f'scripts/city_release_v3.py and reviewedRegional in {CLIENT}.' for city in sorted(client ^ set(reviewed))]
    if pin not in reviewed:
        problems.append(f'deploy/city.sha256 pins {pin[:8]}, which reviewed_cities() in scripts/city_release_v3.py does not name.')
    if (root/'deploy/metro-release.sha256').read_text().split() != [pin, PRODUCER]:
        problems.append(f'deploy/metro-release.sha256 must be "{pin} {PRODUCER}". Without it the beta and a release refuse to deploy.')
    old = [path.name for path in sorted((root/'tests/baselines').glob('*.json')) if json.loads(path.read_text())['city'] != pin]
    if old:
        problems.append(f'{", ".join(old)} in tests/baselines/ were not recorded with the pinned {pin[:8]}. With that city as '
                        'web/city, run RECORD_BASELINES=1 node --test tests/baseline-*.test.mjs and commit tests/baselines/.')
    return problems


if __name__ == '__main__':
    found = check(ROOT, reviewed_cities())
    print('\n'.join(found) or 'The pinned city, its reviewers and the recorded baselines agree.')
    sys.exit(bool(found))
