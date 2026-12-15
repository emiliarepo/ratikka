"""Measure the same game cameras on two clients with one WebGL context at a time."""
from pathlib import Path
import argparse
import json

from browser import ROOT, chromium, hardware, serve
from daylight import VIEWS, fixed_camera
from routebook import TAKE


MEASURE = """async ([warmup,count])=>{
  const a=window.ratikka,s=a.stage,gl=s.gl
  const extension=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const tick=()=>new Promise(requestAnimationFrame)
  const frame=()=>s.frame(1/60,{})
  const stats=[],active=[],cpu=[],calls=[],facets=[]
  const start=[s.camera.position.x,s.camera.position.y,s.camera.position.z]
  for(let i=0;i<warmup;i++){frame();await tick()}
  function results(){
    if(!extension)return
    if(gl.getParameter(extension.GPU_DISJOINT_EXT))throw Error('GPU clock changed')
    while(active.length&&gl.getQueryParameter(active[0],gl.QUERY_RESULT_AVAILABLE)){
      const sample=active.shift()
      const elapsed=gl.getQueryParameter(sample,gl.QUERY_RESULT)/1e6
      if(!(elapsed>0))throw Error('Invalid timer')
      stats.push(elapsed)
      gl.deleteQuery(sample)
    }
  }
  const elapsed=[]
  let last=await tick()
  for(let i=0;i<count;i++){
    results()
    if(extension){
      const q=gl.createQuery()
      gl.beginQuery(extension.TIME_ELAPSED_EXT,q)
      active.push(q)
    }
    const before=performance.now()
    frame()
    cpu.push(performance.now()-before)
    calls.push(s.display.info.render.calls)
    facets.push(s.display.info.render.triangles)
    if(extension)gl.endQuery(extension.TIME_ELAPSED_EXT)
    const current=await tick()
    elapsed.push(current-last)
    last=current
  }
  for(let i=0;active.length&&i<120;i++){await tick();results()}
  if(active.length||gl.getError()||s.city.failed.size)throw Error('Incomplete stage')
  const {memory}=s.display.info
  const finish=[s.camera.position.x,s.camera.position.y,s.camera.position.z]
  const quantiles=a=>{
    a.sort((x,y)=>x-y)
    return a.length?[.5,.95].map(p=>+a[Math.floor(p*a.length)].toFixed(2)):null
  }
  return {start,finish,draws:quantiles(calls),triangles:quantiles(facets),
    ...memory,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
    gpu:quantiles(stats),submit:quantiles(cpu),interval:quantiles(elapsed)}
}"""


def measure(browser, path, args):
    with serve(path) as url:
        page = browser.new_page(viewport=dict(width=args.width, height=args.height))
        try:
            page.goto(url+'/?qa', wait_until='domcontentloaded')
            page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
            print(json.dumps(hardware(page)), flush=True)
            data = {}
            for name in args.views:
                view = 'cab' if name == 'cab' else None
                fixed = fixed_camera(name)
                page.evaluate(TAKE, [VIEWS[name], 'clear', 'summer', view, args.quality, 60, fixed])
                info = page.evaluate(MEASURE, [args.warmup, args.frames])
                print(json.dumps([path.parent.name+'/'+path.name, name, info]), flush=True)
                data[name] = info
            return data
        finally:
            page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('client', nargs='+', type=Path)
    parser.add_argument('--views', nargs='+', choices=VIEWS.keys(), default=['tram','return','forest','sea','tripla'])
    parser.add_argument('--quality', type=int, choices=[0,1,2], default=2)
    parser.add_argument('--frames', type=int, default=90)
    parser.add_argument('--warmup', type=int, default=30)
    parser.add_argument('--width',type=int, default=1280)
    parser.add_argument('--height',type=int, default=800)
    args = parser.parse_args()
    if args.frames<2 or args.warmup<0:
        parser.error('Choose at least two measured frames and non-negative warmup')
    base = None
    with chromium() as browser:
        for directory in args.client:
            data = measure(browser, (ROOT/directory).resolve(), args)
            if base is None:
                base = data
            for key, row in data.items():
                for field in ('start', 'finish', 'width', 'height'):
                    assert row[field] == base[key][field], (field, key, row[field], base[key][field])


if __name__ == '__main__':
    main()
