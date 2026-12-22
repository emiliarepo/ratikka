"""Exercise the Helsinki Central models across touch journeys. Use --baseline on the unmodified web tree."""
import argparse
import json
from pathlib import Path
from browser import ROOT, OUT, serve, sync_playwright
from memory import COLLECT
from stage import station

# Count actual GL buffer storage requested and explicitly deleted. Weak keys
# avoid retaining objects. A GC-only release cannot be distinguished from a leak.
METER = """()=>{
  window.documentKey=Math.random()
  window.loseCount=0
  addEventListener('webglcontextlost',()=>loseCount++,true)
  const sizes=new WeakMap(),p=WebGL2RenderingContext.prototype
  const allocate=p.bufferData,remove=p.deleteBuffer
  const totals=window.bufferTotals={bytes:0,count:0}
  p.bufferData=function(target,...args){
    allocate.call(this,target,...args)
    if(target!==this.ARRAY_BUFFER&&target!==this.ELEMENT_ARRAY_BUFFER)return
    const handle=this.getParameter(target===this.ARRAY_BUFFER?this.ARRAY_BUFFER_BINDING:this.ELEMENT_ARRAY_BUFFER_BINDING)
    const bytes=this.getBufferParameter(target,this.BUFFER_SIZE)
    totals.bytes+=bytes-(sizes.get(handle)??0)
    if(!sizes.has(handle))totals.count++
    sizes.set(handle,bytes)
  }
  p.deleteBuffer=function(handle){
    if(sizes.has(handle)){
      totals.count--
      totals.bytes-=sizes.get(handle)
      sizes.delete(handle)
    }
    remove.call(this,handle)
  }
}"""

# Only observe resources privately owned by these models. The seven Sm5s
# share geometry, and some material maps have many users.
INSPECT = """({watch,weak})=>{
  const {stage:s,game:g}=ratikka,t=s.city.terminus
  const groups=t.group.children.filter(o=>['Elielinaukio · bussiterminaali','Päärautatieaseman laiturikatos',
    'Helsinki Central • Raiteet 1–19','Matkustajat'].includes(o.name))
  const seen=new Set(),buffers=new Set(),maps=[],faces=[]
  const pending={geometry:0,texture:0,material:0,instance:0}
  const track=(o,key)=>{
    if(!o||seen.has(o))return
    seen.add(o)
    pending[key]++
    if(watch)o.addEventListener('dispose',()=>pending[key]--)
    if(key==='texture'&&o.image instanceof HTMLCanvasElement)maps.push([o.image.width,o.image.height])
  }
  for(const root of [...groups,s.city.university.group])root.traverse(o=>{
    if(o.isInstancedMesh)track(o,'instance')
    if(o.geometry){
      track(o.geometry,'geometry')
      for(const v of [...Object.values(o.geometry.attributes),o.geometry.index,o.instanceMatrix,o.instanceColor]){
        if(v)buffers.add((v.isInterleavedBufferAttribute?v.data:v).array.buffer)
      }
    }
    for(const m of [o.material].flat()){
      if(!m)continue
      track(m,'material')
      track(m.map,'texture')
      if(m.map?.image?.height===1262)faces.push(o.rotation.y)
    }
  })
  if(watch)window.pendingDisposal=pending
  if(weak){
    const objects=new Set([...seen,...buffers])
    for(const o of seen)if(o.image instanceof HTMLCanvasElement)objects.add(o.image)
    window.retired=Array.from(objects,o=>new WeakRef(o))
  }
  return {centralBuffers:[...buffers].reduce((n,b)=>n+b.byteLength,0),
    centralPixels:maps.reduce((n,[x,y])=>n+x*y,0),maps,faces,
    trains:t.stock.map(({pad,sm5})=>[pad.track,sm5.group.name]),detail:groups.length,
    glBuffers:{...bufferTotals},pending:window.pendingDisposal,
    stock:s.fleet.player.stock,number:s.fleet.player.fleetNumber,
    fleet:s.fleet.group.children.length,pooled:[...s.fleet.pool.values()].flat().length,
    controlled:g.controlled,documentKey}
}"""


