import test from 'node:test'
import assert from 'node:assert/strict'
import {float,vec3} from 'three/tsl'
import {DIPS,beamOf,lumps,packed,taken} from '../web/render/gpu/beam.js'
import {POWER} from '../web/render/gpu/street-pool.js'
import {createPairs} from '../web/life/traffic/flow/pairs.js'
import {createFleet} from '../web/life/traffic/flow/fleet.js'
import {startGraphics} from '../web/render/levels.js'
import {valueOf} from './tsl-value.mjs'

startGraphics(4)

const HIGH=.62
/** The light that a car at 0, 0 which looks along +Z throws on a place with this normal. Its kerb is at -X. */
function light([x,y,z]:readonly [number,number,number],normal:readonly [number,number,number]=[0,1,0],tip=0,soft=false){
  const to=[-x,HIGH-y,-z],d=to.reduce((sum,v)=>sum+v*v,0),l=to.map(v=>v/Math.sqrt(d)) as [number,number,number]
  const left=Math.max(0,1-d/DIPS**2),facing=Math.max(0,l.reduce((sum,v,i)=>sum+v*normal[i],0))
  return 120*left*left*valueOf(beamOf(vec3(...l),float(packed(0,tip)),float(DIPS),float(HIGH-y),soft))[0]*POWER/(d+8)*facing*valueOf(taken(float(facing)))[0]
}

test('a dipped beam is brightest 10 to 20 m ahead, already lies at five and ends near forty',()=>{
  const best=Array.from({length:50},(_,i)=>i+1).reduce((a,b)=>light([0,0,b])>light([0,0,a])?b:a)
  assert.ok(best>=10&&best<=20,`${best} m`)
  // A street lamp gives the road below it about 4 of these.
  assert.ok(light([0,0,best])>2&&light([0,0,best])<6)
  assert.ok(light([0,0,5])>1.2)
  assert.ok(light([0,0,40])<light([0,0,best])*.03)
  assert.equal(light([0,0,-5]),0,'and none behind the lamps')
})

test('its upper edge keeps out of the eyes that come the other way and climbs at the kerb',()=>{
  const at=(x:number,y:number)=>light([x,y,15],[0,0,-1])
  assert.ok(at(0,1.5)<at(0,.2)/20)
  // Lit house fronts above the cars looked as if a street lamp stood there.
  for(const y of [1.5,3,6])assert.ok(light([-4,y,10],[0,0,-1])<.6,`${light([-4,y,10],[0,0,-1])} on a wall ${y} m up`)
  assert.ok(at(4,.8)<at(-4,.8)/5,'a person at the kerb is seen, a driver on the other side is not blinded')
})

test('a kerb that faces the car is brighter than the road before it, and does not burn out',()=>{
  const share=light([0,.1,15],[0,0,-1])/light([0,0,15])
  assert.ok(share>3&&share<12,`${share} times`)
})

test('the side of a snow bank that leans away from the lamps fades and does not break into flakes',()=>{
  const at=(level:number)=>valueOf(lumps(float(level)))[0]
  assert.equal(at(.6),.6,'a side that faces the lamps keeps its light')
  assert.ok(at(0)>.05&&at(0)<.1)
  assert.equal(at(-.4),0)
  for(let level=-.5;level<.6;level+=.01)assert.ok(at(level+.01)>=at(level)&&at(level+.01)-at(level)<.0101,`${level}`)
})

test('the beam lies on the road of a hill too',()=>{
  const up=(tip:number)=>light([0,15*.08,15],[0,1,-.08],tip)
  assert.ok(up(0)<.1&&up(Math.sin(Math.atan(.08)))>1)
})

test('what the eye gets of a beam that turns past it has no step',()=>{
  let before=0
  const most=light([0,0,8],[0,1,0],0,true)
  // Half a degree at a time, as a car turns about 30 degrees in a second.
  for(let turn=-60;turn<=60;turn+=.5){
    const a=turn*Math.PI/180,now=light([8*Math.sin(a),0,8*Math.cos(a)],[0,1,0],0,true)
    if(turn>-60)assert.ok(Math.abs(now-before)<most*.09,`${turn} degrees: ${before} to ${now}`)
    before=now
  }
})

test('six cars shine with two lamps, the others with one, and a change takes a second',()=>{
  const pairs=createPairs(),frame=(time:number,far:readonly number[])=>{
    pairs.begin(time)
    const all=far.map((d,id)=>pairs.of(id,d*d))
    pairs.finish()
    return all
  }
  const row=[1,2,3,4,5,6,7,8].map(k=>k*10)
  for(let k=0;k<90;k++)frame(k/30,row)
  assert.deepEqual(frame(3,row),[1,1,1,1,1,1,0,0])
  // The last car comes to the front.
  let was=0
  const passed=[...row.slice(0,7),5]
  for(let k=1;k<60;k++){
    const now=frame(3+k/30,passed)[7]
    assert.ok(now-was<.05,`${was} to ${now}`)
    was=now
  }
  assert.equal(was,1)
})

test('a car gives the same light with one lamp as with two',()=>{
  const fleet=createFleet(),eye={x:0,y:2,z:0}
  const watt=()=>fleet.pools.filter(lamp=>lamp[8]!==undefined).reduce((sum,lamp)=>sum+lamp[4],0)
  const near=(id:number)=>({id,x:id,y:0,z:20,yaw:0,d:400,speed:5})
  fleet.reset()
  fleet.add(near(1),eye,1)
  const one=watt()
  for(let k=0;k<9;k++){
    fleet.reset(k)
    for(let id=1;id<=12;id++)fleet.add({...near(id),d:400+id},eye,1)
    fleet.flush()
  }
  assert.ok(Math.abs(watt()-12*one)<1e-6)
  assert.ok(fleet.pools.filter(lamp=>lamp[8]!==undefined).length<=18)
  fleet.dispose()
})
