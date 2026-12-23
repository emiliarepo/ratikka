"""Weigh the same stretch of line 12 on main, on WebGPU and on its WebGL 2 fallback.

Run .venv/bin/python -m qa.webgpu_cost STAGE --before OLD_WEB [--rounds 3].
Each round opens every build once in its own browser, and every other round
goes backwards, so that a busy computer is unfair to all of them alike. The
median of each run is printed, then the spread between runs. `script` is the time
in our own code, `whole` ends when the graphics card is done. Memory is what macOS
charges to the page and the graphics process.
"""
import argparse
import json
import statistics
import subprocess
from pathlib import Path

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city
from qa.webgpu_views import VIEWS

RUN = """async ([v,quality,frames,lights])=>{
  const a=window.player,s=a.stage,d=s.display
  a.loading=true;a.playing=false
  Object.assign(a.settings,{quality:Math.min(quality,2),ultra:quality===3,season:v.season,weather:v.weather,resolution:1,shadows:true,optics:lights,reflections:lights,reduced:true})
  s.resize()
  const place=at=>s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:at,view:v.view})
  await place(v.at)
  const gl=d.backend?.gl??(d.backend?null:d.getContext()),spot=new Uint8Array(4)
  const done=()=>gl?gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,spot):d.backend.device.queue.onSubmittedWorkDone()
  const script=[],whole=[]
  let stall=0
  for(let i=0;i<frames+40;i++){
    await new Promise(requestAnimationFrame)
    const t=performance.now()
    s.frame(1/60,{})
    const own=performance.now()-t
    await done()
    if(i<40)stall=Math.max(stall,own)
    else{script.push(own);whole.push(performance.now()-t)}
  }
  const mid=l=>l.sort((x,y)=>x-y)[l.length>>1],late=l=>l[Math.floor(l.length*.95)]
  const {info}=d
  return {script:mid(script),whole:mid(whole),whole95:late(whole),stall,draws:info.render.drawCalls??info.render.calls,repeated:d.recorder?.repeated??0,
    triangles:info.render.triangles,shaders:info.programs?.length??info.memory.programs,
    geometries:info.memory.geometries,textures:info.memory.textures,heap:performance.memory.usedJSHeapSize/1e6}
}"""


def charged(browser):
    """Megabytes by kind of process, as Activity Monitor shows them."""
    out = {}
    session = browser.new_browser_cdp_session()
    for process in session.send('SystemInfo.getProcessInfo')['processInfo']:
        kind = {'renderer': 'page', 'GPU': 'graphics'}.get(process['type'])
        if not kind:
            continue
        text = subprocess.run(['footprint', '-f', 'bytes', str(process['id'])], capture_output=True, text=True).stdout
        size = next((int(line.split('Footprint:')[1].split()[0]) for line in text.splitlines() if 'Footprint:' in line), 0)
        out[kind] = max(out.get(kind, 0), size / 1e6)
    return out


def weigh(stage, web, query, view, quality, frames, lights):
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1200, 'height': 750})
        page.set_default_timeout(150000)
        expose_player(page)
        page.goto(url + query, wait_until='commit')
        page.wait_for_function('window.player')
        return page.evaluate(RUN, [VIEWS[view], quality, frames, lights]) | charged(browser)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--before', type=Path, required=True)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--view', default='line12-outside')
    parser.add_argument('--quality', type=int, default=2)
    parser.add_argument('--plain', action='store_true', help='Leave out what src/render/optics and reflections add')
    parser.add_argument('--direct', action='store_true', help='Also weigh WebGPU without recorded draws')
    parser.add_argument('--rounds', type=int, default=3)
    parser.add_argument('--frames', type=int, default=150)
    args = parser.parse_args()
    builds = [('main', args.before, ''), ('WebGPU', args.web, ''), ('fallback', args.web, '?webgl')]
    if args.direct:
        builds.insert(2, ('unrecorded', args.web, '?direct'))
    rows = {name: [] for name, _, _ in builds}
    for i in range(args.rounds):
        for name, web, query in builds if i % 2 == 0 else reversed(builds):
            row = weigh(args.stage, web, query, args.view, args.quality, args.frames, not args.plain)
            rows[name].append(row)
            print(name, json.dumps({k: round(v, 1) for k, v in row.items()}), flush=True)
    for key in rows['main'][0]:
        cells = [[r[key] for r in rows[name]] for name in rows]
        print(f'{key:11}', *(f'{name} {statistics.median(c):9.1f} ({min(c):.1f}–{max(c):.1f})' for name, c in zip(rows, cells)), sep='  ')
