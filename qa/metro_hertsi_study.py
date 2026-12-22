"""Render+probe the private Herttoniemi architecture; does not add a station to the game."""
from argparse import ArgumentParser
from pathlib import Path
import json
from qa.browser import OUT, ROOT, chromium, hardware, serve
from qa.metro_east_dock_art import read_fixture

HTML='''<!doctype html><meta charset="UTF-8">
<title>Private study · Herttoniemi station, RATIKKA</title>
<style>body {margin:0;overflow:hidden;background:#d3d5d5}</style>
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'''

JS=r'''async ({digest,trial}) => {
    const T=await import('three')
    const {createHerttoniemiStudy}=await import('/metro/hertsi/model.js')
    const fit=trial?(await import('/metro/east-access/dock-study.js')).eastDockStudy(digest,trial):undefined
    const {hertsiWorld,hertsiLocal,HERTSI_BANKS,HERTSI_LEVELS}=await import('/metro/hertsi/survey.js')
    const {hertsiWalkingPlan}=await import('/metro/hertsi/access.js')
    const canvas=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    canvas.setSize(innerWidth,innerHeight)
    canvas.setClearColor(0xa6b8bf,1)
    document.body.appendChild(canvas.domElement)
    const scene=new T.Scene()
    const cam=new T.PerspectiveCamera(54,innerWidth/innerHeight,.065,420)
    const stage = new T.Mesh(new T.PlaneGeometry(112,66),new T.MeshBasicMaterial({color:0xb2aaa0}))
    const [ex,ey,ez]=hertsiWorld([0,HERTSI_LEVELS.hall-.08,0])
    stage.rotation.x=-Math.PI/2;stage.position.set(ex,ey,ez)
    // Keep an outdoor context plane only in entrance shots. It is not in the mesh QA.
    window.poses={
      'a-approach':[[5,13.43,18],[-3.0,13.55,2],55,true],
      'ab-aisle':[[.7,13.43,7.77],[-7.8,13.23,-4.75],60,true],
      'ab-oblique':[[10.59,13.43,-6.69],[-9.5,12.95,2.1],62,true],
      'ab-bank':[[-17.45,8.53,.1],[-5.4,12.2,.12],61,true],
      'platform':[[-54.52,8.54,-3.95],[1.3,9.43,-2.91],62,false],
      'c-passage':[[-94.2,8.54,.02],[-112,8.50,.5],57,false],
      'c-door':[[-108.66,13.44,-7.77],[-112.9,13.88,1.12],60,false]
    }
    const cached=new Map()
    const get=(tier)=>{
      if(!cached.has(tier))cached.set(tier,createHerttoniemiStudy(tier,'all',fit?.hertsi))
      return cached.get(tier)
    }
    window.capture=(name,tier='high')=>{
      const [from,to,fov,outdoor]=window.poses[name]
      scene.clear()
      scene.add(get(tier).group)
      if(outdoor&&name!=='ab-bank') scene.add(stage)
      cam.fov=fov;cam.updateProjectionMatrix()
      cam.position.fromArray(hertsiWorld(from))
      cam.lookAt(new T.Vector3(...hertsiWorld(to)))
      canvas.render(scene,cam)
      return {draws:canvas.info.render.calls,triangles:canvas.info.render.triangles}
    }
    const r=new T.Raycaster(),down=new T.Vector3(0,-1,0)
    const {platform,hall}=HERTSI_LEVELS,stats={}
    for(const tier of ['high','light']){
      const study=get(tier); study.group.updateMatrixWorld(true)
      const res=stats[tier]={floorChecks:0,walkChecks:0,misses:[],blocked:[]}
      function p(q){return new T.Vector3(...hertsiWorld(q))}
      function probe(a,b,t,h,kind){
        const q=a.map((x,j)=>x+(b[j]-x)*t), origin=p(q)
        r.set(origin.clone().add(new T.Vector3(0,h,0)),down);r.far=h+.26
        const hits=r.intersectObject(study.group,true)
        const floor=hits.some(hit=>Math.abs(hit.point.y-origin.y)<(kind==='bank'?.179:kind.includes('threshold')?.083:.035))
        if(!floor)res.misses.push({q,kind,best:hits[0]?.point.y})
        res.floorChecks++
        return q
      }
      function walk(a,b,kind,radius=.28){
        const N=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.22)
        const dx=(b[0]-a[0])/N,dz=(b[2]-a[2])/N, dy=(b[1]-a[1])/N
        const n=Math.hypot(dx,dz)
        if(!n)return
        for(const lateral of [-radius,0,radius])for(let i=0;i<=N;i++){
          const offset=(q)=>[q[0]-dz/n*lateral,q[1],q[2]+dx/n*lateral]
          const q=probe(offset(a),offset(b),i/N,.20,kind)
          if(i===N)continue
          const v=p([q[0]+dx,q[1]+dy,q[2]+dz])
          for(const y of [.44,1.49]){
            const u=p(q).add(new T.Vector3(0,y,0)), d=v.clone().add(new T.Vector3(0,y,0)).sub(u)
            r.set(u,d.clone().normalize());r.far=d.length()-.001
            const hit=r.intersectObject(study.group,true)[0]
            if(hit)res.blocked.push({q,kind,y,hit:hertsiLocal(hit.point.toArray())})
            res.walkChecks++
          }
        }
      }
      for(const z of [-3.88,3.88])walk([-92,platform,z],[17.7,platform,z],'island')
      for(const b of HERTSI_BANKS)for(const l of b.lanes)walk([b.lower,platform+.005,l.z],[b.upper-.006*Math.sign(b.upper-b.lower),hall,l.z],'bank')
      walk([0,hall,5.6],[-6.35,hall,5.6],'AB shared hall')
      walk([-6.35,hall,5.6],[-6.35,hall,-5.6],'AB shared hall')
      walk([-6.35,hall,-5.6],[0,hall,-5.6],'AB shared hall')
      walk([-101.83,platform,0],[-93.6,platform,0],'C gallery')
      for(const name of ['A','B','C1','C2']){
        const plan=hertsiWalkingPlan(name)
        for(const [i,l] of plan.legs.entries()){
          const a=hertsiLocal(l.from),b=hertsiLocal(l.to)
          const kind=l.stairs?'bank':i===0?name+' threshold':name+' connector'
          walk(a,b,kind,.27)
          walk(b,a,kind,.27)
        }
      }
      res.missCount=res.misses.length;res.blockCount=res.blocked.length
      res.missKinds=[...new Set(res.misses.map(x=>x.kind))]
      res.misses=res.misses.slice(0,8);res.blocked=res.blocked.slice(0,12)
    }
    return stats
}'''

def main():
    command=ArgumentParser(description=__doc__)
    command.add_argument('--rail-study',type=Path)
    args=command.parse_args()
    digest,trial=read_fixture(args.rail_study) if args.rail_study else (None,None)
    out=OUT/('metro-hertsi-fitted-study' if trial else 'metro-hertsi-study')
    out.mkdir(parents=True,exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as app:
        page=app.new_page(viewport=dict(width=1320,height=820))
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.route('**/proof', lambda route:route.fulfill(content_type='text/html',body=HTML))
        page.goto(url+'/proof')
        print(hardware(page))
        result=page.evaluate(JS,dict(digest=digest,trial=trial))
        for name in page.evaluate('Object.keys(poses)'):
            print(name,page.evaluate('x=>capture(x)',name))
            page.screenshot(path=str(out/f'{name}.jpg'),type='jpeg',quality=92)
        print(json.dumps(result,indent=2))
        assert not errors,errors
        for tier,checked in result.items():
            assert not checked['missCount'] and not checked['blockCount'],(tier,checked)

if __name__=='__main__':
    main()
