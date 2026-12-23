"""Change trips through the map as a phone does, and count the bytes on the graphics card before and after each.

Every buffer and texture that the page asks the graphics driver for is counted from the
moment it is made until it is destroyed. After a round trip the count must be back where it was.

    PYTHONPATH=.:qa .venv/bin/python -m qa.trip_memory STAGE [--web WEB] [--webgl] [--rounds 3] [--what]
"""
import argparse
import json
from pathlib import Path

from qa.regional_selector import ROOT, chromium, pinned_city

COUNT = """()=>{
  const held=new Map(),log={peak:0,total:0,kinds:{},made:0,lost:''}
  globalThis.graphicsBytes={held,log}
  const put=(o,bytes,kind)=>{drop(o);held.set(o,[bytes,kind]);log.total+=bytes;log.made+=bytes;log.kinds[kind]=(log.kinds[kind]??0)+bytes;log.peak=Math.max(log.peak,log.total)}
  const drop=o=>{const was=held.get(o);if(!was)return;held.delete(o);log.total-=was[0];log.kinds[was[1]]-=was[0]}
  const wrap=(proto,name,after)=>{const was=proto?.[name];if(was)proto[name]=function(...a){const r=was.apply(this,a);after(this,a,r);return r}}
  // Bytes of a texel, by the names of WebGPU and the numbers of WebGL.
  const texel=f=>/rgba32/.test(f)?16:/rgba16/.test(f)?8:/rg16|r32|rgba8|bgra8|depth24|depth32|rgb10|rg11/.test(f)?4:/rg8|r16|depth16/.test(f)?2:/bc|etc|astc/.test(f)?1:1
  const chain=(w,h,d,mips)=>{let n=0;for(let i=0;i<mips;i++)n+=Math.max(1,w>>i)*Math.max(1,h>>i)*d;return n}
  wrap(globalThis.GPUDevice?.prototype,'createTexture',(_,[d],t)=>{
    const [w,h=1,z=1]=d.size.width?[d.size.width,d.size.height,d.size.depthOrArrayLayers]:d.size
    // A temporary picture lives on the chip while a pass runs.
    if(d.usage&32)return
    put(t,chain(w,h,z,d.mipLevelCount??1)*texel(d.format)*(d.sampleCount??1),(d.sampleCount>1?'samples ':d.usage&16&&(d.mipLevelCount??1)===1?'target ':'picture ')+d.format)
  })
  wrap(globalThis.GPUDevice?.prototype,'createBuffer',(_,[d],b)=>put(b,d.size,'buffer '+(d.usage&16?'index':d.usage&32?'vertex':d.usage&64?'uniform':d.usage&128?'storage':'staging')))
  for(const kind of [globalThis.GPUTexture,globalThis.GPUBuffer])wrap(kind?.prototype,'destroy',o=>drop(o))
  wrap(globalThis.GPUAdapter?.prototype,'requestDevice',(_,a,p)=>p.then(d=>d.lost.then(({reason,message})=>{log.lost=reason+' '+message})))
  const gl=globalThis.WebGL2RenderingContext?.prototype,bound=new WeakMap()
  const at=(c,k,o)=>{if(!bound.has(c))bound.set(c,{});if(o!==undefined)bound.get(c)[k]=o;return bound.get(c)[k]}
  const units=new WeakMap(),formats={32856:4,35907:4,34842:8,34836:16,33189:2,33190:4,36012:4,35056:4,33321:1,33323:2,33326:4,33325:2,35898:4,32857:4,6408:4,6403:1,35056:4,36013:5}
  const image=(c,target,w,h,d,mips,format)=>{const t=at(c,'t'+(units.get(c)??0)+(target>=34069&&target<=34074?34067:target));if(t)put(t,(held.get(t)?.[1]==='open'?held.get(t)[0]:0)+chain(w,h,d,mips)*(formats[format]??4),'picture '+format)}
  wrap(gl,'activeTexture',(c,[u])=>units.set(c,u-33984))
  wrap(gl,'bindTexture',(c,[k,t])=>at(c,'t'+(units.get(c)??0)+k,t))
  wrap(gl,'texStorage2D',(c,[k,mips,f,w,h])=>image(c,k,w,h,k===34067?6:1,mips,f))
  wrap(gl,'texStorage3D',(c,[k,mips,f,w,h,d])=>image(c,k,w,h,d,mips,f))
  wrap(gl,'texImage2D',(c,a)=>{if(a.length===9&&a[1]===0)image(c,a[0],a[3],a[4],1,1,a[2])})
  wrap(gl,'deleteTexture',(_,[t])=>drop(t))
  wrap(gl,'bindBuffer',(c,[k,b])=>at(c,'b'+k,b))
  wrap(gl,'bindVertexArray',c=>at(c,'b34963',null))
  wrap(gl,'bufferData',(c,[k,d])=>{const b=c.getParameter(k===34963?34965:k===34962?34964:35368);if(b)put(b,typeof d==='number'?d:d?.byteLength??0,'buffer '+(k===34963?'index':k===34962?'vertex':'uniform'))})
  wrap(gl,'deleteBuffer',(_,[b])=>drop(b))
  wrap(gl,'bindRenderbuffer',(c,[,r])=>at(c,'r',r))
  wrap(gl,'renderbufferStorageMultisample',(c,[,n,f,w,h])=>at(c,'r')&&put(at(c,'r'),w*h*(formats[f]??4)*Math.max(1,n),'samples '+f))
  wrap(gl,'renderbufferStorage',(c,[,f,w,h])=>at(c,'r')&&put(at(c,'r'),w*h*(formats[f]??4),'target '+f))
  wrap(gl,'deleteRenderbuffer',(_,[r])=>drop(r))
}"""

