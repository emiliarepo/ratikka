"""Exact native game Ground before and after the private b743328 A/B aperture."""
from base64 import b64decode
import argparse
from pathlib import Path
import gzip
import json

from qa.browser import OUT, ROOT, chromium, hardware, serve

MOVE=r'''async ({after,quality})=>{
  const T=await import('three')
  const {hertsiRoute}=await import('/stations/metro/hertsi/access.js')
  const {createHerttoniemiStudy}=await import('/stations/metro/hertsi/model.js')
  const {hertsiWorld}=await import('/stations/metro/hertsi/survey.js')
  const app=ratikka,{stage}=app,g=stage.city.ground
  app.frame=()=>{}
  const samples=[]
  for(const name of ['A','B','C1','C2']){
    const r=hertsiRoute(name,0),[x,y,z]=r.street,h=r.outward
    await stage.city.prepare({x,y,z,tx:Math.sin(h),tz:-Math.cos(h)})
    const test=(offset,input,outer,inner)=>{
      const xx=Math.sin(h),zz=-Math.cos(h),nx=Math.cos(h),nz=Math.sin(h)
      const point=(d)=>({x:x+d*xx+offset*nx,y:y+input,z:z+d*zz+offset*nz})
      const start=point(outer), S=g.surface(start.x,start.z,start.y)
      const p={x:start.x,y:input?start.y:S.y,z:start.z}
      let failure,maxRise=0
      const step=Math.sign(inner-outer)*.04
      for(let d=outer;Math.abs(d-inner)>.02;d+=step){
        const e=p.y
        if(!g.move(p,step*xx,step*zz,false)){failure={d,height:p.y};break}
        maxRise=Math.max(maxRise,Math.abs(p.y-e))
      }
      return {offset,input,outer,inner,ok:!failure,failure,maxRise}
    }
    const rows=[]
    for(const d of [-.31,0,.31]){
      rows.push(test(d,0,9,-.17),test(d,0,-.17,9))
      // Starting four metres below the door is not an allowed first step.
      if(after)rows.push(test(d,-4.8,1.8,-.17))
    }
    const fringe=after&&(name==='A'||name==='B')?[test(-1.35,0,4,.02),test(1.35,0,4,.02)]:null
    samples.push({name,rows,fringe})
  }
  const route=hertsiRoute('A',0),[x,y,z]=route.street,h=route.outward
  await stage.city.prepare({x,y,z,tx:-Math.sin(h),tz:Math.cos(h)})
  const view=stage.camera.clone()
  const camera=(d,l)=>[x+Math.sin(h)*d+Math.cos(h)*l,y+1.57,z-Math.cos(h)*d+Math.sin(h)*l]
  view.position.fromArray(camera(5.1,-.67))
  view.lookAt(new T.Vector3(x,y+1.52,z))
  view.fov=54;view.updateProjectionMatrix();view.updateMatrixWorld(true)
  stage.surface(view,43200,0,true)
  const gl=stage.display
  if(after){
    // Identical surface camera plus the bounded passage render pass, not
    // terrain cutting. The packed street hit tests stay on the original DEM.
    const shaped=new T.Scene(),arch=createHerttoniemiStudy(quality,'AB')
    const wall=new T.Shape()
    wall.moveTo(-750,-500);wall.lineTo(750,-500);wall.lineTo(750,500);wall.lineTo(-750,500);wall.closePath()
    const door=new T.Path()
    door.moveTo(-1.26,11.58);door.lineTo(-1.26,14.24);door.lineTo(1.26,14.24);door.lineTo(1.26,11.58);door.closePath()
    wall.holes.push(door)
    const matte=new T.Mesh(new T.ShapeGeometry(wall),new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false}))
    matte.position.fromArray(hertsiWorld([0,0,10.65]))
    matte.rotation.y=Math.atan2(.692,.722)
    matte.renderOrder=-200
    shaped.add(matte,arch.group)
    const previous=gl.autoClear,exposure=gl.toneMappingExposure
    gl.autoClear=false;gl.toneMappingExposure=1;gl.clearDepth()
    gl.render(shaped,view)
    gl.autoClear=previous;gl.toneMappingExposure=exposure
    arch.dispose();matte.geometry.dispose();matte.material.dispose()
  }
  const png=gl.domElement.toDataURL('image/jpeg',.92).split(',')[1]
  return {samples,png,gl:stage.display.getContext().getError(),failed:stage.city.failed.size}
}'''

def run(args):
    out=OUT/'metro-hertsi-ground'
    out.mkdir(parents=True,exist_ok=True)
    data=gzip.decompress(args.patched.read_bytes())
    with serve(ROOT/'web') as url, chromium() as app:
        for quality in args.quality:
            for after in (False,True):
                page=app.new_page(viewport=dict(width=1320,height=820))
                errors=[]
                page.on('pageerror', lambda e:errors.append(str(e)))
                if after:
                    page.route('**/city/tiles/24_-15.rc*',lambda r:r.fulfill(body=data,content_type='application/json'))
                page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}))'%(0 if quality=='light' else 2))
                page.goto(url+'/?qa')
                page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
                assert not errors,errors
                print(hardware(page),flush=True)
                result=page.evaluate(MOVE,dict(after=after,quality=quality))
                (out/f'{quality}-{"after" if after else "before"}.jpg').write_bytes(b64decode(result.pop('png')))
                print(json.dumps(dict(after=after,quality=quality,**result)),flush=True)
                assert not errors and not result['gl'] and not result['failed'],(errors,result)
                for entry in result['samples']:
                    for row in entry['rows']:
                        actual=after or entry['name'].startswith('C')
                        must=row['ok'] if not row['input'] else not row['ok']
                        if actual or row['outer']==9:
                            assert must==actual,(quality,after,entry,row)
                        if row['ok']:
                            assert row['maxRise']<.06,row
                    if entry['fringe']:assert not any(r['ok'] for r in entry['fringe']),entry
                page.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('patched',type=Path)
    parser.add_argument('--quality',nargs='+',choices=['light','high'],default=['high','light'])
    run(parser.parse_args())
