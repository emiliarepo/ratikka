"""Serial lateral sweeps with live LOD selection. No GPU timers."""
import base64
import json
from browser import ROOT, OUT, serve, chromium
from routebook import TAKE

SWEEP = """async ([key,station,hz,rolling])=>{
  const s=ratikka.stage,c=s.city,r=s.routes[key], frames=[]
  const grow=c.grow,buffer=s.gl.bufferData,arrays=new WeakSet()
  let cpu,uploads,refresh
  c.grow=function(...args){
    const t=performance.now(),groups=grow.apply(this,args)
    cpu+=performance.now()-t
    if(groups!==c.active.get(args[0].key)?.trees){
      refresh++
      for(const group of groups)for(const m of group.children){
        arrays.add(m.instanceMatrix.array)
        arrays.add(m.instanceColor.array)
      }
    }
    return groups
  }
  s.gl.bufferData=function(target,data,...rest){
    if(arrays.has(data))uploads+=data.byteLength
    return buffer.call(this,target,data,...rest)
  }
  try{
    const stride=rolling?3:9
    for(let n=0;n*stride<=72;n++){
      cpu=uploads=refresh=0
      const steps=[]
      const p=r.pose(station+n*stride,0),q=r.pose(station+n*stride+12,-42)
      s.lens.fly({...p,y:p.y+2.2,pitch:.10,yaw:Math.atan2(p.x-q.x,p.z-q.z),fov:64})
      for(let j=0;j<hz/5;j++){
        const t=performance.now()
        s.frame(1/hz,{})
        steps.push(performance.now()-t)
      }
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
          if(a[k+5]>3&&Math.hypot(s.camera.position.x-a[k+12],s.camera.position.z-a[k+14])<22){
            near++
            if(g.attributes.position.count<30)flat++
          }
        }
      }
      for(const g of parts)for(const a of [...Object.values(g.attributes),g.index])bytes+=a.array.byteLength
      const {calls,triangles}=s.display.info.render
      if(s.gl.getError()||c.failed.size)throw Error(key)
      frames.push({eye:s.camera.position.toArray(),cpu,uploads,refresh,steps,vertices,bytes,near,flat,draws,calls,triangles,
        image:(rolling?n%6===0 || refresh || n===15 || n===17:n%4===0)?document.querySelector('#world').toDataURL().split(',')[1]:null})
    }
  }finally{c.grow=grow;s.gl.bufferData=buffer}
  return frames
}"""


def main(label,rolling=False):
    out = OUT/'foliage'/label
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        for quality,touch in [(0,False),(2,False)]+([] if rolling else [(0,True)]):
            page = client.new_page(viewport=dict(width=800,height=500),has_touch=touch)
            errors = []
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
            page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences',JSON.stringify({{quality:{quality}}}))")
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke',timeout=90000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
            cases=[('12-1',1400,'summer'),('12-0',5318,'summer'),
                   ('11-0',483,'autumn'),('13-0',3525,'winter'),('12-0',3834,'spring')]
            if rolling:
                cases=[(key,d,season) for key,d in [('12-1',1400),('12-0',5318),('13-0',3525)]
                       for season in ('summer','winter')]
            for key,station,season in cases:
                for hz in ([15,60] if rolling or key.startswith('12') and station!=3834 else [15]):
                    name=f'{quality}-{int(touch)}-{key}-{station}-{hz}'
                    if rolling:name+=f'-{season}'
                    shot=[key,station,0,0,0,0,0,64,13]
                    data=page.evaluate(TAKE,[shot,'clear',season,'saloon' if hz==15 else 'cab',quality,hz,None])
                    (out/f'{name}-seat.png').write_bytes(base64.b64decode(data['pixels']))
                    rows=page.evaluate(SWEEP,[key,station,hz,rolling])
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
    main(sys.argv[1],'--rolling' in sys.argv)
