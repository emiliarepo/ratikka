"""One optional same-view Siilitie B lower cab finish still, not a second lift ride."""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlsplit
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk, turn_to


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base');parser.add_argument('--previous-trace',type=Path,required=True);parser.add_argument('--out',type=Path,required=True)
    a=parser.parse_args();url=urlsplit(a.base)
    assert url.scheme=='http' and url.hostname in ('localhost','127.0.0.1','::1') and not (url.path or url.query or url.fragment)
    old=json.loads(next(line for line in reversed(a.previous_trace.read_text().splitlines()) if line.startswith('{') and '"marks"' in line))
    assert old['quality']==1 and old['worldFrames']==old['cityDepthFrames'] and not old['errors']
    target=next(m['pose'] for m in old['marks'] if m['label']=='true-recess-opening')
    with chromium() as browser:
        p=browser.new_page(viewport=dict(width=1260,height=790));p.set_default_timeout(45000)
        p.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(
            k in m.text.lower() for k in ('webgl','shader','validate_status')) else None)
        try:
            p.goto(a.base+'/?qa&siilitie-b-same-world',wait_until='domcontentloaded');ready(p)
            p.wait_for_function('ratikka.subway&&ratikka.stage.siiliBPilot&&!ratikka.stage.siiliAPilot')
            p.get_by_role('button',name='Explore on foot').click();p.locator('#station').select_option('n13070295133')
            p.get_by_role('button',name='Start walking').click();p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            p.locator('#load').wait_for(state='hidden');assert not p.evaluate(INSTALL,'n13070295133')['metro']
            p.locator('#world').focus()
            route_walk(p,[dict(name='previous-lower-door-view',point=[target['x'],target['y'],target['z']],radius=.073,heightTolerance=.08,steerEvery=1.6)],lambda _:None)
            turn_to(p,target['bearing'])
            p.wait_for_function('ratikka.metro?.journey.eastWalk?.route.id==="n13070295133"')
            record=p.evaluate('''()=>{
              const a=ratikka,s=a.stage,fields=s.city.active
              const cut=k=>fields.get(k)?.field.material.customProgramCacheKey().includes('siiliB')??false
              return {pose:streetQA.snapshot(),same:streetQA.retained(),scoped:[cut('28_-21'),cut('28_-22')],
                liftStillParked:a.metro.journey.eastWalk.lift.state().available==='street'}
            }''')
            assert record['scoped']==[True,False] and record['liftStillParked'] and record['same']['scene'],record
            now=record['pose']['pose']
            assert max(abs(now[k]-target[k]) for k in ('x','z'))<.123 and abs(now['pitch']-target['pitch'])<.003,record
            assert not errors,errors
            a.out.parent.mkdir(parents=True,exist_ok=True);p.screenshot(path=a.out)
            assert not errors,errors
            print(json.dumps(dict(previous=target,now=now,scope=record['scoped'],errors=errors)),flush=True)
        finally:p.close()

if __name__=='__main__':
    main()
