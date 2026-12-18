"""Audit exact local ordinary-input room evidence from a passive renderer observer.

This verifier never issues a release receipt, starts a browser, or reaches the
network. It checks separately recorded relay identity and native journey traces;
it cannot authenticate an observer or certify routes not recorded in the trace.
"""
from argparse import ArgumentParser
from dataclasses import dataclass
from hashlib import sha256
import json
import math
from pathlib import Path
import re
from urllib.parse import urlsplit


@dataclass(frozen=True)
class Trip:
    label: str
    station: str
    registry: frozenset
    start: str
    platform: str
    end: str
    height: float
    end_xyz: tuple
    minimum_steps: int


CENTRAL_COMPASS = Trip(
    'Rautatientori A to B', '1000103',
    frozenset(('n189437356','n2261292458','n1003278927')),
    'a-public-pavement', 'platform', 'b-final-public-pavement',
    -22., (-303.,4.08,-36.37), 23,
)
PHASES = frozenset(('streetStart','in-upper','in-middle','in-stair','platform',
                    'out-stair','out-middle','out-upper','streetReturn'))
NEGATIVE = ('defaultClears','emerges','replaced','clockMismatch','loads')
PAIRS = ('stage','depth','room')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(value):
    return type(value) in (int,float) and math.isfinite(value)


def audit(trip, log, preflight):
    stamps=preflight.get('htmlMarkers',{})
    require(preflight.get('preflight')=='pass' and preflight.get('cityRevision')==stamps.get('ratikka-city'),
            'Missing exact relay preflight')
    root=urlsplit(preflight.get('url',''))
    require(root.scheme=='http' and root.hostname=='127.0.0.1' and not root.query and not root.fragment,
            'Not a local ordinary-journey relay')
    for key,size in [('ratikka-app',40),('ratikka-city',64),('ratikka-metro-source',64)]:
        require(re.fullmatch('[a-f0-9]{%d}' % size,stamps.get(key,'')), 'Missing identity '+key)
    rows=[json.loads(line) for line in log.splitlines() if line.startswith(b'{')]
    verdicts=[v for v in rows if 'verdict' in v]
    require(len(verdicts)==1 and verdicts[0] is rows[-1] and verdicts[0]['verdict']=='PASS native local-only',
            'Incomplete or mixed witness')
    final=verdicts[0]
    exact=final['exact']
    require(exact['meta']==stamps and exact['search']=='' and exact['debug'] is False and
            frozenset(exact['doors'])==trip.registry and len(exact['doors'])==len(trip.registry),
            'Ordinary menu did not use the intended exact restricted room set')
    require(final['errors']==[] and type(final['waypoints']) is int and final['waypoints']>=trip.minimum_steps,
            'Browser errors or missing route waypoints')
    seen={}
    scenes=set()
    previous={}
    previous_clock=None
    checkpoints=[r for r in rows if 'nativeCheckpoint' in r]
    require(checkpoints and checkpoints[0]['nativeCheckpoint']==trip.start and
            checkpoints[-1]['nativeCheckpoint']==trip.end,'Did not traverse the intended street endpoints')
    for row in [*checkpoints,{'nativeCheckpoint':'__final__','stageTrace':final['trace']}]:
        label,trace=row['nativeCheckpoint'],row['stageTrace']
        require(label not in seen,'Duplicate checkpoint '+label)
        require(trace['archive']==stamps['ratikka-city'] and all(trace[k]==0 for k in NEGATIVE),
                'Scene, clock, loader or depth reset at '+label)
        require('Apple' in trace['renderer'] and 'Metal' in trace['renderer'],'Not the selected hardware renderer')
        state=trace['pose']
        require(state['unchanged'] is True and state['play'] is True and state['walk'] is True and
                state['loading'] is False and state['station'] in (None,trip.station),
                'Scene was replaced or wrong station at '+label)
        require(type(state['scene']) is str and state['scene'],'Missing Stage scene identity')
        scenes.add(state['scene'])
        clock=state['activeClock']
        require(number(clock) and number(state['clock']) and abs(clock-state['clock'])<.00001 and
                (previous_clock is None or clock>=previous_clock-.005),'Main or Metro clock mismatch')
        previous_clock=clock
        phases=trace['phases']
        require(set(phases)<=PHASES and set(previous)<=set(phases),'Unexpected/forgotten frame phase')
        for phase,record in phases.items():
            require(all(type(record.get(k)) is int and record[k]==0 for k in ('foreign','metro','hidden')),
                    'Foreign scene/camera or hidden actors in '+phase)
            require(all(type(record.get(k)) is int and record[k]>=previous.get(phase,{}).get(k,0) for k in PAIRS),
                    'Nonmonotonic renderer observations in '+phase)
            require(record['depth']==record['stage'] and
                    record['room']==(0 if phase in ('streetStart','streetReturn') else record['stage']),
                    'Draw did not use the original renderer and correct room')
        previous=phases
        seen[label]=state
    require(len(scenes)==1 and set(previous)==PHASES and all(row['stage']>0 for row in previous.values()),
            'Not the complete same-scene two-street and platform circuit')
    require(list(seen).index(trip.start)<list(seen).index(trip.platform)<list(seen).index(trip.end),
            'Platform checkpoint outside street circuit')
    start,platform,end=(seen[n] for n in (trip.start,trip.platform,trip.end))
    require(not start['metro'] and platform['metro'] and not end['metro'] and not seen['__final__']['metro'] and
            platform['station']==trip.station and abs(platform['pose']['y']-trip.height)<.1,
            'No real interior boarding strip')
    require(math.dist([end['pose'][q] for q in 'xyz'],trip.end_xyz)<.32 and
            end['activeClock']>start['activeClock'],'Did not reach the actual exterior pavement with a retained clock')
    seams=final['trace']['seams']
    require([s['inward'] for s in seams]==[True,False] and all(
        number(s[k]) and 0<=s[k]<maximum for s in seams for k,maximum in (('metres',.10),('angle',.05),('pitch',.02))),
        'Door handoff relocated or steered the player')
    return {'trip':trip.label,'identity':stamps,'scope':'one tested local ordinary player path only',
            'sameWorld':True,'waypoints':final['waypoints'],'scene':next(iter(scenes)),
            'gameSeconds':end['activeClock']-start['activeClock'],'draws':sum(x['stage'] for x in previous.values()),
            'seams':seams,'logSha256':sha256(log).hexdigest(),'publicationApproved':False}


if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('log',type=Path)
    parser.add_argument('preflight',type=Path)
    args=parser.parse_args()
    try:
        result=audit(CENTRAL_COMPASS,args.log.read_bytes(),json.loads(args.preflight.read_bytes()))
    except (OSError,ValueError,TypeError,KeyError) as error:
        parser.exit(1,'Ordinary room receipt rejected: '+str(error)+'\n')
    print(json.dumps(result,sort_keys=True))
