"""One complete same-world, step-free trip from Porthaninkatu to the native Hakaniemi island."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import require_packaged_revision
from metro_street_threshold import INSTALL, phase_receipt, route_walk, turn_to

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('--native-depth',action='store_true',help='Require exact City Stage render in every measured phase')
parser.add_argument('--out',type=Path,help='Optional private comparison output directory')
args=parser.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
out=args.out or Path('.local/captures/hakaniemi-north-deep-lift'+('-native' if args.native_depth else ''))
out.mkdir(parents=True,exist_ok=True)
with chromium() as browser:
    page=browser.new_page(viewport=dict(width=1320,height=820))
    page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:errors.append(e.text) if e.type=='error' and any(p in e.text.lower() for p in ('shader','useprogram','invalid_operation')) else None)
    query='/?qa&hakaniemi-north&hakaniemi-b-street-lift&hakaniemi-north-deep-lifts'
    if args.native_depth:query+='&hakaniemi-native-depth'
    page.goto(args.base.rstrip('/')+query,wait_until='domcontentloaded')
    require_packaged_revision(page)
    ready(page)
    page.wait_for_function("ratikka.subway?.data.stations.length===16&&typeof ratikka.stage.streetAccess?.portals.atStation('1000105')[0]?.contact.interaction==='function'")
    page.get_by_role('button',name='Explore on foot').click()
    choices=page.locator('#station option').evaluate_all("q=>q.filter(x=>x.textContent.includes('Hakaniemi')&&x.value.startsWith('n')).map(x=>x.value)")
    assert set(choices)=={'n189412266','n10719145719'},choices
    door='n10719145719'
    page.locator('#station').select_option(door)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    page.locator('#world').focus()
    start=page.evaluate(INSTALL,door)
    assert not start['metro'] and start['offset']>1.3,start
    outdoor=phase_receipt(page)
    if args.native_depth:
        page.evaluate("""()=>{
          const a=ratikka,s=a.stage,d=s.display,g=s.game
          if(!s.hakaniemiNativeDepth)throw Error('Actual Stage did not qualify exact native Hakaniemi')
          const north=s.streetAccess.portals.atStation('1000105')[0].group
          const tracked=()=>[a.stage,a.game,a.stage.scene,a.stage.camera,a.stage.city,a.stage.game.separation,
            a.stage.game.roads,a.stage.game.roads?.room,a.stage.table,a.stage.fleet,a.stage.life,a.stage.signals,a.subway.defaultService]
          const initial=tracked(),original=d.render,clear=d.clearDepth,emerge=s.emerge
          if(!a.stage.game.roads||!a.stage.game.roads.room||!a.subway.defaultService)throw Error('Native roads or Metro service witness missing')
          const report={phases:{},clears:0,emerges:0,timeMismatches:0,changedObjects:0,viewport:a.settings.quality}
          const sample=()=>{
            const j=a.metro?.journey,p=j?.person??g.walker
            if(!j)return 'street'
            if(p.y>=4.40)return 'mouth'
            if(p.x>219.26&&p.x<221.01&&p.z>-1280&&p.z<-1277.89&&p.y>.70)return 'streetCar'
            if(p.y>-.12)return 'ticketHall'
            if(p.y>-20.92)return 'deepCar'
            return j.aboveMappedPlatform?'lowerGallery':'originalIsland'
          }
          d.render=function(scene,camera){
            if(a.playing&&camera.isPerspectiveCamera){
              const name=sample()
              const row=report.phases[name]??={original:0,metro:0,foreign:0,actors:0,omitted:0,depth:0}
              if(scene===s.scene&&camera===s.camera){
                row.original++
                if(d.getRenderTarget()?.depthTexture)row.depth++
                const actors=scene.children.find(x=>x.name==='Hakaniemi native city depth: original platform and live Metro actors')
                const room=actors?.children.find(q=>q.userData.stationId==='1000105')
                if(room&&north.parent===s.scene&&north.visible)row.actors++
                if([s.fleet.group,s.life.group,s.signals.group].some(q=>!q.visible))row.omitted++
                if(tracked().some((x,i)=>x!==initial[i]))report.changedObjects++
                if(a.metro&&Math.abs(a.metro.journey.clock-g.clock)>1e-6)report.timeMismatches++
              }else if(scene===a.metro?.scene)row.metro++
              else if(!d.getRenderTarget())row.foreign++
            }
            return original.call(this,scene,camera)
          }
          d.clearDepth=function(...args){if(a.metro&&!d.getRenderTarget())report.clears++;return clear.apply(this,args)}
          s.emerge=function(...args){report.emerges++;return emerge.apply(this,args)}
          window.hakaNativeDepthReport=()=>report
        }""")
    print('start',start,flush=True)
    data=page.evaluate("""()=>{
      const B=ratikka.stage.streetAccess.portals.atStation('1000105').find(d=>d.label==='B')
      let point=d=>[B.threshold.point[0]-d*Math.sin(B.threshold.outward),B.threshold.point[1],
        B.threshold.point[2]+d*Math.cos(B.threshold.outward)]
      const c=(name,point,capture=false,radius=.115,steerEvery=1.5)=>
        ({name,point,capture,radius,steerEvery,heightTolerance:.165})
      return {board:[c('original-B-sill',point(.19)),c('original-B-inside',point(.48)),
        c('flat-vestibule-before-stairs',[217.24,5.92,-1274.37]),c('right-hand-branch',[218.82,5.92,-1275.33]),
        c('B-lift-from-vestibule',[220.166,5.92,-1276.91]),
        c('B-street-lift',[220.1341,5.92,-1278.82])],
        finish:[c('hall-side-opposite-doors',[220.1341,.66,-1280.59]),
        c('same-K1-transfer',[222.406,.66,-1281.75]),
        c('west-deep-lift-door',[222.5427,.66,-1280.50]),
        c('west-deep-lift-cabin',[222.5427,.66,-1279.04])],
        deck:[c('opposite-native-gallery-door',[222.5427,-21,-1277.54]),
        c('lower-transverse-gallery-west',[222.62,-21,-1276.20]),
        c('lower-transverse-gallery-aisle',[224.72,-21,-1276.17]),
        c('extension-aligned-to-original-island',[224.88,-21,-1270.36]),
        c('through-end-wall-opening',[224.89,-21,-1268.58]),
        c('native-floor-beyond-the-added-gallery',[225.04,-21,-1265.96])]}
    }""")
    def shot(name):
        page.screenshot(path=out/(name+'.png'),timeout=14000)
    def ride(a,b,target,reverse,seconds,capture_water=False):
        page.locator('#metro-actions button[data-do=station-lift]').filter(has_text=target).wait_for(state='visible')
        page.wait_for_function("""()=>{
            const p=streetQA.snapshot().pose,k=[p.x,p.y,p.z,p.bearing,p.pitch].join(' ')
            const s=window.DeepStill??(window.DeepStill={k,n:0})
            if(s.k!==k){s.k=k;s.n=0}
            return ++s.n>7
        }""")
        page.evaluate("""()=>{
            window.DeepRide=[];window.DeepRideWatch=true
            function record(){if(!window.DeepRideWatch)return;DeepRide.push(streetQA.snapshot());requestAnimationFrame(record)}
            requestAnimationFrame(record)
        }""")
        page.keyboard.press('e')
        if capture_water:
            page.wait_for_function("""()=>{const y=streetQA.snapshot().pose.y;return y>.05&&y<.28}""")
            at=page.evaluate('streetQA.snapshot().pose')
            shot('deep-car-at-the-water-plane')
            print('Cab water-plane capture foot',at,page.evaluate('streetQA.snapshot().pose'),flush=True)
        page.wait_for_function("""([y,label])=> Math.abs(streetQA.snapshot().pose.y-y)<.005&&
             !!document.querySelector('[data-do=station-lift]')?.textContent.includes(label)""",arg=[b,reverse],timeout=seconds*1000)
        rows=page.evaluate('()=>{window.DeepRideWatch=false;return DeepRide}')
        assert len(rows)>60 and all(r['metro'] and r['station']=='1000105' and not r['loading'] and r['play'] for r in rows)
        first,last=rows[0]['pose'],rows[-1]['pose']
        assert abs(first['y']-a)<.006 and abs(last['y']-b)<.006
        assert all(all(abs(r['pose'][k]-first[k])<.001 for k in ('x','z','bearing','pitch')) for r in rows)
        jump=max(abs(r['pose']['y']-s['pose']['y']) for r,s in zip(rows,rows[1:]))
        assert jump<.18
        return dict(first=first,last=last,maxStep=jump,samples=len(rows))
    try:
        route_walk(page,data['board'],shot)
        upper=ride(5.92,.66,'To ticket hall','Porthaninkatu',22)
        route_walk(page,data['finish'][:-1],shot)
        turn_to(page,3.14159)
        shot('north-two-deep-landing-doors')
        route_walk(page,data['finish'][-1:],shot)
        lower=ride(.66,-21,'To Metro platform','north ticket hall',70,capture_water=args.native_depth)
        route_walk(page,data['deck'][:2],shot)
        turn_to(page,1.57)
        shot('lower-transverse-gallery')
        route_walk(page,data['deck'][2:4],shot)
        assert page.evaluate('ratikka.metro.journey.aboveMappedPlatform&&!ratikka.metro.journey.canBoard()')
        route_walk(page,data['deck'][4:],shot)
        turn_to(page,3.10)
        shot('historic-island-after-deep-gallery')
        r=page.evaluate("""()=>({end:streetQA.snapshot(),seams:streetQA.seam,depth:streetQA.clears.length,
             retained:streetQA.retained(),native:!ratikka.metro.journey.aboveMappedPlatform,
             cityFrames:streetQA.renderStates.length})""")
        assert r['native'] and r['end']['station']=='1000105' and not r['end']['loading']
        assert all(r['retained'][k] for k in ('separation','roads','table','fleet','stage','city','scene','surfaceCamera','metroService')),r
        assert len(r['seams'])==1 and r['seams'][0]['inward'] and r['seams'][0]['metres']<.15 and r['seams'][0]['angle']<.026
        assert not errors and not r['depth'] and r['cityFrames']>5
        native_depth=page.evaluate('window.hakaNativeDepthReport?.()??null')
        if args.native_depth:
            phases=native_depth['phases']
            assert all(phases.get(k,{}).get('original',0)>8 for k in
                ['street','mouth','streetCar','ticketHall','deepCar','lowerGallery','originalIsland']),native_depth
            assert all(not any(p[k] for k in ['metro','foreign','omitted']) for p in phases.values()),native_depth
            assert all(p['actors']==p['original'] and p['depth']>0 for k,p in phases.items() if k!='street'),native_depth
            assert not any(native_depth[k] for k in ['clears','emerges','timeMismatches','changedObjects']),native_depth
        print(json.dumps(dict(outdoor=outdoor,firstPublicCar=upper,westDeepPublicCar=lower,
            layout='B → street car → K1 → west deep car → transverse gallery → same native island',result=r,nativeDepth=native_depth,errors=errors)),flush=True)
    except Exception:
        print('failure',page.evaluate('streetQA.snapshot()'),page.evaluate('window.hakaNativeDepthReport?.()??null'),errors,flush=True)
        shot('failed')
        raise
