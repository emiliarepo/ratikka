"""Verify the codec/transport of the exact 16-station immutable city.

This is not a producer and does not grant release approval. A correctly
formed receipt still needs the operator/CI review and real client gates.
"""
import base64
import gzip
import json
import re
import hashlib

BASE=('city.json','paths.rc','timetable.rc','network.rc','fronts.json','horizon.rc','kartta.rc','map.webp')
EXTRAS={'signals.rc','metro.rc','metro-world.rc','piers.rc','traffic.rc','walkers.rc','marine.rc'}
STATIONS=['2000103','2000102','2000101','1000119','1000118',*(f'10001{i:02}' for i in range(1,12))]
GUARDS={'-41_-3','24_-15','28_-21','28_-22','36_-23','37_-23','37_-24','38_-24','38_-25'}
WEST={'-27_3','-21_6','-20_5','-19_5'}
DIRECTIONS={f'{line}-{i}' for line in (*range(1,14),'1T','5T',15) for i in (0,1)}
IDENTITY=re.compile('[a-f0-9]{64}')
CELL=re.compile(r'(?:0|-?[1-9]\d*)_(?:0|-?[1-9]\d*)$')

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(b):return hashlib.sha256(b).hexdigest()

def canonical(value):
    # Defined release metadata uses UTF-8 compact JSON, sorted string keys,
    # arrays, and ordinary typed numerics. Transport digests are byte hashes;
    # all sparse records are int and the two sibling digests that cross Python
    # use this same compact canonical JSON profile.
    return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode()

def identity(v):
    return isinstance(v,str) and IDENTITY.fullmatch(v)

def strict(data):
    def pairs(xs):
        result={}
        for k,v in xs:
            require(k not in result,'Duplicate JSON key: '+k)
            result[k]=v
        return result
    def constant(name):
        raise ValueError('Non-JSON constant: '+name)
    return json.loads(data,object_pairs_hook=pairs,parse_constant=constant)

def body(b):
    return strict(gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b)

def is_v2(meta):
    return isinstance(meta,dict) and 'metro-world.rc' in meta.get('extras',[])

def sealed(role,v):
    return sha(canonical({'domain':'ratikka:world-companion:v1:'+role,'value':v}))

def verify_v2(read, revision, *, deep=False, expected_approval=None, expected_app=None):
    """Use raw ordinary GET bytes in deployment; never use HEAD or a query to qualify them."""
    mark=read('release.json')
    require(identity(revision) and sha(mark)==revision,'Missing or mismatched release inventory')
    files=strict(mark)
    require(isinstance(files,dict) and canonical(files)==mark and all(identity(h) for h in files.values()),
            'Ambiguous V2 full inventory')
    seen=set()
    def exact(n):
        require(n in files,'Missing from exact inventory: '+n)
        b=read(n)
        require(sha(b)==files[n],'Normal GET/body digest mismatch: '+n)
        seen.add(n)
        return b

    meta,m=verify_trunk(exact, files, expected_approval=expected_approval, expected_app=expected_app)
    cells=meta['cells']
    verify_tiles(exact, GUARDS|WEST|{'10_-5'})

    paths,timetable,network,marine=(body(exact(n+'.rc')) for n in ('paths','timetable','network','marine'))
    require(network['week']==timetable['week']==m['week']==meta['service']['week']=='2026-12-14' and
            set(paths['routes'])==set(timetable['routes'])==DIRECTIONS and DIRECTIONS<=set(network['routes']) and
            sum(map(len,timetable['routes'].values()))==meta['service']['runs']==18827 and
            sum(map(len,(v for k,v in timetable['routes'].items() if k.startswith('15-'))))==1840 and
            {'H0872','H0873'}<={p['code'] for p in paths['platforms']} and
            meta['counts'].get('landcover_hsy',0)>=58370 and meta['counts'].get('parked_car',0)>=96 and
            len(marine['marks'])>=182,'Retained public tram/terrain/water coverage changed')
    if deep:
        for n in sorted(set(files)-seen):exact(n)
    print(f'V2 city {revision}: {len(cells)} tiles, 16 stations both ways, 32 tram directions; {len(seen)} exact body checks')
    return set(cells)


