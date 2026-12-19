"""Normal Explore via A, Central platform, then real Kaivokatu B pavement."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import COMBINED_QUERY, EXTENDED_QUERY, JOINED_QUERY, require_packaged_revision, verify_combined_registry
from metro_native_stage_witness import WORLD_DRAW, native_checkpoint, require_native_stage
from metro_street_threshold import INSTALL, route_walk, turn_to, wait_key

parser = ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('--width',type=int,default=1320)
parser.add_argument('--extended-pilots',action='store_true',help='Mount and verify the 25-door extended fixture')
parser.add_argument('--combined',action='store_true',help='Mount and verify all three new pilot groups with earlier pilots')
parser.add_argument('--extended-central',action='store_true',help='Mount both Simonkatu D streets and Asematunneli K as well')
parser.add_argument('--native-depth',action='store_true',help='Require exact original Stage and High optics on A → island → B')
parser.add_argument('--out',type=Path,help='Optional three representative native screenshots')
args = parser.parse_args()
if args.out:args.out.mkdir(parents=True,exist_ok=True)
assert urlparse(args.base).hostname in ('127.0.0.1','localhost','::1')
a_id,b_id = 'n189437356','n2261292458'
a,b = [json.loads(Path(f'qa/central-{s}-waypoints.json').read_text()) for s in ('a','b')]
first = a[:next(i+1 for i,p in enumerate(a) if p['name']=='platform')]
return_way = b[next(i+1 for i,p in enumerate(b) if p['name']=='platform'):]
outside = [
    dict(name='B arcade corner',point=[-303,4.2,-24.6],radius=.19,heightTolerance=.23),
    dict(name='B outer street',point=[-303,4.08,-36.37],radius=.24,heightTolerance=.23),
]
# Observe both physical thresholds. Switching the observation target must not
# affect current position, mode, world, player view or chosen public exit.
track = INSTALL.replace('    const pin=a.subway.points.find(e=>e.entrance===key)', '    function getDoor(key){\n    const pin=a.subway.points.find(e=>e.entrance===key)')
track = track.replace('    const e=t?', '    return t?')
track = track.replace('    const outward=p=>','    }\n    let e=getDoor(key)\n    const outward=p=>')
track = track.replace('window.streetQA={e,snapshot','window.streetQA={get e(){return e},trackDoor(key){e=getDoor(key)},snapshot')
with chromium() as client:
    page=client.new_page(viewport=dict(width=args.width,height=820))
    page.set_default_timeout(55000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(2 if args.native_depth else 0))
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if 'Shader Error' in m.text or 'INVALID_OPERATION: useProgram' in m.text else None)
    flags='/?qa&central-street&central-kaivotalo&central-tram-island&central-sokos&central-lasipalatsi&koivusaari-street&lauttasaari-street&lauttis-upper-qa&hakaniemi-north'
    if args.extended_central or args.combined or args.extended_pilots:
        flags+='&central-simonkatu&central-east-k'
    query=JOINED_QUERY+'&central-compass-native-depth' if args.native_depth else (
        EXTENDED_QUERY if args.extended_pilots else COMBINED_QUERY if args.combined else flags)
    page.goto(args.base+query,wait_until='domcontentloaded')
    if args.native_depth:require_packaged_revision(page)
    ready(page)
    page.wait_for_function('ratikka.subway?.data.stations.length===16')
    combined=verify_combined_registry(page,args.extended_pilots,args.native_depth) if args.combined or args.extended_pilots or args.native_depth else None
    registry=page.evaluate("""()=>{
      const access=ratikka.stage.streetAccess,doors=access?.doors??[]
      const at=(id)=>doors.find(d=>d.entrance===id)
      const group=(a,b)=>!!at(a)&&at(a)?.group===at(b)?.group
      return {ids:Object.fromEntries(doors.map(d=>[d.entrance,d.station])),
        sharedD:group('n4642650077','n296044102'),
        sharedSokos:group('n1110731829','n664317439'),
        separateDK:!!at('n315285956')&&at('n315285956').group!==at('n296044102')?.group}
    }""")
    central=[a_id,b_id,'n1003278927','n1110731829','n664317439','n189438734']
    if args.extended_central or args.combined or args.extended_pilots or args.native_depth:
        central+=['n4642650077','n296044102','n315285956']
        assert registry['sharedD'] and registry['separateDK'],registry
    else:
        assert all(k not in registry['ids'] for k in ('n4642650077','n296044102','n315285956')),registry
    expect={**dict.fromkeys(central,'1000103'),
            'n4107592801':'1000119','n4169114696':'1000118','n4709018766':'1000118',
            'n189412266':'1000105','n10719145719':'1000105'}
    assert ('n189440704' in registry['ids'])==(args.extended_pilots or args.native_depth),registry
    assert registry['sharedSokos'] and all(registry['ids'].get(k)==v for k,v in expect.items()),registry
    assert all((k in registry['ids'])==args.native_depth for k in ('n315279614','n315279616')),registry
    assert 'w470014072' not in registry['ids'],registry

    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(a_id)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    start=page.evaluate(track,a_id)
    assert not start['metro'],start
    if args.native_depth:
        page.evaluate(WORLD_DRAW,dict(station='1000103',level=-22,lowHall=-.8,
                     host='Central Compass native city depth: original platform and live Metro actors'))
    def shots(label):
        if args.native_depth:native_checkpoint(page,label)
        if args.out and label in ('a-public-pavement','platform','b-final-public-pavement'):
            page.screenshot(path=args.out/(label+'.png'))
    page.locator('#world').focus()
    if start['offset']<1.4:
        wait_key(page,'w','()=>streetQA.snapshot().offset>1.8&&!streetQA.snapshot().metro')
    shots('a-public-pavement')
    turn_to(page,page.evaluate('streetQA.e.bearing+Math.PI'))
    wait_key(page,'d','()=>{const {e}=streetQA,p=streetQA.snapshot().pose;return (p.x-e.x)*Math.cos(e.bearing)+(p.z-e.z)*Math.sin(e.bearing)<-.83}')
    wait_key(page,'w','()=>streetQA.snapshot().metro')
    down=route_walk(page,first,shots)
    platform=page.evaluate('streetQA.snapshot()')
    assert platform['metro'] and platform['station']=='1000103' and abs(platform['pose']['y']+22)<.10,platform
    page.evaluate('door=>streetQA.trackDoor(door)',b_id)
    up=route_walk(page,[*return_way,*outside],shots)
    shots('b-final-public-pavement')
    native=require_native_stage(native_checkpoint(page,'completed-B-pavement')) if args.native_depth else None
    end=page.evaluate("""()=>({state:streetQA.snapshot(),seam:streetQA.seam,clears:streetQA.clears.length,
      streetFrames:streetQA.renderStates.length,suppressed:streetQA.renderStates.filter(r=>r.metro&&r.actors.every(v=>!v)).length,
      same:streetQA.retained().separation})""")
    print(json.dumps(dict(width=args.width,platform=platform,end=end,waypoints=len(down)+len(up),registry=registry,combined=combined,errors=errors,nativeStage=native)),flush=True)
    assert not end['state']['metro'] and end['state']['play'] and not end['state']['loading']
    assert abs(end['state']['pose']['x']+303)<.3 and abs(end['state']['pose']['z']+36.37)<.3
    assert [s['inward'] for s in end['seam']]==[True,False]
    assert all(s['metres']<.10 and s['angle']<.05 and s['pitch']<.02 for s in end['seam'])
    assert end['clears']==end['suppressed']==0 and end['same'] and end['streetFrames']>5 and not errors
