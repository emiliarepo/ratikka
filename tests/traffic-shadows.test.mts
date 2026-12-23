import test from 'node:test'
import assert from 'node:assert/strict'
import {BatchedMesh,Matrix4,Mesh,PerspectiveCamera,Vector3,type Object3D} from 'three'
import {Route} from '../web/core/route.js'
import {Fleet} from '../web/scene/fleet.js'
import {joinCasters} from '../web/render/shadows.js'
import type {Session} from '../web/travel/session.js'

const noop=()=>{}
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
  getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(own,key)=>Reflect.get(own,key)??noop})})}})

const casting=(root:Object3D)=>{
  const found:Mesh[]=[]
  root.traverse(o=>{if(o instanceof Mesh&&o.castShadow)found.push(o)})
  return found
}
/** The corners of all triangles, where they stand in the city. */
function corners(mesh:Mesh,place:Matrix4,start:number,count:number){
  const {index,attributes:{position}}=mesh.geometry,out:Vector3[]=[]
  for(let i=start;i<start+count;i++)out.push(new Vector3().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(place))
  return out
}

for(const stock of ['x34','x54'] as const)test(`a passing ${stock} casts its shadow in one piece, with every part in its place`,()=>{
  const points:[number,number,number][]=Array.from({length:401},(_,i)=>[i,i*.02,Math.sin(i/40)*20])
  const route=new Route('13-0',{line:'13',destination:'Pasila',first:0,last:400,length:400,points,speed:Array<number>(401).fill(30),
    stops:[{s:0,side:1,name:'Nihti'},{s:400,side:1,name:'Pasila'}]})
  let whole:ReturnType<typeof joinCasters>,before:Mesh[]=[],shown=true,released=0
  const fleet=new Fleet({'13-0':route},car=>{
    before=casting(car).filter(o=>!o.userData.joined)
    whole=joinCasters(car)
    return {show(on){shown=on},release(){released++}}
  })
  const entry={uid:7,key:'13-0',stock,s:120,speed:5,doors:0,doorSide:1,direction:1,traction:0,brake:0,number:403}
  // Seen from a car, everything else is the simple kind.
  const game={mode:'dash',traffic:[entry],train:entry,ownsParkedCar:()=>false} as unknown as Session
  const ctx={time:1,clock:36000,weather:'clear',night:0,contactHeight:()=>5.85} as unknown as Parameters<Fleet['update']>[1]
  Object.assign(fleet,{current:{group:{visible:false},livery:'city'}})
  const camera=new PerspectiveCamera(),stand=(away:number)=>{
    const {x,y,z}=route.pose(entry.s)
    camera.position.set(x,y,z+away)
    fleet.update(game,ctx,camera,true,null,0)
    fleet.group.updateMatrixWorld(true)
  }
  stand(10)
  const [{train}]=fleet.visible
  assert.ok(whole?.mesh instanceof BatchedMesh)
  assert.ok(before.length>=9,String(before.length))
  assert.deepEqual(casting(train.group),[],'Nothing is drawn a second time')
  for(const s of [120,163]){
    entry.s=s
    stand(10)
    whole.follow()
    const {mesh}=whole,at=new Matrix4()
    before.forEach((part,i)=>{
      const {start,count}=part.geometry.drawRange,all=Math.min(count,(part.geometry.index?.count??part.geometry.attributes.position.count)-start)
      const own=mesh.getGeometryRangeAt(i)
      assert.ok(own)
      mesh.getMatrixAt(i,at).premultiply(mesh.matrixWorld)
      const joined=corners(mesh,at,own.start,own.count),apart=corners(part,part.matrixWorld,start,all)
      assert.equal(joined.length,apart.length)
      assert.ok(joined.every((p,k)=>p.distanceTo(apart[k])<.001))
    })
  }
  stand(120)
  assert.equal(shown,false,'Too far away for a shadow')
  stand(10)
  assert.equal(shown,true)
  train.dispose()
  assert.equal(released,1)
})
