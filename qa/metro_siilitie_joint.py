"""One exact private browser canary: both authentic Siilitie doors on one Stage."""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_siilitie_a_native import ROUTE, WATCH_WORLD
from metro_siilitie_b_native import PLAN
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk


QUERY = '/?qa&siilitie-joint-same-world'
MOUTH_INSTALL = INSTALL.replace('const t=door?.threshold', '''
    const mouth=key==='n2118430349'?a.subway.siiliAMouth():a.subway.siiliBMouth()
    if(!mouth||mouth.group!==s.city.east?.siiliArtwork)throw Error('Wrong real mouth atlas')
    const t=mouth.threshold''')
SLOTS = '''async () => {
  const {siiliJointContinueSlot,siiliJointCheckpoints}=await import('/metro/siilitie/joint-checkpoints.js')
  const read=key=>JSON.parse(localStorage.getItem('ratikka.v1.'+key)??'null')
  return {choice:read(siiliJointContinueSlot),
    a:read(siiliJointCheckpoints.a),street:read(siiliJointCheckpoints.street)}
}'''


def explore(p, door):
    p.get_by_role('button', name='Explore on foot').click()
    p.locator('#station').select_option(door)
    p.get_by_role('button', name='Start walking').click()
    p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    p.locator('#load').wait_for(state='hidden')
    assert not p.evaluate(MOUTH_INSTALL, door)['metro']
    p.locator('#world').focus()


def read_proof(p, door, exits):
    result = p.evaluate('''()=>({pose:streetQA.snapshot(),...siiliWorldReport(),
        seams:streetQA.seam,depth:streetQA.clears.length,
        hidden:streetQA.renderStates.filter(r=>r.metro&&r.actors.some(v=>!v)).length})''')
    assert result['expectedLiveObjects'] and result['worldFrames']>50 and result['nativeActorFrames']>25,result
    if result['opticsSupported']:
        assert result['cityDepthFrames']>45,result
    assert not any(result[k] for k in ('loadingFrames','resetRuntime','replaced','depth','hidden','metroFrames','foreignFrames')),result
    assert [h['inward'] for h in result['thresholdHops']]==([True,False] if exits else [True]),result
    assert all(h['door']==door for h in result['thresholdHops']),result
    assert len(result['seams'])==(2 if exits else 1),result
    assert all(s['metres']<.16 and s['angle']<.035 and s['pitch']<.035 for s in result['seams']),result
    assert result['pose']['metro'] is not exits,result
    return result


def main():
    ap=ArgumentParser(description=__doc__);ap.add_argument('base');ap.add_argument('--out',type=Path)
    ap.add_argument('--full-a',action='store_true',help='Cover the changed origin-locked island return once; not both full routes')
    args=ap.parse_args();url=urlparse(args.base)
    if url.scheme!='http' or url.hostname not in ('localhost','127.0.0.1','::1') or url.path or url.query or url.fragment:
        raise SystemExit('Need exact private loopback origin')
    if args.out:args.out.mkdir(parents=True,exist_ok=True)
    with chromium() as client:
        p=client.new_page(viewport={'width':1260,'height':790})
        p.set_default_timeout(45000)
        p.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(
            k in m.text.lower() for k in ('webgl','shader','validate_status')) else None)
        try:
            p.goto(args.base+QUERY,wait_until='domcontentloaded');ready(p)
            p.wait_for_function('!!ratikka.subway')
            assert p.evaluate('()=>[ratikka.stage.siiliJointPilot,ratikka.stage.siiliAPilot,ratikka.stage.siiliBPilot]')==[True,True,True]
            a=p.evaluate(ROUTE);b=p.evaluate(PLAN);assert a['counts']==b['counts']==[16,2]
            explore(p,a['entryKey'])
            shared=p.evaluate('''()=>{
              const a=ratikka,s=a.stage,x=a.subway.siiliAMouth(),y=a.subway.siiliBMouth()
              window.siiliOriginal=[s,s.scene,s.city.east.siiliArtwork]
              return !!x&&!!y&&x.group===y.group&&x.group===s.city.east.siiliArtwork
            }''')
            assert shared
            shot=lambda n:p.screenshot(path=args.out/f'{n}.png') if args.out else None
            a_marks=route_walk(p,a['canary'][:1],shot)
            p.evaluate(WATCH_WORLD,a['gate']);street=phase_receipt(p)
            a_marks+=route_walk(p,a['canary'][1:4],shot);inside=phase_receipt(p)
            assert p.evaluate('ratikka.subway.siiliJointOwner?.kind')=='A'
            if args.full_a:
                a_marks+=route_walk(p,a['canary'][4:],shot)
                p.wait_for_function('ratikka.metro?.journey.station.id==="1000110"&&!ratikka.metro.journey.eastWalk')
                deck=phase_receipt(p)
                a_marks+=route_walk(p,a['outward'],shot)
                phases=require_world_phases(street,inside,deck,phase_receipt(p))
            else:
                a_marks+=route_walk(p,[a['canary'][2],a['canary'][1],a['canary'][0]],shot)
                phases=dict(street=street,vestibule=inside,returned=phase_receipt(p))
            a_result=read_proof(p,a['entryKey'],True)
            a_checkpoint=p.evaluate(SLOTS)
            assert a_checkpoint['choice']=='street' and a_checkpoint['a']['siiliA']['entrance']==a['entryKey']
            p.keyboard.press('Escape')
            p.get_by_role('button',name='Save and return to menu',exact=True).click()
            p.locator('#menu').wait_for(state='visible')
            explore(p,b['id'])
            same_atlas=p.evaluate('''()=>{const [s,g,m]=window.siiliOriginal,a=ratikka;return s===a.stage&&g===s.scene&&m===s.city.east.siiliArtwork}''')
            assert same_atlas
            b_marks=route_walk(p,b['boot'],shot)
            p.evaluate(WATCH_WORLD,b['gate'])
            b_marks+=route_walk(p,b['into'],shot)
            assert p.evaluate('ratikka.subway.siiliJointOwner?.kind')=='B'
            b_marks+=route_walk(p,b['lower'],shot)
            p.get_by_role('button',name='Ride lift to ticket hall',exact=False).wait_for(state='visible')
            b_result=read_proof(p,b['id'],False)
            active=p.evaluate(SLOTS)
            assert active['choice']=='blocked-b' and active['a']==a_checkpoint['a'] and active['street']['mode']=='walk'
            p.reload(wait_until='domcontentloaded');ready(p)
            assert not p.locator('#menu [data-do=continue]').is_visible()
            assert p.evaluate(SLOTS)==active
            assert not errors,errors
            print(json.dumps(dict(sameAtlas=same_atlas,fullA=args.full_a,phases=phases,
              a=dict(result=a_result,marks=a_marks),b=dict(result=b_result,marks=b_marks),
              blockedContinue=active['choice'],errors=errors)),flush=True)
        except Exception:
            print(json.dumps(dict(failure=p.evaluate('()=>({pose:window.streetQA?.snapshot(),status:document.querySelector("#load")?.textContent,owner:ratikka?.subway?.siiliJointOwner?.kind})'),
                                  errors=errors)),flush=True)
            raise
        finally:
            p.close()


if __name__=='__main__':
    main()
