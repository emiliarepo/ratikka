"""Fail-closed, read-only gate for a named Metro corridor, never inferred from station count."""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
# This is an allow-list, not a way to bless the bytes mounted at web/city.
# Register Tapiola only after its deck, street keys and rail data are approved.
PACKS={
    'ruoholahti': (8,'3766b8a113af66479459b350cbf6e7176a3cce17cfbd9474df528fbc69ee97ee'),
    'koivusaari': (10,'b65439346ef02b6a25dea874063e8db73be4dc296565225b9de0f9e4d9a9b7e1'),
    'keilaniemi': (11,'093f7db074a24ce9806671053977ffbcd25c0eb7cc3b2334442d9090b2526dc7'),
    'aalto': (12,'4856a19f7e1bc2ff22d752d7905166ae32dd11a06e9307e260267fdae31df0b9'),
}
INVENTORIES={'koivusaari':'2b557c3c174236186926a8e77b599ef61c5366610e79f50beedcd1e08458e279'}
# Ordered from west to east: HSL parent, eastbound/westbound platform codes,
# and stable source keys. The reader normalizes archived I to ↑ B at Kaivopiha.
CORRIDOR=[
    ('2000103','E0005','E0006',None), # deliberately blocked pending reviewed branches
    ('2000102','E0003','E0004','4050038154:A 4104851062:B'),
    ('2000101','E0001','E0002','4107557023:A 4107580282:B 4107580278:F 4107581091:G'),
    ('1000119','H0011','H0010','4107592801:A'),
    ('1000118','H0013','H0012','4169114696:A 4709018766:B'),
    ('1000101','H0015','H0014','2399857026:A 4734044267:B'),
    ('1000102','H0017','H0016','14258325022:A 256267084:D'),
    ('1000103','H0019','H0018','189437356:A 1369465775:I'),
    ('1000104','H0021','H0020','4435014124:A 2246154380:B'),
    ('1000105','H0023','H0022','189412266:A 189415882:D'),
    ('1000106','H0025','H0024','12045265830:A 12045265841:B 269301672:C 249348929:D 249348934:E'),
    ('1000107','H0027','H0026','1110673069:A 1721173720:A'),
    ('1000108','H0029','H0028','733672112:A'),
]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def verify_pack(data, count):
    expected=CORRIDOR[-count:]
    ids=[row[0] for row in expected]
    require([s['id'] for s in data['stations']]==ids,'Wrong station order')
    for s,(_,_,_,doors) in zip(data['stations'],expected):
        actual=' '.join(e['id'][1:]+':'+e['label'] for e in s['entrances'])
        require(doors and actual==doors and all(e['id'].startswith('n') for e in s['entrances']),
                'Wrong walk-up identities at '+s['fi'])
    require(data['week']=='2026-12-14' and [d['id'] for d in data['directions']]==[0,1],'Wrong service')
    for k,d in enumerate(data['directions']):
        rows=expected[::-1] if k else expected
        calls=[(row[0],row[1+k],'right' if row[0]=='1000107' else 'left') for row in rows]
        require([(v['station'],v['code'],v['side']) for v in d['stops']]==calls,'Wrong boarding side or stop')
        keys={(t['date'],t['id']) for t in d['trips']}
        require(len(keys)==len(d['trips'])==1919 and {t['line'] for t in d['trips']}=={'M1','M2'},
                'Missing or duplicate duties')


def preserve(previous, current):
    n=len(previous['stations'])
    for a,b in zip(previous['stations'],current['stations'][-n:]):
        for key in ('platform','entrances'):
            def coords(s):
                return s[key] if key=='platform' else [e['landing'] for e in s[key]]
            require(all(math.dist(x,y)<.003 for x,y in zip(coords(a),coords(b),strict=True)),
                    'Deck or landing moved at '+a['fi'])
    for a,b in zip(previous['directions'],current['directions']):
        shared=slice(None,n) if a['id']==1 else slice(-n,None)
        for old,new in zip(a['trips'],b['trips'],strict=True):
            require(dict(new,arrivals=new['arrivals'][shared],departures=new['departures'][shared])==old,
                    'Changed service on shared section: '+old['id'])


def checked(name,path):
    count,digest=PACKS[name]
    raw=path.read_bytes()
    require(sha256(raw).hexdigest()==digest,'Unexpected metro.rc digest: '+name)
    data=json.loads(gzip.decompress(raw))
    verify_pack(data,count)
    return data


def pinned(name,city,expected):
    require(expected and expected==INVENTORIES.get(name),'No matching reviewed city inventory')
    from scripts.city_release import inventory
    require(sha256(inventory(city)).hexdigest()==expected,'Packed city digest differs from approved pin')


