import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {liftAt,pressed,pressWires,restWires} from '../web/town/track/wires/lift.js'
import {swing} from '../web/town/streets/swing.js'
import {blowAt,blowing} from '../web/render/wind.js'

const tram=new Group(),shoe=new Group()
shoe.userData={shoe:0,height:5.5}
tram.add(shoe)
// It looks along x.
tram.rotation.y=-Math.PI/2
/** Drives a tram along x to `to` at so many metres a second, 60 pictures a second. */
function drive(from:number,to:number,speed:number){
  const dt=1/60,seen:number[]=[]
  for(let x=from;speed?x<to:seen.length<to;x+=speed*dt){
    tram.position.set(x,0,0)
    tram.updateMatrixWorld()
    pressWires(dt,{x:0,z:0},[{uid:1,train:{group:tram},speed}])
    seen.push(liftAt(0,5.5,.1))
  }
  return seen
}

test('a standing tram lifts its wire by four centimetres, and no other wire',()=>{
  restWires()
  drive(0,60,0)
  assert.ok(Math.abs(liftAt(0,5.5,.1)-pressed(5.5))<.002)
  assert.ok(liftAt(12,5.5,0)<.006,'it hangs as before a few metres on')
  assert.equal(liftAt(0,5.5,3.2),0,'the wire of the other track rests')
  assert.equal(liftAt(0,8.2,0),0,'the poles do not give way')
  assert.equal(liftAt(0,.2,0),0)
  assert.ok(pressed(4.4)<pressed(5.5)/3,'less under a low roof')
})
test('the wire moves before the tram is there, trembles after it and comes to rest',()=>{
  restWires()
  const seen=drive(-60,45,9),at=(metres:number)=>Math.round((60+metres)/9*60)
  const swings=(from:number,to:number)=>{const part=seen.slice(at(from),at(to));return Math.max(...part)-Math.min(...part)}
  assert.ok(swings(-30,-15)>.008&&swings(-30,-15)<.03,String(swings(-30,-15)))
  assert.ok(Math.max(...seen)<.07)
  assert.ok(swings(8,20)>.02,String(swings(8,20)))
  assert.ok(swings(36,44)<swings(8,16))
  // No jump from one picture to the next, or it would flicker.
  for(let i=2;i<seen.length;i++)assert.ok(Math.abs(seen[i]-seen[i-1])<.008,`${i}: ${seen[i]-seen[i-1]}`)
  drive(45,900,0)
  assert.ok(Math.abs(liftAt(33,5.5,0)-liftAt(57,5.5,0))<.002,'fifteen seconds after it stopped both sides are still')
})
test('a tram that goes away takes nothing with it',()=>{
  restWires()
  pressWires(1/60,{x:500,z:0},[{uid:1,train:{group:tram},speed:0}])
  assert.equal(liftAt(tram.position.x,5.5,0),0)
})

const lamp=(wire=true)=>({east:0,south:0,fast:0,slide:0,wire}),way={x:.912,y:-.411},dt=1/60
const lean=(one:{east:number;south:number})=>Math.hypot(one.east,one.south)
test('a lamp rests in calm air and leans with the wind, on an arm less than on a wire',()=>{
  const calm=lamp(),fair=lamp(),storm=lamp(),arm=lamp(false)
  for(let i=0;i<60*60;i++){swing(calm,dt,.14,way);swing(fair,dt,.5,way);swing(storm,dt,2.4,way);swing(arm,dt,2.4,way)}
  assert.equal(lean(calm),0)
  assert.ok(lean(fair)>.02&&lean(fair)<.1,String(lean(fair)))
  assert.ok(lean(storm)>.25&&lean(storm)<.4,String(lean(storm)))
  assert.ok(lean(arm)<lean(storm)/2)
  assert.ok(new Vector3(fair.east,0,fair.south).normalize().dot(new Vector3(way.x,0,way.y))>.99)
})
test('one swing takes more than two seconds and dies away',()=>{
  const one={...lamp(),east:.1},tops:number[]=[]
  let last=0
  for(let i=0;i<60*30;i++){
    const before=one.fast
    swing(one,dt,0,way)
    if(before>0&&one.fast<=0)tops.push(i*dt)
    last=one.east
  }
  assert.ok(tops[2]-tops[1]>2&&tops[2]-tops[1]<3)
  assert.ok(Math.abs(last)<.002)
})
test('a tram that passes shakes the lamp on its wire',()=>{
  restWires()
  const one=lamp()
  let up=0,most=0
  tram.position.set(-40,0,0)
  for(let x=-40;x<40;x+=9*dt){
    tram.position.x=x
    tram.updateMatrixWorld()
    pressWires(dt,{x:0,z:0},[{uid:1,train:{group:tram},speed:9}])
    const now=liftAt(0,undefined,0)
    swing(one,dt,0,way,(now-up)/dt)
    up=now
    most=Math.max(most,lean(one))
  }
  assert.ok(most>.012&&most<.15,String(most))
})
test('the gust before a storm reaches the lamps through the one wind',()=>{
  const at=[-20,60]
  blowing(1000,.4)
  const fair=at.map(x=>blowAt(x,0))
  blowing(1000,.4,{x:0,z:0,east:1,south:0,force:1.6})
  const [behind,before]=at.map(x=>blowAt(x,0)),struck=lamp(),spared=lamp()
  blowing(1000,.5)
  assert.ok(behind>4*fair[0]&&Math.abs(before-fair[1])<1e-6,`${behind} ${before}`)
  for(let i=0;i<60*30;i++){
    swing(struck,dt,behind,way)
    swing(spared,dt,fair[0],way)
  }
  assert.ok(lean(struck)>.06&&lean(struck)>4*lean(spared),`${lean(struck)} ${lean(spared)}`)
})
