// Survey only intended bearing points. Open bays are separate clearance probes.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {BufferGeometry,Mesh,Object3D,Ray,Vector3} from 'three'
import {list,numbers,record} from '../web/core/rc.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {createPasilansilta} from '../web/town/bridges/pasila/index.js'
import {createRata} from '../web/stations/rail/index.js'
import {createTripla} from '../web/town/landmarks/tripla/index.js'
import {withStationCanvas} from '../tests/fixtures/metro-geometry.mjs'

export type Anchor={
  feature:string
  // Local plan, world height hint for the intended floor and a height inside the load.
  u:number;v:number;level:number;inside:number
  role:'bearing'|'clearance'
}
type Floor=(x:number,z:number,level:number)=>number
const mm=(n:number)=>Math.round(n*1000)/1000

// Intersect a plumb line with outward-wound, closed structural solids.
// Collapse duplicate hits on triangle diagonals, retaining opposite faces
// where a column and its load meet. Detached debris cannot ground a load.
function sections(root:Object3D,x:number,z:number){
  const ray=new Ray(new Vector3(x,0,z),new Vector3(0,1,0))
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
  const spans:[number,number][]=[]
  root.traverseVisible(mesh=>{
    if(!(mesh instanceof Mesh)||!(mesh.geometry instanceof BufferGeometry))return
    const geometry:BufferGeometry=mesh.geometry
    const pos=geometry.getAttribute('position'),index=geometry.index
    const vertex=(p:Vector3,i:number)=>p.fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
    const bottoms=new Set<number>(),tops=new Set<number>()
    for(let i=0;i<(index??pos).count;i+=3){
      vertex(a,i);vertex(b,i+1);vertex(c,i+2)
      if(x<Math.min(a.x,b.x,c.x)||x>Math.max(a.x,b.x,c.x)||
         z<Math.min(a.z,b.z,c.z)||z>Math.max(a.z,b.z,c.z))continue
      ray.origin.y=Math.min(a.y,b.y,c.y)-1
      if(!ray.intersectTriangle(a,b,c,false,hit))continue
      const down=(b.x-a.x)*(c.z-a.z)>(b.z-a.z)*(c.x-a.x)
      const faces=down?bottoms:tops
      faces.add(mm(hit.y))
    }
    const ends=[...tops].sort((a,b)=>a-b)
    for(const lo of bottoms){
      const hi=ends.find(h=>h>lo)
      if(hi!==undefined)spans.push([lo,hi])
    }
  })
  return spans.sort(([a],[b])=>b-a)
}

export function checkAnchors(root:Object3D,anchors:readonly Anchor[],floor:Floor){
  root.updateWorldMatrix(true,true)
  const samples=anchors.map(({feature,u,v,level,inside,role})=>{
    const point=root.localToWorld(new Vector3(u,0,v))
    const {x,z}=point,surface=floor(x,z,level)
    if(![x,z,level,surface,inside].every(Number.isFinite)||!(inside>surface))throw Error('Invalid anchor level for '+feature)
    const spans=sections(root,x,z)
    let base:number|null=null
    for(const [lo,hi] of spans){
      if(lo>inside)continue
      if(hi>=(base??inside)-.002)base=lo
    }
    const gap=base===null?null:mm(base-surface)
    const status=role==='clearance'?
      (spans.some(([lo,hi])=>lo<inside&&hi>surface+.05)?'obstruction':'clear'):
      gap===null?'missing':gap>.05?'floating':'supported'
    return {key:feature+'@'+mm(x)+','+mm(z),feature,x:mm(x),z:mm(z),base,surface:mm(surface),gap,status}
  }).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)
  return {samples,findings:samples.filter(s=>s.status!=='supported'&&s.status!=='clear')}
}

export function triplaAnchors(city=new URL('../web/city/',import.meta.url)){
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',city))).toString())
  const paths=read('paths')
  if(!record(paths)||!record(paths.pasila)||!list(paths.pasila.rows)||!paths.pasila.rows.every(numbers))
    throw Error('Missing Pasila section rows')
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',city),'utf8')),paths)
  const bridge=createPasilansilta(paths),rail=createRata(paths,true)
  if(!bridge||!rail)throw Error('Missing station surface providers')
  ground.pasila=bridge
  ground.rata=rail
  // Clipping the buried contact at 30 m removes the podium's bottom face.
  // Trace the closed solids before rendering assigns the shared face to the wall.
  const tripla=createTripla(paths.pasila.rows,'solids')
  try{
    const anchors:Anchor[]=[]
    for(let v=-140;v<=-42;v++){
      const passage=v>=-89&&v<=-71
      for(const u of [68,73,78.2]){
        anchors.push({feature:u<75?'tripla/railway':'tripla/pavement',u,v,level:25,inside:29,role:'clearance'})
      }
      anchors.push({feature:passage?'tripla/opastinsilta':'tripla/east-podium',u:76.3,v,level:25,
        inside:passage?29:30.5,role:passage?'clearance':'bearing'})
    }
    // Nearby stations build with their platform boards at the first surface query.
    return withStationCanvas(()=>checkAnchors(tripla.group,anchors,(x,z,y)=>{
      const key=cellKey(x,z)
      if(!ground.tiles.has(key))ground.tiles.set(key,hydrate(read('tiles/'+key)))
      return ground.surface(x,z,y).y
    }))
  }finally{tripla.dispose();bridge.dispose();rail.dispose()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const city=process.argv[2]
  console.log(JSON.stringify(triplaAnchors(city?pathToFileURL(city+'/'):undefined)))
}
