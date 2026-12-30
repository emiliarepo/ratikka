import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three'
import {colour,number} from '../web/render/gpu/nodes.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {createRoadLight,createTrails} from '../web/render/trails.js'
import {Exposure} from '../web/core/exposure.js'
import {DAY,LENGTH,nightAround,Pace,rush} from '../web/scene/hours/pace.js'
import {reading} from '../web/scene/hours/clock.js'
import {firstTram,shiftFrom} from '../web/scene/hours/runs.js'
import {awake,wakes} from '../web/render/lit-windows.js'
import {sunPosition} from '../web/render/weather.js'
import {crews,lanes} from '../web/scene/hours/roads.js'
import {compose,exit,framing,lightMap,roofFor,Way} from '../web/scene/hours/way.js'
import {around,blocked} from '../web/scene/hours/window.js'
import {Clearance,type ClearGround,type ClearTile} from '../web/scene/clearance.js'

const straight=(x:number)=>(s:number)=>({x,y:0,z:-s,tx:0,tz:-1})
const lit=(e:Exposure)=>e.light.filter((_,i)=>i%2===0).reduce((a,b)=>a+b,0)

test('the film runs from dusk to dawn in one even stream, whatever the season and the hour of the journey',()=>{
  const sun=(clock:number,season:'winter'|'summer')=>Math.asin(sunPosition(clock/3600%24,season).y)*180/Math.PI
  for(const season of ['winter','summer'] as const)for(const hour of [0,3.7,8,12.5,17.5,23]){
    const start=DAY+hour*3600,{dusk,dawn}=nightAround(start,{season}),pace=new Pace(dusk,dawn,{season},(Math.floor(dusk/DAY)+1)*DAY+5.5*3600)
    assert.ok(Math.abs(dusk-start)<=DAY/2,'the light goes to the nearest dusk')
    assert.ok(Math.abs(pace.at(0)-dusk)<1e-6&&Math.abs(pace.at(LENGTH)-dawn)<1e-6)
    assert.ok(sun(dusk,season)>-1.5&&sun(dusk,season)<4&&sun(dawn,season)>1,`the sun is near the edge: ${sun(dusk,season)} and ${sun(dawn,season)}`)
    const speed=(t:number)=>(pace.at(t+.1)-pace.at(t-.1))*5
    for(let t=.2;t<3.2;t+=.1)assert.ok(Math.abs(speed(t)/speed(2)-1)<.12,`${season}: the first seconds are even, ${speed(t)} at ${t}`)
    for(let t=.2;t<LENGTH-.2;t+=.1)assert.ok(speed(t)>300&&speed(t)<16000,`${speed(t)} at ${t}`)
  }
  const winter=nightAround(DAY+12*3600,{season:'winter'})
  assert.ok(winter.dawn-winter.dusk>17*3600,'the city is lit almost all day')
  // The first tram has a moment for itself, after the fastest hours of the night.
  const first=(Math.floor(winter.dusk/DAY)+1)*DAY+5.5*3600,pace=new Pace(winter.dusk,winter.dawn,{season:'winter'},first),spent=(from:number,to:number)=>{
    let n=0
    for(let t=0;t<LENGTH;t+=.01)if(pace.at(t)>first+from*3600&&pace.at(t)<first+to*3600)n++
    return n/100
  }
  assert.ok(spent(0,.4)>.7&&spent(-1.4,-1)<.4,`${spent(0,.4)} s for the first tram, ${spent(-1.4,-1)} s before it`)
  // Rockets have some seconds, and the rest of the night still goes by.
  const full=new Pace(winter.dusk,winter.dawn,{season:'winter'},first,true),midnight=first-5.5*3600
  let n=0
  for(let t=0;t<LENGTH;t+=.01)if(full.at(t)>midnight-60&&full.at(t)<midnight+3300)n++
  assert.ok(n>250&&n<450,`${n/100} s for the rockets`)
})

