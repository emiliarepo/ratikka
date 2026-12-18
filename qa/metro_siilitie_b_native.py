"""One private ordinary Explore round trip through Siilitie B's real two-door lift."""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse
from browser import chromium
from fleet_menu import ready
from metro_siilitie_a_native import WATCH_WORLD
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk

PLAN=r"""async () => {
  const {eastRoutes}=await import('/metro/east-access/routes.js')
  const {SIILI_B,siiliWorld,siiliStudyLevels,siiliThresholds}=await import('/metro/siilitie/survey.js')
  const {siiliLiftAccess}=await import('/metro/siilitie/lift.js')
  const {siiliBNativeRoute,siiliBThreshold}=await import('/metro/siilitie/b-dispatch.js')
  const local=(x,y,z)=>siiliWorld([x,y,z]),landscape=local(12.02,6.03,10.34),paving=local(12.02,6.12,3)
  const entry=siiliBNativeRoute(eastRoutes(true).find(r=>r.id===SIILI_B&&r.deck===0)),levels=siiliStudyLevels
  const lift=(which,t)=>siiliLiftAccess(which,levels,t)
  const row=(name,point,radius=.19,capture=false)=>({name,point,radius,capture,heightTolerance:.23,steerEvery:2.3})
  const {b}=siiliThresholds,gate=siiliBThreshold(),t=ratikka.stage
  return {id:SIILI_B,gate,flags:[t.siiliAPilot,t.siiliBPilot], counts:[ratikka.subway.data.stations.length,
    ratikka.subway.data.stations.find(s=>s.id==='1000110')?.entrances.length],
    boot:[row('under-bridge-paving',paving),row('city-side-pavement',landscape,.20,true)],
    into:[row('under-bridge-paving',paving),row('signed-B-apron',entry.outside),
      row('true-recess-opening',local(b.walkFrom-.41,levels.b,b.z),.13,true),row('call-at-lower-door',lift('street',0),.09)],
    lower:[row('through-lower-door',lift('street',.42),.095),row('aboard-authored-car',lift('street',1),.09)],
    upper:[row('through-perpendicular-upper-door',lift('hall',.38),.09),row('outside-upper-door',lift('hall',0),.135,true),
      row('upper-hall',entry.legs[1][2]),row('join-native-hall',entry.legs[1][3]),row('upper-hall-landing',entry.legs[1][4],.12),
      row('shared-original-island',entry.landing,.09,true),row('ordinary-island-aisle',local(-3.3,levels.platform,.16),.18)],
    back:[row('boardwalk-return',entry.landing,.09),row('return-upper-hall-landing',entry.legs[1][4],.14),
      row('return-upper-hall',entry.legs[1][3]),row('return-lift-branch',entry.legs[1][2]),
      row('return-upper-aperture',lift('hall',0),.10),row('return-aboard',lift('hall',1),.09)],
    out:[row('lower-door-exit',lift('street',0),.13),row('lower-lobby',local(b.walkFrom-.36,levels.b,b.z),.13),
      row('same-physical-B-recess',local(b.walkFrom+.44,levels.b,b.z),.13),row('apron-after-return',entry.outside),
      row('paving-after-return',paving),row('same-normal-city-pavement',landscape)]}
}"""

LIFT_STATE=r"""()=>{
 const j=globalThis.ratikka?.metro?.journey,l=j?.eastWalk?.lift?.state(),p=j?.person
 if(!l||!p) return null
 return {available:l.available??null,phase:l.phase,doors:l.doors,passengerY:l.passengerY??null,
   x:p.x,y:p.y,z:p.z,bearing:p.bearing,pitch:p.pitch,clock:j.clock,leg:j.eastWalk.leg,prompt:j.eastWalk.prompt(p)??null}
}"""


def ride(p, expected):
    intent='Ride lift to ticket hall' if expected=='hall' else 'Ride lift to street'
    p.wait_for_function(f'({LIFT_STATE})()?.prompt==={json.dumps(intent)}')
    p.wait_for_function("()=>{const v=ratikka.metro?.journey.eastWalk?.walkVelocity;return v&&v.x===0&&v.z===0}")
    before=p.evaluate(LIFT_STATE)
    p.evaluate('()=>{const read='+LIFT_STATE+''',trace=[];let go=true
      window.stopSiiliBRide=()=>{go=false;return trace}
      function frame(){if(!go)return;const row=read();if(row)trace.push(row);requestAnimationFrame(frame)}
      frame()
    }''')
    p.keyboard.press('e')
    p.wait_for_function(f'()=>{{const s=({LIFT_STATE})();return !!s&&s.phase!=="idle"}}',timeout=5000)
    p.wait_for_function(f'({LIFT_STATE})()?.available==={json.dumps(expected)}',timeout=16500)
    after=p.evaluate(LIFT_STATE)
    trace=p.evaluate('stopSiiliBRide()')
    rows=[a for a in trace if a['phase']!='idle']
    assert len(rows)>90 and {'opening','closing','moving'}.issubset({a['phase'] for a in rows}),len(rows)
    snapshots=[before,*rows,after]
    steps=[(b['clock']-a['clock'], abs(a['y']-b['y'])) for a,b in zip(snapshots,snapshots[1:])]
    move=max(d for _,d in steps)
    # A browser observer can miss a paint; bound displacement using elapsed
    # actual journey time, rather than an arbitrary distance per callback.
    assert all(dt>=0 and delta<=1.161*dt+.006 for dt,delta in steps),max(d-1.161*t for t,d in steps)
    assert 0<move and abs(abs(before['y']-after['y'])-7.165)<.004,(before,after,move)
    assert all(max(abs(a[k]-before[k]) for k in ('x','z','bearing','pitch'))<1e-7 for a in [*rows,after]),(before,after)
    assert all(a['passengerY']==a['y'] and not (a['doors']['street'] and a['doors']['hall']) and
      (a['phase']!='moving' or not (a['doors']['street'] or a['doors']['hall'])) for a in rows)
    assert after['leg']==(1 if expected=='hall' else 0)
    return dict(expected=expected,phaseSamples=len(rows),maxVerticalStep=move,start=before,end=after)


