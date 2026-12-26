"""Check a whole packed city and compare it with a previous local report."""
import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess

from compiler import far_view
from compiler.geo import ROOT, compact, write
from .mesh_audit import packed as geometry
from .packed_lanes import City
from .path_gaps import audit as path_audit
from .perustus import PackedCity
from .support_audit import routes, survey
from .surface_sanity import audit as surface_audit


def client_probe(name, *args):
    script = ROOT/'qa'/f'{name}.mjs'
    if not script.is_file():
        raise FileNotFoundError(f'Run npm run build to create {script.name}')
    return json.loads(subprocess.check_output(['node',script,*args], cwd=ROOT))


def overlaps():
    result = client_probe('overlaps')
    if result['version']!=1 or not result['sites']:
        raise ValueError('Missing cross-draw geometry inventory')
    sites = {}
    for key, site in sorted(result['sites'].items()):
        entry = site['overlaps'].get('coincident/cross/same',{})
        sites[key] = dict(triangles=site['triangles'], pairs=entry.get('pairs',0),
                          pairAreaM2=round(entry.get('pairAreaM2',0),9))
    return dict(limits=result['limits'], sites=sites)


def signature(path, cells):
    digest = hashlib.sha256()
    for name in ['city.json','paths.rc','horizon.rc',*far_view.squares(path),*(f'tiles/{k}.rc' for k in cells)]:
        digest.update(name.encode()+b'\0'+hashlib.sha256((path/name).read_bytes()).digest())
    return digest.hexdigest()


def inspect(path, jobs=1):
    city = PackedCity(path)
    cells = sorted(city.keys)
    if not cells or len(city.cells)!=len(cells):
        raise ValueError('Expected a non-empty inventory of unique tiles')
    identity = signature(path,cells)
    checked, broken = city.seams(cells)
    foundations = survey(city,routes(path),jobs=jobs)
    paths = path_audit(City(lambda name:(path/name).read_bytes()),jobs=jobs)
    with ProcessPoolExecutor(jobs) as pool:
        # The houses of the whole city need several GB, which their own process gives back.
        meshes = pool.submit(geometry,path)
        anchors = client_probe('anchors',path.resolve())
        if not anchors['samples']:
            raise ValueError('No landmark samples')
        opaque = overlaps()
        meshes = meshes.result()
        sanity = surface_audit(path,cells,pool.map)
    if signature(path,cells)!=identity:
        raise ValueError('City changed during inspection')
    return dict(version=1, geometrySHA256=identity, tiles=cells,
                seams=dict(checked=checked, differences=broken),
                foundations=foundations, pavements=paths, shells=meshes,
                landmarks=anchors, opaque=opaque, sanity=sanity)


def street_keys(report):
    result = {}
    for row in report['pavements']['findings']:
        # A regrade changes the height component of a street ID.
        key = row['feature']+':'+row['id'].rsplit(':',1)[1]
        if key in result:
            raise ValueError(f'Ambiguous path section {key}')
        result[key] = row['status']
    return result


