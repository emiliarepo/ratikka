"""Check retirement, re-entry and context recovery in the 32-direction city."""
from browser import ROOT, OUT, serve, chromium
from memory import COLLECT

# Count real draws, including the reflection passes. Ignore special bridges
# that live in the same group but do not use the streamed slab builder.
SETUP = """()=>{
  const {track,city}=ratikka.stage
  window.layers={rails:track.railLayer,wire:track.wireLayer,deck:city.crossings.root,
    skyline:city.horizon.root,terrain:city.layers.terrain}
  window.eachMesh=fn=>{
    for(const [key,root] of Object.entries(layers))root.traverse(o=>{
      if(!o.geometry||key==='deck'&&!/^(deck |railings )/.test(o.name))return
      fn(key,o)
    })
  }
  window.retired=[]
  window.watchDeparture=()=>{
    eachMesh((key,o)=>{
      if(key==='terrain')return // Terrain shares some index buffers.
      const geo=o.geometry
      geo.addEventListener('dispose',()=>{
        const stores=new Set()
        for(const a of [...Object.values(geo.attributes),geo.index,o.instanceMatrix,o.instanceColor]){
          if(a)stores.add((a.data??a).array.buffer)
        }
        for(const b of stores)retired.push(new WeakRef(b))
      })
    })
  }
}"""

DRAW = """async hz=>{
  const seen={},undo=[]
  eachMesh((key,o)=>{
    const original=o.onAfterRender
    o.onAfterRender=function(...args){
      (seen[key]??=new Set()).add(o.uuid)
      original.apply(this,args)
    }
    undo.push(()=>{o.onAfterRender=original})
  })
  for(let i=0;i<8;i++){
    ratikka.stage.frame(1/hz,{})
    await new Promise(requestAnimationFrame)
  }
  for(const reset of undo)reset()
  return Object.fromEntries(Object.entries(seen).map(([k,v])=>[k,v.size]))
}"""


def check(page, url, out):
    out.mkdir(parents=True, exist_ok=True)
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=65000)
    page.evaluate(SETUP)
    dev=page.context.new_cdp_session(page)

    def capture(label, hz):
        draws=page.evaluate(DRAW, hz)
        state=page.evaluate(COLLECT)
        print(label, state['key'], state['s'], state['meshMiB'], draws, flush=True)
        assert not errors and not state['failed'] and not state['gl'] and not state['lost'], errors
        assert all(draws.get(k) for k in ('rails','wire','terrain','skyline')), draws
        page.screenshot(path=out/(label+'.jpg'))
        # A newly completed foreground tile can replace a skyline mesh.
        # Compare only the batches independent of asynchronous tile arrivals.
        return {k:draws.get(k,0) for k in ('rails','wire','deck')}

    for i,(key,index) in enumerate([('12-0',2),('15-1',0),('12-0',2),('12-1',2),('11-1',2)]):
        page.evaluate('o=>ratikka.start(o)', dict(key=key,index=index,mode='drive',view='cab',
                                                   stock='x54',time=43200,number=638))
        page.wait_for_selector('#load',state='hidden')
        page.evaluate('ratikka.playing=false')
        assert page.evaluate('ratikka.game.key')==key
        capture(f'{i}-15',15)
        counts=capture(f'{i}-60',60)
        if i==0:
            baseline=counts
            assert baseline['deck']
            page.evaluate('watchDeparture()')
        elif i==1:
            dev.send('HeapProfiler.collectGarbage')
            total,live=page.evaluate('[retired.length,retired.filter(r=>r.deref()).length]')
            print('Retired buffers',total,'still live',live,flush=True)
            assert total and not live
        elif i==2:
            assert counts==baseline
            page.evaluate("window.ext=ratikka.stage.gl.getExtension('WEBGL_lose_context');ext.loseContext()")
            page.wait_for_selector('#recovery',state='visible')
            page.wait_for_timeout(300)
            page.evaluate('ext.restoreContext()')
            page.wait_for_function('!ratikka.interrupted&&!ratikka.stage.gl.isContextLost()')
            assert capture('restored',60)==baseline


if __name__=='__main__':
    with serve(ROOT/'web') as url, chromium() as browser:
        check(browser.new_page(viewport={'width':960,'height':540}),url,OUT/'residency')