test('the city falls asleep and wakes up, and only crews are out in between',()=>{
  const home=(hour:number)=>awake(hour)[0]
  for(const [a,b] of [[21,22.5],[22.5,23.5],[23.5,.5],[.5,2]])assert.ok(home(a)>1.5*home(b)||a===21&&home(a)>home(b),`${a} to ${b}`)
  assert.ok(home(2)<.1&&home(4.5)<.1&&home(6)>4*home(4.5)&&home(7)>home(6))
  assert.deepEqual([22,2,3,4.6,8,17].map(wakes),[0,0,0,1,1,0])
  for(const snow of [true,false])assert.ok(crews(3.7,snow)>.1&&crews(17,snow)===0&&crews(9,snow)===0)
  assert.ok(crews(1,true)>2*crews(3.7,false),'snow calls out the ploughs')
})

test('time rushes to dusk and back so that the last vehicles come to a stop',()=>{
  for(const gap of [-7*3600,2.5*3600,40]){
    assert.ok(Math.abs(rush(gap,0))<1e-9)
    assert.ok(Math.abs(rush(gap,1)-gap)<1e-6)
    assert.ok(Math.abs(rush(gap,.1))<Math.abs(gap)/10+1)
  }
})

test('the clock counts in steps that can be read',()=>{
  assert.deepEqual(reading(DAY+3*3600+47*60,6),{time:'03:40',moving:'6 on the move'})
  assert.equal(reading(9*3600,0).time,'09:00')
})

