"""Build unsigned offline RATIKKA zip files from a committed game and a local city."""
import argparse
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / '.local/desktop'
VERSION = '45.7.0'
SHA = {
    'darwin-arm64': '6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3',
    'linux-x64': '12d485d751fd7b301898d7186704f8826e639d9d246be12edc7f3bb0090e768d',
    'win32-x64': '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82',
}
SITE = runpy.run_path(str(ROOT / 'scripts/package_site.py'))
EXTRAS = {'piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc', 'signals.rc', 'metro.rc'}


def check(condition, name):
    if not condition:
        raise ValueError(f'Unexpected file or content: {name}')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def runtime(target):
    name = f'electron-v{VERSION}-{target}.zip'
    path = OUT / name
    check(not path.is_symlink(), name)
    if not path.exists():
        url = f'https://github.com/electron/electron/releases/download/v{VERSION}/{name}'
        with tempfile.TemporaryDirectory(dir=OUT) as tmp:
            download = Path(tmp) / name
            subprocess.run(['curl', '-fLSs', '--proto', '=https', '--retry', '2',
                            '-o', str(download), url], check=True)
            check(digest(download.read_bytes()) == SHA[target], name)
            download.rename(path)
    check(digest(path.read_bytes()) == SHA[target], path)
    return path


def policy(html):
    def hashed(body):
        return "'sha256-" + base64.b64encode(hashlib.sha256(body).digest()).decode() + "'"
    imports = re.search(rb'<script type="importmap">(.*?)</script>', html, re.S)[1]
    return ("default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "
            "connect-src 'self' blob:; img-src 'self' blob: data:; font-src 'self'; "
            "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; script-src 'self' " +
            hashed(imports) + "; script-src-attr 'unsafe-hashes' " + hashed(b'location.reload()'))


DESKTOP_NAMES = ('main', 'shell', 'smoke')
DESKTOP_SOURCES = tuple(name + '.cts' for name in DESKTOP_NAMES) + ('electron.d.ts',)


def desktop_modules(commit):
    # Read the launchers from the same selected revision as the browser payload.
    git = SITE['git']
    directory = 'tooling/native/desktop/'
    sources = set(git('ls-tree', '-r', '--name-only', commit, directory).decode().splitlines())
    if not sources:
        return {name + '.cjs': git('show', commit + ':native/desktop/' + name + '.cjs')
                for name in DESKTOP_NAMES}
    check(sources == {directory + name for name in DESKTOP_SOURCES}, 'desktop launcher sources')
    check(not git('ls-tree', '--name-only', commit,
                  *(f'native/desktop/{name}.cjs' for name in DESKTOP_NAMES)),
          'duplicate desktop launcher sources')
    version = json.loads(git('show', commit + ':package.json'))['devDependencies']['typescript']
    modules = ROOT / 'node_modules'
    tool = modules / 'typescript'
    check(json.loads((tool / 'package.json').read_bytes())['version'] == version, 'TypeScript version')
    with tempfile.TemporaryDirectory() as working:
        base = Path(working)
        for name in DESKTOP_SOURCES:
            (base / name).write_bytes(git('show', commit + ':' + directory + name))
        subprocess.run(['node', str(tool / 'bin' / 'tsc'), '--strict', '--noEmitOnError',
                        '--target', 'ES2023', '--module', 'NodeNext', '--lib', 'ES2023,DOM',
                        '--typeRoots', str(modules / '@types'), '--types', 'node', *DESKTOP_SOURCES],
                       cwd=base, check=True)
        return {name + '.cjs': (base / (name + '.cjs')).read_bytes() for name in DESKTOP_NAMES}


