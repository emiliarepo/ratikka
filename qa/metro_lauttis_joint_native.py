"""Ordinary Otavantie lift → original island → Mall West + separate real East sill."""
from argparse import ArgumentParser
from ast import Assign, Name, literal_eval, parse
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk

ap=ArgumentParser(description=__doc__)
ap.add_argument('base')
ap.add_argument('--shots',type=Path,required=True)
args=ap.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
args.shots.mkdir(parents=True,exist_ok=True)
direct,west,east='n4709018766','n4418310984','n3407718427'
url=args.base+'/?qa&lauttasaari-street&lauttis-joint-b-qa&lauttis-continue-qa'

def existing_fixture(file,name):
    # Use the exact physical routes/observer from the two separately verified
    # fixtures, without executing their own CLI or opening another browser.
    body=parse(Path(__file__).with_name(file).read_text()).body
    return next(literal_eval(n.value) for n in body if isinstance(n,Assign) and
                any(isinstance(t,Name) and t.id==name for t in n.targets))

lift_file='metro_lauttasaari_incline.py'
lift_route=existing_fixture(lift_file,'ROUTE')
mall_route=existing_fixture('metro_lauttis_native.py','route_js')
# Preserve the proven carrier displacement/clock observer, but identify
# the exact camera and HDR depth target of each real onscreen draw. Water's
# known reflection is the only offscreen perspective camera permitted.
observe=existing_fixture(lift_file,'RECORD').replace(
    'const logs={};',"""const logs={};let reflected=null,reflectionRow=null,emergeCount=0
  const emerge=s.emerge
  s.emerge=function(...args){emergeCount++;return emerge.apply(this,args)}
  const mirror=s.sky.u.reflection.value;""").replace(
    'hidden:0,rail:0','hidden:0,rail:0,hdr:0,reflection:0,restored:0').replace(
    'if(a.loading)loading++',"if(a.loading||!document.querySelector('#load').hidden)loading++").replace(
    """if(scene===s.scene){
        q.stage++
        if(actors.some(x=>!x.visible))q.hidden++
        if(scene.getObjectByName('Native underground platform and live Metro actors in the city Stage')?.children.length>=5)q.rail++
      }else if(scene===a.metro?.scene)q.metro++
      else if(!d.getRenderTarget())q.wrong++""",
    """const target=d.getRenderTarget()
      if(scene===a.metro?.scene)q.metro++
      else if(scene!==s.scene)q.wrong++
      else if(camera===s.camera){
        q.stage++
        if(target?.depthTexture&&target.texture!==mirror)q.hdr++
        if(actors.some(x=>!x.visible))q.hidden++
        if(reflected){
          if(target===reflected||!s.sky.water.visible||actors.some(x=>!x.visible))q.wrong++
          else reflectionRow.restored++
          reflected=null;reflectionRow=null
        }
        if(scene.getObjectByName('Native underground platform and live Metro actors in the city Stage')?.children.length>=5)q.rail++
      }else if(target?.texture===mirror&&target.width===544&&target.height===312&&
        !s.sky.water.visible&&camera.position.y<s.camera.position.y&&!reflected){
        q.reflection++;reflected=target;reflectionRow=q
      }else q.wrong++""").replace('return {logs,loading,gap,clock,ride,sea:',
                                      'return {logs,loading,gap,clock,ride,emergeCount,sea:')
assert all(marker in observe for marker in ('q.hdr++','q.reflection++','emergeCount,sea:'))


slot_guards={f'ratikka.v1.{k}':json.dumps({'initialTestValue':k}) for k in (
    'session','session-east-trunk','session-east-trunk-cab-practice',
    'session-lauttis-mall-native-local-proof','session-kalasatama-a-native-local-proof')}
init=f"""(() => {{
 const oldGet=Storage.prototype.getItem,oldSet=Storage.prototype.setItem,oldRemove=Storage.prototype.removeItem
 const fixtures={json.dumps(slot_guards)}
 for(const [k,v] of Object.entries(fixtures))oldSet.call(localStorage,k,v)
 oldSet.call(localStorage,'ratikka.v1.preferences',JSON.stringify({{quality:1,muted:true}}))
 const audit={{reads:[],writes:[]}},slot=k=>String(k).startsWith('ratikka.v1.session')
 Storage.prototype.getItem=function(k){{if(this===localStorage&&slot(k))audit.reads.push(k);return oldGet.call(this,k)}}
 Storage.prototype.setItem=function(k,v){{if(this===localStorage&&slot(k))audit.writes.push(k);return oldSet.call(this,k,v)}}
 Storage.prototype.removeItem=function(k){{if(this===localStorage&&slot(k))audit.writes.push(k);return oldRemove.call(this,k)}}
 window.saveAudit=()=>({{...audit,values:Object.fromEntries(Object.keys(fixtures).map(k=>[k,oldGet.call(localStorage,k)]))}})
}})()"""

