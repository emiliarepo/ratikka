"""Recorded notes from two CC0 libraries, fetched at pinned commits into .local/samples and checked against samples.json.

VSCO 2 Community Edition and the Versilian Community Sample Library, both by Versilian Studios, CC0 1.0.
Run this file to download. Run it with --pin only when choosing new recordings.
"""
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[3]
STORE = ROOT/'.local'/'samples'
LEDGER = Path(__file__).with_name('samples.json')


def fetch(book, row):
    source = book['sources'][row['source']]
    path = STORE/row['source']/row['path']
    if not path.exists():
        url = f"https://raw.githubusercontent.com/{source['repository']}/{source['commit']}/{quote(row['path'])}"
        with urlopen(url, timeout=60) as reply:
            data = reply.read()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if '--pin' in sys.argv:
        row['sha256'] = digest
    assert digest == row['sha256'], f"{row['path']} differs from the ledger"


def main():
    book = json.loads(LEDGER.read_text())
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda row: fetch(book, row), book['files']))
    if '--pin' in sys.argv:
        rows = ',\n'.join('  '+json.dumps(row) for row in book['files'])
        head = json.dumps({k: v for k, v in book.items() if k != 'files'}, indent=1)[:-2]
        LEDGER.write_text(f'{head},\n "files": [\n{rows}\n ]\n}}\n')
    print(len(book['files']), 'recordings match the ledger')


if __name__ == '__main__':
    main()