PREFERENCES = dict(live=False, season='winter', weather='overcast', quality=0, ultra=False, shadows=False, reflections=False,
                   optics=False, resolution=1, reduced=True, touch=True)

TRIPS = [('walk', '13-0', 'Korkeasaari'), ('ride', '12-1', 'Hakaniemi'), ('ride', 'P-0', 'Kivistö'), ('walk', '15-0', 'Keilaniemi')]

CHANGE = """async ([mode,key,name])=>{
  const a=window.ratikka,tick=()=>new Promise(requestAnimationFrame),{log}=graphicsBytes
  if(a.playing){a.open('map');for(let i=0;i<40;i++)await tick()}
  const map=log.total;log.peak=log.total
  const routes=a.stage.routes,has=k=>routes[k]?.stops.findIndex(s=>s.name.includes(name))??-1
  const line=has(key)>=0?key:Object.keys(routes).find(k=>has(k)>=0)
  if(!line)return {missing:name}
  await a.start({mode,key:line,index:has(line),time:11*3600})
  const change=log.peak
  const until=performance.now()+6000;while(performance.now()<until)await tick()
  const mb=n=>Math.round(n/1e5)/10,kinds=Object.fromEntries(Object.entries(log.kinds).filter(([,n])=>n>4e5).sort((x,y)=>y[1]-x[1]).map(([k,n])=>[k,mb(n)]))
  const {memory}=a.stage.display.info
  return {trip:mode+' '+line+' '+name,playing:a.playing,map:mb(map),peak:mb(change),now:mb(log.total),geometries:memory.geometries,textures:memory.textures,programs:memory.programs??a.stage.display.info.programs?.length,lost:log.lost,kinds}
}"""

LARGEST = """()=>{const rows=[...graphicsBytes.held].map(([o,[n,k]])=>[n,k,(o.label??'')+(o.width?' '+o.width+'×'+o.height+'×'+(o.depthOrArrayLayers??1)+' mips '+o.mipLevelCount+' samples '+o.sampleCount:'')])
  return rows.sort((a,b)=>b[0]-a[0]).slice(0,45).map(([n,k,l])=>(n/1e6).toFixed(2)+' '+k+' '+l)}"""


def run(stage, web, webgl=False, rounds=3, what=False):
    totals = {}
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_context(viewport=dict(width=420, height=746), device_scale_factor=3, is_mobile=True, has_touch=True).new_page()
        page.set_default_timeout(150000)
        page.on('pageerror', lambda e: print('page:', str(e)[:300], flush=True))
        page.on('console', lambda m: m.type == 'error' and print('page:', m.text[:300], flush=True))
        page.add_init_script(f'({COUNT})()')
        page.add_init_script(f"localStorage['ratikka.v1.preferences']??={json.dumps(json.dumps(PREFERENCES))}")
        tools = page.context.new_cdp_session(page)

        def script():
            """Megabytes of script: all before a clean-up, then objects and the arrays outside them."""
            use = tools.send('Runtime.getHeapUsage')
            before = round((use['usedSize']+use.get('backingStorageSize', 0))/1e6)
            tools.send('HeapProfiler.collectGarbage')
            use = tools.send('Runtime.getHeapUsage')
            return before, round(use['usedSize']/1e6), round(use.get('backingStorageSize', 0)/1e6)

        page.goto(url+'?qa'+('&webgl' if webgl else ''), wait_until='commit')
        page.wait_for_function('window.ratikka?.stage&&!ratikka.loading')
        for n in range(rounds):
            for trip in TRIPS:
                row = page.evaluate(CHANGE, trip)
                kinds = row.pop('kinds', {})
                row['uncollected'], row['objects'], row['arrays'] = script()
                print(n+1, row, flush=True)
                if what:
                    print('   ', kinds, flush=True)
                totals.setdefault(row.get('trip'), []).append((row.get('now'), row['objects'], row['arrays']))
        if what:
            print(*page.evaluate(LARGEST), sep='\n')
    return totals


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--webgl', action='store_true')
    parser.add_argument('--rounds', type=int, default=3)
    parser.add_argument('--what', action='store_true', help='Also list what holds the memory')
    args = parser.parse_args()
    for trip, totals in run(args.stage, args.web, args.webgl, args.rounds, args.what).items():
        print(trip, totals)