mount="""keys=>{
 const a=ratikka,s=a.stage,doors=s.streetAccess.portals.atStation('1000118')
 if(!s.lauttisJointPilot)throw Error('Joined pilot missing in the exact Stage')
 const mounted=keys.map(k=>doors.find(d=>d.entrance===k)),owner=mounted[0]
 if(!owner||!mounted.every(d=>d?.group===owner.group&&d.contact===owner.contact)||
    !owner.contact.advanceCarrier||doors.filter(d=>d.group===owner.group).length!==3)throw Error('Wrong original joined room')
 if(!doors.some(d=>d.entrance==='n4169114696'&&d.group!==owner.group))throw Error('Gyldenintie A must stay independent')
 const gl=owner.seaCut()
 return {doors:mounted.map(d=>d.entrance),directSea:gl.includes('vec2 bLift'),bankSea:gl.includes('vec2 bBank'),
    surface:a.game.mode==='menu',noSave:!a.saved&&!a.savedLegacyCab&&!a.savedCabPractice}
}"""

cape="""key=>{
 const p=ratikka.game.walker,d=ratikka.stage.streetAccess.portals.atStation('1000118').find(d=>d.entrance===key)
 const {point:[x,y,z],outward:o}=d.threshold
 return {offset:(p.x-x)*Math.sin(o)-(p.z-z)*Math.cos(o),shared:!ratikka.metro}
}"""

def verify_storage(page):
    state=page.evaluate('saveAudit()')
    assert state==dict(reads=[],writes=[],values=slot_guards),state

