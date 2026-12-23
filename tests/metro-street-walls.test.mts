import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,DynamicDrawUsage,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial} from 'three'
import {Ground} from '../web/town/ground/spatial.js'
import {doorWalls} from '../web/stations/parts/access/door-walls.js'
import {works} from '../web/core/works.js'
import {matinkylaRoom} from '../web/stations/metro/matinkyla/room.js'
import {createHerttoniemiStudy} from '../web/stations/metro/hertsi/model.js'
import {hertsiOutward} from '../web/stations/metro/hertsi/access.js'
import {HERTSI_PORTALS} from '../web/stations/metro/hertsi/survey.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import type {StreetThreshold} from '../web/stations/parts/access/street-portal.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'

type Spot=[out:number,side:number]
const flat=()=>new Ground({cells:[]},{bridges:[],platforms:[]})
const reaches=([a,b]:Spot,[c,d]:Spot)=>Math.hypot(a-c,b-d)<1e-6
/** Walk along the plan of a door, on open ground, and say where the walker ends. */
function walk(ground:Ground,{point,outward}:StreetThreshold,path:Spot[],y=point[1]):Spot{
  const s=Math.sin(outward),c=Math.cos(outward)
  let [out,side]=path[0]
  const at=(o:number,v:number):Point=>[point[0]+o*s+v*c,y,point[2]-o*c+v*s]
  for(const [o,v] of path.slice(1)){
    const steps=Math.ceil(Math.hypot(o-out,v-side)/.05),du=(o-out)/steps,dv=(v-side)/steps
    for(let i=0;i<steps;i++){
      const [x,,z]=at(out+du,side+dv)
      if(ground.passageContact?.(at(out,side),x,z)===false)return [out,side]
      out+=du;side+=dv
    }
  }
  return [out,side]
}
function box(model:Group,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new Mesh(new BoxGeometry(w,h,d),new MeshBasicMaterial())
  mesh.position.set(x,y+h/2,z)
  model.add(mesh)
  mesh.updateMatrixWorld()
  return mesh
}

test('People on the street meet the walls that a station draws, and nothing else',()=>{
  // The door looks along +x. Its side axis runs along +z.
  const door:StreetThreshold={point:[0,0,0],outward:Math.PI/2,halfWidth:1},model=new Group(),ground=flat()
  box(model,0,0,3,.1,2.5,4)
  box(model,0,0,-3,.1,2.5,4)
  // A closed leaf in the doorway, a kerb and a sign.
  box(model,0,0,0,.05,2.2,2)
  box(model,3,0,3,.3,.25,4)
  box(model,5,2.2,3,.3,.4,4)
  doorWalls(ground,[door],[model])
  assert.ok(reaches(walk(ground,door,[[6,0],[-1,0]]),[-1,0]),'the doorway stays open')
  for(const side of [3,-3,1.6,-1.6]){
    const [out]=walk(ground,door,[[6,side],[-1,side]])
    assert.ok(out>.2&&out<.35,'wall at '+side+': stopped at '+out)
  }
  assert.ok(reaches(walk(ground,door,[[.1,3],[2,3]]),[2,3]),'somebody against the wall can leave it')
  // The station draws a railing when its room is built.
  box(model,2.5,.95,-3,.05,.1,4)
  for(const tell of works.built)tell(model)
  assert.ok(walk(ground,door,[[6,-3],[-1,-3]])[0]>2.6,'a hand rail stops people')
})

test('Walls count from the feet, not from the door',()=>{
  const door:StreetThreshold={point:[0,0,0],outward:Math.PI/2,halfWidth:1},model=new Group(),ground=flat()
  // This wall stands on ground 1.8 m above the door.
  box(model,0,1.8,4,.1,1.5,4)
  doorWalls(ground,[door],[model])
  assert.ok(walk(ground,door,[[3,4],[-1,4]],1.8)[0]>.2)
  assert.ok(reaches(walk(ground,door,[[3,4],[-1,4]]),[-1,4]),'people below walk under it')
})

