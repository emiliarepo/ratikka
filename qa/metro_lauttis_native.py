"""Private ordinary-keyboard walk through Lauttis to its real native Stage island."""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk, phase_receipt, require_world_phases

ap=ArgumentParser(description=__doc__)
ap.add_argument('base')
ap.add_argument('side',choices=('west','east'))
ap.add_argument('--threshold-only',action='store_true')
ap.add_argument('--shots',type=Path,required=True)
args=ap.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
args.shots.mkdir(parents=True,exist_ok=True)
key='n4418310984' if args.side=='west' else 'n3407718427'
route_js="""async key=>{
  const {lauttisLink:M,otavantieMain:B,lauttisUpperEast:e}=await import('/metro/west/lauttasaari-street.js')
  const {stationFrame}=await import('/metro/stations/frame.js')
  const a=ratikka,s=a.stage,station=a.subway.data.stations.find(s=>s.id==='1000118'),f=stationFrame(station)
  const door=s.streetAccess.portals.atStation(station.id).find(d=>d.entrance===key)
  const {point:[x,y,z],outward:o}=door.threshold,at=d=>[x+Math.sin(o)*d,y,z-Math.cos(o)*d]
  const q=(name,point,capture=false,radius=.26)=>({name,point,capture,radius,heightTolerance:.22,steerEvery:3.4})
  const branch=key===e?[q('east-front-glass',[-3590.262,y,1092.837],true),q('east-gallery-bend',[-3608.617,y,1096.916])]:[q('west-front-glass',[-3628.873,y,1093.258],true)]
  const street=[q('original-pavement',at(.89),true),q('inside-mall-sill',at(-.63),true),...branch]
  const through=[q('gallery-junction',[-3611.622,y,1097.256],true),q('short-bank-turn',[-3612.219,y,1099.137])]
  const branchInside=[q('short-bank-lower-bend',[-3625.89,4.69,1101.397]),q('gallery-second-bend',[-3633.811,4.69,1102.731]),
    q('mall-side-B-hall',[-3638.029,4.69,1108.060],true),q('shared-B-ticket-hall',[-3643.848,4.69,1110.701],true)]
  const aroundTower=[q('B-rotunda-east',[-3644.21,4.69,1112.12]),q('B-rotunda-centre',[-3644.04,4.69,1116.15]),
    q('B-bank-bend',[-3643.09,4.69,1121.15])]
  const bank=(m,name,downs,ups)=>direction=>{
    const up=direction==='up',d=m.lanesC[up?0:m.lanesC.length-1]
    return (up?ups:downs).map((s,i)=>q(name+'-'+direction+'-'+i,m.xyz(s,d),i===2,.23))
  }
  const short=bank(M,'mall', [M.run+1.18,M.run-.92,M.run*.5,1.13,-1.17],[-1.17,1.13,M.run*.5,M.run-.92,M.run+1.18])
  const long=bank(B,'platform',[B.run+4.9,B.run+1.27,B.run-1.24,B.run*.5,2,-1.2],[-1.2,2,B.run*.5,B.run-2,B.run+1.27])
  const low=[q('bank-foot',[-3695.884,-25,1146.106]),q('connected-apron',B.xyz(-10.3,0)),q('original-boarding-seam',f.world([f.length-.96,0,0]),true)]
  return {street,common:[...through,...short('down'),...branchInside],
    lower:[...aroundTower,...long('down'),...low,q('original-island',f.world([f.length-5,0,0]),true)],
    upper:[...low.slice().reverse(),...long('up'),...aroundTower.slice().reverse(),...branchInside.slice().reverse(),...short('up'),...through.slice().reverse()],
    exit:[...branch.slice().reverse(),q('door-from-inside',at(-.58)),q('ordinary-outside-paving',at(1.7),true)]}
}"""

