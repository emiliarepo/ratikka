"""Replay the western metro street returns with each private pack."""
from base64 import b64decode

from browser import ROOT, OUT, chromium, serve
from routebook import TAKE


WALK = """async ([id,hz])=>{
  const app=ratikka,{stage,game,subway}=app
  const p=subway.points.find(p=>p.entrance===id)
  const {x,y,z,bearing,key}=p
  const time=hz===15?43200:81000
  await app.start({mode:'walk',point:p,key,time})
  const w=game.walker,delta=()=>Math.hypot(w.x-x,w.z-z)
  const sign=stage.scene.getObjectByName(id)
  const entry=document.querySelector('#enter-metro')
  const station=subway.data.stations.find(s=>s.id===p.station)
  const atDoor=()=>!entry.hidden&&entry.textContent.includes(station.fi+' · '+p.label)
  const frames={}
  function snap(name){
    stage.lens.reset()
    subway.surface()
    stage.frame(0,{})
    if(stage.gl.isContextLost()||stage.gl.getError()||stage.city.failed.size||!sign.visible)
      throw Error('Street render failed '+id)
    frames[name]=document.querySelector('#world').toDataURL().split(',')[1]
  }
  function check(){
    const a=stage.city.ground.surface(w.x,w.z)
    if(a.blocked||!['granite','setts','pavement','asphalt pavement'].includes(a.kind))
      throw Error(id+' unsafe approach '+JSON.stringify(a))
  }
  function walk(){
    for(let i=0;i<6*hz;i++){
      game.advance(1/hz,{forward:1})
      check()
    }
  }
  check()
  if(delta()>.001||Math.abs(w.y-y)>.001||w.bearing!==bearing||game.clock!==time)
    throw Error(id+' displaced spawn '+JSON.stringify(w))
  snap('exit')
  if(!atDoor())throw Error('Missing street entry '+id)
  walk()
  const distance=delta()
  w.bearing+=Math.PI
  w.pitch=.15
  snap('walk')
  if(distance<10.3||!entry.hidden)throw Error(id+' short walk '+distance)
  walk()
  subway.surface()
  const drift=delta()
  if(drift>.25||!atDoor())throw Error(id+' missed return '+drift)
  const normal=-sign.rotation.y
  game.start({mode:'walk',key,time,point:{x:sign.position.x+7*Math.sin(normal),
    z:sign.position.z-7*Math.cos(normal),bearing:normal+Math.PI,pitch:.23}})
  snap('front')
  return {frames,distance,drift}
}"""


def exercise(browser, url, pack, quality):
    out = OUT / "metro-west-streets" / pack / ("high" if quality else "light")
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={"width": 960, "height": 540})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("localStorage.setItem('ratikka.v1.preferences'," +
                         "JSON.stringify({muted:true,quality:%d,season:'summer',weather:'clouds',fov:66}))" % quality)
    page.route("**/city/metro.rc", lambda route: route.fulfill(path=ROOT / ".local" / ("metro-"+pack) / "metro.rc"))
    page.goto(url + "/?qa")
    page.wait_for_function("window.__ratikkaSmoke?.startsWith('PASS')&&ratikka.subway", timeout=90000)
    page.evaluate("ratikka.frame=()=>{}")
    assert page.evaluate("ratikka.settings.quality") == quality
    ids = page.evaluate("ratikka.subway.points.filter(p=>['1000118','1000119'].includes(p.station)).map(p=>p.entrance)")
    assert len(ids) == (3 if pack == "koivusaari" else 2)
    for entrance in ids:
        for hz in (15, 60):
            result = page.evaluate(WALK, [entrance, hz])
            for name, pixels in result.pop("frames").items():
                (out / f"{entrance}-{hz}-{name}.png").write_bytes(b64decode(pixels))
            print(pack, quality, entrance, hz, result, flush=True)
            assert not errors, errors
    for key in ("12-0", "12-1"):
        poses = []
        for hz in (15, 60):
            shot = [key, 100, 0, 0, 0, 0, 0, 66, 12]
            result = page.evaluate(TAKE, [shot, "clouds", "summer", "cab", quality, hz])
            (out / f"{key}-{hz}.png").write_bytes(b64decode(result.pop("pixels")))
            poses.append(tuple(result[k] for k in ("x", "y", "z")))
            assert not errors, errors
        assert poses[0] == poses[1], poses
        print(pack, quality, key, poses[0], flush=True)
    page.close()


if __name__ == "__main__":
    with serve(ROOT / "web") as host, chromium() as client:
        for name in ("koivusaari", "lauttasaari"):
            for tier in (2, 0):
                exercise(client, host, name, tier)