def chain(name,archives):
    files=[]
    prior=None
    for key in PACKS:
        path=archives/('metro-'+key)/'metro.rc'
        data=checked(key,path)
        if prior:preserve(prior,data)
        prior=data
        files.append(path)
        if key==name:return files
    raise ValueError('Unapproved corridor: '+name)


def verify_transfers(name,routes):
    # The street loader needs both directions of the tram corridor used as
    # a transfer key. Keilaniemi uses Line 15, absent from the eight-stop city.
    lines=['12','15'] if PACKS[name][0]>=11 else ['12']
    for line in lines:
        for direction in ('0','1'):
            key=line+'-'+direction
            row=routes.get(key,{})
            require(row.get('line')==line and len(row.get('stops',[]))>=2 and row.get('length',0)>0,
                    'Missing street transfer: '+key)


def verify_surface(name,city,pin):
    checked(name,city/'metro.rc')
    verify_transfers(name,json.loads(gzip.decompress((city/'paths.rc').read_bytes()))['routes'])
    meta=json.loads((city/'city.json').read_text())
    require(meta['partial'] is False and meta['service']['week']=='2026-12-14','Incomplete or mixed city')
    if meta.get('tileHeights')=='hPlanes':
        require(pin,'Packed city requires an approved inventory pin')
        pinned(name,city,pin)
    else:
        require(not pin,'Cannot apply a packed inventory pin to a raw city')
        # West-only rail exports have a copy of the old no-HRI city.json.
        # A local overlay is acceptable for rehearsal only on the fresh full
        # HRI base. The digest below checks the manifest, not the tile bytes.
        legacy=name=='ruoholahti'
        manifest=('112df36c60fb6c9fc0b86362e1904acd25dfd0357d7270f41888cb5dd305bcf2' if legacy else
                  '8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1')
        require(sha256((city/'city.json').read_bytes()).hexdigest()==manifest,'Unexpected raw city manifest')
        require(all((city/(cell+'.rc')).is_file() for cell in ('traffic','walkers','marine','piers')),
                'Required HRI city extras missing')
        require(all((city/'tiles'/(key+'.rc')).is_file() for key in meta['cells']),'Missing outdoor cell')


def gate(name,mode,archives,pin):
    if not __debug__:raise ValueError('Assertions required; run Python without -O')
    paths=chain(name,archives)
    city=ROOT/'web/city'
    selected=ROOT/'deploy/city.sha256'
    if selected.exists():
        require(selected.read_text().strip()==pin,'Use the committed city pin or stop')
    if pin:
        require(mode=='playable','A rail-only test cannot certify a pin')
    if mode=='playable':
        verify_surface(name,city,pin)
        paths[-1]=city/'metro.rc'
    def run(*command):
        subprocess.run(command,check=True,cwd=ROOT)
    run('node','qa/metro_corridor.mjs',mode,*paths)
    if mode=='playable':
        subprocess.run(['node','--test','tests/metro-entrances.test.mjs','tests/metro-passage.test.mjs'],
                       cwd=ROOT,env={**os.environ,'METRO_FILE':str(paths[-1])},check=True)
    run('node','qa/metro_service.mjs',*(['--rail-only'] if mode=='rail-only' else []),paths[-1])
    if mode=='playable':
        # Reuse the production scene, not a fake surface and a stand-in train.
        from metro_passage import capture
        capture(city if name=='ruoholahti' else None,
                corridor=name if PACKS[name][0]>10 else None)
        for hz in ('15','60'):
            run(sys.executable,'qa/metro_walk.py','--hz',hz,'--frames','--out',
                ROOT/'.local/captures'/('corridor-'+name+'-'+hz))
        if PACKS[name][0]>=11:
            run(sys.executable,'qa/metro_keilaniemi.py','--rays')
            run(sys.executable,'qa/metro_keilaniemi.py')
        if name=='aalto':
            run(sys.executable,'qa/metro_aalto_station.py')
        run(sys.executable,'qa/metro_client.py','--links','--out',
            ROOT/'.local/captures'/('client-'+name),'desktop','phone')
        verify_surface(name,city,pin)
    print(json.dumps({'scope':mode,'target':name,'stations':PACKS[name][0],
                      'metro_sha256':PACKS[name][1],'inventory':pin,'status':'pass'}))


if __name__=='__main__':
    sys.path.insert(0,str(ROOT))
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=('rail-only','playable'))
    parser.add_argument('target',choices=PACKS)
    parser.add_argument('--archives',type=Path,default=ROOT/'.local')
    parser.add_argument('--pin',help='Approved inventory SHA-256; mandatory for compacted cities')
    args=parser.parse_args()
    gate(args.target,args.mode,args.archives.resolve(),args.pin)
