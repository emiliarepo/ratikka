import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Mesh,Ray,Triangle,Vector3} from 'three'
import type {Object3D} from 'three'
import {asRecord} from '../qa/bridge-walks.mjs'
import {clearance,Obstacles,type Point} from '../qa/rail-clearance.mjs'
import {coastPlan} from '../web/stations/rail/coast-plan.js'
import {createRata} from '../web/stations/rail/index.js'

// City checks unpack the city in web/city.
const file=`${process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname}/paths.rc`
const paths=existsSync(file)?asRecord(JSON.parse(gunzipSync(readFileSync(file)).toString()),'paths.rc'):undefined
const routes=paths?Object.entries(asRecord(paths.routes,'routes')).map(([key,r])=>[key,asRecord(r,key)] as const):[]
const isPoint=(p:unknown):p is Point=>Array.isArray(p)&&p.length>2&&p.every(Number.isFinite)
/** Metres around a station that belong to it. */
const REACH=25

const skip=!routes.some(([key])=>key==='A-0')&&'no city with trains on the coast line'
/** All railway stations, and where those of the coast line are. */
const built=()=>{
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  const rata=createRata(paths)
  assert(rata)
  const mapped=asRecord(paths?.rata,'railway').islands,islands=Array.isArray(mapped)?mapped.map(i=>asRecord(i,'platform')):[]
  const stations=coastPlan.map(({name,decks})=>{
    const points=islands.filter(i=>Array.isArray(i.ids)&&i.ids.some(id=>decks.includes(id)))
      .flatMap(i=>Array.isArray(i.points)?i.points.filter(isPoint):[])
    assert(points.length,name)
    const [xs,zs]=[0,2].map(k=>points.map(p=>p[k]))
    return {name,x0:Math.min(...xs)-REACH,x1:Math.max(...xs)+REACH,z0:Math.min(...zs)-REACH,z1:Math.max(...zs)+REACH}
  })
  const at=(x:number,z:number)=>stations.find(s=>x>s.x0&&x<s.x1&&z>s.z0&&z<s.z1)
  rata.group.updateMatrixWorld(true)
  return {group:rata.group,at}
}
let model:ReturnType<typeof built>|undefined
const stations=()=>model??=built()
function eachTriangle(o:Mesh,use:(a:Vector3,b:Vector3,c:Vector3)=>void){
  const {position}=o.geometry.attributes,index=o.geometry.index,count=index?.count??position.count
  for(let i=0;i+2<count;i+=3){
    const corner=(k:number)=>new Vector3().fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld)
    use(corner(0),corner(1),corner(2))
  }
}

test('no part of a coast line station stands in the room of a train',{skip},()=>{
  const {group,at}=stations(),parts=new Obstacles()
  let found=0
  group.traverse((o:Object3D)=>{
    if(!(o instanceof Mesh)||'isInstancedMesh' in o)return
    eachTriangle(o,(a,b,c)=>{
      if(!at(a.x,a.z))return
      found++
      parts.add(o.name||o.parent?.name||'model',[a,b,c].flatMap(p=>p.toArray()))
    })
  })
  assert(found>1e5,`only ${found} triangles`)
  const wrong=new Set<string>()
  for(const [key,{vehicle,points}] of routes){
    if(vehicle!=='sm5'||!Array.isArray(points)||!points.every(isPoint))continue
    // The parts of the line beside each station.
    const runs:Point[][]=[[]]
    for(const p of points)if(at(p[0],p[2]))runs[runs.length-1].push(p);else if(runs[runs.length-1].length)runs.push([])
    for(const run of runs)for(const {what,at:[x,y,z],reach} of clearance(run,parts,()=>-Infinity))
      wrong.add(`${at(x,z)?.name}: ${what} is ${reach.toFixed(2)} m in the way of ${key} at ${[x,y,z].map(n=>n.toFixed(1))}`)
  }
  assert.deepEqual([...wrong],[])
})

test('nothing hides a departure board from a passenger in front of it, on either side',{skip},()=>{
  const {group,at}=stations(),boards:{middle:Vector3,out:Vector3,right:Vector3,view:Box3,near:Triangle[]}[]=[],meshes:Mesh[]=[]
  group.traverse((o:Object3D)=>{
    if(!(o instanceof Mesh)||'isInstancedMesh' in o)return
    if(o.name!=='Näytöt ja kellot'){
      if(!o.material.transparent&&!o.name.includes('Viisarit'))meshes.push(o)
      return
    }
    const {position}=o.geometry.attributes
    for(let i=0;i+3<position.count;i+=4){
      const [a,b,c,d]=[0,1,2,3].map(k=>new Vector3().fromBufferAttribute(position,i+k).applyMatrix4(o.matrixWorld))
      // Clocks and the lists by the ways in are less wide than the boards.
      if(a.distanceTo(b)<3*a.distanceTo(d))continue
      const middle=a.clone().add(c).multiplyScalar(.5),right=b.clone().sub(a).normalize(),out=new Vector3(-right.z,0,right.x)
      boards.push({middle,out,right,near:[],view:new Box3().setFromPoints([middle,middle.clone().addScaledVector(out,8)]).expandByScalar(1.1)})
    }
  })
  const count=new Map<string,number>()
  for(const {middle:{x,z}} of boards){
    const name=at(x,z)?.name
    if(name)count.set(name,(count.get(name)??0)+1)
  }
  for(const {name} of coastPlan)assert((count.get(name)??0)>=4,`${name} has ${count.get(name)??0} faces of boards`)
  const bounds=new Box3()
  for(const mesh of meshes){
    bounds.setFromObject(mesh)
    const close=boards.filter(b=>bounds.intersectsBox(b.view))
    if(close.length)eachTriangle(mesh,(...corners)=>{
      bounds.setFromPoints(corners)
      for(const b of close)if(bounds.intersectsBox(b.view))b.near.push(new Triangle(...corners))
    })
  }
  const ray=new Ray(),hit=new Vector3(),wrong:string[]=[]
  for(const {middle,out,right,near} of boards){
    // Passengers look up at the board from four distances. Part of it is hidden when two of nine places on it are.
    const hidden=[3,4.5,6,8].filter(distance=>{
      const eye=middle.clone().addScaledVector(out,distance).setY(middle.y-1)
      return Array.from({length:9},(_,k)=>middle.clone().addScaledVector(right,(k-4)*.19)).filter(to=>{
        const far=to.distanceTo(eye)
        ray.set(eye,to.sub(eye).normalize())
        return near.some(({a,b,c})=>ray.intersectTriangle(a,b,c,false,hit)&&hit.distanceTo(eye)<far-.25)
      }).length>1
    })
    if(hidden.length>2)wrong.push(`${at(middle.x,middle.z)?.name??'Another station'} at ${middle.toArray().map(n=>n.toFixed(1))}`)
  }
  assert(boards.length>400)
  assert.deepEqual(wrong,[])
})