record="""()=>{
  const a=ratikka,s=a.stage,g=a.game,d=s.display,oldRender=d.render,oldClear=d.clearDepth
  const group='Native underground platform and live Metro actors in the city Stage'
  const actors=[s.fleet.group,s.life.group,s.signals.group],counts={stage:0,depth:0,foreign:0,reset:0,hidden:0,metroActors:0,loading:0}
  const sea=s.scene.getObjectByName('Itämeri')
  const doors=s.streetAccess.portals.atStation('1000118'),b=doors.find(d=>d.entrance==='n4709018766')
  const component=b&&doors.filter(d=>d.group===b.group)
  if(!b||!b.seaCut?.()||component.length!==3||component.some(d=>d.contact!==b.contact)||b.contact.advanceCarrier)throw Error('Wrong shared B owner')
  d.render=function(scene,camera){
    if(a.metro?.journey.walking&&camera.isPerspectiveCamera){
      if(scene===s.scene){
        counts.stage++
        if(d.getRenderTarget())counts.depth++
        if(actors.some(v=>!v.visible))counts.hidden++
        if(scene.getObjectByName(group)?.children.length>=5)counts.metroActors++
      }else counts.foreign++
    }
    return oldRender.call(this,scene,camera)
  }
  d.clearDepth=function(...v){
    if(a.metro?.journey.walking&&a.playing&&!d.getRenderTarget())counts.reset++
    return oldClear.apply(this,v)
  }
  let stop=false,gap=0
  function watch(){
    if(stop)return
    if(a.metro?.journey.walking){
      if(a.loading||!document.querySelector('#load').hidden)counts.loading++
      gap=Math.max(gap,Math.abs(a.metro.journey.clock-g.clock))
    }
    requestAnimationFrame(watch)
  }
  requestAnimationFrame(watch)
  window.mallQA=()=>{
    stop=true
    const gl=d.getContext(),program=sea&&d.properties.get(sea.material)?.currentProgram?.program
    return {counts,gap,seaLinked:!!program&&gl.getProgramParameter(program,gl.LINK_STATUS),mask:sea?.material.fragmentShader.includes(b.seaCut()),
      renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
  }
}"""

with chromium() as c:
    page=c.new_page(viewport=dict(width=1280,height=820));page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' and any(v in m.text.lower() for v in ('shader','webgl','validate_status')) else None)
    shot=lambda n:page.screenshot(path=args.shots/f'{n}.png',timeout=17000)
    page.goto(args.base+'/?qa&lauttasaari-street&lauttis-upper-qa',wait_until='domcontentloaded')
    try:
        ready(page);page.wait_for_function('ratikka.subway?.data.stations.length===16')
        page.get_by_role('button',name='Explore on foot').click()
        page.locator('#station').select_option(key)
        page.get_by_role('button',name='Start walking').click()
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.locator('#load').wait_for(state='hidden');page.locator('#world').focus()
        initial=page.evaluate(INSTALL,key)
        assert not initial['metro'] and initial['offset']>1.3,initial
        page.evaluate(record)
        points=page.evaluate(route_js,key)
        before=phase_receipt(page)
        route_walk(page,points['street'],shot)
        if not args.threshold_only:
            route_walk(page,points['common'],shot)
            middle=phase_receipt(page)
            route_walk(page,points['lower'],shot)
            platform=phase_receipt(page)
            route_walk(page,points['upper'],shot)
        route_walk(page,points['exit'],shot)
        report=page.evaluate('mallQA()')
        info=page.evaluate('()=>({final:streetQA.snapshot(),crossed:streetQA.seam,retained:streetQA.retained(),clears:streetQA.clears})')
        print(json.dumps(dict(route=key,app=page.locator('meta[name=ratikka-app]').get_attribute('content'),report=report,info=info,errors=errors)),flush=True)
        assert not errors and not info['final']['metro'] and len(info['crossed'])==2 and not info['clears'],(errors,info)
        assert all(s['metres']<.18 and s['angle']<.035 and s['pitch']<.025 for s in info['crossed']),info
        render=report['counts']
        assert 'Metal' in report['renderer'] and report['seaLinked'] and report['mask'] and report['gap']<.051,report
        assert render['stage']>5 and render['depth']>0 and render['metroActors']>5 and not any(render[v] for v in ('foreign','reset','hidden','loading')),report
        if not args.threshold_only:
            require_world_phases(before,middle,platform,phase_receipt(page))
            assert abs(platform['state']['pose']['y']+25)<.03,platform
    except Exception:
        print(json.dumps(dict(state=page.evaluate('window.streetQA?.snapshot()'),errors=errors)),flush=True)
        shot('failure')
        raise
