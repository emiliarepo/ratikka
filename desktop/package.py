"""Build unsigned offline RATIKKA downloads from the packaged site and its pinned city."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[0]
CACHE = ROOT / '.local/desktop'
ELECTRON = '45.7.0'
SHA = {
    'darwin-arm64': '6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3',
    'linux-x64': '12d485d751fd7b301898d7186704f8826e639d9d246be12edc7f3bb0090e768d',
    'win32-x64': '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82',
}
LABEL = {'darwin-arm64': 'macos-arm64', 'linux-x64': 'linux-x64', 'win32-x64': 'windows-x64'}
NOTICES = ('data.html', 'identity/fonts/finlandica-LICENSE.txt',
           'identity/fonts/manrope-LICENSE.txt', 'materials/LICENSE.txt', 'vendor/LICENSE')
# The front page is for finding the game, which a download has already done.
WEB_ONLY = re.compile(r'_headers|index\.html|news\.html|landing/(?!page\.css).*')
COMPRESSED = {'.rc', '.mp3', '.webp', '.ktx2', '.png', '.ogg', '.opus', '.woff2'}
# GitHub refuses larger release assets.
LIMIT = 2_000_000_000


def check(condition, name):
    if not condition:
        raise ValueError(f'Unexpected file or content: {name}')


def digest(path):
    with open(path, 'rb') as file:
        return hashlib.file_digest(file, 'sha256').hexdigest()


def runtime(target):
    name = f'electron-v{ELECTRON}-{target}.zip'
    path = CACHE / name
    CACHE.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        url = f'https://github.com/electron/electron/releases/download/v{ELECTRON}/{name}'
        with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
            download = Path(tmp) / name
            subprocess.run(['curl', '-fLSs', '--proto', '=https', '--retry', '2',
                            '-o', str(download), url], check=True)
            check(digest(download) == SHA[target], name)
            download.rename(path)
    check(digest(path) == SHA[target], path)
    return path


def policy(html):
    """Allow the page's own files, and by their contents its one plain script and its reload buttons."""
    retry, *scripts = (base64.b64encode(hashlib.sha256(text).digest()).decode()
                       for text in (b'location.reload()', *re.findall(rb'<script>(.*?)</script>', html, re.S)))
    inline = ''.join(f" 'sha256-{script}'" for script in scripts)
    return ("default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "
            "connect-src 'self' blob: https://opendata.fmi.fi https://rata.digitraffic.fi; img-src 'self' blob: data:; font-src 'self'; media-src 'self' blob:; "
            "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; "
            f"script-src 'self' 'wasm-unsafe-eval'{inline}; "
            f"script-src-attr 'unsafe-hashes' 'sha256-{retry}'")


def stage(site, city, version, app):
    """Lay out the app directory every platform shares. The shell serves only files listed here."""
    html = (site / 'play/index.html').read_bytes()
    commit, revision = (re.search(rb'<meta name="' + name + rb'" content="([a-f0-9]+)">', html)[1].decode()
                        for name in (b'ratikka-app', b'ratikka-city'))
    release = (city / 'release.json').read_bytes()
    check(hashlib.sha256(release).hexdigest() == revision, 'city/release.json')
    sources = {path.relative_to(site).as_posix(): path for path in site.rglob('*')
               if path.is_file() and not WEB_ONLY.fullmatch(path.relative_to(site).as_posix())}
    for name in NOTICES:
        check(name in sources, name)
    hashes = {name: digest(path) for name, path in sources.items()}
    folder = f'city/r/{revision}/'
    listed = json.loads(release)['files']
    for name, expected in {**listed, 'release.json': revision}.items():
        path = city / name
        check(path.is_file() and not path.is_symlink() and digest(path) == expected, name)
        sources[folder + name] = path
        hashes[folder + name] = expected
    for name, path in sources.items():
        output = app / 'web' / name
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, output)
    for name in ('main.cjs', 'shell.cjs', 'update.cjs', 'icon.png'):
        shutil.copyfile(HERE / name, app / name)
    (app / 'assets.json').write_text(json.dumps(
        dict(commit=commit, policy=policy(html), files=hashes), indent=1))
    (app / 'package.json').write_text(json.dumps(
        dict(name='ratikka', productName='RATIKKA', version=version, main='main.cjs')))
    print(f'{commit}: {len(hashes)} files, {len(listed)} from city {revision}', flush=True)


def branded(electron, version):
    """The Windows executable with the game's icon, name and version."""
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        source, output = Path(tmp) / 'electron.exe', Path(tmp) / 'RATIKKA.exe'
        source.write_bytes(electron)
        subprocess.run(['node', ROOT / 'scripts/windows-exe.mjs', source, HERE / 'icon.ico', version, output],
                       check=True)
        return output.read_bytes()


