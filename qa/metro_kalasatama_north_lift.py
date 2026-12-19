"""Ordinary Explore through a real Kalasatama A lift; south includes the round trip."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk, phase_receipt
from metro_combined_pilots import JOINED_QUERY, require_packaged_revision, verify_combined_registry

p = ArgumentParser(description=__doc__)
p.add_argument("base")
p.add_argument("--quality", type=int, default=2)
p.add_argument("--joined-pilots", action="store_true")
p.add_argument("--south", action="store_true")
a = p.parse_args()
assert urlparse(a.base).hostname in ("localhost", "127.0.0.1", "::1")
bank = "south" if a.south else "north"
door_id = "n1721173720" if a.south else "n1110673069"
folder = Path(f".local/captures/kala-{bank}-lift")
folder.mkdir(parents=True, exist_ok=True)
revision = "94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7"

with chromium() as c:
    pg = c.new_page(viewport={"width": 1320, "height": 820})
    pg.set_default_timeout(46000)
    errors, req, packs = [], [], set()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if "Shader Error" in m.text else None)
    pg.on("response", lambda r: req.append((r.status, r.url)) if r.status >= 400 else
          packs.add(r.url.split("/city/r/")[1].split("/")[0]) if "/city/r/" in r.url else None)
    pg.clock.set_fixed_time(datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc))
    pg.add_init_script(f'localStorage.setItem("ratikka.v1.preferences",JSON.stringify({{quality:{a.quality},muted:true}}));')
    flags = JOINED_QUERY + "&keilaniemi-a-street&itakeskus-a-same-world" if a.joined_pilots else "/?qa&kalasatama-street-a"
    pg.goto(a.base + flags + "&kalasatama-north-lift" + ("&kalasatama-south-lift" if a.south else ""),
            wait_until="domcontentloaded")
    require_packaged_revision(pg)
    ready(pg)
    pg.wait_for_function("ratikka.subway?.data.stations.length===16&&ratikka.stage.streetAccess?.portals.atStation('1000107').length===2")
    registry = verify_combined_registry(pg, joined=True) if a.joined_pilots else None
    if a.joined_pilots:
        assert pg.evaluate("ratikka.stage.itisAPilot&&ratikka.subway.fitKeilaA")
        assert pg.evaluate("ratikka.stage.streetAccess.portals.componentsAt('1000107')[0].contact.advanceSupport!==undefined")
    pg.get_by_role("button", name="Explore on foot").click()
    pg.locator("#station").select_option(door_id)
    pg.get_by_role("button", name="Start walking").click()
    pg.wait_for_function("ratikka.playing&&ratikka.game.walking&&!ratikka.loading")
    pg.locator("#world").focus()
    start = pg.evaluate(INSTALL, door_id)
    assert not start["metro"] and start["offset"] > 1.3
    outside = phase_receipt(pg)

    data = pg.evaluate('''async south=>{
      const {kalaADoors:D,kalaWorld:W,kalaLocal:L,kalaGround:G,kalaSouthDeck:T}=await import('/metro/kalasatama/street-a.js')
      const {kalaNorthLift,kalaSouthLift}=await import('/metro/kalasatama/north-lift.js')
      const {u,v,door}=south?kalaSouthLift:kalaNorthLift
      const [s,y,d]=L(D[south?1:0].point)
      const q=(name,x,y,z,radius=.185,capture=false)=>({name,point:W([x,y,z]),radius,capture,heightTolerance:.15,steerEvery:1.55})
      const board=(y)=>[q('lift-sill',door-.084,y,v,.096),
        q('green-lit-door',door+.31,y,v,.11),q('inside-glazed-cabin',u,y,v,.12,true)]
      const approach=south?[
        q('actual-A-south-sidewalk',s+.90,y,d,.19),q('A-south-jamb',s-.62,y,d,.19),
        q('south-street-hall',-24.44,G,d,.22),q('south-ground-aisle',-24.46,G,-4.07,.16),
        q('south-west-facing-ground-call',door-.69,G,v,.13,true)
      ]:[
        q('actual-A-north-sidewalk',s+.90,y,d,.19),q('A-north-jamb',s-.62,y,d,.19),
        q('A-hall',-24.44,G,d,.24),q('real-ground-connection',-24.47,G,-20.11,.19),
        q('side-of-north-bank',-24.58,G,-21.85),q('west-facing-ground-call',-24.86,G,v,.13,true)
      ]
      const deck=south?[
        q('same-west-facing-deck-sill',door-.16,T,v,.09),q('south-upper-lobby',-24.51,T,v,.105),
        q('actual-west-then-south-turn',-24.46,T,-3.48,.103),
        q('south-station-mouth',-24.45,T,-5.91,.13),q('actual-pavement-of-H0027',-24.45,T,-7.22,.20),
        q('walk-the-existing-native-eastbound-deck',-18.66,T,-7.80,.31,true)
      ]:[
        q('same-west-facing-deck-sill',door-.17,T,v,.11),q('north-deck-stair-turn',-24.72,T,-23.05,.13),
        q('north-station-mouth',-24.62,T,-21.98,.18),q('actual-pavement-of-H0026',-24.53,T,-20.27,.23),
        q('walk-the-existing-native-westbound-deck',-18.66,T,-20.31,.31,true)
      ]
      const returnCar=[...deck.slice(0,-1).reverse(),...board(T).slice(1)]
      const returnStreet=[q('lower-lift-sill',door-.115,G,v,.09),...approach.slice().reverse(),
        q('out-on-original-A-south-pavement',s+2.01,y,d,.23,true)]
      return {approach,board:board(G),deck,returnCar,returnStreet,
        scene:ratikka.stage.scene.uuid,quality:ratikka.settings.quality,
        optics:ratikka.stage.optics.supported&&ratikka.settings.optics!==false,
        renderer:(()=>{const gl=ratikka.stage.display.getContext(),id=gl.getExtension('WEBGL_debug_renderer_info')
          return gl.getParameter(id?id.UNMASKED_RENDERER_WEBGL:gl.RENDERER)})(),
        T,G}
    }''', a.south)
    assert data["quality"] == a.quality
    if a.quality==2: assert data["optics"], data

    pg.evaluate('''()=>{
      const a=ratikka,s=a.stage,d=s.display,draw=d.render,clear=d.clearDepth
      const log=window.liftTrace={sample:[],native:0,actors:0,metroNested:0,other:0,clear:0,riding:false}
      d.render=function(scene,camera){
        if(scene===a.metro?.scene&&camera===a.metro.camera)log.other++
        if(scene===s.scene&&camera===s.camera){
          log.native++
          if([s.fleet.group,s.life.group,s.signals.group].every(g=>g.visible))log.actors++
          if(s.scene.getObjectByName('Metro actors in the shared city depth pass'))log.metroNested++
        }
        return draw.call(this,scene,camera)
      }
      d.clearDepth=function(...args){if(!d.getRenderTarget()&&a.playing&&!a.loading)log.clear++;return clear.apply(this,args)}
      function frame(){
        if(log.riding)log.sample.push(streetQA.snapshot())
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }''')

    def shot(label):
        pg.screenshot(path=folder / (label + ".png"), timeout=27000)

    def walk(points):
        return route_walk(pg, points, shot)

    def action(label):
        return pg.locator("#metro-actions button[data-do='station-lift']").filter(has_text=label)

    def stop_before_press():
        # Ordinary walking decelerates after releasing W. Verify the player
        # has actually stopped before measuring movement from the lift.
        pg.evaluate("delete window.stopBeforeLift")
        pg.wait_for_function("""()=>{
          const {x,z,bearing,pitch}=streetQA.snapshot().pose
          const p=[x,z,bearing,pitch].join()
          const before=window.stopBeforeLift
          window.stopBeforeLift={p,count:before?.p===p?before.count+1:0}
          return window.stopBeforeLift.count>=10
        }""")

    try:
        travelled = len(walk(data["approach"]))
        at_call = phase_receipt(pg)
        action(f"Call {bank} lift").wait_for(state="visible")
        pg.wait_for_timeout(300)
        before = pg.evaluate("streetQA.snapshot().pose")
        pg.keyboard.press("e")
        pg.wait_for_function("hint=>document.getElementById('metro-hint').textContent.includes(hint)",
                             arg=f"{bank.title()} lift · enter the cabin")
        waiting = pg.evaluate("streetQA.snapshot().pose")
        assert sum((before[k] - waiting[k]) ** 2 for k in ("x", "y", "z")) < .004, (before, waiting)
        travelled += len(walk(data["board"]))
        in_car = phase_receipt(pg)
        ride = action("Lift to eastbound platform" if a.south else "Lift to westbound platform")
        ride.wait_for(state="visible")
        stop_before_press()
        pg.evaluate("liftTrace.riding=true")
        ride.click()
        pg.locator("#world").focus()
        pg.wait_for_function("goal=>Math.abs(streetQA.snapshot().pose.y-goal)<.004&&document.querySelector('[data-do=station-lift]')", arg=data["T"])
        pg.evaluate("liftTrace.riding=false")
        shot("reached-13m-in-real-moving-cabin")
        travelled += len(walk(data["deck"]))
        result = pg.evaluate('''()=>{
          const j=ratikka.metro.journey
          return {s:streetQA.snapshot(),seams:streetQA.seam,retained:streetQA.retained(),scene:ratikka.stage.scene.uuid,
            log:liftTrace,stop:j.route.stops[j.index()].code,direction:j.direction,
            stopId:ratikka.subway.data.directions.find(d=>d.id===j.direction).stops.find(s=>s.station==='1000107').stopId,
            departure:j.next()?.trip.fi}
        }''')
        platform = phase_receipt(pg)
        phases = [outside, at_call, in_car, platform]
        assert not outside['state']['metro'] and all(x['state']['metro'] for x in phases[1:]), phases
        assert all(x['scene']==outside['scene'] for x in phases), phases
        assert all(x['retained'][k] for x in phases
                   for k in ('stage','city','scene','surfaceCamera','roads','table','fleet','separation','metroService')),phases
        assert all(b['activeClock']>=a['activeClock']-.03 for a,b in zip(phases,phases[1:])),phases
        assert platform['activeClock']>outside['activeClock'], phases
        trace = result["log"]
        rows = trace.pop("sample")
        poses = [row["pose"] for row in rows]
        assert len(rows) > 70 and all(r["metro"] and not r["loading"] and r["play"] for r in rows), len(rows)
        rises = [q["y"]-p["y"] for p,q in zip(poses,poses[1:])]
        assert min(rises) >= -1e-8 and max(rises) < .21, (min(rises),max(rises))
        assert poses[-1]["y"] - poses[0]["y"] > 9.52
        assert all((q["x"],q["z"],q["bearing"],q["pitch"]) ==
                   (poses[0]["x"],poses[0]["z"],poses[0]["bearing"],poses[0]["pitch"]) for q in poses), (poses[0], poses[-1])
        expected = (0, "H0027", "1100601") if a.south else (1, "H0026", "1100602")
        assert result["scene"]==data["scene"] and (result["direction"],result["stop"],result["stopId"])==expected and result["departure"],result
        assert result["s"]["metro"] and result["s"]["play"] and result["retained"]["separation"],result
        assert len(result["seams"])==1 and result["seams"][0]["inward"] and result["seams"][0]["metres"]<.17,result
        assert trace["native"]>70 and trace["native"]==trace["actors"] and trace["metroNested"]>70,trace
        assert trace["other"]==trace["clear"]==0 and not errors and packs=={revision},(trace,errors,packs)
        assert not [r for r in req if not r[1].endswith("/vehicle-mark.json")]
        descent_summary = None
        if a.south:
            travelled += len(walk(data["returnCar"]))
            action("Lift to street hall").wait_for(state="visible")
            stop_before_press()
            pg.evaluate("liftTrace.sample.length=0;liftTrace.riding=true")
            action("Lift to street hall").click()
            pg.locator("#world").focus()
            pg.wait_for_function("goal=>Math.abs(streetQA.snapshot().pose.y-goal)<.004&&document.querySelector('[data-do=station-lift]')",
                                 arg=data["G"])
            pg.evaluate("liftTrace.riding=false")
            descent = pg.evaluate("liftTrace.sample.splice(0)")
            assert len(descent)>70 and all(r["metro"] and not r["loading"] and r["play"] for r in descent)
            lower = [r["pose"] for r in descent]
            drops = [u["y"]-v["y"] for u,v in zip(lower,lower[1:])]
            assert min(drops)>=-1e-8 and max(drops)<.21
            assert lower[0]["y"]-lower[-1]["y"]>9.52
            assert all((r["x"],r["z"],r["bearing"],r["pitch"]) ==
                       (lower[0]["x"],lower[0]["z"],lower[0]["bearing"],lower[0]["pitch"]) for r in lower)
            travelled += len(walk(data["returnStreet"]))
            end = phase_receipt(pg)
            phases.append(end)
            assert not end["state"]["metro"] and end["scene"]==outside["scene"] and end["activeClock"]>platform["activeClock"],end
            assert all(end["retained"][k] for k in ('stage','city','scene','surfaceCamera','roads','table','fleet','separation','metroService')),end
            after = pg.evaluate("({seams:streetQA.seam,native:liftTrace.native,actors:liftTrace.actors,metro:liftTrace.metroNested,other:liftTrace.other,clear:liftTrace.clear})")
            assert len(after["seams"])==2 and not after["seams"][-1]["inward"] and after["seams"][-1]["metres"]<.17,after
            assert all(s["angle"] == s["pitch"] == 0 for s in after["seams"]),after
            assert after["native"]==after["actors"] and after["metro"]>70 and after["clear"]==after["other"]==0,after
            assert not errors and packs=={revision} and not [r for r in req if not r[1].endswith("/vehicle-mark.json")]
            descent_summary = dict(poses=len(lower), max_drop=max(drops), **after)
        print("PASS",json.dumps(dict(result=result,browser=data["renderer"],optics=data["optics"],poses=len(rows),max_y_sample=max(rises),
              stairs_used=False,descent=descent_summary,checkpoints=travelled,archive=revision,asset_errors=req,registry=registry,worldPhases=phases)),flush=True)
    except Exception:
        print("failure",pg.evaluate("streetQA.snapshot()"),errors,req,flush=True)
        shot("failed")
        raise