def assemble(revision):
    git = SITE['git']
    commit = git('rev-parse', '--verify', '--end-of-options', revision+'^{commit}').decode().strip()
    assets = {}

    def put(name, data):
        check(re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9_.-]*(/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*', name)
              and name not in assets and 0 < len(data) <= 20_000_000
              and b'/Users/' not in data[:5120], name)
        if name.endswith('.rc'):
            check(isinstance(json.loads(gzip.decompress(data)), (dict, list)), name)
        assets[name] = data

    def local(name):
        path = ROOT / 'web' / name
        check(path.resolve(strict=True) == path, name)
        put(name, path.read_bytes())

    for row in git('ls-tree', '-rz', commit, 'web/').decode().split('\0'):
        if not row:
            continue
        info, path = row.split('\t', 1)
        if path.endswith('/test.js'):
            continue
        check(info.startswith('100644 blob ') and not path.startswith(('web/vendor/', 'web/city/'))
              and (Path(path).suffix in {'.js', '.html', '.css', '.txt', '.ttf', '.svg'}
                   or path == 'web/identity/ratikka-helsinki.png'), path)
        data = git('cat-file', 'blob', info.split()[2])
        if path == 'web/view/stage.js':
            data = SITE['public_stage'](data)
        put(path[4:], data)
    for name,data in SITE['compiled_modules'](commit):
        if name.endswith('/test.js'):
            continue
        if name == 'view/stage.js':
            data = SITE['public_stage'](data)
        put(name, data)
    for name,data in SITE['soundtrack'](commit):
        put(name,data)
    for name,data in SITE['speech'](commit):
        put(name,data)
    for name in SITE['VENDOR']:
        local('vendor/' + name)
    local('city/city.json')
    meta = json.loads(assets.pop('city/city.json'))
    extras = meta.get('extras', [])
    check(meta['version'] == 1 and not meta['partial'] and meta['cells']
          and isinstance(extras, list) and set(extras) <= EXTRAS, 'city.json')
    extras = meta['extras'] = SITE['city_extras'](extras, 'metro/client.js' in assets)
    meta.pop('models', None)
    meta['attribution'] = ('© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright · '
                           '© HSL 2026-12-12 · City of Helsinki · HSY and contributing municipalities · National Land Survey of Finland · '
                           'CC BY 4.0 · ../data.html')
    put('city/city.json', json.dumps(meta, ensure_ascii=False, separators=(',', ':')).encode())
    for name in (*SITE['BUNDLES'], *extras):
        if name != 'city.json':
            local('city/' + name)
    for key in meta['cells']:
        check(re.fullmatch(r'-?[0-9]+_-?[0-9]+', key), key)
        local(f'city/tiles/{key}.rc')
    for name in ('data.html', 'identity/fonts/finlandica-LICENSE.txt',
                 'identity/fonts/manrope-LICENSE.txt', 'vendor/LICENSE'):
        check(name in assets, name)
    manifest = dict(commit=commit, policy=policy(assets['index.html']),
                    files={k:digest(v) for k,v in assets.items()})
    app = {'web/'+k:v for k,v in assets.items()}
    launchers = desktop_modules(commit)
    for name in ('main.cjs', 'shell.cjs'):
        app[name] = launchers[name]
    app['assets.json'] = json.dumps(manifest, indent=2).encode()
    app['package.json'] = json.dumps(dict(name='ratikka', productName='RATIKKA',
                                          version='0.0.0', main='main.cjs')).encode()
    print(commit, len(assets), 'assets', len(meta['cells']), 'tiles', extras, flush=True)
    return app


def package(target, app):
    windows = target == 'win32-x64'
    exe = 'RATIKKA.exe' if windows else 'ratikka'
    output = OUT / f'RATIKKA-{target}.zip'
    check(not output.is_symlink(), output)
    hashes = {}
    with zipfile.ZipFile(runtime(target)) as src, zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED,
                                                                compresslevel=1) as dest:
        for info in src.infolist():
            if info.filename == 'resources/default_app.asar':
                continue
            data = src.read(info)
            if info.filename in ('electron', 'electron.exe'):
                info.filename = exe
            hashes[info.filename] = digest(data)
            dest.writestr(info, data, compresslevel=1)
        for key, data in app.items():
            name = 'resources/app/' + key
            hashes[name] = digest(data)
            dest.writestr(name, data)
    with zipfile.ZipFile(output) as archive:
        check(len(archive.namelist()) == len(hashes) and set(archive.namelist()) == hashes.keys(), output)
        for name, expected in hashes.items():
            check(digest(archive.read(name)) == expected, name)
        check(archive.read('version').decode().strip() == VERSION and archive.read('LICENSE')
              and archive.read('LICENSES.chromium.html'), target)
        binary = archive.read(exe)
        if windows:
            offset = int.from_bytes(binary[60:64], 'little')
            check(binary[:2] == b'MZ' and binary[offset:offset+6] == b'PE\0\0\x64\x86', exe)
        else:
            check(binary[:6] == b'\x7fELF\x02\x01' and binary[18:20] == b'\x3e\0', exe)
            for name in (exe, 'chrome-sandbox', 'chrome_crashpad_handler'):
                check(archive.getinfo(name).external_attr >> 16 & 0o111, name)
    print(output, len(hashes), 'entries', digest(output.read_bytes()), flush=True)


def smoke(app):
    archive = runtime('darwin-arm64')
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        base = Path(tmp)
        subprocess.run(['ditto', '-x', '-k', archive, base], check=True)
        for name, data in app.items():
            path = base / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        test_runner = base / 'smoke.cjs'
        commit = json.loads(app['assets.json'])['commit']
        test_runner.write_bytes(desktop_modules(commit)['smoke.cjs'])
        subprocess.run([base / 'Electron.app/Contents/MacOS/Electron',
                        '--user-data-dir='+str(base/'profile'), test_runner, base],
                       check=True, timeout=120, cwd=OUT,
                       env={k:v for k,v in os.environ.items() if k not in ('ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS')})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--revision', default='HEAD')
    parser.add_argument('--smoke', action='store_true', help='Only run the macOS ARM64 hidden test')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    check(OUT.resolve() == OUT, OUT)
    payload = assemble(args.revision)
    if args.smoke:
        smoke(payload)
    else:
        for platform in ('linux-x64', 'win32-x64'):
            package(platform, payload)
