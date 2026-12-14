"""Audit packed strips against independently surveyed upper lanes and ground approaches."""
import gzip
import json
import subprocess
from math import atan, degrees, isclose
from compiler.bridge_paths import bank, connected, slice_at
from compiler.geo import OUT, ROOT, registry


def audit(bridge, streets):
    surface = bridge['surface']
    points = bridge['points']
    for side in (-1,1):
        centre = slice_at(streets,points[len(points)//2],0,side,
                          bridge['left' if side<0 else 'right'],True)
        for end in (0,-1):
            mapped = bank(streets,bridge,end,side)
            row = surface['rows'][end]
            inside = surface['rows'][-2 if end else 1]
            for kind in ('cycle','walk'):
                bands = [1+4*i for i,b in enumerate(surface['bands'])
                         if b[0]==kind and side*(row[1+4*i]+row[2+4*i])>0]
                if not bands and kind not in mapped and kind not in centre:
                    continue
                x,_,z,*_ = points[end]
                result = dict(way=bridge['way'],end='exit' if end else 'entry',
                              side=side,kind=kind,x=x,z=z)
                if kind not in mapped or kind not in centre:
                    yield dict(result,status='unjudged',reason='missing or ambiguous owner')
                    continue
                (lo,hi),slope,approach = mapped[kind]
                owner = centre[kind][2]
                result.update(approach=approach.id,deck=owner.id)
                if not connected(points[end],end,side,mapped[kind],owner):
                    yield dict(result,status='unjudged',reason='unconfirmed level connection')
                    continue
                if len(bands)!=1:
                    yield dict(result,status='unjudged' if bands else 'missing-strip')
                    continue
                i = bands[0]
                mid = side*(row[i]+row[i+1])/2
                inner = side*(inside[i]+inside[i+1])/2
                offset = mid-(lo+hi)/2
                width = row[i+1]-row[i]-(hi-lo)
                angle = degrees(atan((mid-inner)/abs(row[0]-inside[0]))-atan(slope))
                fail = abs(offset)>.25 or abs(width)>.35 or abs(angle)>5
                yield dict(result,status='mismatch' if fail else 'aligned',
                           offset=round(offset,4),widthDelta=round(width,4),degrees=round(angle,3))


def verify_levels(result, walks):
    if result['status']!='aligned':
        return result
    kind = result['kind']
    expected = {'cycle':('cycle','asphalt cycleway'), 'walk':('pavement','asphalt pavement')}
    traces = [r for r in walks if r['way']==result['way'] and r['lane']==kind and
              r['end']==int(result['end']=='exit') and r['centre']*result['side']>0]
    if not traces:
        return dict(result,status='unjudged',reason='no packed walk')
    first = traces[0]
    centre, width, radius = first['centre'],first['width'],first['radius']
    edge = max(0,width/2-radius-.03)
    offsets = sorted(trace['lateral']-centre for trace in traces)
    if (width <= 0 or radius <= 0
            or any(t['centre']!=centre or t['width']!=width or t['radius']!=radius for t in traces)
            or not isclose(offsets[0],-edge,abs_tol=1e-6)
            or not isclose(offsets[-1],edge,abs_tol=1e-6)
            or not any(abs(x)<1e-6 for x in offsets)
            or any(not 0 < b-a <= .650001 for a,b in zip(offsets,offsets[1:]))):
        return dict(result,status='unjudged',reason='incomplete width coverage',walks=len(traces))
    for trace in traces:
        start,finish = trace['from'],trace['to']
        if (trace['status']!='connected' or start.get('source')!=result['way'] or
                start['kind']!=kind or finish.get('source') or finish['kind'] not in expected[kind]):
            return dict(result,status='landing-mismatch',trace=trace)
    return dict(result,walks=len(traces))


if __name__=='__main__':
    streets = registry('streets')
    with gzip.open(OUT/'paths.rc') as source:
        bridges = json.load(source)['bridges']
    walks = json.loads(subprocess.check_output(
        ['node',ROOT/'qa/bridge-walks.mjs',OUT.parent,'--width']))['results']
    print(json.dumps([verify_levels(r,walks) for b in bridges for r in audit(b,streets)],indent=2))
