import assert from 'node:assert/strict'
import {test} from 'node:test'
import {APART,FAINTEST,LONG,SPEED,LENGTH,StormLots,StormPlan,shine,swell} from '../web/scene/storm/plan.js'

const flat=(degrees:number,up:number)=>{const a=degrees*Math.PI/180,e=up*Math.PI/180;return {x:Math.sin(a)*Math.cos(e),y:Math.sin(e),z:-Math.cos(a)*Math.cos(e)}}
const evening=flat(272,21),plans=Array.from({length:60},(_,i)=>new StormPlan({x:0,z:0},evening,i+1))
const run=(plan:StormPlan,each:(t:number)=>void,step=1)=>{for(let t=0;t<LENGTH;t+=step)each(t)}

/** How often a light turns brighter in a second. */
const strokes=(light:(age:number)=>number)=>{let n=0,up=false,before=0;for(let t=0;t<1;t+=1/240){const now=light(t);if(now>before+.02){if(!up)n++;up=true}else if(now<before)up=false;before=now}return n}
test('A strike flickers as its strokes follow each other, and only one in ten seconds lights the street',()=>{
  const many=Array.from({length:40},(_,id)=>strokes(age=>shine(age,id)))
  assert.ok(Math.min(...many)>=2&&Math.max(...many)<=5&&new Set(many).size>1,many.join(' '))
  assert.ok(shine(.004,7)>.9,'it is there at once')
  assert.equal(shine(LONG,7),0)
  assert.equal(strokes(age=>swell(age)),1,'with less motion it is one swell')
  assert.ok(APART>10)
  for(const plan of plans){
    const {times}=plan,great=times.filter(one=>one.great)
    assert.ok(great.length>4)
    great.forEach((one,i)=>{if(i)assert.ok(one.at-great[i-1].at>=APART)})
    times.forEach((one,i)=>{if(i)assert.ok(one.at-times[i-1].at>LONG,'never two at once')})
    for(const one of times)if(!one.great)assert.ok(one.power<=FAINTEST)
  }
})
test('The air stands still, then it blows, then drops fall, then a wall of water, and then the sun is back',()=>{
  for(const plan of plans){
    const first={gust:0,drops:0,wall:0,dark:0,sun:0,dry:0}
    let calm=1
    run(plan,t=>{
      const wind=plan.wind(t,0,0).strength,rain=plan.rain(t,0,0),sunny=plan.sunny(t,0,0)
      if(!first.gust)calm=Math.min(calm,wind)
      if(wind>1.2)first.gust||=t
      if(rain>0)first.drops||=t
      if(rain>1.5)first.wall||=t
      if(sunny<.1)first.dark||=t
      if(first.dark&&sunny>.9)first.sun||=t
      if(first.wall&&!rain)first.dry||=t
    })
    assert.ok(calm<.2)
    assert.ok(first.gust>120&&first.gust<first.drops&&first.drops<first.wall-5&&first.wall<first.sun&&first.sun<first.dry,JSON.stringify(first))
    assert.ok(first.dry<450)
  }
})
test('What a place is told of the rain comes true, and the rain reaches the street before the square behind it',()=>{
  const [plan]=plans,eye={x:300,z:-200},t=60,wait=plan.rainIn(t,eye.x,eye.z)
  assert.ok(wait>0)
  assert.equal(plan.rain(t+wait-1,eye.x,eye.z),0)
  assert.ok(plan.rain(t+wait+2,eye.x,eye.z)>0)
  const on=plan.rainIn(t,eye.x+plan.way.x*190,eye.z+plan.way.z*190)
  assert.ok(Math.abs(on-wait-190/SPEED)<1.5)
})
test('The storm passes beside the sun and leaves its last rain opposite',()=>{
  for(const plan of plans){
    let rainbow=false
    for(let t=0;t<120;t+=10)assert.ok(plan.sunny(t,0,0)>.99,'the houses before it are lit')
    run(plan,t=>{if(plan.sunny(t,0,0)>.8&&t>250&&plan.rain(t,-evening.x*900,-evening.z*900)>.15)rainbow=true},2)
    assert.ok(rainbow)
  }
})
test('A channel goes from the cloud to its place on the ground without a gap',()=>{
  for(const plan of plans.slice(0,12)){
    run(plan,t=>plan.strike(t,{x:0,z:0}))
    for(const strike of plan.strikesSoFar.filter(({great})=>great)){
      const trunk=plan.channel(strike,3).filter(({share})=>share===1)
      trunk.forEach((p,i)=>{if(i)assert.ok(Math.hypot(p.x0-trunk[i-1].x1,p.y0-trunk[i-1].y1,p.z0-trunk[i-1].z1)<.01)})
      const foot=trunk[trunk.length-1]
      assert.ok(Math.hypot(foot.x1-strike.x,foot.y1-3,foot.z1-strike.z)<.01)
      assert.equal(plan.channel(strike),plan.channel(strike))
    }
  }
})
test('Under the cloud most great strikes stand where somebody looks, and never on top of the street',()=>{
  let seen=0,all=0
  for(const seed of plans.keys()){
    const plan=new StormPlan({x:0,z:0},evening,seed+1),look={x:.6,z:-.8}
    run(plan,t=>plan.strike(t,{x:0,z:0},look))
    for(const {at,x,z,great} of plan.strikesSoFar)if(great&&plan.behind(at,0,0)>600&&plan.left(at,0,0)>1500){
      all++
      if((x*look.x+z*look.z)/Math.hypot(x,z)>.96&&Math.hypot(x,z)>400)seen++
    }
  }
  assert.ok(all>10&&seen>all*.5,`${seen} of ${all}`)
})
test('It is rare, needs a warm afternoon, and comes with the real weather only when that has thunder',()=>{
  let state=5
  const lots=new StormLots(()=>(state=state*16807%2147483647)/2147483647),when={hour:18,season:'summer',weather:'clouds',live:false,sun:evening}
  let had=0,bows=0
  for(let ride=0;ride<3000;ride++){lots.reset();if(lots.at(2000,when)!==undefined){had++;const {seed}=lots;assert.equal(lots.seed,seed);if(new StormPlan({x:0,z:0},evening,seed).bow)bows++}}
  assert.ok(bows>had*.23&&bows<had*.44,String(bows))
  assert.ok(had>130&&had<310,String(had))
  assert.ok(StormLots.warm(when))
  const real={...when,weather:'rain',live:true,thunder:true}
  lots.reset()
  assert.ok(lots.at(200,real)!==undefined,'real thunder always brings one')
  assert.ok(!StormLots.warm({...real,season:'winter'}))
  for(const other of [{season:'autumn'},{live:true},{weather:'rain'},{hour:9},{sun:flat(180,53)},{sun:flat(310,2)}])assert.ok(!StormLots.warm({...when,...other}))
})
test('The lamps of a district dip once and come back, and the rest of the town keeps its light',()=>{
  const dipped=plans.filter(plan=>{
    let least=1,far=1
    run(plan,t=>{plan.strike(t,{x:0,z:0});for(let x=-900;x<=900;x+=150)for(let z=-900;z<=900;z+=150)least=Math.min(least,plan.mains(t,x,z));far=Math.min(far,plan.mains(t,5000,5000))},.25)
    assert.equal(far,1)
    return least<.5
  })
  assert.ok(dipped.length>4&&dipped.length<32,String(dipped.length))
})
test('The same storm always has the same answer about its rainbow, and the one of checks and films has one',()=>{
  const answers=Array.from({length:300},(_,i)=>new StormPlan({x:0,z:0},evening,i+1).bow)
  assert.deepEqual(Array.from({length:300},(_,i)=>new StormPlan({x:900,z:-400},flat(250,20),i+1).bow),answers)
  const lots=new StormLots(()=>0)
  lots.fixed=385
  assert.ok(new StormPlan({x:0,z:0},evening,lots.seed).bow)
})
