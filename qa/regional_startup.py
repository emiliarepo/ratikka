"""Measure the public loader in Chromium. Touch emulation cannot reproduce iOS memory limits."""
from argparse import ArgumentParser
import json
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_selector import pinned_city


# Track the pixel capacity of live 2D canvases once per element. This is
# independent of texture uploads and does not measure resident GPU memory.
OBSERVE = """
performance.setResourceTimingBufferSize(4096)
const canvases=new Set(),seen=new WeakSet()
const get=HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext=function(...args){
  const ctx=get.apply(this,args)
  if(ctx&&args[0]==='2d'&&!seen.has(this)){
    seen.add(this)
    canvases.add(new WeakRef(this))
  }
  return ctx
}
window.loaderSamples=[]
new MutationObserver(()=>{
  const percent=document.querySelector('#percent')?.textContent
  if(!percent||loaderSamples.at(-1)?.percent===percent)return
  let pixels=0
  for(const ref of canvases){
    const c=ref.deref()
    if(c)pixels+=c.width*c.height
    else canvases.delete(ref)
  }
  loaderSamples.push({percent,ms:Math.round(performance.now()),
    jsHeapBytes:performance.memory.usedJSHeapSize,canvasPixels:pixels})
}).observe(document,{subtree:true,childList:true,characterData:true})
"""


def measure(stage, web, touch):
    with pinned_city(stage, web) as url, chromium() as browser:
        viewport = {'width': 390, 'height': 844} if touch else {'width': 1280, 'height': 800}
        page = browser.new_page(viewport=viewport, has_touch=touch, is_mobile=touch)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(OBSERVE)
        page.goto(url, wait_until='commit')
        page.locator('#menu [data-do=ride]').wait_for(timeout=150000)
        page.locator('#load').wait_for(state='hidden', timeout=150000)
        samples = page.evaluate('loaderSamples')
        assert samples and samples[-1]['percent'] == '100%', samples
        requests = page.evaluate("""Object.fromEntries(performance.getEntriesByType('resource')
            .filter(r=>/\\/(traffic|walkers)\\.rc$/.test(r.name))
            .map(r=>[r.name.split('/').pop(), Math.round(r.startTime)]))""")
        assert requests.keys() == {'traffic.rc', 'walkers.rc'}, requests
        if touch:
            setup = next(s['ms'] for s in samples if s['percent'] == '40%')
            assert setup <= requests['traffic.rc'] <= requests['walkers.rc'], requests
        assert not errors, errors
        session = page.context.new_cdp_session(page)
        session.send('HeapProfiler.collectGarbage')
        return dict(viewport=viewport, streetRequestsMs=requests, samples=samples, retained=session.send('Runtime.getHeapUsage'))


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--touch', action='store_true')
    args = parser.parse_args()
    print(json.dumps(measure(args.stage.resolve(), args.web.resolve(), args.touch)))
