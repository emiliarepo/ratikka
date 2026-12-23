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


def measure(stage, web, touch, journeys=False):
    with pinned_city(stage, web) as url, chromium() as browser:
        viewport = {'width': 390, 'height': 844} if touch else {'width': 1280, 'height': 800}
        page = browser.new_page(viewport=viewport, has_touch=touch, is_mobile=touch)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        if journeys:
            from qa.regional_rooms import expose_player
            expose_player(page)
        page.add_init_script(OBSERVE)
        page.goto(url, wait_until='commit')
        page.locator('#menu [data-do=trip]').wait_for(timeout=150000)
        page.locator('#load').wait_for(state='hidden', timeout=150000)
        samples = page.evaluate('loaderSamples')
        assert samples and samples[-1]['percent'] == '100%', samples
        requests = page.evaluate("""Object.fromEntries(performance.getEntriesByType('resource')
            .filter(r=>/\\/(traffic|walkers)\\.rc$/.test(r.name))
            .map(r=>[r.name.split('/').pop(), Math.round(r.startTime)]))""")
        if touch:
            assert not requests, requests
        else:
            assert requests.keys() == {'traffic.rc', 'walkers.rc'}, requests
        assert not errors, errors
        session = page.context.new_cdp_session(page)
        session.send('HeapProfiler.collectGarbage')
        result = dict(viewport=viewport, streetRequestsMs=requests, samples=samples,
                      retained=session.send('Runtime.getHeapUsage'))
        if journeys:
            starts = []
            for key in ('12-0', '12-1', 'I-0', 'P-0'):
                start = page.evaluate("""async key=>{
                  const {game,stage}=player,run=game.table.next(key,0,28800)[0].run
                  const before=performance.now()
                  await player.start({key,mode:'drive',time:run.start-20,number:36})
                  for(const hz of [15,60])for(let i=0;i<5;i++)stage.frame(1/hz,{})
                  return {key:game.key,ms:Math.round(performance.now()-before),
                    roads:!!game.roads,failed:stage.city.failed.size,error:stage.gl.getError()}
                }""", key)
                assert start['key'] == key and start['roads'] and not start['failed'] and not start['error'], start
                starts.append(start)
            loads = page.evaluate("""performance.getEntriesByType('resource')
                .map(r=>r.name.split('/').pop()).filter(n=>['traffic.rc','walkers.rc'].includes(n))""")
            assert sorted(loads) == ['traffic.rc', 'walkers.rc'], loads
            assert not errors, errors
            result['starts'] = starts
        return result


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--touch', action='store_true')
    parser.add_argument('--journeys', action='store_true', help='Verify first street activation and reuse')
    args = parser.parse_args()
    print(json.dumps(measure(args.stage.resolve(), args.web.resolve(), args.touch, args.journeys)))
