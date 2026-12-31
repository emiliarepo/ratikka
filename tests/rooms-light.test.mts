import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Vector3,BoxGeometry,MeshLambertMaterial} from 'three'
import {startGraphics} from '../web/render/levels.js'
startGraphics(5)
const {LAMP,ROOM,ROOMS,lightRooms,litRoots,roaming,roomLights,roomRows}=await import('../web/render/optics/rooms.js')
const {centralRooms,wingRooms,diningLit}=await import('../web/stations/rail/hall-rooms.js')
const {hallWorld,rooms}=await import('../web/town/landmarks/asema/hall-plan.js')
const {wing}=await import('../web/town/landmarks/asema/wing-plan.js')
const {piecesOf}=await import('../web/render/optics/shapes.js')

const lit=()=>{
  const lamps=[{u:-92.6,v:-80,h:7,power:5,room:wing.south},{u:-72,v:-20,h:7,power:9,room:rooms.westDining},{u:-72,v:-15.2,h:7,power:9,room:rooms.westDining,window:true as const}]
  return [...centralRooms({rings:[-10.6,-20,-29.4],spring:12.6}),...wingRooms(lamps),...diningLit(lamps,11)]
}
function inRoot<T>(run:(eye:{x:number;z:number})=>T){
  const root=new Group(),scene=new Group()
  scene.add(root)
  const back=lightRooms(lit(),root)
  try{return run(hallWorld(-47.5,-20))}finally{back()}
}

/** The first room of the list whose box holds a place, as the shader looks for it. */
function roomAt(rows:Float32Array,count:number,u:number,v:number,h:number){
  const {x,z}=hallWorld(u,v)
  for(let i=0;i<count;i++){
    const o=i*ROOM*4,dx=x-rows[o],dz=z-rows[o+1]
    if(Math.abs(dx*rows[o+2]-dz*rows[o+3])<rows[o+4]&&Math.abs(dx*rows[o+3]+dz*rows[o+2])<rows[o+5]&&h>rows[o+6]&&h<rows[o+7])return i
  }
  return -1
}

test('every hall of Central is a lit room, and the street is none',()=>inRoot(eye=>{
  const {rows,rooms:count}=roomRows(eye)
  assert.ok(count>15&&count<=ROOMS)
  for(const {u0,u1,v0,v1} of Object.values(rooms)){
    // The list holds what lies around the eye, so each hall is looked for from inside.
    const u=(u0+u1)/2,v=(v0+v1)/2,there=roomRows(hallWorld(u,v))
    assert.ok(roomAt(there.rows,there.rooms,u,v,5.5)>=0,`${u0} ${v0}`)
  }
  assert.equal(roomAt(rows,count,-47.5,4,5),-1)
  assert.equal(roomAt(rows,count,-47.5,-70,5),-1)
}))

test('lamps and windows lie in their room, and windows shine into it',()=>{
  for(const room of lit())for(const {at:[x,,z],a,b} of room.sources){
    const dx=x-room.x,dz=z-room.z
    assert.ok(Math.abs(dx*room.cos-dz*room.sin)<=room.u+.01&&Math.abs(dx*room.sin+dz*room.cos)<=room.v+.01)
    if(!a||!b)continue
    // a×b points away from the pane. It has to lead towards the middle of the room, seen along the shorter way.
    const nx=a[1]*b[2]-a[2]*b[1],nz=a[0]*b[1]-a[1]*b[0]
    assert.ok(nx*-dx+nz*-dz>0,`${x} ${z}`)
  }
})

test('a room knows the lamps next door, and asks them less often',()=>inRoot(eye=>{
  const {rows,rooms:count}=roomRows(eye),arch=roomAt(rows,count,-47.5,-38.5,6),first=rows[arch*ROOM*4+8],many=rows[arch*ROOM*4+9]
  // The passage has no lamp of its own.
  assert.ok(many>4)
  for(let i=0;i<many;i++)assert.ok(rows[(first+i*LAMP)*4+7]>=4)
}))

test('the drawing of a room has a tree of its own, and goes with it',()=>{
  const outer=new Group(),root=new Group(),box=()=>new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  outer.add(box(),root)
  root.add(box(),box())
  const back=lightRooms([],root)
  assert.equal(piecesOf(outer,litRoots()).length,1)
  assert.equal(piecesOf(root,litRoots()).length,2)
  back()
  assert.equal(litRoots().has(root),false)
})

test('the eye is in a room or near one, and no light is traced from far away',()=>{
  const root=new Group(),scene=new Group(),from=(u:number,v:number)=>{const {x,z}=hallWorld(u,v);return roomLights().nearness(new Vector3(x,6,z))}
  scene.add(root)
  const back=lightRooms(lit(),root)
  try{
    assert.deepEqual(from(-47.5,-20),{near:1,inside:1})
    assert.deepEqual(from(-47.5,20),{near:1,inside:0})
    assert.equal(from(-47.5,90).near,0)
  }finally{back()}
  assert.equal(from(-47.5,-20).near,0)
})

test('people with one kind of light share one shader',()=>{
  const guess=()=>{}
  assert.equal(roaming(guess),roaming(guess))
  assert.notEqual(roaming(guess),roaming(undefined))
})
