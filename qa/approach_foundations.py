"""Replay supports newly permitted beside exterior footway ends. No source writes."""
import argparse
import gzip
import json
import shutil
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from compiler.geo import OUT, pack
from compiler.perustus import ORDINARY
from qa.perustus import PackedCity
from qa.slab_rim import verify
from qa.stock_foundations import decode, replay
from qa.support_audit import assess, nearest, routes


def candidates(packed,buildings,counts):
    for key,b,o in packed.buildings(packed.keys):
        f = buildings.get(b['id'])
        if (f and b['mesh'] and f.get('tyyppi') in ORDINARY
                and f.g.geom_type=='Polygon' and f.g.is_valid and not f.g.interiors
                and decode(b)[:,:,1].min()==round(b['base']*100)):
            yield key,f,b,o


def clone(changes,destination):
    """Make a QA copy with matching detailed and distant mesh bytes."""
    if destination.resolve().is_relative_to(OUT.resolve()):
        raise ValueError('Choose a directory outside the source city')
    shutil.copytree(OUT,destination)
    with gzip.open(OUT/'horizon.rc') as src:
        horizon = json.load(src)
    for key,updates in changes.items():
        path = Path('tiles')/(key+'.rc')
        with gzip.open(OUT/path) as src:
            tile = json.load(src)
        mirrors = {r[4]:r for r in horizon['skyline'].get(key,[]) if r[8]}
        for b in tile['buildings']:
            if b['id'] not in updates:
                continue
            row = mirrors.get(b['id'])
            if row:
                if row[8]!=b['tri']:
                    raise ValueError(f"Different skyline mesh for {b['id']}")
                row[8] = updates[b['id']]
            b['tri'] = updates[b['id']]
        pack(destination/path,tile)
    pack(destination/'horizon.rc',horizon)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('overlay',type=Path)
    parser.add_argument('--clone',type=Path)
    args = parser.parse_args()
    network = routes(OUT)
    def check(packed,city,key,b,first,o):
        verify(packed,city,key,b,first,o)
        before,after = (assess(packed,r,o,5) for r in (b,first))
        if before['status']=='candidate':
            route,distance = nearest(network,before['point'])
            assert after.get('gapCm',0)<=before['gapCm']
            print('candidate',b['id'],route,distance,before['gapCm'],after['status'],
                  after.get('gapCm'),flush=True)
        else:
            assert after['status']!='candidate'

    changes = replay(candidates,check,approach_only=True)
    borders,differences = PackedCity(OUT).seams(changes)
    print(borders,'borders',differences)
    assert not differences
    args.overlay.write_text(json.dumps(changes))
    if args.clone:
        clone(changes,args.clone)


if __name__=='__main__':
    main()
