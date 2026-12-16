"""Assemble the static web edition. This command never pushes."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ('LICENSE','build/three.core.js','build/three.module.js')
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

/*.html
  Cache-Control: public, max-age=0, must-revalidate

/city/city.json
  Cache-Control: public, max-age=60, must-revalidate

/city/tiles/*
  Cache-Control: public, max-age=31536000, immutable

/audio/*
  Cache-Control: public, max-age=31536000, immutable

/vendor/*
  Cache-Control: public, max-age=31536000, immutable
"""


def compiled_modules(commit):
    """Compile the selected Git tree with the locked compiler, away from local edits."""
    sources = git('ls-tree','-r','--name-only',commit,'src/').decode().splitlines()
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
            if name.startswith('src/') and not name.endswith('.ts'):
                raise ValueError('Unexpected source type '+name)
            path=base/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(git('show',commit+':'+name))
        subprocess.run(['node',str(tool/'bin/tsc'),'-p','tsconfig.json'],cwd=base,check=True)
        for source in sources:
            if source.endswith('.d.ts'):
                continue
            name=Path(source).relative_to('src').with_suffix('.js').as_posix()
            yield name,(base/'web'/name).read_bytes()


def _score_pieces(revision):
    """Derive soundtrack piece IDs from score/render.py at `revision`."""
    try:
        src = git('show', revision + ':score/render.py').decode()
    except subprocess.CalledProcessError:
        return ('menu', 'bay', 'city', 'night', 'dawn', 'arcade', 'lamps', 'ferry', 'rain', 'frost', 'harbour')
    block = re.search(r'PIECES\s*=\s*\{(.*?)\n\}', src, re.S)
    if not block:
        return ('menu', 'bay', 'city', 'night', 'dawn', 'arcade', 'lamps', 'ferry', 'rain', 'frost', 'harbour')
    found = tuple(re.findall(r"^\s*'([a-z0-9_-]+)'\s*:", block.group(1), re.M))
    return found or ('menu', 'bay', 'city', 'night', 'dawn', 'arcade', 'lamps', 'ferry', 'rain', 'frost', 'harbour')


def soundtrack(revision):
    if not git('ls-tree','--name-only',revision,'web/audio/score.js','src/audio/score.ts'):
        return
    pieces=_score_pieces(revision)
    prefix='web/audio/tracks/'
    tracked=set(git('ls-tree','-r','--name-only',revision,prefix).decode().splitlines())
    if tracked:
        expected={prefix+piece+'.mp3' for piece in pieces}
        if tracked != expected:
            raise ValueError('Incomplete or unexpected tracked soundtrack inventory.')
        for piece in pieces:
            name=piece+'.mp3'
            data=git('show',revision+':'+prefix+name)
            if not data.startswith(b'ID3'):
                raise ValueError('Invalid tracked score asset '+name)
            yield 'audio/tracks/'+name,data
        return
    take=ROOT/'.local/score/take.json'
    if not take.is_file():
        raise ValueError('Run score/install.py to prepare the original soundtrack.')
    ledger=json.loads(take.read_bytes())
    source=hashlib.sha256(b''.join(git('show',revision+':score/'+name)
        for name in ('studio.py','journeys.py','render.py'))).hexdigest()
    if ledger['composition'] != source:
        raise ValueError('Re-render the score from the matching revision.')
    if set(ledger['output']) != {piece+'.mp3' for piece in pieces}:
        raise ValueError('Incomplete or unexpected soundtrack inventory.')
    for piece in pieces:
        name=piece+'.mp3'
        file=ROOT/'web/audio/tracks'/name
        data=file.read_bytes()
        if (file.resolve()!=file or not data.startswith(b'ID3')
                or hashlib.sha256(data).hexdigest()!=ledger['output'][name]):
            raise ValueError('Unverified score asset '+name)
        yield 'audio/tracks/'+name,data


def speech(revision):
    lock = 'score/speech.json'
    folder = ROOT/'web/audio/speech'
    if not folder.exists() and not folder.is_symlink():
        return
    if lock.encode() not in git('ls-tree', '--name-only', revision, lock).splitlines():
        return
    reviewed = json.loads(git('show', revision+':'+lock))
    for name, expected in reviewed['sources'].items():
        if not re.fullmatch(r'(stops|voices)/[a-z]+\.(py|json|tsv|sha256)', name):
            raise ValueError('Unsafe speech source '+name)
        if hashlib.sha256(git('show', revision+':score/'+name)).hexdigest() != expected:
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


