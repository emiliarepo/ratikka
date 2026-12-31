"""Assemble the static web edition. This command never pushes."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

if __package__:
    from . import city_release_v3 as v3
else:
    import city_release_v3 as v3

ROOT = Path(__file__).resolve().parents[1]
BUNDLES = ('city.json','paths.rc','timetable.rc','network.rc','fronts.json','horizon.rc','kartta.rc','map.webp')

MARK_NAME = re.compile(rb'\bloadOperatorMark\b')
MARK_CALL = re.compile(rb'(?<![\w$.])loadOperatorMark\s*\(\s*\)\s*\.\s*catch\s*\(\s*\(\s*\)\s*=>\s*false\s*\)')
FLEET_IMPORT = re.compile(rb"""(?m)^import\s*\{([^}]*)\}\s*from\s*(['"])\./fleet\.js\2""")


def public_stage(data):
    """Disable the optional local operator mark in the staged browser entrypoint."""
    if not MARK_NAME.search(data):
        return data

    def remove_import(match):
        names = [entry.strip() for entry in match[1].split(b',') if entry.strip()]
        if names.count(b'loadOperatorMark') != 1:
            return match[0]
        names.remove(b'loadOperatorMark')
        return (b'import {' + b', '.join(names) + b'} from ' +
                match[2] + b'./fleet.js' + match[2]) if names else b''

    data, calls = MARK_CALL.subn(b'false', data)
    data = FLEET_IMPORT.sub(remove_import, data)
    if calls != 1 or MARK_NAME.search(data):
        raise ValueError('Could not fully remove the local operator mark loader from the public stage.')
    return data


def git(*args):
    return subprocess.check_output(['git', *args],cwd=ROOT)


CLOUDFLARE_HEADERS = """/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/
  Cache-Control: public, max-age=0, must-revalidate

/play/
  Cache-Control: no-store

/again/
  Cache-Control: public, max-age=0, must-revalidate
  Cross-Origin-Opener-Policy: same-origin

/*.html
  Cache-Control: public, max-age=0, must-revalidate

/city/city.json
  Cache-Control: public, max-age=60, must-revalidate

/city/r/*
  Cache-Control: public, max-age=31536000, immutable

/city/tiles/*
  Cache-Control: public, max-age=31536000, immutable

/audio/*
  Cache-Control: public, max-age=31536000, immutable

/adverts/*
  Cache-Control: public, max-age=86400

/app/*
  Cache-Control: public, max-age=31536000, immutable
"""


def bundle(site):
    """Join the staged scripts into a few files whose names change with their contents."""
    tool = ROOT / 'scripts/bundle.mjs'
    if not tool.is_file():
        raise ValueError('Run npm run build before packaging.')
    subprocess.run(['node', str(tool), str(site)], cwd=ROOT, check=True)


def _site_link(from_rel, source, target_rel):
    """Preserve root-relative vs folder-relative addressing when moving a file into app/."""
    if source.startswith('/'):
        return '/' + target_rel
    base = Path(from_rel).parent.as_posix()
    rel = Path(target_rel)
    if base in ('', '.'):
        return './' + rel.as_posix()
    import posixpath
    out = posixpath.relpath(target_rel, base)
    return out if out.startswith(('../', './')) else './' + out


def _resolve_rel(from_rel, source):
    import posixpath
    if source.startswith(('http://', 'https://', 'data:', 'blob:', '#', '//')):
        return None
    clean = source.split('?', 1)[0].split('#', 1)[0]
    if not clean:
        return None
    if clean.startswith('/'):
        return clean.lstrip('/')
    base = Path(from_rel).parent.as_posix()
    return posixpath.normpath(posixpath.join('' if base == '.' else base, clean))


def hash_assets(site):
    """Move static fonts, icons, and stylesheets into /app/ with content-hashed names."""
    app_dir = site / 'app'
    app_dir.mkdir(exist_ok=True)
    moved = {}

    def stage_hashed(rel_path):
        src = site / rel_path
        if not src.is_file():
            return
        data = src.read_bytes()
        digest = hashlib.sha256(data).hexdigest()[:8]
        p = Path(rel_path)
        slug = p.stem if rel_path.startswith('identity/') else '-'.join(p.with_suffix('').parts)
        target = f'app/{slug}-{digest}{p.suffix}'
        (site / target).write_bytes(data)
        src.unlink()
        moved[rel_path] = target

    # Hash fonts and static SVGs first so CSS hashes cover the hashed font URLs.
    for rel in ('identity/fonts/Manrope.woff2', 'identity/fonts/Finlandica.woff2',
                'identity/icon.svg', 'identity/ratikka.svg', 'identity/ratikka-dark.svg'):
        stage_hashed(rel)

    for image in sorted((site / 'identity').glob('menu-*.webp')):
        stage_hashed('identity/' + image.name)

    # Skip landing/plain.css because landing/index.js loads it by fixed path; keep it revalidated.
    css_files = sorted(
        p.relative_to(site).as_posix() for p in site.rglob('*.css')
        if not p.relative_to(site).as_posix().startswith('app/') and p.relative_to(site).as_posix() != 'landing/plain.css'
    )
    url_re = re.compile(r'url\((["\']?)([^)"\']+)\1\)')
    for css_rel in css_files:
        css_path = site / css_rel
        text = css_path.read_text('utf-8')
        def repl_css(m):
            quote, raw = m.group(1), m.group(2)
            resolved = _resolve_rel(css_rel, raw)
            if resolved not in moved:
                return m.group(0)
            # This stylesheet will itself live in app/, so point to the target from app/.
            return f'url({quote}{_site_link("app/style.css", raw, moved[resolved])}{quote})'
        new_text = url_re.sub(repl_css, text)
        css_path.write_text(new_text, 'utf-8')
        stage_hashed(css_rel)

    attr_re = re.compile(r'(\b(?:href|src|srcset)=["\'])([^"\']+)(["\'])')
    for html_path in sorted(site.rglob('*.html')):
        html_rel = html_path.relative_to(site).as_posix()
        text = html_path.read_text('utf-8')
        def repl_html(m):
            prefix, raw, suffix = m.group(1), m.group(2), m.group(3)
            resolved = _resolve_rel(html_rel, raw)
            if resolved not in moved:
                return m.group(0)
            return prefix + _site_link(html_rel, raw, moved[resolved]) + suffix
        html_path.write_text(attr_re.sub(repl_html, text), 'utf-8')
    return moved


def module_sources(commit):
    """Select compiler inputs without shipping colocated station documentation."""
    for name in git('ls-tree','-r','--name-only',commit,'src/').decode().splitlines():
        if name.endswith('/README.md'):
            continue
        if not name.endswith('.ts'):
            raise ValueError('Unexpected source type '+name)
        yield name


def compiled_modules(commit):
    """Compile the selected Git tree with the locked compiler, away from local edits."""
    sources = list(module_sources(commit))
    if not sources:
        return
    version = json.loads(git('show',commit+':package.json'))['devDependencies']['typescript']
    tool = ROOT / 'node_modules/typescript'
    if json.loads((tool/'package.json').read_bytes())['version'] != version:
        raise ValueError('Run npm ci with the matching revision before staging modules.')
    local_dir = ROOT / '.local'
    local_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=local_dir) as tmp:
        base=Path(tmp)
        for name in ['package.json','tsconfig.json',*sources]:
            path=base/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(git('show',commit+':'+name))
        subprocess.run(['node',str(tool/'bin/tsc'),'-p','tsconfig.json'],cwd=base,check=True)
        for source in sources:
            if source.endswith('.d.ts'):
                continue
            name=Path(source).relative_to('src').with_suffix('.js').as_posix()
            yield name,(base/'web'/name).read_bytes()


def soundtrack(revision):
    """Ship the committed tracks, which must match the list in the player."""
    player=git('show',revision+':src/audio/score.ts').decode()
    listed=re.search(r'export const tracks=\{(.*?)\n\}',player,re.S)
    expected={key+'.mp3' for key in re.findall(r'^  (\w+):\[',listed[1],re.M)} if listed else set()
    prefix='web/audio/tracks/'
    names={name.removeprefix(prefix) for name in
           git('ls-tree','-r','--name-only',revision,prefix).decode().splitlines()}
    if not names or names!=expected:
        raise ValueError('Incomplete or unexpected soundtrack inventory: '+(', '.join(sorted(names^expected)) or 'empty'))
    for name in sorted(names):
        data=git('show',revision+':'+prefix+name)
        if not data.startswith(b'ID3'):
            raise ValueError('Invalid score asset '+name)
        yield 'audio/tracks/'+name,data


def speech(revision):
    lock = 'media/score/speech.json'
    folder = ROOT/'web/audio/speech'
    if not folder.exists() and not folder.is_symlink():
        return
    if lock.encode() not in git('ls-tree', '--name-only', revision, lock).splitlines():
        return
    reviewed = json.loads(git('show', revision+':'+lock))
    for name, expected in reviewed['sources'].items():
        if not re.fullmatch(r'(stops|voices)/[a-z]+\.(py|json|tsv|sha256)', name):
            raise ValueError('Unsafe speech source '+name)
        if hashlib.sha256(git('show', revision+':media/score/'+name)).hexdigest() != expected:
            raise ValueError('Stale speech source '+name)
    outputs = reviewed['output']
    if 'index.json' not in outputs:
        raise ValueError('Missing speech index digest.')
    for name in outputs:
        if name != 'index.json' and not re.fullmatch(
                r'(stops/[A-Z][0-9]{4}|voices/[a-z]+(?:-[a-z]+)*-(fi|en|sv))\.mp3', name):
            raise ValueError('Unsafe speech asset '+name)
        file = folder/name
        if file.resolve() != file or not file.is_file():
            raise ValueError('Missing or unsafe speech asset '+name)
        data = file.read_bytes()
        if hashlib.sha256(data).hexdigest() != outputs[name]:
            raise ValueError('Unverified speech asset '+name)
        if name == 'index.json':
            index = json.loads(data)
            listed = {f"{group}/{row['id']}.mp3" for group in ('stops', 'voices') for row in index[group]}
            if listed != set(outputs) - {'index.json'}:
                raise ValueError('Speech inventory does not match the reviewed index.')
        yield 'audio/speech/'+name, data


def city_extras(extras, metro):
    # A previous release can be built from a newer local city. Filter
    # both the manifest and the copied files using the compiled client.
    return [name for name in extras if metro or name != 'metro.rc']


def pinned_city(commit):
    """The pin belongs to the exact Git tree, never the dirty working copy."""
    name = 'deploy/city.sha256'
    if name.encode() not in git('ls-tree', '--name-only', commit, name).splitlines():
        return None  # pre-versioned release
    digest = git('show', commit + ':' + name).decode().strip()
    if not re.fullmatch('[a-f0-9]{64}', digest):
        raise ValueError('Invalid city revision')
    return digest


def metro_source_digest(commit):
    # Identity of the complete reviewed app prior to its immutable city pin.
    # The companion may include this digest without a commit/revision cycle.
    ignored = {b'deploy/city.sha256', b'deploy/metro-release.sha256'}
    rows = git('ls-tree', '-r', '-z', '--full-tree', commit).split(b'\0')
    source = b''.join(row + b'\0' for row in rows
                      if row and row.split(b'\t', 1)[1] not in ignored)
    return hashlib.sha256(source).hexdigest()


def city_producer(commit, city, app_source):
    """Older releases required the companion to match the packaged source tree."""
    name = 'deploy/metro-release.sha256'
    if not git('ls-tree', '--name-only', commit, name):
        return app_source
    pin = git('show', commit + ':' + name).decode()
    match = re.fullmatch(r'([a-f0-9]{64}) ([a-f0-9]{64})\n?', pin)
    if not match or match[1] != city:
        raise ValueError('Invalid Metro producer pin for this city')
    return match[2]


def pinned_html(data, commit, city):
    if data.count(b'<head>') != 1 or any(b'name="' + k + b'"' in data
                                               for k in (b'ratikka-app', b'ratikka-city', b'ratikka-metro-source',
                                                         b'ratikka-city-producer')):
        raise ValueError('Unexpected public HTML head')
    tags = f'<head>\n  <meta name="ratikka-app" content="{commit}">'
    if city:
        source = metro_source_digest(commit)
        producer = city_producer(commit, city, source)
        tags += f'\n  <meta name="ratikka-city" content="{city}">'
        tags += f'\n  <meta name="ratikka-metro-source" content="{source}">'
        tags += f'\n  <meta name="ratikka-city-producer" content="{producer}">'
    return data.replace(b'<head>', tags.encode())


# In web/ the game has the address / for local play and checks. Players find the front page there.
MOVES = {'web/index.html': 'web/play/index.html', 'web/landing/index.html': 'web/index.html'}
FRONT = re.compile(r'web/landing/[a-z0-9-]+\.(webp|json)|web/adverts/[a-z]+\.webp|web/materials/(LICENSE\.txt|bark\.webp|(phone/)?(colour|slope)\.ktx2|trees/(spring|summer|autumn|winter)\.ktx2)|web/models/[a-z0-9_-]+\.bin|web/identity/fonts/(Manrope|Finlandica)\.woff2|web/identity/menu-(landscape|portrait)(-winter)?(-grey|-dusk|-night)?\.webp')


def known(name):
    """Whether a tracked file under web/ may go on the public site."""
    return not name.startswith(('web/city/', 'web/vendor/')) and bool(
        Path(name).suffix in {'.js', '.css', '.html', '.txt', '.ttf', '.svg'} or FRONT.fullmatch(name)
        or name in {'web/people.mesh', 'web/identity/ratikka-helsinki.png', 'web/identity/apple-touch-icon.png', 'web/audio/raves/helios.mp3',
                    'web/audio/raves/switchyard.mp3', 'web/audio/raves/orchid.mp3'})


def assemble(destination, revision, include_city=True):
    if destination == ROOT:
        raise ValueError('Use a dedicated staging directory.')
    destination.mkdir(parents=True, exist_ok=True)
    reference = ROOT / '.local/reference/ratikka'
    excluded = {hashlib.sha256(p.read_bytes()).digest() for p in reference.rglob('*') if p.is_file()}
    commit = git('rev-parse','--verify',revision+'^{commit}').decode().strip()
    pin = None if include_city else pinned_city(commit)
    folder = destination / 'dist'
    if folder.is_symlink():
        raise ValueError('Staging paths must be local folders.')
    with tempfile.TemporaryDirectory(dir=destination) as tmp:
        base=Path(tmp)
        def verify(name,data):
            if (len(data)>20_000_000 or hashlib.sha256(data).digest() in excluded
                    or any(p.startswith('.') for p in Path(name).parts)
                    or name.startswith('/') or b'/Users/' in data[:5120]):
                raise ValueError('Unexpected asset '+name)
        def put(name,data):
            verify(name,data)
            file = base / name
            file.parent.mkdir(parents=True,exist_ok=True)
            file.write_bytes(data)
        tracked = git('ls-tree','-r','--name-only',commit,'web/').decode().splitlines()
        # Earlier versions have no front page, and their game stays at /.
        moves = MOVES if 'web/landing/index.html' in tracked else {}
        for f in tracked:
            if f.endswith('/test.js') or f.startswith(('web/audio/speech/', 'web/audio/tracks/')):
                continue
            if not known(f):
                raise ValueError('Review new source type '+f)
            data = git('show',commit+':'+f)
            if not include_city and f in ('web/index.html', 'web/data.html'):
                data = pinned_html(data, commit, pin)
            if f=='web/scene/stage.js':
                data=public_stage(data)
            put(moves.get(f, f)[4:],data)
        for name,data in compiled_modules(commit):
            if name.endswith('/test.js'):
                continue
            if (base/name).exists():
                raise ValueError('Both JavaScript and TypeScript provide '+name)
            if name=='scene/stage.js':
                data=public_stage(data)
            put(name,data)
        for name,data in soundtrack(commit):
            put(name,data)
        for name,data in speech(commit):
            put(name,data)
        # scripts/vendor.mts follows the imports of Three.js, so what it prepared is the whole list.
        vendor=ROOT/'web/vendor'
        for file in sorted(f for f in vendor.rglob('*') if f.is_file()):
            put('vendor/'+file.relative_to(vendor).as_posix(),file.read_bytes())
        if pin and not (base/'core/city-url.js').is_file():
            raise ValueError('Selected client cannot use a pinned city')
        if include_city:
            city=ROOT/'web/city'
            meta=json.loads((city/'city.json').read_bytes())
            if meta['partial']:
                raise ValueError('Prepare a complete city before packaging.')
            meta.pop('models', None)
            # Older revisions only understand the compiler's ordinary Int16 grid.
            compact_heights = (base/'town/ground/elevations.js').is_file()
            source_heights = meta.get('tileHeights')
            if source_heights not in (None, 'hPlanes'):
                raise ValueError('Unrecognized source tile height format.')
            if source_heights == 'hPlanes' and not compact_heights:
                raise ValueError('The selected client cannot read compact city tiles.')
            if compact_heights and source_heights is None:
                if __package__:
                    from .compact_tiles import compact
                else:
                    from compact_tiles import compact
                meta['tileHeights'] = 'hPlanes'
            meta['attribution']='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright · © HSL 2026-12-12 · City of Helsinki · HSY and contributing municipalities · National Land Survey of Finland · CC BY 4.0 · ../data.html'
            if set(meta.get('extras',[])) - {'signals.rc','metro.rc'} - v3.optional(meta.get('extras',[])) != v3.EXTRAS - {'signals.rc'}:
                raise ValueError('Run scripts/build.py --extras-only to regenerate city extensions.')
            meta['extras'] = city_extras(meta['extras'], (base / 'scene/metro-client.js').is_file())
            for name in (*BUNDLES, *meta['extras']):
                data=json.dumps(meta,separators=(',',':'),ensure_ascii=False).encode() if name=='city.json' else (city/name).read_bytes()
                put('city/'+name,data)
            for key in meta['cells']:
                if not re.fullmatch(r'-?\d+_-?\d+',key):
                    raise ValueError('Invalid tile key')
                name = 'tiles/'+key+'.rc'
                data=(city/name).read_bytes()
                if compact_heights and source_heights is None:
                    verify('city/'+name,data)
                    data=compact(data)
                put('city/'+name,data)
        # Older revisions address their scripts one by one.
        if b'"esbuild"' in git('show', commit+':package.json'):
            bundle(base)
            hash_assets(base)
        put('_headers', CLOUDFLARE_HEADERS.encode())
        files = [p for p in base.rglob('*') if p.is_file()]
        size = sum(p.stat().st_size for p in files)
        if folder.is_dir():
            if not (folder/'index.html').is_file():
                raise ValueError('Unexpected staging directory.')
            shutil.rmtree(folder)
        base.rename(folder)
        print(f'{commit} · {len(files)} files · {size:,} bytes · {len(excluded)} excluded reference hashes')


if __name__ == '__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('--no-city',action='store_true',help='Omit web/city (when /city/* is served directly from Cloudflare R2)')
    args.add_argument('--revision',default='HEAD')
    args.add_argument('--out',type=Path,default=None)
    opts=args.parse_args()
    out=opts.out or ROOT/'.local/cloudflare'
    assemble(out.resolve(),opts.revision,include_city=not opts.no_city)
