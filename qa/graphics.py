"""Ask the graphics card the same questions on WebGPU and on the WebGL 2 fallback.

`install(page)` before `goto` gives the page `graphics`, see qa/page/graphics.ts:
pixels, counts, waits and graphics time. `kit(page, url)` opens an empty page that
can import the modules of the game, and `graphics.stand()` puts its renderer there.
Add `?webgl` to an address to ask the fallback.
"""
from json import dumps
from pathlib import Path

VENDOR = '/vendor/build/'
IMPORTS = '<script type="importmap">' + dumps({'imports': {
    'three': VENDOR + 'three.webgpu.js',
    'three/webgpu': VENDOR + 'three.webgpu.js',
    'three/tsl': VENDOR + 'three.tsl.js',
}}) + '</script>'
PAGE = ('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'
        '<style>body{margin:0}</style>' + IMPORTS + '<body></body>')

# Two draws of one picture differ in a few edge pixels on Apple chips: up to 154 of 518,400 in the
# game with WebGPU. The renderer before it had up to 6 on the line and 85 in the title view
# (23 December 2026). One in this many may.
REPEAT = 2000


def alike(a, b):
    """Do two pictures of one moment match, but for faint changes and those pixels? Takes rows of RGB."""
    far = abs(a.astype(int)-b).max(axis=2) > 8
    return far.sum()*REPEAT <= far.size


def install(page):
    # `npm run build` makes this file.
    script = Path(__file__).with_name('graphics.mjs').read_text()
    page.add_init_script(f'({script})()')


def kit(page, url, query=''):
    install(page)
    page.route(url+'/kit'+query, lambda route: route.fulfill(body=PAGE, content_type='text/html'))
    page.goto(f'{url}/kit{query}')


# A drawn picture is painted for its upload and empty at any other time, see src/render/drawn.ts.
# In a page `const picture=PICTURE` gives a function that reads the image of a texture as an upload does.
PICTURE = "await import('/render/drawn.js').then(({paintOnlyFor:read})=>read?.(map=>map.image)??(map=>map.image))"

# `graphicsBytes` then holds every buffer and texture, from the moment the page asks for it until it is destroyed.
COUNT_BYTES = """()=>{
  const held=new Map(),log={peak:0,total:0,kinds:{},made:0,lost:''}
  globalThis.graphicsBytes={held,log}
  const put=(o,bytes,kind)=>{drop(o);held.set(o,[bytes,kind]);log.total+=bytes;log.made+=bytes;log.kinds[kind]=(log.kinds[kind]??0)+bytes;log.peak=Math.max(log.peak,log.total)}
  const drop=o=>{const was=held.get(o);if(!was)return;held.delete(o);log.total-=was[0];log.kinds[was[1]]-=was[0]}
  const wrap=(proto,name,after)=>{const was=proto?.[name];if(was)proto[name]=function(...a){const r=was.apply(this,a);after(this,a,r);return r}}
  // Bytes of a texel, by the names of WebGPU and the numbers of WebGL.
  const texel=f=>/^(bc|etc|eac|astc)/.test(f)?1:/rgba32/.test(f)?16:/rgba16/.test(f)?8:/rg16|r32|rgba8|bgra8|depth24|depth32|rgb10|rg11/.test(f)?4:/rg8|r16|depth16/.test(f)?2:1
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
