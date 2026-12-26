"""Download the published city pinned by a commit, verifying every file."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import http.client
import json
from pathlib import Path
import re
import threading
import time

if __package__:
    from .package_site import pinned_city
else:
    from package_site import pinned_city

HOST = 'ratikka.emiliarepo.dev'
NAME = re.compile(r'[A-Za-z0-9_-][A-Za-z0-9_.-]*(/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*')
local = threading.local()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def get(path, expected, attempts=4, host=HOST):
    """Reuse one connection per thread. A bad digest is retried like a dropped connection."""
    for attempt in range(attempts):
        try:
            if getattr(local, 'link', None) is None:
                local.link = http.client.HTTPSConnection(host, timeout=60)
            local.link.request('GET', path, headers={'User-Agent': 'ratikka-ci-package/1.0'})
            response = local.link.getresponse()
            data = response.read()
            if response.status == 200 and sha(data) == expected:
                return data
            problem = f'HTTP {response.status}' if response.status != 200 else 'digest mismatch'
        except (OSError, http.client.HTTPException) as error:
            problem = repr(error)
        local.link.close()
        local.link = None
        time.sleep(attempt * 2 + 1)
    raise ValueError(f'{path}: {problem}')


def fetch(revision, out, read=get, workers=24):
    """Keep files that already match, so an interrupted download resumes."""
    base = f'/city/r/{revision}/'
    release = read(base + 'release.json', revision)
    files = json.loads(release)['files']
    if not files or not all(NAME.fullmatch(name) and re.fullmatch('[a-f0-9]{64}', digest)
                            for name, digest in files.items()):
        raise ValueError('Unexpected release inventory')

    def one(item):
        name, digest = item
        path = out / name
        if path.is_file() and sha(path.read_bytes()) == digest:
            return 0
        data = read(base + name, digest)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return 1

    out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(workers) as pool:
        fetched = sum(pool.map(one, files.items()))
    # Written last, so its presence marks a complete city.
    (out / 'release.json').write_bytes(release)
    print(f'City {revision}: {len(files)} files, {fetched} downloaded')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--revision', default='HEAD', help='Commit whose city pin to use')
    args = parser.parse_args()
    fetch(pinned_city(args.revision), args.out)