def assemble(destination, project, revision, target='sites', include_city=True):
    if target not in ('sites', 'cloudflare'):
        raise ValueError('Unknown packaging target: ' + target)
    if destination == ROOT or (destination/'.openai').is_symlink():
        raise ValueError('Use a dedicated staging directory.')
    if target == 'sites':
        if not project or not re.fullmatch(r'appgprj_[A-Za-z0-9_-]+', project):
            raise ValueError('Pass the registered project ID for the private build.')
        if (destination/'dist').exists() and not (destination/'.openai/hosting.json').is_file():
            raise ValueError('Refusing to overwrite an unrelated directory.')
        if (destination / '.openai/hosting.json').exists():
            current = json.loads((destination / '.openai/hosting.json').read_text())
            if current.get('project_id') != project:
                raise ValueError('Refusing to replace a different site.')
        cfg = destination / '.openai'
        cfg.mkdir(parents=True, exist_ok=True)
        package = {'project_id': project, 'static': {'directory': 'dist'}}
        (cfg / 'hosting.json').write_text(json.dumps(package, indent=2) + '\n')
    else:
        destination.mkdir(parents=True, exist_ok=True)
        cfg = destination / '.openai'
    reference = ROOT / '.local/reference/ratikka'
    excluded = {hashlib.sha256(p.read_bytes()).digest() for p in reference.rglob('*') if p.is_file()}
    commit = git('rev-parse','--verify',revision+'^{commit}').decode().strip()
    folder = destination / 'dist'
    if folder.is_symlink() or cfg.is_symlink():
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
        for f in git('ls-tree','-r','--name-only',commit,'web/').decode().splitlines():
            if f.endswith('/test.js') or f.startswith(('web/audio/speech/', 'web/audio/tracks/')):
                continue
            if ((Path(f).suffix not in {'.js','.css','.html','.txt','.ttf','.svg'}
                and f != 'web/identity/ratikka-helsinki.png')
                or f.startswith(('web/city/','web/vendor/'))):
                raise ValueError('Review new source type '+f)
            data = git('show',commit+':'+f)
            if f=='web/view/stage.js':
                data=public_stage(data)
            put(f[4:],data)
        for name,data in compiled_modules(commit):
            if name.endswith('/test.js'):
                continue
            if (base/name).exists():
                raise ValueError('Both JavaScript and TypeScript provide '+name)
            if name=='view/stage.js':
                data=public_stage(data)
            put(name,data)
        for name,data in soundtrack(commit):
            put(name,data)
        for name,data in speech(commit):
            put(name,data)
        for name in VENDOR:
            put('vendor/'+name,(ROOT/'web/vendor'/name).read_bytes())
        if include_city:
            city=ROOT/'web/city'
            meta=json.loads((city/'city.json').read_bytes())
            if meta['partial']:
                raise ValueError('Prepare a complete city before packaging.')
            meta.pop('models', None)
            # Older revisions only understand the compiler's ordinary Int16 grid.
            compact_heights = (base/'core/elevations.js').is_file()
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
            if set(meta.get('extras',[])) - {'signals.rc','metro.rc'} != {'piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc'}:
                raise ValueError('Run scripts/build.py --extras-only to regenerate city extensions.')
            meta['extras'] = city_extras(meta['extras'], (base / 'metro/client.js').is_file())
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
        if target == 'cloudflare':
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
    args.add_argument('project',nargs='?',default=None,help='Site ID for ChatGPT Sites (omitted with --target cloudflare)')
    args.add_argument('--target',choices=('sites','cloudflare'),default='sites')
    args.add_argument('--no-city',action='store_true',help='Omit web/city (when /city/* is served directly from Cloudflare R2)')
    args.add_argument('--revision',default='HEAD')
    args.add_argument('--out',type=Path,default=None)
    opts=args.parse_args()
    out=opts.out or (ROOT/'.local/cloudflare' if opts.target=='cloudflare' else ROOT/'.local/sites/helsinki')
    assemble(out.resolve(),opts.project,opts.revision,target=opts.target,include_city=not opts.no_city)
