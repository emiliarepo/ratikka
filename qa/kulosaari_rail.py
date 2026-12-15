"""Inspect the optional east extension on the street stage without changing the installed game."""
from base64 import b64decode
import gzip
from io import BytesIO
from PIL import Image, ImageChops, ImageStat
import json
from browser import ROOT, OUT, serve, chromium, hardware
from routebook import TAKE

target = OUT / "kulosaari-rail"
target.mkdir(parents=True, exist_ok=True)
data = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))
directions = [{k: d[k] for k in ("id", "points", "underpass", "bridge", "stops", "bore")}
              for d in data["directions"]]

SETUP = """async data=>{
  const {createM300}=await import('/metro/m300/index.js')
  const {alignment}=await import('/metro/bore/alignment.js')
  const model=createM300()
  ratikka.stage.scene.add(model.group)
  const tracks=data.directions.map(d=>alignment(d,data.stations))
  window.ride=([id,u,view,hz])=>{
    const d=data.directions[id],sign=1-2*id,route=tracks[id]
    const s=d.underpass[id]+sign*u
    const centre=s-(view==='seat'?27.5:42.4)
    for(let i=1;i<=hz;i++)model.update(route,centre+12*(i/hz-1))
    model.saloonLight(Math.max(0,Math.min(1,Math.min(u,Math.abs(d.underpass[1]-d.underpass[0])-u)/10)))
    model.group.visible=view!=='road'
    const p=route.pose(s),q=route.pose(s+1)
    const tx=q.x-p.x,tz=q.z-p.z
    if(view==='road')return {eye:{x:p.x-tz*19,y:p.y+(u>1000?-3:10),z:p.z+tx*19},aim:p}
    if(view==='roof')return {eye:{...p,y:p.y+6},aim:{...route.pose(s+16),y:p.y}}
    const eye=view==='seat'?model.seat():model.cab()
    return {eye,aim:{x:eye.x+eye.tx-(view==='seat'?eye.tz*2:0),y:eye.y-.12,
                     z:eye.z+eye.tz+(view==='seat'?eye.tx*2:0)}}
  }
}"""

CAPTURE = """async ([{eye,aim},hz])=>{
  const s=ratikka.stage
  const dx=aim.x-eye.x,dz=aim.z-eye.z,length=Math.hypot(dx,dz)
  await s.city.prepare({...eye,tx:dx/length,tz:dz/length},()=>{},true)
  s.lens.fly({...eye,pitch:Math.atan2(aim.y-eye.y,length),yaw:Math.atan2(-dx,-dz),fov:70})
  for(let i=0;i<hz/15;i++)s.frame(1/hz,{})
  if(s.gl.getError()||s.city.failed.size)throw Error('Failed scene')
  const {x,y,z}=s.camera.position
  return {x,y,z,pixels:document.querySelector('#world').toDataURL('image/png').split(',')[1]}
}"""

with serve(ROOT / "web") as url, chromium() as client:
    page = client.new_page(viewport=dict(width=800, height=450))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not m.location["url"].endswith("menu.mp3") else None)
    # Pass the pack at the same seam as the optional host.
    page.route("**/metrosilta/index.js", lambda route: route.fulfill(content_type="text/javascript", body="""
        import {createMetrosilta as create} from './index.js?fixture'
        export const createMetrosilta=(root,data)=>create(root,data,true,window.eastTracks)
    """))
    page.add_init_script("window.eastTracks="+json.dumps(directions))
    page.goto(url+"/?qa")
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=90000)
    print(hardware(page)["renderer"], flush=True)
    page.evaluate(SETUP, dict(directions=directions, stations=data["stations"]))
    for i in range(2):
        for view, distances in [
            ("cab", [300]), ("front", [-32, -4, 0, 7, 28, 44, 54, 75, 156, 300, 590, 780, 854, 984, 1104, 1131]),
            ("seat", [-4, 20, 54, 104, 650, 1131]), ("roof", [-25, 68, 160, 780, 1112]),
            ("road", [22, 52, 1131])]:
            for u in distances:
                name = f"{i}_{view}_{u}"
                poses = []
                frames = []
                for hz in (15, 60):
                    fixed = None if view == "cab" else page.evaluate("a=>ride(a)", [i, u, view, hz])
                    shot = [f"12-{i}", 300, 0, 0, 0, 0, 0, 70, 13]
                    if fixed:
                        result = page.evaluate(CAPTURE, [fixed, hz])
                    else:
                        result = page.evaluate(TAKE, [shot, "clear", "summer", "cab", 2, hz])
                    poses.append([result[k] for k in ("x", "y", "z")])
                    frames.append(b64decode(result["pixels"]))
                    (target/f"{name}_{hz}.png").write_bytes(frames[-1])
                    assert not errors, errors
                assert poses[0] == poses[1], (name, poses)
                images = [Image.open(BytesIO(frame)).convert("RGB") for frame in frames]
                difference = ImageStat.Stat(ImageChops.difference(*images))
                print(name, "mean absolute RGB difference", round(sum(difference.mean)/3, 4), flush=True)
