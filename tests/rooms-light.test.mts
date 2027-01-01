import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Vector3,BoxGeometry,MeshLambertMaterial} from 'three'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import {startGraphics} from '../web/render/levels.js'
startGraphics(5)
const {LAMP,ROOM,ROOMS,lightRooms,litRoots,roaming,roomLights,roomRows}=await import('../web/render/optics/rooms.js')
const {centralRooms,wingRooms,diningLit}=await import('../web/stations/rail/hall-rooms.js')
const {hallWorld,rooms}=await import('../web/town/landmarks/asema/hall-plan.js')
const {wing}=await import('../web/town/landmarks/asema/wing-plan.js')
const {tunnelRooms}=await import('../web/stations/rail/tunnel-rooms.js')
const {rooms:ways,inCity,walls}=await import('../web/stations/rail/central-tunnel-plan.js')
const {lamps:tubes}=await import('../web/stations/rail/central-tunnel-light.js')
const {Faces}=await import('../web/stations/rail/central-tunnel-shell.js')
const {piecesOf}=await import('../web/render/optics/shapes.js')
const {createStations}=await import('../web/stations/parts/platforms/index.js')
const {withStationCanvas}=await import('./fixtures/metro-geometry.mjs')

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

test('every wall and every burning lamp of the tunnels lies in a lit room, and each lamp counts once',()=>{
  const all=tunnelRooms(),holds=(u:number,v:number,h:number)=>{
    const [x,,z]=inCity(u,v,0)
    return all.some(r=>{
      const dx=x-r.x,dz=z-r.z
      return Math.abs(dx*r.cos-dz*r.sin)<r.u+.3&&Math.abs(dx*r.sin+dz*r.cos)<r.v+.3&&h>r.low-.3&&h<r.high+.3
    })
  }
  assert.ok(all.length<=ROOMS)
  for(const way of ways){
    if(way.ceiling(way.outline[0][0])>9)continue
    for(const {a,b} of walls(way))for(const t of [0,.25,.5,.75,1]){
      const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t
      assert.ok(holds(u,v,way.floor(u))&&holds(u,v,way.ceiling(u)),`${way.id} ${u} ${v}`)
    }
  }
  const spots=all.flatMap(r=>r.sources.map(({at})=>at.join(' ')))
  assert.equal(new Set(spots).size,spots.length)
  for(const {u,v,h,power} of tubes)if(power>0)assert.ok(spots.includes(inCity(u,v,h-.03).join(' ')),`${u} ${v}`)
  // Lamps in the ceiling shine down.
  for(const {sources} of all)for(const {a,b} of sources)if(a&&b&&!b[1])assert.ok(a[2]*b[0]-a[0]*b[2]<0)
})

test('a face of the tunnel looks the way it was told, whichever way its corners run',()=>{
  const root=new Group()
  for(const corners of [[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],[[0,0,1],[1,0,1],[1,0,0],[0,0,0]]] as const){
    const faces=new Faces()
    faces.face(corners,[0,1,0],()=>[0,0],[1,1,1],[1,0])
    faces.add(root,new MeshLambertMaterial(),'wall')
  }
  for(const {geometry} of root.children as Mesh[]){
    const {position,normal}=geometry.attributes,[a,b,c]=[0,1,2].map(i=>new Vector3().fromBufferAttribute(position,geometry.index!.getX(i)))
    assert.ok(b.sub(a).cross(c.sub(a)).dot(new Vector3().fromBufferAttribute(normal,0))>0)
  }
})

test('white tiles give back more light than plaster, stone and wood',()=>{
  const root=new Group(),scene=new Group()
  scene.add(root)
  const box={x:0,z:0,cos:1,sin:0,u:5,v:5,low:0,high:3,sources:[{at:[0,2.9,0],ink:[1,1,1]}]} as const
  const mean=(room:Parameters<typeof lightRooms>[0][number])=>{
    const back=lightRooms([room],root)
    try{return roomRows({x:0,z:0}).rows[12]!}finally{back()}
  }
  assert.ok(mean({...box,keeps:.8})>mean(box)*2.5)
})

test('the lamps of Kamppi light its platform, and only for an eye below the street',()=>{
  const station:Station={id:'1000102',fi:'Kamppi',sv:'Kampen',platform:[[-817.7186,-15,141.4597],[-718.3872,-15,74.1301],[-737.1104,-15,46.2804],[-836.5954,-15,113.3828]],entrances:[]}
  const halls=withStationCanvas(()=>createStations([station],'high',false,[station],new Map([['1000102',[]]])))
  try{
    const scene=new Group(),host=halls.group.children[0]
    scene.add(halls.group)
    const eye={x:-777,z:94},{rows,rooms:count}=roomRows(eye,undefined,true),lamps=Array.from({length:count},(_,i)=>rows[i*ROOM*4+9])
    assert.ok(count>15&&count<20,String(count))
    // Every piece of the hall has its own row of tubes, and what shines stands over the platform and looks down.
    assert.ok(lamps.every(n=>n>12&&n<=64),lamps.join())
    for(let i=0;i<count;i++)for(let k=0;k<rows[i*ROOM*4+9];k++){
      const o=(rows[i*ROOM*4+8]+k*LAMP)*4,[,y]=rows.subarray(o,o+3)
      assert.ok(y>-15+2&&y<-15+6.5,String(y))
      if(rows[o+7]%4)assert.ok(rows[o+10]*rows[o+12]-rows[o+8]*rows[o+14]<0)
    }
    // Nobody in the street pays for it, and below nobody pays for the halls above.
    assert.equal(roomRows(eye,undefined,false).rooms,0)
    const back=lightRooms(lit(),new Group().add(new Group()).children[0])
    try{assert.equal(roomRows(eye,undefined,true).rooms,count)}finally{back()}
    host.visible=false
    assert.equal(roomRows(eye,undefined,true).rooms,0)
    // Painted light and traced light never lie on one surface.
    const stone=host.children.filter(o=>o instanceof Mesh&&o.material.userData.platformFloor)
    assert.ok(stone.length>0&&stone.every(o=>o instanceof Mesh&&o.material instanceof MeshLambertMaterial))
  }finally{halls.dispose()}
  assert.equal(litRoots().size,0)
})

test('an eye in a painted ticket hall is in a hall, and one on its roof or before its door is not',async()=>{
  const {Batch}=await import('../web/stations/parts/platforms/frame.js'),{hallOver}=await import('../web/stations/parts/platforms/hall-over.js')
  const hall=new Group(),batch=new Batch(p=>p)
  batch.quad([-5,3,-5],[5,3,-5],[5,3,5],[-5,3,5],0xffffff)
  const free=batch.finish(hall)
  hall.updateMatrixWorld(true)
  assert.equal(hallOver({x:1,y:1.6,z:1}),true)
  assert.equal(hallOver({x:1,y:4.6,z:1}),false)
  assert.equal(hallOver({x:7,y:1.6,z:1}),false)
  assert.equal(hallOver({x:1,y:-9,z:1}),false)
  assert.equal(hallOver({x:1,y:1.6,z:1}),true)
  hall.visible=false
  assert.equal(hallOver({x:3,y:1.6,z:1}),false)
  hall.visible=true
  assert.equal(hallOver({x:1,y:1.6,z:1}),true)
  free()
  assert.equal(hallOver({x:1,y:1.6,z:1}),false)
})