test('Every opening of every door stays free, also when a neighbour drew what stands in it',()=>{
  const door:StreetThreshold={point:[0,0,0],outward:Math.PI/2,halfWidth:1,
    corner:{point:[-3,0,4],outward:Math.PI,halfWidth:1}},next:StreetThreshold={point:[0,0,-5],outward:Math.PI/2,halfWidth:1}
  const model=new Group(),ground=flat()
  box(model,0,0,-1,.05,2.2,12)
  box(model,-3,0,4,2,2.2,.05)
  doorWalls(ground,[door,next],[model])
  for(const side of [-.7,.7,-5.7,-4.3])assert.ok(reaches(walk(ground,door,[[2,side],[-.9,side]]),[-.9,side]),'opening at '+side)
  for(const out of [-3.7,-2.3])assert.ok(reaches(walk(ground,door,[[out,5],[out,3.2]]),[out,3.2]),'corner at '+out)
  assert.ok(walk(ground,door,[[2,-2.5],[-1,-2.5]])[0]>.2,'the wall between the doors')
  // A railing leads to the door.
  box(model,.8,0,.85,1,1.1,.05)
  for(const tell of works.built)tell(model)
  assert.ok(reaches(walk(ground,door,[[.8,.77],[.8,0]]),[.8,0]),'somebody at the railing can step away')
  assert.equal(ground.passageContact?.([.8,0,.84],.8,.86),false,'but not to its other side')
  assert.ok(walk(ground,door,[[.8,2],[.8,0]])[1]>1,'nobody comes into a doorway through its side')
})

test('Each copy of a repeated part stops people where it stands',()=>{
  const door:StreetThreshold={point:[0,0,0],outward:Math.PI/2,halfWidth:1},model=new Group(),ground=flat()
  const posts=new InstancedMesh(new BoxGeometry(.1,2,.1),new MeshBasicMaterial(),2)
  const treads=new InstancedMesh(new BoxGeometry(.1,2,.1),new MeshBasicMaterial(),1)
  posts.setMatrixAt(0,new Matrix4().makeTranslation(2,1,3))
  posts.setMatrixAt(1,new Matrix4().makeTranslation(2,1,-3))
  treads.setMatrixAt(0,new Matrix4().makeTranslation(2,1,5))
  treads.instanceMatrix.setUsage(DynamicDrawUsage)
  model.add(posts,treads)
  doorWalls(ground,[door],[model])
  for(const side of [3,-3])assert.ok(walk(ground,door,[[4,side],[-1,side]])[0]>2.2,'post at '+side)
  // Escalator steps move, so they are no wall.
  assert.ok(reaches(walk(ground,door,[[4,5],[-1,5]]),[-1,5]))
})

test('Matinkylä A, B and C and Herttoniemi C let people in by the doors and not through their walls',t=>{
  const ground=flat()
  const room=withStationCanvas(()=>matinkylaRoom([{id:'2000106',fi:'Matinkylä',sv:'Mattby',platform:[],entrances:[]}],'light'))
  const hall=withStationCanvas(()=>createHerttoniemiStudy('light','all',undefined,true))
  t.after(()=>{room.dispose();hall.dispose()})
  const east=(['C1','C2'] as const).map((name):StreetThreshold=>({point:HERTSI_PORTALS[name].position,outward:hertsiOutward(name),halfWidth:.65}))
  const labelled=(label:string)=>room.thresholds[room.points.findIndex(p=>p.label===label)]
  doorWalls(ground,[...room.thresholds,...east],[room.group,hall.group])
  for(const door of [...['A','B','C'].map(labelled),...east])for(const side of [-.4,0,.4])
    assert.ok(reaches(walk(ground,door,[[3,side],[-.4,side]]),[-.4,side]),'the way in at '+side)
  const a=labelled('A')
  for(const sign of [-1,1]){
    assert.ok(Math.abs(walk(ground,a,[[-1.5,sign*4.6],[-1.5,0]])[1])>2.6,'side of the covered path at A')
    assert.ok(walk(ground,a,[[0,sign*5],[-6,sign*5]])[0]>-2.8,'front beside A')
    assert.ok(walk(ground,a,[[0,sign*7.6],[-6,sign*7.6]])[0]>-2.4,'column beside A')
    for(const door of east)assert.ok(walk(ground,door,[[3,sign*2],[-3,sign*2]])[0]>.15,'glass of Herttoniemi C')
  }
})
