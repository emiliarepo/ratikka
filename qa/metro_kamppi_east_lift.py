"""Private exact native city, one real D->E->M lift round trip with ordinary controls."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import math
from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import require_packaged_revision
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk, turn_to

DOOR='n256267084'
WEST=['n14258325022','n14258325010','n14258325016']
QUERY='/?qa&kamppi-west-street&kamppi-east-street&kamppi-east-lift'

def run(base,dest,native_depth):
    with chromium() as browser:
        page=browser.new_page(viewport={'width':1320,'height':820})
        page.set_default_timeout(44000)
        page.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' and
            any(k in m.text.lower() for k in ('shader','webgl','validate_status','invalid_operation','useprogram')) else None)
        def take(label):
            if dest:page.screenshot(path=dest/(label+'.png'))
        def walk(rows):
            return route_walk(page,rows,take)
        def button(name):
            return page.locator('#metro-actions button[data-do="station-lift"]').filter(has_text=name)
        def settle():
            page.evaluate('window.kamppiStill=null')
            page.wait_for_function("""()=>{
              const p=streetQA.snapshot().pose,k=[p.x,p.y,p.z,p.bearing,p.pitch].join(' ')
              const s=window.kamppiStill??(window.kamppiStill={k,n:0})
              if(s.k!==k){s.k=k;s.n=0}
              return ++s.n>=8
            }""",timeout=7800)
        def ride(descend):
            label='Lift to platform' if descend else 'Lift to Narinkka hall'
            finish='Lift to Narinkka hall' if descend else 'Lift to platform'
            dest_y=-15 if descend else 10.335
            turn_to(page,math.atan2(44.48,-65.88)) # based on normal arrow keys; ride checks the settled view.
            settle()
            pg=button(label);pg.wait_for(state='visible')
            pose0=page.evaluate('streetQA.snapshot().pose')
            page.evaluate("""()=>{
              // Observe actual advances exactly once. RAF and Playwright observers can
              // miss render callbacks under GPU load; a fixed distance per sample then
              // looks like a teleport even when the integrated motion is continuous.
              const j=ratikka.metro.journey,original=j.advance,rows=[]
              j.advance=function(dt,...args){
                const result=original.call(this,dt,...args)
                rows.push({...streetQA.snapshot(),dt,clock:this.clock,activeWorld:streetQA.retained()})
                return result
              }
              window.kamppiRide={rows,clock:j.clock,release:()=>{delete j.advance}}
            }""")
            if native_depth:page.evaluate('dir=>window.kamppiDepthDirection=dir','down' if descend else 'up')
            pg.click()
            page.locator('#world').focus()
            if native_depth and descend:
                page.wait_for_function("""()=>{const y=streetQA.snapshot().pose.y;return y>.02&&y<.29}""")
                before=page.evaluate('streetQA.snapshot().pose')
                take('H72153-crossing-original-sea-plane')
                print(json.dumps({'waterCrossingPose':before,'after':page.evaluate('streetQA.snapshot().pose')}),flush=True)
            page.wait_for_function("""([goal,button])=>Math.abs(streetQA.snapshot().pose.y-goal)<.007&&
              [...document.querySelectorAll('[data-do=station-lift]')].some(b=>b.textContent.includes(button))""",
                arg=[dest_y,finish],timeout=52000)
            receipt=page.evaluate('()=>{const r=window.kamppiRide;r.release();return {clock:r.clock,rows:r.rows}}')
            capture=receipt['rows']
            assert len(capture)>135,len(capture)
            old=pose0
            simulated=receipt['clock']
            max_speed=0
            # Independent smoothstep slope bound for a 25.335 m, 18.8 s ride.
            speed_limit=1.5*25.335/18.8
            for row in capture:
                p=row['pose']
                assert row['metro'] and row['station']=='1000102' and not row['loading'] and row['play'],row
                assert math.hypot(p['x']-pose0['x'],p['z']-pose0['z'])<.002
                assert p['bearing']==pose0['bearing'] and p['pitch']==pose0['pitch'],(p,pose0)
                dt=row['dt']
                assert 0<dt<=.330001 and abs(row['clock']-simulated-dt)<.000005,row
                assert all(row['activeWorld'][key] for key in ('stage','scene','city','surfaceCamera','table','roads','separation','fleet','metroService')),row
                assert abs(p['y']-old['y'])<=speed_limit*dt+.00001,(p,old,dt)
                max_speed=max(max_speed,abs(p['y']-old['y'])/dt)
                assert (p['y']-old['y'])*(-1 if descend else 1)>-.002,(p,old)
                simulated=row['clock']
                old=p
            assert abs(old['y']-dest_y)<.007 and abs(old['y']-pose0['y'])>25.3
            take('H72153-open-at-'+('M' if descend else 'E'))
            return {'frames':len(capture),'start':pose0,'end':old,'metres':abs(old['y']-pose0['y']),
                    'seconds':simulated-receipt['clock'],'maxMetresPerSecond':max_speed}
        try:
            page.goto(base+QUERY+('&kamppi-native-depth' if native_depth else ''),wait_until='domcontentloaded')
            require_packaged_revision(page)
            ready(page)
            page.wait_for_function('ratikka.subway?.data.stations.length===16')
            assert page.evaluate("""ratikka.stage.streetAccess.portals.atStation('1000102').map(d=>d.entrance)""")==WEST+[DOOR,'kamppi-narinkka-1']
            page.get_by_role('button',name='Explore on foot').click()
            page.locator('#station').select_option(DOOR)
            page.get_by_role('button',name='Start walking').click()
            page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            page.locator('#load').wait_for(state='hidden')
            page.evaluate(INSTALL,DOOR);page.locator('#world').focus()
            street=phase_receipt(page)
            if native_depth:
                page.evaluate("""async()=>{
                  const K=await import('/metro/kamppi/east-fit.js'),F=await import('/metro/kamppi/east-lift-fit.js')
                  const a=ratikka,s=a.stage,d=s.display,g=s.game
                  if(!s.kamppiEastNativeDepth)throw Error('Fixed archive did not bind native Kamppi D')
                  const east=s.streetAccess.portals.atStation('1000102').find(q=>q.entrance==='n256267084').group
                  const identities=()=>[a.stage,a.game,a.stage.scene,a.stage.city,a.stage.camera,a.game.separation,a.game.roads,
                    a.game.roads?.room,a.stage.fleet,a.stage.life,a.stage.signals,a.stage.table,a.subway.defaultService]
                  const saved=identities(),render=d.render,clear=d.clearDepth,emerge=s.emerge
                  if(saved.some(x=>!x))throw Error('Incomplete native city observer')
                  const stats={phases:{},defaultClears:0,emerges:0,clockMismatch:0,replaced:0,overflow:0}
                  let entered=false
                  function label(){
                    const j=a.metro?.journey,p=j?.person??g.walker
                    if(!j)return entered?'streetReturn':'streetStart'
                    entered=true
                    const [u,y,v]=K.narinkkaLocal([p.x,p.y,p.z])
                    if(!a.subway.nativeKamppiFromD||j.station.id!=='1000102')stats.overflow++
                    const inCar=Math.abs(u-F.eastLiftU)<F.eastLiftHalf+.09&&Math.abs(v-F.eastLiftV)<F.eastLiftDepth+.10
                    if(inCar&&y<K.eastLevel-.16&&y>K.eastPlatform+.16)
                      return window.kamppiDepthDirection==='up'?'H72153up':'H72153down'
                    if(Math.abs(y-K.eastPlatform)<.18)return v>=F.eastLiftFace+1.39?'originalMIsland':'Mlanding'
                    return u>-11?'streetThreshold':'Ehall'
                  }
                  d.render=function(scene,camera){
                    if(a.playing&&camera.isPerspectiveCamera){
                      const key=label(),p=stats.phases[key]??={stage:0,metro:0,foreign:0,actors:0,hidden:0,depth:0}
                      if(scene===s.scene&&camera===s.camera){
                        p.stage++
                        if(d.getRenderTarget()?.depthTexture)p.depth++
                        const mounted=scene.children.find(x=>x.name==='Kamppi D native city depth: original platform and live Metro actors')
                        if(east.parent===s.scene&&east.visible&&mounted?.children.some(q=>q.userData.stationId==='1000102'))p.actors++
                        if([s.fleet.group,s.life.group,s.signals.group].some(x=>!x.visible))p.hidden++
                        if(identities().some((o,i)=>o!==saved[i]))stats.replaced++
                        if(a.metro&&Math.abs(g.clock-a.metro.journey.clock)>1e-6)stats.clockMismatch++
                      }else if(scene===a.metro?.scene)p.metro++
                      else if(!d.getRenderTarget())p.foreign++
                    }
                    return render.call(this,scene,camera)
                  }
                  d.clearDepth=function(...args){if(a.metro&&!d.getRenderTarget())stats.defaultClears++;return clear.apply(this,args)}
                  s.emerge=function(...args){stats.emerges++;return emerge.apply(this,args)}
                  window.kamppiNativeDepthReport=()=>stats
                }""")
            data=page.evaluate("""async()=>{
              const K=await import('/metro/kamppi/east-fit.js'),L=await import('/metro/kamppi/east-lift-fit.js')
              const {eastVestibule:v,eastLevel:E,eastPlatform:M,narinkkaWorld:W}=K
              const {eastLiftU:u,eastLiftFace:F,eastLiftV:V}=L
              const row=(name,point,r=.245,capture=false,observeWorld=false)=>({
                name,point,capture,radius:r,heightTolerance:.26,steerEvery:7.6,observeWorld
              })
              const e=(a,b)=>W([a,E,b]), m=(a,b)=>W([a,M,b])
              const hall=L.eastLiftEWay.slice(0,-1).map(([a,b],i)=>row('real-E-'+i,e(a,b),i<6?.27:.215,i===4||i===7,i===5))
              const paths=[
                row('D-pavement',W([1.61,10.12,v]),.20,true),row('D-threshold',e(-.75,v),.22),
                row('D-entry-corridor',e(-6.49,40.99),.26),
                row('E-public-corridor',e(-20.1,40.87),.28),...hall,
                row('H72153-E-lift-door',L.eastLiftEntry(0),.16,true)
              ]
              const low=[row('M-lift-mouth',L.eastLiftEntry(1),.14),
                row('M-native-island',m(u,F+2.10),.24,true,true)]
              return {paths,low,
                cabinDown:[row('E-sill',e(u,F+.25),.105),row('E-inside-car',L.eastLiftCentre(0),.13,true)],
                cabinUp:[row('M-sill',m(u,F+.25),.105),row('M-inside-car',L.eastLiftCentre(1),.13,true)],
                returnD:[...paths.slice(1).reverse().map(q=>({...q,name:'back-'+q.name,capture:false,observeWorld:false})),
                  row('real-Narinkka-return',W([2.21,10.09,v]),.22,true)]}
            }""")
            a=walk(data['paths'])
            hall=next(row['world'] for row in a if row.get('world'))
            walk(data['cabinDown'])
            down=ride(True)
            on_deck=walk(data['low'])[-1]['world']
            walk([dict(data['low'][0],name='M-back-to-lift',observeWorld=False)])
            walk(data['cabinUp'])
            up=ride(False)
            walk(data['returnD'])
            if native_depth:page.wait_for_function("(window.kamppiNativeDepthReport().phases.streetReturn?.stage??0)>8")
            returned=phase_receipt(page)
            world=require_world_phases(street,hall,on_deck,returned)
            result=page.evaluate("""()=>({seam:streetQA.seam,depth:streetQA.clears.length,
              nativeFrames:streetQA.renderStates.length,hidden:streetQA.renderStates.filter(x=>x.metro&&x.actors.every(v=>!v)).length})""")
            assert not errors,errors
            assert len(result['seam'])==2 and all(s['metres']<.21 and s['angle']<.035 and s['pitch']<.035 for s in result['seam']),result
            assert result['nativeFrames']>5 and not result['hidden'] and not result['depth'],result
            native=page.evaluate('window.kamppiNativeDepthReport?.()??null')
            if native_depth:
                phases=native['phases']
                assert all(phases.get(k,{}).get('stage',0)>8 for k in ('streetStart','streetThreshold','Ehall',
                    'H72153down','Mlanding','originalMIsland','H72153up','streetReturn')),native
                assert all(not any(q[v] for v in ('metro','foreign','hidden')) for q in phases.values()),native
                assert all(v['actors']==v['stage']==v['depth'] for k,v in phases.items() if not k in ('streetStart','streetReturn')),native
                assert not any(native[k] for k in ('defaultClears','emerges','clockMismatch','replaced','overflow')),native
            return dict(world=world,thresholds=result,rides=[down,up],nativeDepth=native)
        except Exception:
            print(json.dumps(dict(last=page.evaluate('window.streetQA?.snapshot()'),nativeDepth=page.evaluate('window.kamppiNativeDepthReport?.()??null'),errors=errors)),flush=True)
            take('failed')
            raise
        finally:
            page.close()

if __name__=='__main__':
    a=ArgumentParser(description=__doc__)
    a.add_argument('base');a.add_argument('--out',type=Path);a.add_argument('--native-depth',action='store_true')
    o=a.parse_args();u=urlparse(o.base)
    assert u.scheme=='http' and u.hostname in ('127.0.0.1','localhost') and not u.path
    if o.out:o.out.mkdir(exist_ok=True,parents=True)
    print(json.dumps(run(o.base,o.out,o.native_depth)),flush=True)
