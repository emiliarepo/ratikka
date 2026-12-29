import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three'
import {colour,number} from '../web/render/gpu/nodes.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {createRoadLight,createTrails} from '../web/render/trails.js'
import {Exposure} from '../web/core/exposure.js'
import {DAY,LENGTH,Pace} from '../web/scene/hours/pace.js'
import {lanes} from '../web/scene/hours/roads.js'
import {compose,exit,roomFor,Way,WIDTH} from '../web/scene/hours/way.js'
import {around,blocked} from '../web/scene/hours/window.js'
import {Clearance,type ClearGround,type ClearTile} from '../web/scene/clearance.js'

const straight=(x:number)=>(s:number)=>({x,y:0,z:-s,tx:0,tz:-1})
const lit=(e:Exposure)=>e.light.filter((_,i)=>i%2===0).reduce((a,b)=>a+b,0)

test('a day passes in one picture ride, from a standstill to a standstill',()=>{
  for(const season of ['winter','summer'] as const)for(const hour of [0,3.7,8,17.5]){
    const pace=new Pace(DAY+hour*3600,{season})
    assert.equal(pace.at(0),0)
    assert.ok(Math.abs(pace.at(LENGTH)-DAY)<1e-6)
    assert.ok(pace.at(1.9)<1e-6&&DAY-pace.at(LENGTH-1.9)<1e-3,'time waits for the camera at both ends')
    let last=0,rate=0
    for(let t=1/60;t<=LENGTH;t+=1/60){
      const now=pace.at(t),next=(now-last)*60
      assert.ok(next>=-1e-6,'time never goes back')
      assert.ok(Math.abs(next-rate)<75,`no jolt at ${t}: ${rate} to ${next}`)
      last=now;rate=next
    }
    assert.equal(pace.service(0),pace.start)
    assert.ok(Math.abs(pace.service(DAY)-pace.start)<1e-6,'the same vehicles are back')
  }
})

test('a streak holds one vehicle of light at any speed of time',()=>{
  for(const step of [1/60,1,24]){
    const e=new Exposure(),way=e.lay(24000,0,straight(0))
    e.open()
    for(let i=0,s=300;i<120;i++,s+=9*step){
      e.pass(way,s%20000,Math.min(20000,s%20000+9*step),1,13.8)
      e.take(1/60)
    }
    assert.ok(Math.abs(lit(e)*12/27.6-1)<.02,`${step}: ${lit(e)*12} m`)
  }
})

test('a vehicle that waits burns its place in, and lines share their track',()=>{
  const e=new Exposure(),way=e.lay(1200,0,straight(0)),again=e.lay(1200,0,straight(.2)),beside=e.lay(1200,0,straight(3.4))
  assert.deepEqual([...again.nodes],[...way.nodes])
  assert.equal(e.kinds.length,200)
  assert.notEqual(beside.nodes[4],way.nodes[4])
  e.open()
  for(let i=0;i<30;i++){
    e.pass(way,600,600,.8,13.8)
    e.pass(way,600,816,.2,13.8)
    e.take(1/60)
  }
  assert.ok(e.light[2*way.nodes[50]]>20*e.light[2*way.nodes[60]])
})

const street=():ClearGround=>{
  const row=(x0:number,x1:number)=>({top:24,rings:[[[[x0,-300],[x1,-300],[x1,300],[x0,300]]]]}) as ClearTile['buildings'][number]
  return {tiles:new Map([['0_0',{buildings:[row(9,24),row(-24,-9)],plants:[[4.5,0,3,11,'birch']]}],['-1_0',{buildings:[row(9,24),row(-24,-9)]}]]),surface:()=>({y:0,blocked:false})}
}
const eye={x:.6,y:2.1,z:0,yaw:0,pitch:-.05,fov:66}

test('the camera leaves the street without a wall, a tree or a jolt in its way, and returns to the same seat',()=>{
  const clearance=new Clearance(street())
  for(const [yaw,whole] of [[0,2600],[1.4,1350],[3,1850],[-2.2,720]]){
    const way=new Way({eye,clearance},yaw,roomFor(whole))
    for(const t of [0,LENGTH])for(const [k,v] of Object.entries(way.at(t)))assert.ok(Math.abs(v-eye[k as keyof typeof eye])<1e-9,`${k} at ${t}: ${v}`)
    let last=way.at(0),before:number[]|undefined
    for(let t=1/60;t<=LENGTH;t+=1/60){
      const now=way.at(t),v=[now.x-last.x,now.y-last.y,now.z-last.z].map(d=>d*60)
      assert.ok(clearance.reach(last,now)>=Math.hypot(now.x-last.x,now.y-last.y,now.z-last.z)-1e-6,`a wall at ${t}`)
      assert.equal(clearance.crossed(last,now,.3),0,`a tree at ${t}`)
      if(before)assert.ok(Math.hypot(...v.map((d,i)=>d-before![i]))<3.4,`a jolt at ${t}: ${v} after ${before}`)
      assert.ok(Math.abs(now.yaw-last.yaw)<.02&&Math.abs(now.pitch-last.pitch)<.012,`a swing at ${t}`)
      before=v;last=now
    }
  }
})

