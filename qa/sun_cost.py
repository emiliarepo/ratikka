"""Measure the same game cameras on two clients one after the other."""
from pathlib import Path
import argparse
import json

from browser import ROOT, chromium, hardware, serve
from graphics import install
from daylight import VIEWS, fixed_camera
from routebook import TAKE


MEASURE = """async ([warmup,count])=>{
  const s=ratikka.stage,{display,gl}=s,tick=()=>new Promise(requestAnimationFrame),frame=()=>s.frame(1/60,{})
  const spent=[],counts=[],elapsed=[],at=()=>s.camera.position.toArray()
  const start=at()
  for(let i=0;i<warmup;i++){frame();await tick()}
  let last=await tick()
  for(let i=0;i<count;i++){
    spent.push(graphics.timed(display,frame))
    counts.push(graphics.counts(display))
    const current=await tick()
    elapsed.push(current-last)
    last=current
  }
  const gpu=await Promise.all(spent.map(t=>t.graphics)),finish=at()
  if(gl.getError()||s.city.failed.size)throw Error('Incomplete stage')
  const quantiles=a=>a[0]===null?null:[.5,.95].map(p=>+a.toSorted((x,y)=>x-y)[Math.floor(p*a.length)].toFixed(2))
  const {shaders,geometries,textures}=counts.at(-1)
  return {start,finish,draws:quantiles(counts.map(c=>c.draws)),triangles:quantiles(counts.map(c=>c.triangles)),
    shaders,geometries,textures,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
    gpu:quantiles(gpu),submit:quantiles(spent.map(t=>t.script)),interval:quantiles(elapsed)}
}"""


def measure(browser, path, args):
    with serve(path) as url:
        page = browser.new_page(viewport=dict(width=args.width, height=args.height))
        try:
            install(page)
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
