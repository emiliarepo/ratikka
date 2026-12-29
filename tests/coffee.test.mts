import test from 'node:test'
import assert from 'node:assert/strict'
import {Coffee,isCoffeeLeft} from '../web/core/coffee.js'
import {Route,type Point} from '../web/core/route.js'
import {Suspension} from '../web/core/suspension.js'
import {Trackbed,type Meeting} from '../web/core/trackbed.js'
import {Cab,FixedClock,type DriveInput} from '../web/travel/drive.js'
import {coffeeArrived} from '../web/ui/shift-page.js'
import {carSpec,pathOf} from '../web/vehicles/springs.js'

/** A straight street, a quarter of a circle of `radius` metres to the right, and another street. */
function street(radius:number){
  const points:Point[]=[],quarter=radius*Math.PI/2
  for(let s=0;s<=600;s+=1){
    const u=Math.min(Math.max(s-250,0),quarter)/radius,past=Math.max(0,s-250-quarter)
    points.push([radius*(1-Math.cos(u))+Math.sin(u)*past,0,-(Math.min(s,250)+radius*Math.sin(u)+Math.cos(u)*past)])
  }
  return new Route('street '+radius,{length:600,first:0,last:600,points,speed:points.map(()=>14),stops:[{s:0,side:1},{s:600,side:1}]})
}
const x54=carSpec([8.8,5.15,6.1,5.15,8.8],[12.319,5.625,-5.625,-12.319],{axle:.87,weight:1.2})
type Pilot=(cab:Cab)=>DriveInput
/** Drive as the game does: whole ticks, and one step of the springs for each picture. */
function ride(pilot:Pilot,{hz=60,speed=9,seconds=20,from=60,radius=25,meetings=[] as Meeting[],coffee=new Coffee()}={}){
  const route=street(radius),cab=new Cab(route,from,{speed,holding:!speed}),clock=new FixedClock,car=new Suspension(x54),bed=new Trackbed(route.key,meetings),path=pathOf(route)
  coffee.along=16
  car.loads.add(coffee)
  for(let i=0;i<seconds*hz;i++){
    clock.add(1/hz,dt=>{
      cab.step(dt,pilot(cab))
      cab.scorecard.sample(dt,cab,route)
    })
    car.advance(path,bed,{s:cab.s,facing:1,speed:cab.speed,acceleration:cab.acceleration},1/hz)
  }
  return coffee
}
const full:Pilot=()=>({brake:1}),emergency:Pilot=()=>({emergency:true})
/** Brakes with most of what there is and lets go before the tram stands, as the score wants it. */
const gentle:Pilot=({speed})=>({brake:speed>1.6?.75:Math.max(.12,.4*speed)})
const cruise=(speed:number):Pilot=>cab=>cab.speed<speed?{power:.6}:{}

test('whoever drives gently keeps all of the coffee',()=>{
  const knocks:Meeting[]=[{s:100,kind:'points'},{s:101,kind:'crossing'},{s:120,kind:'crossing'}]
  for(const [name,coffee] of Object.entries({stop:ride(gentle),start:ride(cruise(8),{speed:0,seconds:12}),'a bend':ride(cruise(5),{speed:5,from:215,seconds:16}),
    'a wide bend':ride(cruise(9),{speed:9,from:190,radius:90,seconds:16}),points:ride(cruise(5),{speed:5,meetings:knocks,seconds:14})}))
    assert.deepEqual([coffee.left,coffee.spills],[1,0],name)
})
test('a stop that costs smoothness is the one that spills',()=>{
  for(const [pilot,spills] of [[gentle,false],[full,true]] as const){
    let rough=0
    const {left}=ride(cab=>{
      rough=cab.scorecard.rough
      return pilot(cab)
    })
    assert.deepEqual([rough>0,left<1],[spills,spills])
  }
})
test('the full service brake spills a little once, and the same stop again nothing',()=>{
  const coffee=ride(full)
  assert.equal(coffee.spills,1)
  assert.ok(coffee.left>.9&&coffee.left<.99,`${coffee.left} is left`)
  assert.ok(coffee.stains[0]>.9*(1-coffee.left),'it goes over ahead of the cup')
  const {left}=coffee
  ride(full,{coffee})
  assert.ok(left-coffee.left<.003,'a cup that is less full spills less')
})
test('an emergency stop costs half a cup, and the coffee is calm two seconds later',()=>{
  const coffee=ride(emergency,{seconds:3.9})
  assert.equal(coffee.spills,1)
  assert.ok(Math.abs(coffee.left-.5)<.06,`${coffee.left} is left`)
  ride(()=>({}),{coffee,speed:0,seconds:2})
  assert.ok(Math.hypot(coffee.ahead,coffee.aside)<.15)
})
test('the same coffee goes over at 15 and at 60 pictures a second',()=>{
  for(const pilot of [full,emergency]){
    const slow=ride(pilot,{hz:15}),fast=ride(pilot)
    assert.equal(slow.spills,fast.spills)
    assert.ok(Math.abs(slow.left-fast.left)<.02,`${slow.left} and ${fast.left}`)
  }
})
test('a saved trip keeps its cup and its stains, and a new one gets a fresh cup',()=>{
  const route=street(25),coffee=ride(emergency),kept=JSON.parse(JSON.stringify(coffee.save())) as unknown
  assert.ok(isCoffeeLeft(kept))
  const cab=new Cab(route,10,{coffee:kept})
  assert.deepEqual(cab.coffee.save(),coffee.save())
  assert.deepEqual(cab.save().coffee,kept)
  assert.equal(new Cab(route,10).coffee.left,1)
  for(const broken of [null,{},{...kept,left:2},{...kept,stains:[0,0,0]},{...kept,age:null}])assert.equal(isCoffeeLeft(broken),false)
  assert.equal(new Set([1,.97,.5,.2].map(coffeeArrived)).size,4)
})
