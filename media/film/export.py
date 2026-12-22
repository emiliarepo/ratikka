"""Export an unbranded, straight X54 from the game's own procedural kit."""
from base64 import b64decode
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT / 'qa'))
from browser import serve, chromium

EXPORT="""async()=>{
 const {createTram}=await import('./vehicles/artic/index.js')
 const {GLTFExporter}=await import('./exporter.js')
 const T=await import('three')
 const tram=createTram({line:'12',destination:'Rautatientori',detail:'high',fleetNumber:638})
 tram.update({speed:0,doors:0,night:.75})
 tram.group.traverse(o=>{
   if(!o.isMesh)return
   const m=o.material
   const name=o.name||'body'
   const finish=new T.MeshStandardMaterial({name,vertexColors:m.vertexColors,
      color:m.color,map:m.map,roughness:name==='glass'?.1:.34,side:T.DoubleSide,
      transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest})
   o.material=finish
   const attr=o.geometry.attributes
   // The game uses these in its custom glass shader. Cycles uses physical materials.
   for(const k of Object.keys(attr))if(!['position','normal','uv','color'].includes(k))
     o.geometry.deleteAttribute(k)
 })
 const out=await new GLTFExporter().parseAsync(tram.group,{binary:true,onlyVisible:true})
 const reader=new FileReader()
 const uri=await new Promise((ok,fail)=>{
   reader.onload=()=>ok(reader.result);reader.onerror=fail
   reader.readAsDataURL(new Blob([out]))
 })
 return uri.split(',')[1]
}"""


def export():
    out=ROOT / '.local/dev/film'
    out.mkdir(exist_ok=True,parents=True)
    with serve(ROOT/'web') as url, chromium() as c:
        p=c.new_page()
        imports='{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}'
        p.route('**/studio.html', lambda r:r.fulfill(content_type='text/html',body='<script type="importmap">'+imports+'</script>'))
        p.route('**/exporter.js', lambda r:r.fulfill(content_type='text/javascript',
            path=ROOT/'node_modules/three/examples/jsm/exporters/GLTFExporter.js'))
        p.goto(url+'/studio.html')
        vehicle=b64decode(p.evaluate(EXPORT))
        assert vehicle[:4]==b'glTF'
        (out/'x54.glb').write_bytes(vehicle)
        print(len(vehicle))


if __name__=='__main__':
    export()