test('the player’s own vehicle works until its last stop, and the first one of the line takes over',()=>{
  const DAYS=[0,1,2,3,4,5,6],run=(uid:string,vehicle:string,from:number)=>({uid,vehicle,arrive:[from,from+1000],depart:[from+30,from+1030]})
  const row={'12-0':[run('a','x',16*3600),run('b','y',16.2*3600),run('e','z',5.5*3600)],'12-1':[run('c','x',17*3600),run('d','y',17*3600)],'1-0':[run('f','q',16*3600)]}
  const chart={sampleInto:(r:{arrive:number[]},t:number,out:{s:number})=>Object.assign(out,{s:Math.min(1000,Math.max(0,t-r.arrive[0]))})}
  const table={runs:Object.fromEntries(Object.entries(row).map(([key,runs])=>[key,DAYS.map(()=>runs)])),charts:Object.fromEntries(Object.keys(row).map(key=>[key,chart]))} as unknown as Parameters<typeof shiftFrom>[0]
  const shift=shiftFrom(table,'12-0',400,2*DAY+16*3600)
  assert.ok(shift)
  assert.ok(Math.abs(shift.clock-(2*DAY+16*3600+400))<1,'the film begins when it is at the seat')
  assert.equal(shift.first,3*DAY+5.5*3600+30)
  const routes={'12-0':{},'12-1':{},'1-0':{}} as unknown as Parameters<typeof firstTram>[0]['routes']
  for(const clock of [2*DAY+16*3600,3*DAY+2*3600])assert.equal(firstTram({runs:table.runs,routes},clock),3*DAY+5.5*3600+30)
  assert.deepEqual([...shift.keys].sort(),['12-0','12-1'])
  const has=(key:keyof typeof row,i:number,day:number)=>shift.has(row[key][i] as unknown as Parameters<typeof shift.has>[0],day*DAY)
  assert.deepEqual([has('12-0',0,2),has('12-1',0,2),has('12-0',1,2),has('12-0',2,3),has('12-0',0,3)],[true,true,false,true,false])
  assert.equal(shiftFrom(table,'12-0',400,2*DAY+22*3600),undefined,'nobody of the line is near')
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

test('the line of one vehicle starts where it stood and stays behind it',()=>{
  const e=new Exposure(),way=e.lay(6000,4,straight(0))
  e.open()
  for(let i=0,s=600;i<120;i++,s+=36){
    e.pass(way,s,s+36,1,13.8)
    e.draw(1/60)
  }
  const at=(s:number)=>e.light[2*way.nodes[Math.round(s/way.step)]+1]
  assert.equal(at(0),0)
  assert.ok(at(620)>.6&&at(4900)>.98&&at(4900)>=at(2500)&&at(2500)>at(620))
  for(let i=0;i<90;i++)e.draw(1/60,false)
  assert.ok(at(4900)<.06,'it goes out when the vehicle has gone in')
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

const wide=framing(1.6),tall=framing(.46)
test('the camera rises straight from the street without a wall, a tree or a jolt in its way',()=>{
  const clearance=new Clearance(street())
  for(const [yaw,whole,frame] of [[0,2600,wide],[1.4,1350,tall],[3,1850,wide],[-2.2,720,tall]] as const){
    const high=roofFor(whole),way=new Way({eye,clearance},{yaw,back:high*1.15},high,frame)
    for(const [k,v] of Object.entries(way.at(0)))assert.ok(Math.abs(v-eye[k as keyof typeof eye])<1e-9,`${k}: ${v}`)
    let last=way.at(0),before:number[]|undefined
    for(let t=1/60;t<=LENGTH;t+=1/60){
      const now=way.at(t),v=[now.x-last.x,now.y-last.y,now.z-last.z].map(d=>d*60)
      assert.ok(clearance.reach(last,now)>=Math.hypot(now.x-last.x,now.y-last.y,now.z-last.z)-1e-6,`a wall at ${t}`)
      assert.equal(clearance.crossed(last,now,.3),0,`a tree at ${t}`)
      if(before)assert.ok(Math.hypot(...v.map((d,i)=>d-before![i]))<9,`a jolt at ${t}: ${v} after ${before}`)
      assert.ok(Math.abs(now.yaw-last.yaw)<.035&&Math.abs(now.pitch-last.pitch)<.015,`a swing at ${t}`)
      assert.ok(now.y>=last.y-1e-9,'it only rises')
      assert.ok(now.pitch>frame.pitch-.01,'it never stares at the ground')
      if(now.y<60)assert.ok(Math.hypot(now.x-eye.x,now.z-eye.z)<50,`straight up at ${t}`)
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

test('lights fill the picture, not the water, in a wide and in an upright one',()=>{
  // Lines in the north, and the sea everywhere south of the seat.
  const lines=new Float32Array(Array.from({length:900},(_,i)=>[(i%30-15)*120,-Math.floor(i/30)*120,90]).flat()),sea=(_:number,z:number)=>z>60
  for(const frame of [wide,tall])for(const yaw of [0,2,3]){
    const found=compose({x:0,z:0,yaw},{light:lightMap(lines),own:()=>0,sea,glow:{x:0,z:.6}},300,frame)
    assert.ok(Math.cos(found.yaw)>.3,`${frame.aspect}: ${found.yaw}`)
  }
})

test('houses that are drawn whole fill the lower half of the picture on every graphics step',()=>{
  for(const whole of [1300,1350,1850,2600])for(const frame of [wide,tall]){
    const high=roofFor(whole),way=new Way({eye,clearance:new Clearance(street())},{yaw:.6,back:high*1.6},high,frame),tan=Math.tan(frame.fov*Math.PI/360)
    for(const t of [6,LENGTH/2,LENGTH]){
      const {x,y,z,yaw,pitch}=way.at(t),ahead=-x*Math.sin(yaw)+z*Math.cos(yaw)
      // Places on the ground at the lower edge and a third of the way up, as metres from the start.
      const [edge,third]=[-1,-.33].map(v=>y/Math.tan(-pitch-Math.atan(v*tan))-ahead)
      assert.ok(Math.abs(edge)<whole&&third<whole,`${whole}: ${edge} to ${third}`)
    }
  }
})

test('a player who has chosen a view from above keeps it',()=>{
  const high={x:10,y:180,z:40,yaw:1.1,pitch:-.3,fov:40},way=new Way({eye:high,clearance:new Clearance(street())},{yaw:-2,back:300},300,wide,175)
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