def compare(previous, current):
    if previous.get('version')!=1 or current.get('version')!=1:
        raise ValueError('Incompatible city quality version')
    old, new = previous['foundations'],current['foundations']
    if old['toleranceCm']!=new['toleranceCm'] or previous['opaque']['limits']!=current['opaque']['limits']:
        raise ValueError('Use the same geometry tolerances in both surveys')
    before, after = old['inventory'], new['inventory']
    common = before.keys() & after.keys()
    left = {r['id']:r for r in old['findings']}
    right = {r['id']:r for r in new['findings']}
    gaps = {k for k in common if after[k]=='candidate' and before[k]!='candidate'}
    gaps.update(k for k in common if after[k]==before[k]=='candidate'
                and round(right[k]['gapCm']*100)-round(left[k]['gapCm']*100)>100)
    hidden = {k for k in common if before[k] in ('candidate','within-tolerance')
              and after[k]=='unknown'}
    hidden.update(k for k in common if before[k] in ('within-tolerance','candidate')
                  and after[k]=='candidate' and right[k]['missing']>left.get(k,{}).get('missing',0))
    old_path, new_path = street_keys(previous),street_keys(current)
    sites = previous['opaque']['sites']
    now = current['opaque']['sites']
    excess = sorted(k for k in sites.keys() & now.keys()
                    if now[k]['pairAreaM2']-sites[k]['pairAreaM2']>1e-6)
    return dict(
        removedTiles=sorted(set(previous['tiles'])-set(current['tiles'])),
        missingBuildings=sorted(before.keys()-after.keys()),
        missingModels=sorted(sites.keys()-now.keys()),
        missingAnchors=sorted({s['key'] for s in previous['landmarks']['samples']}
                              - {s['key'] for s in current['landmarks']['samples']}),
        newOrWorseGaps=sorted(gaps), lostGroundSamples=sorted(hidden),
        noLongerExposed=sorted(k for k in common if before[k]!='no-exposed-foot'
                               and after[k]=='no-exposed-foot'),
        newlySupported=sorted(k for k in common if before[k]=='candidate' and after[k]=='within-tolerance'),
        addedCandidates=sorted(k for k in after.keys()-before.keys() if after[k]=='candidate'),
        newPathCandidates=sorted(k for k,v in new_path.items() if v=='candidate' and old_path.get(k)!='candidate'),
        newlyUncertainPaths=sorted(k for k,v in new_path.items() if v=='unknown' and old_path.get(k)!='unknown'),
        increasedOverlap=excess)


def failures(report, delta=None, strict=False):
    broken = []
    if report['seams']['differences']:
        broken.append('seams')
    if not report['shells']['valid']:
        broken.append('shells')
    if report['landmarks']['findings']:
        broken.append('anchors')
    if delta is not None:
        keys = ['removedTiles','missingBuildings','missingModels','missingAnchors','lostGroundSamples']
        if strict:
            keys += ['newOrWorseGaps','newPathCandidates','addedCandidates',
                     'newlyUncertainPaths','increasedOverlap']
        broken.extend(key for key in keys if delta[key])
    return broken


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path,nargs='?',default=Path('web/city'),help='A city, or an earlier report of one')
    parser.add_argument('--json',type=Path,required=True,help='Output file for the complete report')
    parser.add_argument('--baseline',type=Path,help='An earlier report from the same probe version')
    parser.add_argument('--strict',action='store_true',help='Also block newly flagged areas pending review')
    parser.add_argument('--jobs',type=int,default=1,help='Processes that share the work')
    args = parser.parse_args()
    if args.strict and not args.baseline:
        parser.error('--strict requires --baseline')
    if args.baseline and args.baseline.resolve()==args.json.resolve():
        parser.error('Write the candidate report separately from the baseline')
    if args.json.suffix!='.json' or args.json.resolve().is_relative_to(args.city.resolve()):
        parser.error('Choose a JSON file outside the city directory')
    # A kept report is compared without the city.
    result = json.loads(args.city.read_bytes()) if args.city.suffix=='.json' else inspect(args.city,args.jobs)
    delta = compare(json.loads(args.baseline.read_bytes()),result) if args.baseline else None
    blocked = failures(result,delta,args.strict)
    report = dict(result, delta=delta, failed=blocked)
    write(args.json,compact(report)+b'\n')
    print(json.dumps(dict(tiles=len(result['tiles']), seams=result['seams']['checked'],
          walls=result['foundations']['counts'],
          paths=Counter(r['status'] for r in result['pavements']['findings']),
          anchors=len(result['landmarks']['samples']),
          delta={k:len(v) for k,v in delta.items()} if delta else None,
          failed=blocked),sort_keys=True))
    raise SystemExit(int(bool(blocked)))


if __name__=='__main__':
    main()
