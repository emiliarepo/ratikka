"""Replay a desktop or touch passenger journey while accounting for retained graphics resources."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
from browser import ROOT, OUT, serve, sync_playwright


COLLECT = """()=>{
  const a=window.ratikka,s=a.stage
  const stores=new Map(), images=new Set(), groups={}
  const add=(name,attr)=>{
    if(!attr)return
    const arr=attr.isInterleavedBufferAttribute?attr.data.array:attr.array
    if(arr&&!stores.has(arr.buffer)){
      stores.set(arr.buffer,name)
      groups[name]=(groups[name]||0)+arr.buffer.byteLength
    }
  }
  for(const g of s.scene.children){
    g.traverse(o=>{
      let parent=o
      while(parent.parent&&parent.parent!==g)parent=parent.parent
      const geo=o.geometry,k=g.name==='bridges'?'b:'+parent.name:g.name||g.type
      if(geo){
        for(const v of Object.values(geo.attributes))add(k,v)
        add(k,geo.index);add(k,o.instanceMatrix);add(k,o.instanceColor)
      }
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        if(!m)continue
        for(const tex of [m.map,m.alphaMap,m.normalMap,m.roughnessMap,m.emissiveMap]){
          if(tex?.image instanceof HTMLCanvasElement)images.add(tex.image)
        }
      }
    })
  }
  const pixels=items=>Array.from(items).reduce((n,c)=>n+c.width*c.height,0)
  const mib=b=>Math.round(b/104857.6)/10
  const stopRows=s.track.furniture.filter(row=>row.fixture)
  const buffers=[...stores.keys()].reduce((n,b)=>n+b.byteLength,0)
  const n=s.display.info.memory
  return {s:Math.round(a.game.train?.s??0),key:a.game.key,clock:Math.round(a.game.clock),
    mode:a.game.mode,tiles:s.city.active.size,failed:s.city.failed.size,
    stopKits:stopRows.length,canvasCount:images.size,canvasMiB:mib(pixels(images)*4),
    domMiB:mib(pixels(document.querySelectorAll('canvas'))*4),
    meshMiB:mib(buffers),layers:Object.fromEntries(Object.entries(groups).filter(([,n])=>n>1e6)
       .sort((a,b)=>b[1]-a[1]).map(([k,b])=>[k,mib(b)])),
    textures:n.textures,geometries:n.geometries,gl:s.gl.getError(),lost:s.gl.isContextLost()||window.loseCount>0}
}"""


def exercise(browser, url, out, engine, landscape, route, start, end, rate, reload_title=False, desktop=False):
    out.mkdir(parents=True,exist_ok=True)
    viewport={'width':956,'height':440} if landscape else {'width':440,'height':956}
    if desktop:
        page=browser.new_page(viewport={'width':1100,'height':700})
    else:
        page=browser.new_page(viewport=viewport,device_scale_factor=3,is_mobile=True,has_touch=True)
    page.set_default_timeout(70000)
    errors=[]
    page.on('crash',lambda _: errors.append('Page crashed'))
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.add_init_script("""
       window.loseCount=0; window.documentKey=Math.random()
       addEventListener('webglcontextlost',()=>window.loseCount++,true)
    """)
    dev=page.context.new_cdp_session(page) if engine=='chromium' else None
    if reload_title:
        page.add_init_script("""
          window.bufferedRC=0
          const read=Response.prototype.arrayBuffer
          Response.prototype.arrayBuffer=async function(){
            const data=await read.call(this)
            if(this.url.endsWith('.rc')&&!this.url.includes('/tiles/'))bufferedRC+=data.byteLength
            return data
          }
        """)
    samples=[]
    def record(label,shot=False,**details):
        data=page.evaluate(COLLECT)
        data.update(event=label,**details)
        if reload_title:
            data['bufferedRC']=page.evaluate('bufferedRC')
            if dev:
                dev.send('HeapProfiler.collectGarbage')
        if dev:
            memory=dev.send('Runtime.getHeapUsage')
            data.update({k:round(v/1048576,1) for k,v in memory.items()})
        samples.append(data)
        print(json.dumps(data),flush=True)
        assert not errors and not data['failed'] and not data['lost'] and not data['gl'],errors[:4]
        if shot:
            page.screenshot(path=out/(label+'.jpg'),quality=85,scale='css')
    def tap(selector):
        button=page.locator(selector+':visible').first
        if desktop:
            button.click()
        else:
            button.tap()
    try:
        page.goto(url+'/?qa',wait_until='domcontentloaded')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        first=page.evaluate('window.documentKey')
        record('menu')
        if reload_title:
            page.reload(wait_until='domcontentloaded')
            page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
            assert page.evaluate('window.documentKey')!=first
            first=page.evaluate('window.documentKey')
            record('reloaded')
        tap('[data-do="ride"]')
        page.wait_for_selector('#route-dir')
        page.wait_for_timeout(650)
        record('planner',True)
        tap('#route-dir')
        tap('.line-list [data-line="'+route.split('-')[0]+'"]')
        if page.eval_on_selector('#route-dir','el=>el.value')!=route:
            tap('[data-do="swap"]')
        assert page.eval_on_selector('#route-dir','el=>el.value')==route
        page.select_option('#station',str(start))
        record('line',True)
        tap('[data-do="launch"]')
        page.wait_for_function('ratikka.playing&&!ratikka.loading&&document.querySelector("#load").hidden')
        page.wait_for_function('ratikka.game.mode==="ride"')
        record('boarded',True)
        assert page.evaluate('ratikka.game.key')==route
        if end>0:
            page.evaluate('(rate)=>{ratikka.game.rate=rate}',rate)
            last=samples[-1]['s']
            for target in [*range(last//250*250+250,end,250),end]:
                try:
                    page.wait_for_function('s=>ratikka.game.train.s>=s||ratikka.game.atEnd',arg=target,timeout=185000)
                except PlaywrightTimeoutError:
                    # Preserve the actual position and the two independent clearance
                    # checks. A held service can keep rendering indefinitely.
                    state=page.evaluate("""first=>{
                      const {game:g,playing,stage}=ratikka,t=g.train
                      const car={...t,key:g.key,uid:g.controlled}
                      const gaps=g.traffic.filter(e=>e.uid!==car.uid)
                        .map(e=>g.separation.project(car,e,1)).filter(d=>d>=0&&Number.isFinite(d))
                      const room=g.roads?.room(car)
                      return {sameDocument:documentKey===first,playing,paused:g.paused,tick:stage.tick,
                        duty:g.controlled,service:g.ride?.run?.uid,heldLocal:g.separation.held.get(car.uid)?.local,
                        position:t.s,speed:t.speed,stop:t.stop,doors:t.doors,
                        roadRoom:Number.isFinite(room)?room:null,tramGap:gaps.length?Math.min(...gaps):null}
                    }""",first)
                    record('timeout-'+str(target),True,journey=state)
                    raise
                record(str(target),target%1000==0)
            assert page.evaluate('ratikka.game.train.s')>=end
        # A real page reload runs the init script again, even if it ends up
        # on the very same URL. Keep the document identity outside the page.
        assert page.evaluate('window.documentKey')==first
        assert page.evaluate('loseCount')==0
        assert not errors,errors[:5]
    finally:
        (out/'stats.json').write_text(json.dumps({'samples':samples,'errors':errors},indent=2))
        page.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'memory')
    parser.add_argument('--engine',choices=['chromium','webkit'],default='webkit')
    parser.add_argument('--reload-title',action='store_true',
        help='Reload before boarding and collect Chromium garbage before heap samples')
    parser.add_argument('--desktop',action='store_true')
    parser.add_argument('--landscape',action='store_true')
    parser.add_argument('--key',default='13-0')
    parser.add_argument('--start',type=int,default=0)
    parser.add_argument('--end',type=int,default=2500)
    parser.add_argument('--rate',type=int,default=8)
    args=parser.parse_args()
    with serve(args.web.resolve()) as url, sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch(**(dict(channel='chromium',args=['--enable-gpu','--use-angle=metal']) if args.engine=='chromium' else {}))
        try:
            exercise(browser,url,args.out,args.engine,args.landscape,args.key,args.start,args.end,args.rate,args.reload_title,args.desktop)
        finally:
            browser.close()


if __name__=='__main__':
    main()
