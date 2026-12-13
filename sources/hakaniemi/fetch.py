"""Download planning references for inspecting the N2000 control points."""
import argparse
import hashlib
from pathlib import Path
import requests

HERE = Path(__file__).resolve().parent
CACHE = HERE.parents[1] / '.local/sources/hakaniemi'


def fetch(offline=False):
    CACHE.mkdir(parents=True, exist_ok=True)
    for row in (HERE/'manifest.tsv').read_text().splitlines():
        name, url, expected = row.split('\t')
        path = CACHE/name
        if not path.is_file() and not offline:
            response = requests.get(url, timeout=90)
            response.raise_for_status()
            body = response.content
        else:
            body = path.read_bytes()
        if not (body.startswith(b'%PDF') and hashlib.sha256(body).hexdigest() == expected):
            raise ValueError(f'City plan {name} has changed. Check the decision and vertical datum before updating.')
        if not path.exists():
            path.write_bytes(body)
        print(name, len(body), expected[:12])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true')
    fetch(parser.parse_args().offline)