def portable(target, app, version, output):
    """Windows and Linux: Electron's own archive with the game added, in one folder."""
    windows = target == 'win32-x64'
    exe = 'RATIKKA.exe' if windows else 'ratikka'
    with zipfile.ZipFile(runtime(target)) as src, zipfile.ZipFile(
            output, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as dest:
        for info in src.infolist():
            if info.filename == 'resources/default_app.asar':
                continue
            data = src.read(info)
            if info.filename in ('electron', 'electron.exe'):
                info.filename = exe
                offset = int.from_bytes(data[60:64], 'little')
                check(data[offset:offset+6] == b'PE\0\0\x64\x86' if windows else
                      data[:6] == b'\x7fELF\x02\x01' and data[18:20] == b'\x3e\0', exe)
                check(windows or info.external_attr >> 16 & 0o111, exe)
                if windows:
                    data = branded(data, version)
            info.filename = 'RATIKKA/' + info.filename
            dest.writestr(info, data, zipfile.ZIP_DEFLATED, compresslevel=6)
        for path in sorted(app.rglob('*')):
            if path.is_file():
                dest.write(path, 'RATIKKA/resources/app/' + path.relative_to(app).as_posix(),
                           zipfile.ZIP_STORED if path.suffix in COMPRESSED else None)
        check('RATIKKA/' + exe in dest.namelist(), exe)


def icon(work, resources):
    """Compile the layered icon. macOS 26 draws it as Liquid Glass; older systems use the .icns."""
    output = work / 'icon'
    output.mkdir()
    subprocess.run(['xcrun', 'actool', HERE / 'RATIKKA.icon', '--compile', output, '--app-icon', 'RATIKKA',
                    '--platform', 'macosx', '--minimum-deployment-target', '12.0',
                    '--output-partial-info-plist', work / 'icon.plist'], check=True, stdout=subprocess.DEVNULL)
    # An Xcode older than 26 skips the layered icon without failing.
    for name in ('Assets.car', 'RATIKKA.icns'):
        check((output / name).is_file(), name)
        shutil.copyfile(output / name, resources / name)


def macos(app, version, output, work):
    """Rename and re-sign Electron's bundle. Ad hoc signing lets Apple silicon run it."""
    subprocess.run(['ditto', '-x', '-k', runtime('darwin-arm64'), work / 'electron'], check=True)
    bundle = work / 'RATIKKA.app'
    (work / 'electron/Electron.app').rename(bundle)
    contents = bundle / 'Contents'
    resources = contents / 'Resources'
    (resources / 'default_app.asar').unlink()
    icon(work, resources)
    shutil.copytree(app, resources / 'app')
    # Electron and Chromium notices sit beside the app in the original archive.
    for name in ('LICENSE', 'LICENSES.chromium.html'):
        shutil.copyfile(work / 'electron' / name, resources / name)
    # Helper bundles keep their Electron names. The runtime looks for those first.
    (contents / 'MacOS/Electron').rename(contents / 'MacOS/RATIKKA')
    info = plistlib.loads((contents / 'Info.plist').read_bytes())
    info.pop('ElectronAsarIntegrity', None)
    info.update(CFBundleExecutable='RATIKKA', CFBundleName='RATIKKA', CFBundleDisplayName='RATIKKA',
                CFBundleIdentifier='fi.ratikka.game', CFBundleIconFile='RATIKKA', CFBundleIconName='RATIKKA',
                CFBundleShortVersionString=version, CFBundleVersion=version,
                LSApplicationCategoryType='public.app-category.simulation-games')
    (contents / 'Info.plist').write_bytes(plistlib.dumps(info))
    subprocess.run(['codesign', '--force', '--deep', '--sign', '-', bundle], check=True)
    subprocess.run(['codesign', '--verify', '--deep', '--strict', bundle], check=True)
    subprocess.run(['ditto', '-c', '-k', '--keepParent', bundle, output], check=True)


def smoke(app, work):
    """Drive the same app files in a stock Electron with no visible window (Apple silicon)."""
    subprocess.run(['ditto', '-x', '-k', runtime('darwin-arm64'), work / 'smoke'], check=True)
    shutil.copyfile(HERE / 'smoke.cjs', work / 'smoke.cjs')
    subprocess.run([work / 'smoke/Electron.app/Contents/MacOS/Electron',
                    f'--user-data-dir={work / "profile"}', work / 'smoke.cjs', app],
                   check=True, timeout=600, cwd=CACHE,
                   env={k: v for k, v in os.environ.items()
                        if k not in ('ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS')})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, required=True, help='dist from package_site.py --no-city')
    parser.add_argument('--city', type=Path, required=True, help='Folder from fetch_city.py')
    parser.add_argument('--out', type=Path, default=CACHE / 'out')
    parser.add_argument('--target', action='append', choices=SHA, help='Default: all three')
    parser.add_argument('--smoke', action='store_true', help='Play the staged app before packaging')
    args = parser.parse_args()
    version = json.loads((ROOT / 'package.json').read_bytes())['version']
    CACHE.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        work = Path(tmp)
        app = work / 'app'
        stage(args.site.resolve(), args.city.resolve(), version, app)
        if args.smoke:
            smoke(app, work)
        for target in args.target or SHA:
            output = args.out / f'RATIKKA-{version}-{LABEL[target]}.zip'
            output.unlink(missing_ok=True)
            if target == 'darwin-arm64':
                macos(app, version, output, work)
            else:
                portable(target, app, version, output)
            check(output.stat().st_size < LIMIT, output)
            print(output.name, f'{output.stat().st_size:,} bytes', digest(output), flush=True)


if __name__ == '__main__':
    main()
