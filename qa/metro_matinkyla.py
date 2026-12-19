"""Run the western extension against its archived trunk on loopback only."""
from contextlib import contextmanager
import gzip
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event

from compiler.metro_west_extension import compile_west_extension
from qa.browser import ROOT, serve
from scripts.package_site import pinned_html

REVISION = '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'


@contextmanager
def western_city():
    local = ROOT / '.local'
    city = local / 'geometry20'
    if sha256((city / 'release.json').read_bytes()).hexdigest() != REVISION:
        raise ValueError('Expected the archived geometry20 city')
    with gzip.open(city / 'metro.rc') as file:
        supplement = compile_west_extension(json.load(file), local / 'sources')
    with TemporaryDirectory() as folder:
        root = Path(folder)
        web = ROOT / 'web'
        for path in web.iterdir():
            if path.name not in {'city', 'index.html', 'matinkyla.json'} and not path.name.startswith('.'):
                (root / path.name).symlink_to(path)
        releases = root / 'city' / 'r'
        releases.mkdir(parents=True)
        (releases / REVISION).symlink_to(city)
        html = pinned_html((web / 'index.html').read_bytes(), 'aeeddbe6', REVISION)
        (root / 'index.html').write_bytes(html)
        body = json.dumps(supplement, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
        (root / 'matinkyla.json').write_bytes((body + '\n').encode())
        with serve(root) as url:
            yield url + '/?qa&west=matinkyla'


if __name__ == '__main__':
    with western_city() as url:
        print(url, flush=True)
        try:
            Event().wait()
        except KeyboardInterrupt:
            pass
