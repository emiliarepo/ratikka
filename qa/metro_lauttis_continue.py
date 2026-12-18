"""Opt-in proof of a normal Pause/Continue from the native Lauttis B hall."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import re

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk

ap=ArgumentParser(description=__doc__)
ap.add_argument('base')
ap.add_argument('--shots',type=Path,required=True)
args=ap.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
args.shots.mkdir(parents=True,exist_ok=True)
key='n4418310984'
save_key='ratikka.v1.session-lauttis-mall-native-local-proof'
other_keys=['ratikka.v1.session','ratikka.v1.session-east-trunk','ratikka.v1.session-east-trunk-cab-practice']
url=args.base+'/?qa&lauttasaari-street&lauttis-upper-qa&lauttis-continue-qa'
points="""async key=>{
  const {lauttisLink:M}=await import('/metro/west/lauttasaari-street.js')
  const d=ratikka.stage.streetAccess.portals.atStation('1000118').find(d=>d.entrance===key)
  const {point:[x,y,z],outward:o}=d.threshold,at=m=>[x+Math.sin(o)*m,y,z-Math.cos(o)*m]
  const q=(name,point,capture=false,radius=.26)=>({name,point,capture,radius,heightTolerance:.22,steerEvery:3.4})
  const upper=[q('west-front-glass',[-3628.873,y,1093.258]),q('gallery-junction',[-3611.622,y,1097.256]),
    q('short-bank-turn',[-3612.219,y,1099.137])]
  const mid=[q('short-bank-lower-bend',[-3625.89,4.69,1101.397]),q('gallery-second-bend',[-3633.811,4.69,1102.731]),
    q('mall-side-B-hall',[-3638.029,4.69,1108.060]),q('shared-B-ticket-hall',[-3643.848,4.69,1110.701],true)]
  const short=(up)=>{
    const lead=M.lanesC[up?0:M.lanesC.length-1]
    return (up?[-1.17,1.13,M.run*.5,M.run-.92,M.run+1.18]:[M.run+1.18,M.run-.92,M.run*.5,1.13,-1.17])
      .map((s,i)=>q('short-bank-'+(up?'up':'down')+'-'+i,M.xyz(s,lead),false,.23))
  }
  return {
    inside:[q('original-pavement',at(.89)),q('inside-mall-sill',at(-.63)),...upper,...short(false),...mid],
    outside:[...mid.slice(0,-1).reverse(),...short(true),...upper.slice().reverse(),
      q('door-from-inside',at(-.58)),q('ordinary-outside-paving',at(1.7),true)]
  }
}"""
record="""()=>{
  const a=ratikka,s=a.stage,g=a.game,d=s.display,render=d.render,clear=d.clearDepth
  const counts={native:0,metro:0,suppressed:0,foreign:0,depth:0,camera:0,mainDepth:0,reflections:0,reflectionRestored:0}
  const emerge=s.emerge,emergences=[]
  s.emerge=function(options){emergences.push({mode:options.mode,point:{...options.point},time:options.time});return emerge.call(this,options)}
  const actors=[s.fleet.group,s.life.group,s.signals.group],mirrorTexture=s.sky.u.reflection.value
  const track=()=>a.playing&&!a.loading&&!!a.metro?.journey.walking
  let pendingMirror=0,reflectionTarget
  d.render=function(scene,camera){
    if(track()&&camera.isPerspectiveCamera){
      const target=d.getRenderTarget(),allVisible=actors.every(g=>g.visible)
      if(scene!==s.scene)counts.foreign++
      else if(camera===s.camera){
        counts.native++
        if(target?.depthTexture)counts.mainDepth++
        if(!allVisible)counts.suppressed++
        if(s.scene.getObjectByName('Native underground platform and live Metro actors in the city Stage')?.children.length>=5)counts.metro++
        // The player camera may draw into normal HDR, but not into water's
        // reflected resource; all original actors/water must be restored.
        if(target&&target.texture===mirrorTexture||pendingMirror&&(!allVisible||!s.sky.water.visible||target===reflectionTarget))counts.camera++
        else if(pendingMirror)counts.reflectionRestored+=pendingMirror
        pendingMirror=0
      }else if(target&&target.texture===mirrorTexture&&target.width===544&&target.height===312&&
        !s.sky.water.visible&&camera.position.y<s.camera.position.y){
        counts.reflections++;pendingMirror++;reflectionTarget=target
      }else counts.camera++
    }
    return render.call(this,scene,camera)
  }
  d.clearDepth=function(...args){
    if(track()&&!d.getRenderTarget())counts.depth++
    return clear.apply(this,args)
  }
  let first=null
  function frame(){
    const j=a.metro?.journey
    if(!first&&j?.walking&&g.walking&&a.subway.streetSession&&a.playing){
      first={clock:j.clock,streetClock:g.clock,pose:{...j.person},street:{...g.walker}}
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  const gl=d.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  window.coldQA=()=>({counts,emergences,scene:s.scene.uuid,city:s.city===a.stage.city,first,streetClock:g.clock,
    renderer:gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
    clock:a.metro?.journey.clock??null})
}"""
state="""() => {
 const a=ratikka,j=a.metro?.journey,g=a.game
 if(!j?.walking||!g.walker)return null
 return {pose:j.person,street:g.walker,clock:j.clock,streetClock:g.clock,station:j.station.id,scene:a.stage.scene.uuid,
   native:a.subway.nativeLauttaB,streetSession:a.subway.streetSession,entrance:a.subway.lauttisMallDoor?.entrance}
}"""
with chromium() as c:
    page=c.new_page(viewport=dict(width=1280,height=820))
    page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' and any(v in m.text.lower() for v in ('shader','webgl','validate_status')) else None)
    shot=lambda name:page.screenshot(path=args.shots/f'{name}.png',timeout=17000)
    fetch=lambda k:page.evaluate('k=>localStorage.getItem(k)',k)
    page.goto(url,wait_until='domcontentloaded')
    ready(page)
    continue_button=page.get_by_role('button',name=re.compile(r'^Continue(?:\s|$)')).first
    try:
        page.wait_for_function('ratikka.stage.lauttisContinuePilot&&ratikka.subway?.data.stations.length===16')
        page.evaluate('keys=>keys.forEach((k,i)=>localStorage.setItem(k,JSON.stringify({unrelatedSlot:i})))',other_keys)
        sentinels={s:fetch(s) for s in other_keys}
        page.get_by_role('button',name='Explore on foot').click()
        page.locator('#station').select_option(key)
        page.get_by_role('button',name='Start walking').click()
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.locator('#load').wait_for(state='hidden')
        page.locator('#world').focus()
        initial=page.evaluate(INSTALL,key)
        assert not initial['metro'] and initial['offset']>1.3,initial
        physical=page.evaluate(points,key)
        route_walk(page,physical['inside'],shot)
        page.get_by_role('button',name='Pause (Esc)').click()
        page.get_by_role('heading',name='Paused').wait_for()
        old_scene=page.evaluate('ratikka.stage.scene.uuid')
        checkpoint_raw=fetch(save_key)
        cp=json.loads(checkpoint_raw)
        print('SAVE_CLOCK',cp['time'],flush=True)
        assert cp['lauttis']['entrance']==key and abs(cp['person']['y']-4.69)<.08,cp
        assert cp['lauttis']['surface']['time']==cp['time']
        assert {s:fetch(s) for s in other_keys}==sentinels
        page.reload(wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.game.mode==="menu"&&!ratikka.metro&&ratikka.saved?.lauttis')
        page.evaluate(record)
        continue_button.click()
        page.wait_for_function('ratikka.metro?.journey.walking&&!ratikka.loading')
        page.locator('#load').wait_for(state='hidden')
        restored=page.evaluate(state)
        assert restored['pose']==cp['person'] and restored['pose']==restored['street'],(restored,cp)
        assert restored['station']=='1000118' and restored['entrance']==key and restored['native'] and restored['streetSession'],restored
        assert restored['scene']!=old_scene,restored
        now=page.evaluate('coldQA()')
        first=now['first']
        assert first and first['pose']==cp['person']==first['street'],(first,cp)
        assert 0<=first['clock']-cp['time']<=.15 and abs(first['clock']-first['streetClock'])<.051,(first,cp)
        assert restored['clock']>=first['clock'] and abs(restored['clock']-restored['streetClock'])<.05,restored
        expected=dict(mode='walk',time=cp['time'],point=cp['lauttis']['surface']['point'])
        assert now['emergences']==[expected],(now,expected)
        print('FIRST',json.dumps(now),flush=True)
        shot('cold-continued-same-hall')
        page.evaluate(INSTALL,key)
        route_walk(page,physical['outside'],shot)
        measured=page.evaluate('()=>({draw:coldQA(),end:streetQA.snapshot(),seams:streetQA.seam,world:streetQA.retained()})')
        assert not measured['end']['metro'] and measured['end']['offset']>1.3 and len(measured['seams'])==1,measured
        seam=measured['seams'][0]
        assert not seam['inward'] and seam['metres']<.18 and seam['angle']==seam['pitch']==0,measured
        assert all(measured['world'][n] for n in ('stage','scene','city','table','separation','fleet','surfaceCamera','roads','metroService')),measured
        counts=measured['draw']['counts']
        assert 'Metal' in measured['draw']['renderer'],measured
        assert counts['native']>500 and counts['native']==counts['metro']==counts['mainDepth'],measured
        assert counts['reflections']==counts['reflectionRestored'],measured
        assert all(counts[k]==0 for k in ('foreign','suppressed','depth','camera')),measured
        assert measured['draw']['emergences']==[expected] and measured['draw']['scene']==restored['scene'],measured
        # Preserve the failed checkpoint verbatim. Seed it in the new
        # document, since the old page may checkpoint again on pagehide.
        bad={**cp,'person':{**cp['person'],'x':cp['person']['x']+400}}
        print('POSITIVE',json.dumps({'restored':restored,'exit':measured}),flush=True)
        invalid_raw=json.dumps(bad,separators=(',',':'),ensure_ascii=False)
        page.add_init_script(f"localStorage.setItem({json.dumps(save_key)},{json.dumps(invalid_raw)})")
        page.reload(wait_until='domcontentloaded')
        ready(page)
        assert fetch(save_key)==invalid_raw and page.evaluate('ratikka.saved')==bad,'bad save not loaded exactly'
        page.evaluate(record)
        continue_button.click()
        page.get_by_text('This Lauttasaari walk can’t resume here.',exact=False).wait_for()
        page.locator('#load').wait_for(state='hidden')
        assert not page.evaluate('!!ratikka.metro||ratikka.playing||coldQA().emergences.length!==0') and fetch(save_key)==invalid_raw
        assert {s:fetch(s) for s in other_keys}==sentinels and not errors,errors
        print(json.dumps({'restored':restored,'exit':measured,'badSaveUnchanged':True,'otherSlotsUnchanged':True}),flush=True)
    except Exception:
        print(json.dumps(dict(state=page.evaluate(state),errors=errors)),flush=True)
        shot('failure')
        raise
