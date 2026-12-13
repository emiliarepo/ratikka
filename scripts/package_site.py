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
VENDOR = ('LICENSE','build/three.core.js','build/three.module.js',
          'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/SkeletonUtils.js',
          'examples/jsm/utils/BufferGeometryUtils.js')
BUNDLES = ('city.json','paths.rc','timetable.rc','network.rc','fronts.json','horizon.rc','kartta.rc','map.webp')


def git(*args):
    return subprocess.check_output(['git', *args],cwd=ROOT)


def soundtrack(revision):
    if not git('ls-tree','--name-only',revision,'web/audio/score.js'):
        return
    take=ROOT/'.local/score/take.json'
    if not take.is_file():
        raise ValueError('Run score/install.py to prepare the original soundtrack.')
    ledger=json.loads(take.read_bytes())
    source=hashlib.sha256(b''.join(git('show',revision+':score/'+name)
        for name in ('studio.py','journeys.py','render.py'))).hexdigest()
    if ledger['composition'] != source:
        raise ValueError('Re-render the score from the matching revision.')
    for piece in ('menu','bay','city','night'):
        name=piece+'.mp3'
        file=ROOT/'web/audio/tracks'/name
        data=file.read_bytes()
        if (file.resolve()!=file or not data.startswith(b'ID3')
                or hashlib.sha256(data).hexdigest()!=ledger['output'][name]):
            raise ValueError('Unverified score asset '+name)
        yield 'audio/tracks/'+name,data


def assemble(destination, project, revision):
    if not re.fullmatch(r'appgprj_[A-Za-z0-9_-]+',project):
        raise ValueError('Pass the registered project ID for the private build.')
    if destination == ROOT or (destination/'.openai').is_symlink():
        raise ValueError('Use a dedicated staging directory.')
    if (destination/'dist').exists() and not (destination/'.openai/hosting.json').is_file():
        raise ValueError('Refusing to overwrite an unrelated directory.')
    if (destination / '.openai/hosting.json').exists():
        current = json.loads((destination / '.openai/hosting.json').read_text())
        if current.get('project_id') != project:
            raise ValueError('Refusing to replace a different site.')
    cfg = destination / '.openai'
    cfg.mkdir(parents=True,exist_ok=True)
    package = {'project_id':project, 'static':{'directory':'dist'}}
    (cfg / 'hosting.json').write_text(json.dumps(package,indent=2)+'\n')
    reference = ROOT / '.local/reference/ratikka'
    excluded = {hashlib.sha256(p.read_bytes()).digest() for p in reference.rglob('*') if p.is_file()}
    commit = git('rev-parse','--verify',revision+'^{commit}').decode().strip()
    folder = destination / 'dist'
    if folder.is_symlink() or cfg.is_symlink():
        raise ValueError('Staging paths must be local folders.')
    with tempfile.TemporaryDirectory(dir=destination) as tmp:
        base=Path(tmp)
        def put(name,data):
            if (len(data)>20_000_000 or hashlib.sha256(data).digest() in excluded
                    or any(p.startswith('.') for p in Path(name).parts)
                    or name.startswith('/') or b'/Users/' in data[:5120]):
                raise ValueError('Unexpected asset '+name)
            file = base / name
            file.parent.mkdir(parents=True,exist_ok=True)
            file.write_bytes(data)
        for f in git('ls-tree','-r','--name-only',commit,'web/').decode().splitlines():
            if f.endswith('/test.js'):
                continue
            if (Path(f).suffix not in {'.js','.css','.html','.txt','.ttf','.svg'}
                or f.startswith(('web/city/','web/vendor/'))):
                raise ValueError('Review new source type '+f)
            data = git('show',commit+':'+f)
            if f=='web/view/stage.js':
                data=data.replace(b'loadOperatorMark().catch(()=>false)',b'false')
            put(f[4:],data)
        for name,data in soundtrack(commit):
            put(name,data)
        for name in VENDOR:
            put('vendor/'+name,(ROOT/'web/vendor'/name).read_bytes())
        city=ROOT/'web/city'
        meta=json.loads((city/'city.json').read_bytes())
        if meta['partial']:
            raise ValueError('Prepare a complete city before packaging.')
        meta['models'].pop('401',None)  # replaced by the original Ateneum asset
        meta['attribution']='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright · © HSL 2026-12-12 · City of Helsinki · National Land Survey of Finland · CC BY 4.0 · ../data.html'
        if set(meta.get('extras',[])) != {'piers.rc'}:
            raise ValueError('Run scripts/build.py --extras-only to regenerate city extensions.')
        for name in (*BUNDLES, *meta['extras']):
            data=json.dumps(meta,separators=(',',':'),ensure_ascii=False).encode() if name=='city.json' else (city/name).read_bytes()
            put('city/'+name,data)
        for key in meta['cells']:
            if not re.fullmatch(r'-?\d+_-?\d+',key):
                raise ValueError('Invalid tile key')
            name = 'tiles/'+key+'.rc'
            put('city/'+name,(city/name).read_bytes())
        for key in meta['models']:
            if key not in ('310','324','401'):
                raise ValueError('Unexpected landmark')
            name='landmarks/'+key+'.glb'
            put('city/'+name,(city/name).read_bytes())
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
    args.add_argument('project',help='Site ID for this edition')
    args.add_argument('--revision',default='HEAD')
    args.add_argument('--out',type=Path,default=ROOT/'.local/sites/helsinki')
    opts=args.parse_args()
    assemble(opts.out.resolve(),opts.project,opts.revision)
