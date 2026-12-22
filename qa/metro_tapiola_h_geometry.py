"""Check fitted H walking surfaces in the native renderer; not a station or pack enablement."""
from pathlib import Path
import argparse
import json
from browser import ROOT, chromium, serve

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture',type=Path)
args=parser.parse_args()
with serve(ROOT/'web') as url,chromium() as browser:
 page=browser.new_page(viewport=dict(width=1320,height=820))
 page.route('**/proof',lambda r:r.fulfill(content_type="text/html",body="""<body><script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script></body>"""))
 page.goto(url+'/proof')
 fixture=json.loads(args.fixture.read_text())['stationFixture']
 result=page.evaluate("""async st=>{
   const T=await import('three')
   const {createTapiola}=await import('/metro/tapiola/index.js')
   const {tapiolaHRoute,H_POINT,H_PLATFORM_LANDING,H_HALL_Y,tapiolaH}=await import('/metro/tapiola/h-route.js')
   st.entrances=[{id:tapiolaH,label:'H',x:H_POINT[0],y:H_POINT[1],z:H_POINT[2],landing:H_PLATFORM_LANDING}]
   const route=tapiolaHRoute(st),r=new T.Raycaster(),g=new T.Vector3(0,-1,0),stats={}
   for(const tier of ['high','light']){
     const v=createTapiola(st,tier,{platform:-24,hall:H_HALL_Y,westHalf:-9,terminal:1})
     v.update(43200)
     const s={checks:0,rays:0,miss:[],block:[]};stats[tier]=s
     for(const [a,b,y] of [[.04,route.lift.top,H_POINT[1]],[route.lift.bottom+.04,route.length,H_HALL_Y]]){
       v.moveLift({y,door:1});v.group.updateMatrixWorld(true)
       const N=Math.ceil((b-a)/.28)
       for(let i=0;i<=N;i++)for(const d of [0,.28,-.28]){
         const at=a+(b-a)*i/N,q=route.sample(at,d)
         r.set(new T.Vector3(q.x,q.y+.20,q.z),g);r.far=.36
         const floor=r.intersectObject(v.group,true)[0]
         if(!floor||Math.abs(q.y-floor.point.y)>.15)s.miss.push([at,d,q.x,q.y,q.z,floor?.point.y])
         s.checks++
         if(i===N)continue
         const p=route.sample(at+(b-a)/N,d)
         for(const h of [.46,1.58]){
           r.ray.origin.set(q.x,q.y+h,q.z)
           const to=new T.Vector3(p.x-q.x,p.y-q.y,p.z-q.z)
           r.far=to.length()-.001;r.ray.direction.copy(to.normalize())
           const hit=r.intersectObject(v.group,true)[0]
           if(hit)s.block.push([at,d,h,q.x,q.y,q.z,hit.point.toArray()])
           s.rays++
         }
       }
     }
     v.dispose()
     s.totMiss=s.miss.length;s.totBlock=s.block.length
     s.miss=s.miss.slice(0,30);s.block=s.block.slice(0,35)
   }
   return stats
 }""",fixture)
 print(result,flush=True)
 for tier,checked in result.items():
  assert not checked['totMiss'] and not checked['totBlock'],(tier,checked)
