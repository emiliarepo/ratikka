"""Private normal keyboard/Pause/Continue proof for the existing South lift."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import re

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk, phase_receipt, turn_to
from metro_combined_pilots import require_packaged_revision

p = ArgumentParser(description=__doc__)
p.add_argument("base")
p.add_argument("--shots",type=Path,required=True)
a=p.parse_args()
assert urlparse(a.base).hostname in ("localhost","127.0.0.1","::1")
a.shots.mkdir(parents=True,exist_ok=True)
key="n1721173720"
origin=a.base+"/?qa&kalasatama-street-a&kalasatama-north-lift&kalasatama-south-lift&kalasatama-continue-qa"
slot="ratikka.v1.session-kalasatama-a-native-local-proof"
others=["ratikka.v1.session","ratikka.v1.session-east-trunk","ratikka.v1.session-lauttis-mall-native-local-proof"]
points="""async ()=>{
  const {kalaADoors,kalaLocal:L,kalaWorld:W,kalaGround:G,kalaSouthDeck:T}=await import('/metro/kalasatama/street-a.js')
  const {kalaSouthLift:{u,v,door}}=await import('/metro/kalasatama/north-lift.js')
  const [s,y,d]=L(kalaADoors[1].point)
  const q=(name,x,y,d,radius=.165,capture=false)=>({name,point:W([x,y,d]),radius,capture,heightTolerance:.15,steerEvery:1.55})
  const street=[q('street-south-apron',s+.90,y,d,.19),q('A-south-jamb',s-.62,y,d,.19),
    q('south-ground-hall',-24.44,G,d,.22),q('south-ground-aisle',-24.46,G,-4.07,.16),
    q('south-ground-call',door-.69,G,v,.13)]
  const board=y=>[q('car-sill',door-.084,y,v,.096),q('clear-sliding-leaves',door+.31,y,v,.11),
    q('settle-inside-car',u,y,v,.12)]
  return {street,board:board(G),upper:[q('upper-sill',door-.16,T,v,.09),
    q('upper-checkpoint-on-real-walkway',-24.51,T,v,.105)],upperLook:W([-24.45,T,-6.45]),
    down:board(T),exit:[q('grade-sill',door-.115,G,v,.09),...street.slice().reverse(),
    q('same-south-sidewalk',s+2.01,y,d,.23,true)],G,T}
}"""
monitor="""()=>{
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
        if(s.scene.getObjectByName('Metro actors in the shared city depth pass'))counts.metro++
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
  window.coldKala=()=>({counts,emergences,scene:s.scene.uuid,city:s.city===a.stage.city,first,streetClock:g.clock,
    clock:a.metro?.journey.clock??null})
}"""
state="""()=>{
  const a=ratikka,j=a.metro?.journey
  if(!j?.walking||!a.game.walker)return null
  return {station:j.station.id,pose:j.person,street:a.game.walker,clock:j.clock,
    streetClock:a.game.clock,scene:a.stage.scene.uuid,binding:a.subway.kalaContinueDoor?.entrance,
    shared:a.subway.streetSession}
}"""

with chromium() as c:
    pg=c.new_page(viewport={"width":1320,"height":820})
    pg.set_default_timeout(46000)
    pg.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    pg.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
    errors=[]
    pg.on("pageerror",lambda e:errors.append(str(e)))
    pg.on("console",lambda m:errors.append(m.text) if "Shader Error" in m.text else None)
    shot=lambda name:pg.screenshot(path=a.shots/(name+".png"),timeout=27000)
    fetch=lambda k:pg.evaluate("k=>localStorage.getItem(k)",k)
    def lift(label,y):
        action=pg.locator("#metro-actions button[data-do='station-lift']").filter(has_text=label)
        action.wait_for(state="visible")
        pg.wait_for_timeout(350)
        action.click()
        pg.locator("#world").focus()
        pg.wait_for_function("y=>Math.abs(streetQA.snapshot().pose.y-y)<.003&&document.querySelector('[data-do=station-lift]')",arg=y)
    def walk(paths):return route_walk(pg,paths,shot)
    cont=pg.get_by_role("button",name=re.compile(r"^Continue(?:\s|$)")).first
    try:
        pg.goto(origin,wait_until="domcontentloaded")
        require_packaged_revision(pg)
        ready(pg)
        pg.wait_for_function("ratikka.stage.kalaContinuePilot&&ratikka.subway?.data.stations.length===16")
        pg.evaluate("ks=>ks.forEach((k,i)=>localStorage.setItem(k,JSON.stringify({guard:i})))",others)
        sentinel={k:fetch(k) for k in others}
        pg.get_by_role("button",name="Explore on foot").click()
        pg.locator("#station").select_option(key)
        pg.get_by_role("button",name="Start walking").click()
        pg.wait_for_function("ratikka.playing&&ratikka.game.walking&&!ratikka.loading")
        pg.locator("#world").focus()
        initial=pg.evaluate(INSTALL,key)
        assert not initial["metro"] and initial["offset"]>1.3,initial
        shapes=pg.evaluate(points)
        travelled=len(walk(shapes["street"]))
        pg.keyboard.press("e")
        pg.wait_for_function("document.getElementById('metro-hint').textContent.includes('South lift · enter the cabin')")
        travelled+=len(walk(shapes["board"]))
        lift("Lift to eastbound platform",shapes["T"])
        travelled+=len(walk(shapes["upper"]))
        aim=pg.evaluate("q=>{const p=streetQA.snapshot().pose;return Math.atan2(q[0]-p.x,p.z-q[2])}",shapes["upperLook"])
        turn_to(pg,aim)
        pg.wait_for_timeout(200)
        shot("before-cold-south-upper-lobby")
        pg.get_by_role("button",name="Pause (Esc)").click()
        pg.get_by_role("heading",name="Paused").wait_for()
        old_scene=pg.evaluate("ratikka.stage.scene.uuid")
        saved=json.loads(fetch(slot))
        print("SAVE_CLOCK",saved["time"],flush=True)
        assert saved["kalaA"]["entrance"]==key and saved["mappedCentral"]=="kalasatama-hall-a-both-2",saved
        assert abs(saved["person"]["y"]-shapes["T"])<.02 and abs(saved["kalaA"]["surface"]["point"]["y"]-shapes["G"])<.06,saved
        assert saved["time"]==saved["kalaA"]["surface"]["time"]
        assert {k:fetch(k) for k in others}==sentinel
        pg.reload(wait_until="domcontentloaded")
        require_packaged_revision(pg)
        ready(pg)
        pg.wait_for_function('ratikka.game.mode==="menu"&&!ratikka.metro&&ratikka.saved?.kalaA')
        pg.evaluate(monitor)
        cont.click()
        pg.wait_for_function("ratikka.metro?.journey.walking&&!ratikka.loading")
        pg.locator("#load").wait_for(state="hidden")
        restored=pg.evaluate(state)
        assert restored and restored["pose"]==saved["person"]==restored["street"],(restored,saved)
        assert restored["shared"] and restored["scene"]!=old_scene and restored["binding"]==key,restored
        first=pg.evaluate("coldKala().first")
        assert first and first["pose"]==saved["person"]==first["street"],(first,saved)
        assert 0<=first["clock"]-saved["time"]<=.15 and abs(first["clock"]-first["streetClock"])<.051,(first,saved)
        assert restored["station"]=="1000107" and restored["clock"]>=first["clock"] and abs(restored["clock"]-restored["streetClock"])<.05,restored
        shot("cold-continued-exact-upper-lobby")
        pg.locator("#world").focus()
        upper=pg.evaluate(INSTALL,key)
        assert upper["metro"],upper
        resumed_phase=phase_receipt(pg)
        travelled+=len(walk(shapes["down"]))
        lift("Lift to street hall",shapes["G"])
        travelled+=len(walk(shapes["exit"]))
        result=pg.evaluate("()=>({draw:coldKala(),end:streetQA.snapshot(),seams:streetQA.seam,retained:streetQA.retained()})")
        assert not result["end"]["metro"] and result["draw"]["scene"]==restored["scene"] and result["end"]["offset"]>1.3,result
        assert len(result["seams"])==1 and not result["seams"][0]["inward"] and result["seams"][0]["metres"]<.17,result
        assert result["seams"][0]["angle"]==result["seams"][0]["pitch"]==0,result
        assert all(result["retained"][k] for k in ("stage","scene","city","surfaceCamera","roads","fleet","table","separation","metroService")),result
        counts=result["draw"]["counts"]
        assert counts["native"]>500 and counts["native"]==counts["metro"]==counts["mainDepth"],result
        assert counts["reflections"]>0 and counts["reflections"]==counts["reflectionRestored"],result
        assert all(counts[k]==0 for k in ("foreign","suppressed","depth","camera")),result
        assert result["draw"]["emergences"]==[dict(mode="walk",point=saved["kalaA"]["surface"]["point"],time=saved["time"])],result
        # Keep the bad checkpoint available for a later correct build;
        # trying it must not switch scenes or rescue it to a fake spawn.
        bad={**saved,"person":{**saved["person"],"x":saved["person"]["x"]+400}}
        print("POSITIVE",json.dumps(dict(restored=restored,resumed=resumed_phase,exit=result,checkpoints=travelled)),flush=True)
        raw=json.dumps(bad,separators=(",",":"),ensure_ascii=False)
        # The previous document may save its live outdoor walk on unload.
        # Inject only in the replacement document, before its app reads.
        pg.add_init_script(f"localStorage.setItem({json.dumps(slot)},{json.dumps(raw)})")
        pg.reload(wait_until="domcontentloaded")
        require_packaged_revision(pg)
        ready(pg)
        assert fetch(slot)==raw and pg.evaluate('ratikka.saved')==bad,"bad save not loaded exactly"
        pg.evaluate(monitor)
        cont.click()
        pg.get_by_text("This Kalasatama walk can’t resume here.",exact=False).wait_for()
        pg.locator("#load").wait_for(state="hidden")
        assert not pg.evaluate("!!ratikka.metro||ratikka.playing||coldKala().emergences.length!==0") and fetch(slot)==raw
        assert {k:fetch(k) for k in others}==sentinel and not errors,errors
        print("PASS",json.dumps(dict(restored=restored,resumed=resumed_phase,exit=result,checkpoints=travelled,
              originalScene=old_scene,badSaveUnchanged=True,unrelatedSlotsUnchanged=True)),flush=True)
    except Exception:
        print("FAIL",pg.evaluate(state),errors,flush=True)
        shot("failure")
        raise