def start(page,key):
    page.goto(url,wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('ratikka.stage.lauttisJointPilot&&ratikka.subway?.data.stations.length===16')
    entry=page.evaluate(mount,[direct,west,east])
    assert entry==dict(doors=[direct,west,east],directSea=True,bankSea=True,surface=True,noSave=True),entry
    assert page.locator('[data-do="continue"],[data-do="continue-cab"],[data-do="continue-legacy-cab"]').count()==0
    verify_storage(page)
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(key)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    page.locator('#world').focus()
    initial=page.evaluate(INSTALL,key)
    assert not initial['metro'] and initial['offset']>1.3,initial
    page.evaluate(observe)
    return phase_receipt(page)

def track(page,tag):
    page.evaluate('p=>inclineProof.set(p)',tag)

def draw_proof(page,phases):
    report=page.evaluate('inclineProof.report()')
    assert 'Metal' in report['renderer'] and report['stage'] and report['roads'] and report['service'],report
    assert all(report['sea'].values()) and report['gap']<.051 and not report['loading'] and not report['emergeCount'],report
    assert all(name in report['logs'] for name in phases),report['logs']
    for name,row in report['logs'].items():
        assert row['stage']>1 and row['stage']==row['rail']==row['hdr'] and row['reflection']==row['restored'] and not any(row[k] for k in ('metro','wrong','clear','hidden')),(name,row)
    return report

def browser(c):
    page=c.new_page(viewport=dict(width=1280,height=820))
    page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script(init)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' and any(v in m.text.lower() for v in ('shader','webgl','validate_status')) else None)
    return page,errors

with chromium() as c:
    p,errors=browser(c)
    shot=lambda n:p.screenshot(path=args.shots/f'{n}.png',timeout=17000)
    try:
        before=start(p,direct)
        lift=p.evaluate(lift_route)
        mall=p.evaluate(mall_route,west)
        sea_eye=p.evaluate("""async()=>{const {otavantieMain:B}=await import('/metro/west/lauttasaari-street.js')
          let lo=0,hi=B.run;const d=B.lanesC[0]
          for(let i=0;i<30;i++){const j=(lo+hi)/2;if(B.xyz(j,d)[1]<-1.63)lo=j;else hi=j}
          return {name:'mall-bank-eye-sea-plane',point:B.xyz((lo+hi)/2,d),radius:.21,capture:true,steerEvery:2.8,heightTolerance:.22}}
        """)
        upper=mall['upper']
        upper.insert(next(i for i,row in enumerate(upper) if row['name']=='platform-up-3'),sea_eye)
        # In the isolated mall donor this old middle waypoint is clear
        # because its lift shutter is absent. The real joined walk must go
        # around the landing shutter when the car is parked below, down
        # the visible side of the same rotunda rather than through it.
        bend=next(i for i,row in enumerate(upper) if row['name']=='B-bank-bend')
        upper[bend:bend+1]=[
            dict(name=name,point=[x,4.69,z],radius=.22,steerEvery=1.75,heightTolerance=.21,capture=i==1)
            for i,(name,x,z) in enumerate((
                ('rotunda-bank-side',-3642.10,1122.80),
                ('past-closed-lift-on-right',-3641.50,1120.125),
                ('rotunda-hall-side',-3642.30,1117.70),
            ))]
        track(p,'direct-upper')
        route_walk(p,lift['upper']+[lift['head']],shot)
        track(p,'descending')
        p.wait_for_function("""()=>{const j=ratikka.metro?.journey,q=j?.person;
          return !!j?.mappedWalk?.contact.interaction?.([q.x,q.y,q.z])?.label?.includes('Inclined lift to') &&
            Math.hypot(j.walkVelocity.x,j.walkVelocity.z)<.0008}""",timeout=6500)
        p.keyboard.press('e')
        p.wait_for_function('ratikka.metro.journey.person.y<4.34',timeout=7500)
        p.wait_for_function('Math.abs(ratikka.metro.journey.person.y)<.5',timeout=63000)
        middle=phase_receipt(p)
        assert all(p.evaluate('inclineProof.seaProof()').values())
        shot('joined-incline-sea-plane')
        p.wait_for_function("""()=>{const j=ratikka.metro.journey,q=j.person;
          return Math.abs(q.y+25)<.018&&!!j.mappedWalk.contact.interaction?.([q.x,q.y,q.z])?.label?.includes('Inclined lift to')}""",timeout=68000)
        track(p,'direct-lower')
        route_walk(p,lift['lower']+[lift['seam'],lift['island']],shot)
        platform=phase_receipt(p)
        assert abs(platform['state']['pose']['y']+25)<.03,platform
        track(p,'mall-bank')
        route_walk(p,upper,shot)
        if not all(p.evaluate('inclineProof.seaProof()').values()):
            raise AssertionError('Combined sea program not linked while moving up the original bank')
        track(p,'west-sill')
        route_walk(p,mall['exit'],shot)
        after=phase_receipt(p)
        phases=require_world_phases(before,middle,platform,after)
        seams=p.evaluate('()=>({rows:streetQA.seam,clears:streetQA.clears})')
        assert [x['inward'] for x in seams['rows']]==[True,False] and not seams['clears'],seams
        assert all(x['metres']<.18 and x['angle']==x['pitch']==0 for x in seams['rows']),seams
        out=p.evaluate(cape,west);assert out['offset']>1.3 and out['shared'],out
        report=draw_proof(p,('direct-upper','descending','direct-lower','mall-bank','west-sill'))
        ride=[x for x in report.pop('ride') if x['phase']=='descending']
        moving=[x for x in ride if x['m']>.001]
        limits={k:max(x[k] for x in ride) for k in ('m','relative','residual','angle','pitch','dt')}
        span=[min(x['y'] for x in ride),max(x['y'] for x in ride)]
        assert len(moving)>200 and span[0]<-24.9 and span[1]>4.57,(limits,span)
        assert all(0<x['dt']<=1/60+1e-12 and abs(x['timing']-x['dt'])<1e-8 and
                   x['m']<=1.6001*x['dt']+1e-9 for x in ride),limits
        assert limits['relative']<1e-8 and limits['residual']<.001 and limits['angle']<.015 and limits['pitch']<.015,limits
        verify_storage(p);assert not errors,errors
        print('SHARED',json.dumps(dict(phases=phases,report=report,seams=seams,moving=len(moving),carrier=limits,span=span,trueWestPavement=out)),flush=True)
    except Exception:
        print('SHARED FAILED',p.evaluate('window.streetQA?.snapshot()'),errors,flush=True)
        shot('shared-failure')
        raise
    finally:
        p.close()
    p,errors=browser(c)
    shot=lambda n:p.screenshot(path=args.shots/f'east-{n}.png',timeout=17000)
    try:
        east_start=start(p,east)
        points=p.evaluate(mall_route,east)
        track(p,'east-sill')
        # The two real entrances only need distinct threshold checks; the
        # shared bank and lift have already been walked on ordinary input.
        route_walk(p,points['street'][:3]+[points['exit'][-2],points['exit'][-1]],shot)
        seams=p.evaluate('()=>({rows:streetQA.seam,clears:streetQA.clears})')
        report=draw_proof(p,('east-sill',));report.pop('ride')
        east_end=phase_receipt(p)
        assert east_start['scene']==east_end['scene'] and east_end['activeClock']>east_start['activeClock'], (east_start,east_end)
        assert all(east_end['retained'][k] for k in ('stage','city','scene','surfaceCamera','roads','table','fleet','separation','metroService')),east_end
        out=p.evaluate(cape,east)
        assert out['offset']>1.3 and out['shared'],out
        assert [x['inward'] for x in seams['rows']]==[True,False] and not seams['clears'],seams
        assert all(x['metres']<.18 and x['angle']==x['pitch']==0 for x in seams['rows']),seams
        # Exercise both real Pause and the harmless persisted page-hide
        # save callback before comparing all unrelated raw sentinels.
        p.get_by_role('button',name='Pause (Esc)').click()
        p.get_by_role('heading',name='Paused').wait_for()
        p.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
        verify_storage(p);assert not errors,errors
        print('PASS',json.dumps(dict(east=out,report=report,seams=seams,unrelatedSlotsUntouched=True,
            checkpointCallbacks=['periodic','doorway','pause','persisted-pagehide'])),flush=True)
    except Exception:
        print('EAST FAILED',p.evaluate('window.streetQA?.snapshot()'),errors,flush=True)
        shot('failure')
        raise
