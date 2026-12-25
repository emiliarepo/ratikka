import base64
import hashlib
import json
from pathlib import Path
import runpy
import sys
import zipfile

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.fetch_city import fetch  # noqa: E402

DESKTOP = runpy.run_path(str(ROOT / 'desktop/package.py'))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def city_files():
    files = {'city.json': b'{}', 'tiles/0_-1.rc': b'\x1f\x8btile', 'trunk/release.json': b'{"old":1}'}
    release = json.dumps({'format': 3, 'files': {k: sha(v) for k, v in files.items()}}).encode()
    return files, release


def test_city_download_verifies_resumes_and_marks_completion_last(tmp_path):
    files, release = city_files()
    revision, calls = sha(release), []

    def read(path, expected):
        name = path.removeprefix(f'/city/r/{revision}/')
        calls.append(name)
        data = {**files, 'release.json': release}[name]
        assert sha(data) == expected
        return data

    fetch(revision, tmp_path, read)
    assert {n: (tmp_path / n).read_bytes() for n in files} == files
    assert (tmp_path / 'release.json').read_bytes() == release
    calls.clear()
    (tmp_path / 'city.json').write_bytes(b'damaged')
    fetch(revision, tmp_path, read)
    assert calls == ['release.json', 'city.json']


def test_city_download_rejects_paths_outside_its_folder(tmp_path):
    release = json.dumps({'files': {'../escape': '0' * 64}}).encode()
    with pytest.raises(ValueError, match='inventory'):
        fetch(sha(release), tmp_path / 'city', lambda *_: release)
    assert not (tmp_path / 'escape').exists()


@pytest.fixture
def staged(tmp_path, monkeypatch):
    files, release = city_files()
    site, city, here = tmp_path / 'site', tmp_path / 'city', tmp_path / 'here'
    contents = {name: b'notice' for name in DESKTOP['NOTICES']}
    contents['_headers'] = b'web only'
    contents.update({'index.html': b'front page', 'news.html': b'news', 'landing/map.json': b'{}', 'landing/page.css': b'css'})
    contents['play/index.html'] = (f'<head><meta name="ratikka-app" content="{"a" * 40}">'
                              f'<meta name="ratikka-city" content="{sha(release)}"><script> guard() </script>').encode()
    for root, entries in ((site, contents), (city, {**files, 'release.json': release}),
                          (here, {'main.cjs': b'main', 'shell.cjs': b'shell', 'update.cjs': b'update', 'icon.png': b'png'})):
        for name, data in entries.items():
            (root / name).parent.mkdir(parents=True, exist_ok=True)
            (root / name).write_bytes(data)
    monkeypatch.setitem(DESKTOP['stage'].__globals__, 'HERE', here)
    return site, city, tmp_path / 'app', sha(release)


def test_app_serves_the_site_and_exactly_its_pinned_city(staged):
    site, city, app, revision = staged
    DESKTOP['stage'](site, city, '2.3.0', app)
    manifest = json.loads((app / 'assets.json').read_text())
    served = {p.relative_to(app / 'web').as_posix() for p in (app / 'web').rglob('*') if p.is_file()}
    assert served == manifest['files'].keys() and '_headers' not in served
    # A download opens the game. It has no use for the page that leads to it.
    assert 'play/index.html' in served and 'landing/page.css' in served
    assert not served & {'index.html', 'news.html', 'landing/map.json'}
    assert f'city/r/{revision}/tiles/0_-1.rc' in served and f'city/r/{revision}/release.json' in served
    assert manifest['commit'] == 'a' * 40 and "default-src 'none'" in manifest['policy']
    # The page has one plain script of its own, and nothing else may run beside the files.
    script = hashlib.sha256(b' guard() ').digest()
    assert f"script-src 'self' 'wasm-unsafe-eval' 'sha256-{base64.b64encode(script).decode()}'; script-src-attr" in manifest['policy']
    assert json.loads((app / 'package.json').read_text())['version'] == '2.3.0'


def test_a_different_or_damaged_city_is_refused(staged):
    site, city, app, _ = staged
    (city / 'tiles/0_-1.rc').write_bytes(b'damaged')
    with pytest.raises(ValueError, match='0_-1'):
        DESKTOP['stage'](site, city, '2.3.0', app)
    (city / 'release.json').write_bytes(b'{}')
    with pytest.raises(ValueError, match='release.json'):
        DESKTOP['stage'](site, city, '2.3.0', app)


def test_linux_archive_keeps_launchers_executable_and_drops_the_demo(tmp_path, monkeypatch):
    runtime, app, output = tmp_path / 'electron.zip', tmp_path / 'app', tmp_path / 'out.zip'
    elf = b'\x7fELF\x02\x01' + bytes(12) + b'\x3e\0' + bytes(60)
    with zipfile.ZipFile(runtime, 'w') as archive:
        for name, mode in (('electron', 0o755), ('chrome-sandbox', 0o755), ('LICENSE', 0o644),
                           ('resources/default_app.asar', 0o644)):
            info = zipfile.ZipInfo(name)
            info.external_attr = (0o100000 | mode) << 16
            archive.writestr(info, elf)
    (app / 'web').mkdir(parents=True)
    (app / 'web/tile.rc').write_bytes(b'tile')
    monkeypatch.setitem(DESKTOP['portable'].__globals__, 'runtime', lambda _: runtime)
    DESKTOP['portable']('linux-x64', app, '2.3.0', output)
    with zipfile.ZipFile(output) as archive:
        assert set(archive.namelist()) == {'RATIKKA/ratikka', 'RATIKKA/chrome-sandbox', 'RATIKKA/LICENSE',
                                           'RATIKKA/resources/app/web/tile.rc'}
        assert archive.getinfo('RATIKKA/ratikka').external_attr >> 16 & 0o111
        assert archive.read('RATIKKA/resources/app/web/tile.rc') == b'tile'