def exercise(page,url,out,baseline,engine):
    samples,errors=[],[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.on('crash',lambda _: errors.append('crash'))
    page.add_init_script('('+METER+')()')
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    document=page.evaluate('documentKey')
    collector=page.context.new_cdp_session(page) if engine=='chromium' and not baseline else None
    assert page.evaluate('ratikka.stage.city.mobile && ["11","12","13"].every(n=>[0,1].every(d=>ratikka.stage.routes[n+"-"+d]))')

    def record(label,near=False,far=False):
        data=page.evaluate(COLLECT)
        data.update(page.evaluate(INSPECT,dict(watch=near,weak=near and collector is not None)),event=label)
        samples.append(data)
        print(label,data['s'],data['canvasMiB'],data['meshMiB'],data['glBuffers'],data['pending'],flush=True)
        assert not errors and not data['failed'] and not data['gl'] and not data['lost'], errors[:3]
        assert data['documentKey']==document
        assert data['fleet']==data['pooled']+2
        if near:
            assert len(data['trains'])==7 and data['detail']==4
            assert data['maps'].count([1024,512])==7
            assert data['maps'].count([1024,1262])==(4 if baseline else 1)
            assert len(set(data['faces']))==4
            assert data['maps'].count([2048,1024])==2
        if not baseline and far:
            assert not data['centralBuffers'] and not data['detail'] and not data['trains']
            assert not data['maps'] and not any((data['pending'] or {}).values())
            # Disposal releases GL resources. Check separately that no scene
            # or cache still owns the JS objects or their backing stores.
            if collector and page.evaluate('!!window.retired'):
                collector.send('HeapProfiler.collectGarbage')
                data['collection']=page.evaluate("""()=>{
                  const refs=window.retired
                  delete window.retired
                  return {watched:refs.length,retained:refs.filter(r=>r.deref()).length}
                }""")
                assert data['collection']['watched']>0 and not data['collection']['retained'],data['collection']
        return data

    def start(mode,key='12-0',index=0,stock='x54',**options):
        request=dict(mode=mode,key=key,index=index,time=43200,stock=stock,number=109 if stock=='valmet' else 638,**options)
        page.evaluate('o=>ratikka.start(o)',request)
        page.wait_for_selector('#load',state='hidden')
        assert page.evaluate("""o=>{
          const {game:g,stage:s}=ratikka
          return !ratikka.loading&&g.mode===o.mode&&g.key===o.key&&g.stock===o.stock&&
            g.number===s.fleet.player.fleetNumber&&g.stock===s.fleet.player.stock&&
            (!g.walking||!s.city.ground.surface(g.pose.x,g.pose.z,g.pose.y).blocked)
        }""",request), request

    def tap(action):
        page.locator(f'[data-do="{action}"]:visible').tap()

    def pause():
        tap('pause')
        page.wait_for_function('ratikka.pages.type==="pause"&&!ratikka.playing&&ratikka.game.paused')
        marker=page.evaluate('ratikka.game.clock')
        page.wait_for_timeout(300)
        assert page.evaluate('t=>ratikka.game.clock===t&&ratikka.saved.time===t',marker)
        return marker

    def home():
        pause()
        tap('home')
        page.wait_for_function('ratikka.game.mode==="menu"&&!ratikka.loading')
        page.wait_for_selector('#load',state='hidden')

    try:
        record('title',far=True)
        start('ride','13-0')
        boarded=record('boarded')
        assert baseline or not boarded['trains']
        marker=pause()
        page.get_by_role('button',name='Resume',exact=True).tap()
        page.wait_for_function('t=>ratikka.playing&&ratikka.game.clock>t',arg=marker)
        assert page.evaluate('ratikka.game.controlled')==boarded['controlled']
        start('ride','13-0',3)
        uid=page.evaluate('ratikka.game.controlled')
        assert uid
        # Render the full stage on every step, yielding for worker replies.
        # Stop on a held service instead of skipping ahead by changing train.s.
        page.evaluate('ratikka.playing=false')
        for target in range(1500,4501,500):
            page.evaluate("""async target=>{
              const a=ratikka,g=a.game
              g.rate=8
              for(let i=0;i<150&&g.train.s<target;i++){
                a.stage.frame(.25,{})
                await new Promise(requestAnimationFrame)
              }
            }""",target)
            data=record(str(target))
            assert data['s']>=target and data['controlled']==uid
        start('ride','11-1',2,'valmet')
        record('pasila',far=True)
        x,_,z=station((-46,5.75,-67))
        u,_,v=station((-148.61,4,-163.2))
        for cycle in range(2):
            # The probe happens before the jump, without any rendered station.
            if cycle:
                assert page.evaluate('([u,v])=>ratikka.stage.city.terminus.blocks(u,v)',[u,v])
            assert page.evaluate("""([x,z])=>{
              const q=ratikka.stage.city.ground.surface(x,z)
              return q.kind==='platform'&&!q.blocked
            }""",[x,z])
            start('walk',point=dict(x=x,z=z,bearing=.05))
            page.evaluate("""()=>{
              const a=ratikka
              for(let i=0;i<8;i++)a.stage.frame(1/15,{forward:1})
            }""")
            assert page.evaluate('ratikka.game.meters>.5')
            station_row=record('station'+str(cycle),near=True)
            page.screenshot(path=out/f'station{cycle}.jpg',quality=90,scale='css')
            if cycle:
                for key in ('trains','maps','centralBuffers','centralPixels'):
                    assert station_row[key]==first[key]
            else:
                first=station_row
                home()
                record('saved',far=True)
                tap('continue')
                page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
                assert page.evaluate('ratikka.game.meters>.5')
                restored=record('continued',near=True)
                for key in ('trains','maps','centralBuffers','centralPixels'):
                    assert restored[key]==first[key]
            start('ride','11-0',0,'valmet')
            record('island'+str(cycle),far=True)
            start('walk','12-1',0)
            record('walk'+str(cycle),far=True)
            home()
            record('restart'+str(cycle),far=True)
            start('ride','13-1',1)
            record('return'+str(cycle),far=True)
        if not baseline:
            # Smaller city bundles omit the yard. Keep the bus terminal and
            # canopy usable and let ordinary ground supply the surface.
            page.evaluate("""async()=>{
              const {createTerminus}=await import('./scene/central-station.js')
              const ctx={clock:43200,time:0,hour:12,night:0}
              for(const mobile of [false,true]){
                const t=createTerminus(null,0,mobile)
                if(t.surface(-311,-225,4)!==null||t.stock.length)throw Error('Missing yard fallback')
                for(const x of [-300,4200,-300]){
                  t.update(ctx,{x,z:-250})
                  const near=x===-300
                  if(t.group.visible!==near||t.models.length!==(mobile&&!near?0:5))throw Error('Missing terminus')
                }
                t.dispose()
                if(t.group.children.length)throw Error('Undisposed terminus')
              }
            }""")
            assert not errors,errors[:3]
    finally:
        (out/'stats.json').write_text(json.dumps(dict(samples=samples,errors=errors),indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'kiikari')
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--engine',choices=['webkit','chromium'],default='webkit')
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    with serve(args.web.resolve()) as url,sync_playwright() as pw:
        options=dict(channel='chromium',args=['--enable-gpu','--use-angle=metal']) if args.engine=='chromium' else {}
        browser=getattr(pw,args.engine).launch(**options)
        try:
            page=browser.new_page(viewport=dict(width=440,height=956),device_scale_factor=3,is_mobile=True,has_touch=True)
            exercise(page,url,args.out,args.baseline,args.engine)
        finally:
            browser.close()