test('the eye goes out through the window and not through the pillar beside it',()=>{
  // A wall of 1.2 m windows with pillars of 0.3 m, a metre from the seat.
  const lines=new Float32Array([-3,-1.5,0,1.5,3].flatMap(z=>[1.4,z-.15,1.4,z+.15]))
  const car=new Group(),wall=new Mesh(new BoxGeometry(.05,.8,8),new MeshBasicMaterial())
  wall.position.set(1.4,1,0);car.add(wall)
  const pane=new Mesh(new BoxGeometry(.02,1.2,8),new MeshBasicMaterial({transparent:true,opacity:.3,depthWrite:false}))
  pane.position.set(1.4,2,0);car.add(pane)
  assert.equal(around(car,{x:.6,y:2.1,z:0}).length,0,'neither the wall below nor the glass is in the way')
  assert.ok(around(car,{x:.6,y:1.2,z:0}).length>0)
  const out=exit({eye:{...eye,yaw:Math.PI/2},walls:lines,clearance:new Clearance(street())})
  assert.ok(out&&!blocked(lines,out.dx,out.dz)&&out.dx>.5)
})

test('the high view turns to the busy lines before the sea',()=>{
  const lines=new Float32Array(Array.from({length:60},(_,i)=>[(i-30)*30,1200,400]).flat())
  const yaw=compose({x:0,z:0},{lines,sea:(_,z)=>z>2400},1200)
  assert.ok(Math.cos(yaw-Math.PI)>.8,String(yaw))
})

test('houses that are drawn whole fill the middle of the picture on every graphics step',()=>{
  for(const whole of [720,1050,1350,1850,2600]){
    const way=new Way({eye,clearance:new Clearance(street())},.6,roomFor(whole))
    for(const t of [20,LENGTH/2,48]){
      const {x,y,z,yaw,pitch}=way.at(t),ahead=-x*Math.sin(yaw)+z*Math.cos(yaw)
      // Places on the ground at the lower edge and a third of the way up, as metres from the start.
      const [edge,third]=[-1,-.33].map(v=>y/Math.tan(-pitch-Math.atan(v*WIDTH))-ahead)
      assert.ok(Math.abs(edge)<whole&&third<whole*1.15,`${whole}: ${edge} to ${third}`)
    }
  }
})

test('a player who has chosen a view from above keeps it',()=>{
  const high={x:10,y:180,z:40,yaw:1.1,pitch:-.3,fov:40},way=new Way({eye:high,clearance:new Clearance(street())},-2,roomFor(1850),175)
  for(let t=0;t<=LENGTH;t+=.5){
    const now=way.at(t)
    assert.ok(Math.hypot(now.x-high.x,now.z-high.z)<40&&Math.abs(now.y-high.y)<16&&Math.abs(now.yaw-high.yaw)<.07&&now.fov===40&&Math.abs(now.pitch-high.pitch)<1e-9)
  }
})

test('cars keep to the right, and bridges carry their light over the water',()=>{
  const net={points:new Float32Array([0,0,100,0, 100,0,300,0]),first:new Uint32Array([0,2,4]),from:new Int32Array([0,1]),to:new Int32Array([1,2]),
    rank:new Uint8Array([4,2]),flags:new Uint8Array([1,4]),daily:new Float32Array([20000,9000])} as unknown as Parameters<typeof lanes>[0]
  const {count,from,to,flow}=lanes(net,0,0,5000,x=>x<50?8:0)
  assert.equal(count,4,'both ways over the bridge, one way after it, and the way across the crossing between them')
  for(const i of [1,2])assert.deepEqual([...from.subarray(4*i,4*i+4)],[...to.subarray(4*i-4,4*i)],'the stream goes on')
  assert.ok(from[1]>8&&to[1]>8,'above the deck')
  // East is to the right on the map, and whoever drives there keeps to the south side.
  assert.ok(from[2]>0&&to[0]>from[0]&&from[14]<0&&to[12]<from[12])
  assert.ok(flow[0]>flow[4])
})

test('a graphics card can draw the trails and the roads',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {WebGPURenderer}=await import('three/webgpu'),display=new WebGPURenderer({canvas:card.canvas})
  await display.init()
  const u={night:number(.5),sunBright:number(1),haze:number(0),sunlight:colour(),skyMid:colour()}
  const e=new Exposure(),scene=new Scene(),camera=new PerspectiveCamera(50,1,.1,5000)
  e.lay(1200,0,straight(0))
  e.open()
  camera.position.set(20,300,0)
  camera.lookAt(0,0,-300)
  const trails=createTrails(e,u),roads=createRoadLight({count:1,from:new Float32Array([0,0,0,0]),to:new Float32Array([0,0,-300,300]),flow:new Float32Array([1,0])},u)
  trails.show(camera,720)
  roads.show(camera,720,1,0,.5)
  scene.add(trails.mesh,roads.mesh)
  try{display.render(scene,camera)}
  finally{for(const part of [trails,roads,display])part.dispose()}
})
