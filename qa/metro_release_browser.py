"""Browser gates against an already served, packaged, immutable Metro release.

The QA query exposes only observations on loopback. Every role is selected
through the ordinary menus; no browser option grants Rail/Cab authority.
"""
from argparse import ArgumentParser
import json
from urllib.parse import urlparse
from pathlib import Path
from browser import OUT, chromium
from fleet_menu import ready
from metro_checkpoint import action
import metro_east_live as live
import metro_east_admit as admit
import metro_east_cab as cab
import metro_east_live_lift as lift
import metro_east_enddoor as enddoor
from metro_planner import launch_metro, select_metro
from metro_itis_east_arrival import INSPECT

live.START='/?qa'
live.SLOT='ratikka.v1.session-east-trunk'
admit.SLOT=lift.SLOT=live.SLOT

def smoke(client,base):
    page=client.new_page(viewport=dict(width=1320,height=820))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
    requests=[]
    page.on('request',lambda r:requests.append(r.url))
    live.boot(page,base)
    release=page.evaluate("""()=>{
      const v=ratikka.stage
      const meta=n=>document.querySelector('meta[name="'+n+'"]')?.content
      return {city:meta('ratikka-city'),source:meta('ratikka-metro-source'),title:meta('ratikka-app'),
        modes:[ratikka.subway.service.eastCabPractice,ratikka.subway.service.tapiola.duties.length],
        stations:ratikka.subway.data.stations.length,line15:Object.keys(v.routes).filter(k=>k.startsWith('15-'))}
    }""")
    assert release['stations']==16 and release['modes']==[False,876]
    assert set(release['line15'])=={'15-0','15-1'}
    assert all(release.get(k) for k in ('city','source','title')),release
    names=[urlparse(n).path for n in requests if '/city/' in urlparse(n).path]
    assert names and all(n.startswith('/city/r/'+release['city']+'/') for n in names)
    assert '/city/r/'+release['city']+'/metro-world.rc' in names
    # Public legacy URL flags do not enable driving or select a save.
    page.goto(base+'/?qa&metro-preview=east&metro-cab=practice',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    assert page.evaluate('ratikka.subway.service.eastCabPractice') is False
    page.close()

    denied=client.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
    save='{"v":99,"keep":"never overwrite when disqualified"}'
    denied.add_init_script("localStorage.setItem("+json.dumps(live.SLOT)+","+json.dumps(save)+")")
    denied.add_init_script("localStorage.setItem("+json.dumps(cab.SLOT)+","+json.dumps(save)+")")
    denied.route('**/metro-world.rc',lambda route:route.fulfill(status=200,body='{}',content_type='application/octet-stream'))
    denied.goto(base+'/?qa',wait_until='domcontentloaded')
    ready(denied)
    state=denied.evaluate('()=>[ratikka.hasMetro,ratikka.stage.metroUnavailable,!!ratikka.stage.routes["15-0"]]')
    assert state==[False,True,True],state
    assert denied.evaluate('keys=>keys.map(k=>localStorage.getItem(k))',[live.SLOT,cab.SLOT])==[save,save]
    denied.locator('#menu [data-do=drive]').tap()
    denied.locator('#route-dir').tap()
    denied.locator('.line-list [data-line="15"]').tap()
    denied.locator('#screen [data-do=launch]').tap()
    denied.wait_for_function('ratikka.playing&&ratikka.game.mode==="drive"&&ratikka.game.route.line==="15"')
    assert denied.evaluate('keys=>keys.map(k=>localStorage.getItem(k))',[live.SLOT,cab.SLOT])==[save,save]
    denied.close()
    print(json.dumps(dict(package=release,rejectedCorruptCompanion=True,tramLine15Started=True)),flush=True)

def optics(client,base,hz):
    touch=hz==60
    page=client.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                         has_touch=touch,is_mobile=touch)
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
    live.boot(page,base)
    select_metro(page,'ride',14,0,'M2',touch=touch)
    launch_metro(page,'ride','M2',touch=touch)
    live.freeze_motion(page)
    for _ in range(3):
        if page.evaluate('ratikka.metro.view')=='cab':break
        camera=page.locator('.metro-tools [data-do=camera]')
        camera.tap() if touch else camera.click()
    assert page.evaluate('ratikka.metro.view')=='cab'
    out=OUT/'metro-release-approach';out.mkdir(parents=True,exist_ok=True)
    rows=[]
    for target in [21067,21124,21210,21265]:
        q=page.evaluate(INSPECT,target)
        rows.append(q)
        page.screenshot(path=out/f'{hz}-{target}.png')
    assert rows[0]['counts']['streetRails'] and not rows[0]['counts']['metroRails']
    assert rows[2]['counts']['metroRails'] and not rows[2]['counts']['streetRails']
    assert len(rows[0]['fine'])==3
    for q in rows:
        assert not(q['coverDraws'].keys() & q['streetDraws'].keys()),q
    print(json.dumps(dict(hz=hz,views=rows)),flush=True)
    page.close()

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('phase',choices=('smoke','scheduled','practice','doors','access','optics'))
    parser.add_argument('--hz',type=int,choices=(15,60))
    args=parser.parse_args()
    base=args.base.rstrip('/')
    url=urlparse(base)
    assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and url.path==''
    hz=args.hz
    with chromium() as client:
        for cadence in [hz] if hz else [15,60]:
            if args.phase=='smoke':
                smoke(client,base)
                return
            if args.phase in ('scheduled','practice'):
                for line in ['M1','M2']:
                    for d in [0,1]:
                        if args.phase=='practice':cab.exercise(client,base,line,d,cadence,production=True)
                        else:live.exercise(client,base,line,d,cadence)
            if args.phase=='doors':
                for door in admit.ENTRANCES:admit.exercise(client,base,door,cadence,True)
            if args.phase=='access':
                lift.exercise(client,base,cadence)
                enddoor.exercise(client,base,cadence)
            if args.phase=='optics':optics(client,base,cadence)

if __name__=='__main__':main()
