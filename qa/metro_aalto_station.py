"""QA the installed private 12-stop preview from both street doors and both tracks.

Run with qa/metro_walk.py --hz 15/60 --frames for the full interactive walk.
This browser runner adds boarding/alighting, exact-mesh clearance and front views.
"""
from argparse import ArgumentParser
from pathlib import Path
import gzip
import json

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready
from metro_passage import SETUP

STATION = "2000102"
DOORS = ["n4050038154", "n4104851062"]

SERVICE_QA = """async ([hz,door])=>{
  const a=ratikka,{stage,subway}=a,station='2000102'
  const {stationFrame}=await import('/metro/stations/frame.js')
  const {M300_DOORS}=await import('/metro/m300/index.js')
  const s=subway.data.stations.find(r=>r.id===station),frame=stationFrame(s)
  const [east,west]=subway.service.routes
  const i=east.stations.findIndex(r=>r.id===station),k=west.stations.findIndex(r=>r.id===station)
  if(i!==0||k!==west.stations.length-1||k!==11)throw Error('Use the exact twelve-stop preview')
  subway.begin({mode:'walk',direction:0,index:i,time:43200})
  const j=a.metro.journey
  // Put the walker at the platform landing selected by the user. We
  // start at the platform here, not by jumping over a logged entry failure.
  j.start({mode:'walk',direction:0,index:i,time:43200,entrance:door})
  if(!j.wait(0))throw Error('No scheduled eastbound train')
  for(let n=0;n<18*hz&&!j.canBoard();n++)j.advance(1/hz,{})
  if(!j.board()||j.direction!==0||j.train?.stop!==i)throw Error('Aalto east boarding failed')
  if(!j.alight()||j.nearerTrack()!==0)throw Error('Aalto east alighting failed')

  j.start({mode:'ride',direction:1,index:k-1,time:43200})
  for(let n=0;n<260*hz;n++){
    if(j.train?.stop===k&&j.train.doors>.94)break
    j.advance(1/hz,{})
  }
  if(j.train?.stop!==k||j.train.doors<=.94||!j.alight()||j.nearerTrack()!==1)
    throw Error('Aalto west arrival has wrong doors, platform, or stop')
  if(j.canBoard())throw Error('Cannot continue past the west end of the preview')

  // All 24 door spots, including the westbound alighting-only train,
  // align with the island and have clear real player movement.
  const clearance=[]
  for(const [route,index] of [[east,i],[west,k]]){
    const end=route.stops[index],side=end.side==='left'?1:-1
    for(const d of M300_DOORS){
      const p=route.pose(end.s+d)
      const place={...j.person,x:p.x+p.tz*side*2.86,z:p.z-p.tx*side*2.86}
      if(!j.move(place,0,0))throw Error('No walkable door pad '+route.id+' / '+d)
      const [x,,z]=frame.local([place.x,place.y,place.z])
      if((z>0)!==(route.id===0))throw Error('Wrong side '+route.id+' / '+d)
      clearance.push(frame.half(x)-Math.abs(z))
    }
  }
  const point=subway.points.find(p=>p.entrance===door)
  const replacement=stage.city.replacements.has('bhsy101769295F')
  if(!replacement)throw Error('Tietotie old shell still rendered over the entrance')
  // Only test the actual approach centreline. We do not invent nonpublic
  // doors, lift controls or a shortcut between the street halls.
  const surfaces=[]
  let height=point.y
  await stage.city.prepare(point)
  const sin=Math.sin(point.bearing),cos=Math.cos(point.bearing)
  for(let d=0;d<4.4;d+=.3) {
    const p=stage.city.ground.surface(point.x+sin*d,point.z-cos*d)
    if(!p||p.blocked||p.kind!=='setts'||Math.abs(p.y-height)>.075)
      throw Error('Discontinuous paved street '+door+' at '+d+' '+JSON.stringify(p))
    height=p.y
    surfaces.push(p.kind)
  }
  a.subway.end()
  return {hz,door,sampleCount:clearance.length,
          span:Math.round(frame.length*100)/100,minInset:Math.min(...clearance),
          street:[...new Set(surfaces)]}
}"""

def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--web", type=Path, default=ROOT/"web")
    parser.add_argument("--out", type=Path, default=OUT/"aalto-station")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    pack = json.loads(gzip.decompress((args.web/"city/metro.rc").read_bytes()))
    assert len(pack["stations"]) == 12 and pack["stations"][0]["id"] == STATION
    with serve(args.web) as host, chromium() as client:
        page = client.new_page(viewport={"width": 1366, "height": 768})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(host+"/?qa", wait_until="domcontentloaded")
        ready(page)
        page.wait_for_function("!!ratikka.subway")
        for door in DOORS:
            for hz in (15, 60):
                print(page.evaluate(SERVICE_QA, [hz,door]), flush=True)
            page.evaluate("""async door=>{
              const a=ratikka,p=a.subway.points.find(p=>p.entrance===door)
              await a.start({mode:'walk',key:p.key,time:43200,point:{...p,
                x:p.x+7.5*Math.sin(p.bearing),z:p.z-7.5*Math.cos(p.bearing),bearing:p.bearing+Math.PI}})
            }""",door)
            page.wait_for_function("ratikka.playing&&ratikka.game.walking&&!ratikka.loading")
            page.wait_for_function("document.getElementById('load').hidden")
            page.screenshot(path=args.out/f"{door}-front.png")
        assert not errors, errors
        page.close()
        page = client.new_page()
        page.route(host+"/", lambda route: route.fulfill(content_type="text/html", body=
            '<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js"}}</script>'))
        page.goto(host+"/")
        setup = SETUP.replace("const paths = stations.flatMap",
                              "const paths = stations.filter(s=>s.id==='2000102').flatMap")
        assert page.evaluate(setup, pack) == 2
        for quality in ("light","high"):
            for i in range(2):
                result = page.evaluate("a=>check(a)", dict(index=i, quality=quality))
                print(quality, result, flush=True)
                assert result["clearance"] >= 2.5


if __name__ == "__main__":
    main()