def verify_trunk(exact, files, *, expected_approval, expected_app):
    meta=body(exact('city.json'))
    cells=meta['cells']
    extras=meta['extras']
    require(is_v2(meta) and meta['version']==1 and meta['partial'] is False and meta['tileHeights']=='hPlanes' and
            meta['tileSize']==192 and len(cells)==len(set(cells))==3632 and all(CELL.fullmatch(k) for k in cells) and
            GUARDS|WEST|{'10_-5'}<=set(cells) and len(extras)==len(EXTRAS) and set(extras)==EXTRAS,
            'Incomplete exact regional V2 compact manifest')
    expected=set(BASE)|EXTRAS|{'tiles/'+k+'.rc' for k in cells}
    require(expected==set(files),'V2 inventory differs from manifest (missing/private/unapproved file)')
    world=sha(canonical({n:v for n,v in files.items() if n not in {'metro.rc','metro-world.rc'}}))
    m=body(exact('metro.rc'))
    holds={'experimental','private','notDeployable','worldQualificationPending','original1_2mMarginStillHeld'}
    require(m['version']==2 and not holds.intersection(m) and [s['id'] for s in m['stations']]==STATIONS and
            [d['id'] for d in m['directions']]==[0,1], 'Held or wrong ordered V2 Metro')
    binding=m['releaseWorld']
    require(binding['manifestSha256']==files['city.json'] and binding['inventorySha256']==world and identity(binding['fitSha256']),
            'Wrong Metro compact-world binding')
    for d in m['directions']:
        require([s['station'] for s in d['stops']]==STATIONS[::1-2*d['id']] and len(d['trips'])==1919 and
                set(d['eastLeadouts'])=={'M1','M2'} and d['eastLeadouts']['M1']!=d['eastLeadouts']['M2'],
                'Wrong V2 stopping order, service or branches')
    require(all(s['entrances'] for s in m['stations']), 'Missing Metro entrances')
    for station in m['stations']:
        for door in station['entrances']:
            k=f"{int(door['x']//192)}_{int(door['z']//192)}"
            require(k in cells,'Missing Metro entrance cell: '+k)
    w=body(exact('metro-world.rc'))
    require(set(w)=={'schema','core','approvalReceiptSha256'} and w['schema']=='ratikka:metro-world-companion:v1'
            and identity(w['approvalReceiptSha256']) and
            (expected_approval is None or expected_approval==w['approvalReceiptSha256']),
            'Held, unapproved or different operator review receipt')
    core=w['core']
    require(core['schema']=='ratikka:metro-world-companion-core:v1' and core['metroSha256']==files['metro.rc'] and
            core['manifestSha256']==files['city.json'] and core['inventorySha256']==world and
            all(identity(core[k]) for k in ('reviewedInputsSha256','appSourceSha256','evidenceSha256')),
            'Wrong Metro/world companion pairing')
    require(expected_app is None or core['appSourceSha256']==expected_app,
            'Metro companion does not match the expected producer source')
    guard=core['checkedTiles']
    require(set(guard)=={'tiles/'+k+'.rc' for k in GUARDS} and all(v==files[n] for n,v in guard.items()),
            'Wrong exact nine compact tiles')
    parts=core['sections']; identities=core['sectionSha256']
    roles={'lining','trench','formation'}
    require(set(parts)==set(identities)==roles and all(identity(h) for h in identities.values()),
            'Wrong constituent companion roles')
    lining,trench,formation=(parts[n] for n in ('lining','trench','formation'))
    # Lining coordinates in the authored package are bounded with a max of
    # seven decimals, far from JSON's exponent threshold, so the common
    # canonical UTF-8 hash is unambiguous. App checks all the same sections.
    require(all(sealed(n+'-section',parts[n])==identities[n] for n in roles),
            'Changed exact canonical companion section')
    require(lining['fitSha256']==binding['fitSha256'] and [p['direction'] for p in lining['parts']]==[0,1],
            'Lining does not bind fit/modes')
    require(formation['trenchSectionSha256']==identities['trench'] and formation['apronFallbackOnly'] is True
            and formation['mode']=='renderer-only', 'Formation lost exact trench or renderer scope')
    tkeys=['36_-23','37_-23','37_-24']
    edits=trench['tiles']
    require([p['cell'] for p in edits]==tkeys and sum(len(q['rows']) for q in edits)==1030 and
            all(p['baseTileSha256']==files['tiles/'+p['cell']+'.rc'] for p in edits),
            'Wrong three compact trench source identities')
    return meta,m


def verify_tiles(exact, keys):
    for k in sorted(keys):
        t=body(exact('tiles/'+k+'.rc'))
        require(t['version']==1 and f"{t['i']}_{t['k']}"==k and 'h' not in t and
                len(base64.b64decode(t['hPlanes'],validate=True))==16*((193*193+7)//8),
                'Invalid compact downloaded tile '+k)