def main():
    ap=ArgumentParser(description=__doc__);ap.add_argument('base');ap.add_argument('--out',type=Path);args=ap.parse_args()
    url=urlparse(args.base)
    if url.scheme!='http' or url.hostname not in ('127.0.0.1','localhost','::1') or url.query or url.path or url.fragment:
        raise SystemExit('Need exact private loopback origin only')
    with chromium() as client:
        p=client.new_page(viewport=dict(width=1260,height=790));p.set_default_timeout(45000)
        p.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
        errors=[];p.on('pageerror',lambda error:errors.append(str(error)))
        dependency_errors=[];p.on('response',lambda r:dependency_errors.append([r.status,r.url]) if r.status>=400 and '/vendor/' in r.url else None)
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(
            k in m.text.lower() for k in ('webgl','shader','validate_status')) else None)
        try:
            p.goto(args.base+'/?qa&siilitie-b-same-world',wait_until='domcontentloaded');ready(p)
            print('Ready: exact private ordinary title',flush=True)
            p.wait_for_function('!!ratikka.subway')
            plan=p.evaluate(PLAN);assert plan['counts']==[16,2] and plan['flags']==[False,True],plan
            p.get_by_role('button',name='Explore on foot').click();p.locator('#station').select_option(plan['id'])
            p.get_by_role('button',name='Start walking').click();p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            p.locator('#load').wait_for(state='hidden');assert not p.evaluate(INSTALL,plan['id'])['metro']
            mounted=p.evaluate("()=>{const a=ratikka,p=a.subway.siiliBMouth();return {threshold:p?.threshold,original:p?.group===a.stage.city.east?.siiliArtwork}}")
            assert mounted==dict(threshold=plan['gate'],original=True),mounted
            p.locator('#world').focus()
            if args.out:args.out.mkdir(parents=True,exist_ok=True)
            shots=lambda name:p.screenshot(path=args.out/f'{name}.png') if args.out else None
            marks=route_walk(p,plan['boot'],shots);p.evaluate(WATCH_WORLD,plan['gate'])
            street=phase_receipt(p);marks+=route_walk(p,plan['into'],shots);lobby=phase_receipt(p)
            marks+=route_walk(p,plan['lower'],shots)
            up=ride(p,'hall')
            marks+=route_walk(p,plan['upper'],shots)
            p.wait_for_function('ratikka.metro?.journey.station.id==="1000110"&&!ratikka.metro.journey.eastWalk')
            island=phase_receipt(p)
            marks+=route_walk(p,plan['back'],shots)
            down=ride(p,'street')
            marks+=route_walk(p,plan['out'],shots)
            phases=require_world_phases(street,lobby,island,phase_receipt(p))
            read=p.evaluate('()=>({pose:streetQA.snapshot(),...siiliWorldReport(),seams:streetQA.seam,depth:streetQA.clears.length})')
            read.update(marks=marks,phases=phases,rides=[up,down],errors=errors)
            print(json.dumps(read),flush=True)
            assert not errors and not read['pose']['metro'] and read['logicalHops']==2,read
            assert read['expectedLiveObjects'] and read['quality']==1 and read['worldFrames']>200 and read['atlasFrames']>100 and read['nativeActorFrames']>100,read
            if read['opticsSupported']:assert read['cityDepthFrames']>100,read
            assert not any(read[k] for k in ('loadingFrames','resetRuntime','replaced','depth','metroFrames','foreignFrames')),read
            assert read['peakJump']<.45 and len(read['seams'])==2 and all(r['metres']<.35 and r['angle']<.035 and r['pitch']<.035 for r in read['seams'])
            hops=read['thresholdHops'];assert [r['inward'] for r in hops]==[True,False] and all(r['door']==plan['id'] for r in hops),hops
            assert all(abs(site['side'])<.25 and abs(site['lateral'])<.73 and abs(site['height'])<.14
                       for hop in hops for site in (hop['before'],hop['after'])),hops
        except Exception:
            try:print(json.dumps(dict(failure=p.evaluate('()=>({at:window.streetQA?.snapshot(),lift:('+LIFT_STATE+')(),status:document.querySelector("#load")?.textContent,boot:window.__ratikkaSmoke??null})'),errors=errors,dependencyErrors=dependency_errors)),flush=True)
            except Exception:pass
            raise
        finally:p.close()

if __name__=='__main__':
    main()
