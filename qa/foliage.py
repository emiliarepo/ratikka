"""Serial lateral sweeps with live LOD selection. No GPU timers."""
import base64
import json
from browser import ROOT, OUT, serve, chromium
from routebook import TAKE

SWEEP = """async ([key,station,hz])=>{
  const s=ratikka.stage,c=s.city,r=s.routes[key], frames=[]
  for(let n=0;n<=8;n++){
    const p=r.pose(station+n*9,0),q=r.pose(station+n*9+12,-42)
    s.lens.fly({...p,y:p.y+2.2,pitch:.10,yaw:Math.atan2(p.x-q.x,p.z-q.z),fov:64})
    for(let j=0;j<hz/5;j++)s.frame(1/hz,{})
    const parts=new Set()
    let vertices=0,bytes=0,near=0,flat=0,draws=0
    for(const row of c.active.values())for(const group of row.trees)for(const m of group.children){
      const g=m.geometry
      parts.add(g)
      draws++
      vertices+=m.count*g.attributes.position.count
      bytes+=m.instanceMatrix.array.byteLength+m.instanceColor.array.byteLength
      for(let i=0;i<m.count;i++){
        const a=m.instanceMatrix.array,k=i*16
        if(a[k+5]>3&&Math.hypot(p.x-a[k+12],p.z-a[k+14])<22){
          near++
          if(g.attributes.position.count<30)flat++
        }
      }
    }
    for(const g of parts)for(const a of [...Object.values(g.attributes),g.index])bytes+=a.array.byteLength
    const {calls,triangles}=s.display.info.render
    if(s.gl.getError()||c.failed.size)throw Error(key)
    frames.push({vertices,bytes,near,flat,draws,calls,triangles,
      image:n%4===0?document.querySelector('#world').toDataURL().split(',')[1]:null})
  }
  return frames
}"""


def main(label):
    out = OUT/'foliage'/label
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        for quality,touch in [(0,False),(2,False),(0,True)]:
            page = client.new_page(viewport=dict(width=800,height=500),has_touch=touch)
            errors = []
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
            page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences',JSON.stringify({{quality:{quality}}}))")
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke',timeout=90000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
            for key,station,season in [('12-1',1400,'summer'),('12-0',5318,'summer'),
                                       ('11-0',483,'autumn'),('13-0',3525,'winter'),('12-0',3834,'spring')]:
                for hz in ([15,60] if key.startswith('12') and station!=3834 else [15]):
                    name=f'{quality}-{int(touch)}-{key}-{station}-{hz}'
                    shot=[key,station,0,0,0,0,0,64,13]
                    data=page.evaluate(TAKE,[shot,'clear',season,'saloon' if hz==15 else 'cab',quality,hz,None])
                    (out/f'{name}-seat.png').write_bytes(base64.b64decode(data['pixels']))
                    rows=page.evaluate(SWEEP,[key,station,hz])
                    for n,row in enumerate(rows):
                        image=row.pop('image')
                        if image:
                            (out/f'{name}-{n}.png').write_bytes(base64.b64decode(image))
                    (out/f'{name}.json').write_text(json.dumps(rows))
                    print(name,max(r['flat'] for r in rows),rows[-1],flush=True)
                    assert not errors,errors[:3]
            page.close()


if __name__=='__main__':
    import sys
    main(sys.argv[1])
