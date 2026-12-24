"""Write vehicles of the game as plain meshes for Blender: `models.py OUT`. One JSON file and one binary file for each."""
import json, sys
from base64 import b64decode
from pathlib import Path
ROOT = Path(__file__).parents[3]
sys.path.insert(0, str(ROOT/'qa'))
from browser import chromium, serve  # noqa: E402

PAGE = '''<!doctype html><script type="importmap">{"imports":{"three":"/vendor/build/three.webgpu.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script><p>models'''
DUMP = '''async name=>{
  const T=await import('three')
  const make={
    artic:async()=>(await import('/vehicles/artic/index.js')).createTram({line:'4',destination:'Katajanokka',variant:'Artic'}),
    x54:async()=>(await import('/vehicles/artic/index.js')).createTram({line:'12',destination:'Laajasalo'}),
    valmet:async()=>(await import('/vehicles/valmet/index.js')).createValmet({}),
    m300:async()=>(await import('/vehicles/m300/index.js')).createMetroTrain({}),
  }
  const made=await make[name](),group=made.group??made
  await new Promise(r=>setTimeout(r,600))
  group.updateMatrixWorld(true)
  const meshes=[],parts=[],images=[],known=new Map()
  let size=0
  const add=a=>{const at=size;parts.push(a);size+=a.byteLength;return [at,a.length]}
  const picture=t=>{
    if(!t?.image)return null
    if(known.has(t))return known.get(t)
    const {image}=t,c=document.createElement('canvas')
    try{c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0);images.push(c.toDataURL('image/png'))}catch{return null}
    known.set(t,images.length-1)
    return images.length-1
  }
  const floats=(a,n)=>{const out=new Float32Array(a.count*n);for(let i=0;i<a.count;i++)for(let k=0;k<n;k++)out[i*n+k]=k<a.itemSize?a.getComponent(i,k):1;return out}
  group.traverseVisible(o=>{
    if(!o.isMesh||!o.geometry?.attributes?.position)return
    const g=o.geometry,{position,normal,uv,color,surfaceId}=g.attributes,mats=[].concat(o.material)
    const index=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:position.count},(_,i)=>i)
    const shape={p:add(floats(position,3)),n:normal&&add(floats(normal,3)),uv:uv&&add(floats(uv,2)),c:color&&add(floats(color,3)),s:surfaceId&&add(floats(surfaceId,1)),i:add(index)}
    const at=[]
    if(o.isInstancedMesh){const m=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);at.push(m.clone().premultiply(o.matrixWorld).toArray())}}
    else at.push(o.matrixWorld.toArray())
    meshes.push({name:o.name||g.name||mats[0].name||'part',shape,at,groups:g.groups,range:[g.drawRange.start,Number.isFinite(g.drawRange.count)?g.drawRange.count:-1],
      mats:mats.map(m=>({name:m.name,type:m.type,color:m.color?.toArray(),emissive:m.emissive?.toArray(),shine:m.shininess,rough:m.roughness,metal:m.metalness,opacity:m.opacity,transparent:m.transparent,vertex:m.vertexColors,visible:m.visible,map:picture(m.map)}))})
  })
  const all=new Uint8Array(size);let at=0
  for(const p of parts){all.set(new Uint8Array(p.buffer,p.byteOffset,p.byteLength),at);at+=p.byteLength}
  const url=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(new Blob([all]))})
  return {meshes,images,data:url.slice(url.indexOf(',')+1)}
}'''


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page()
        page.route('**/models.html', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        page.on('pageerror', lambda e: print('page:', str(e)[:300]))
        page.goto(url.rstrip('/')+'/models.html')
        for name in ('artic', 'x54', 'valmet', 'm300'):
            try:
                got = page.evaluate(DUMP, name)
            except Exception as error:
                print('FAILED', name, str(error)[:500], flush=True)
                continue
            (out/f'{name}.bin').write_bytes(b64decode(got.pop('data')))
            for i, image in enumerate(got.pop('images')):
                (out/f'{name}-{i}.png').write_bytes(b64decode(image.split(',')[1]))
            (out/f'{name}.json').write_text(json.dumps(got))
            print(name, len(got['meshes']), 'meshes', (out/f'{name}.bin').stat().st_size//1000, 'kB', flush=True)


main(Path(sys.argv[1]))
