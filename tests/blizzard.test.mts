import assert from 'node:assert/strict'
import test from 'node:test'
import {BlizzardLots,BlizzardPlan,LENGTH} from '../web/scene/blizzard/plan.js'

const plans=Array.from({length:60},(_,i)=>new BlizzardPlan(i+1))
test('It begins and ends with a fair sky, and its snow only grows and stays',()=>{
  for(const plan of plans){
    for(const t of [0,LENGTH])for(const none of [plan.closed(t),plan.hard(t),plan.gust(t)])assert.ok(none<1e-6)
    let last=0
    for(let t=0;t<=LENGTH;t+=.5){const lies=plan.laid(t);assert.ok(lies>=last-1e-9&&lies<=1+1e-9);last=lies}
    assert.ok(Math.abs(last-1)<1e-6)
    assert.equal(plan.laid(10),0,'no snow lies before the first flake')
  }
})
test('It never snows from an open sky, and there is always some wind',()=>{
  for(const plan of plans)for(let t=0;t<=LENGTH;t+=.5){
    assert.ok(plan.hard(t)<=plan.closed(t)+.02,`${t}`)
    assert.ok(plan.wind(t)>=.5&&plan.wind(t)<=2)
  }
})
test('A gust hides the street and lets it out again over seconds, and never flashes',()=>{
  for(const plan of plans){
    let hides=0,was=0
    for(let t=0;t<LENGTH;t+=1/60){
      const now=plan.gust(t)
      assert.ok(Math.abs(now-was)<.025,`${now-was} at ${t}`)
      if(was<.5&&now>=.5)hides++
      was=now
    }
    assert.ok(hides>10&&hides<LENGTH/7,String(hides))
  }
})
test('The way it blows is one metre long and comes from the sea',()=>{
  for(const {way} of plans){assert.ok(Math.abs(Math.hypot(way.x,way.z)-1)<1e-9);assert.ok(way.z<.2&&way.x<.05,JSON.stringify(way))}
})
test('It is rare, needs winter, and comes with the real weather only while it snows',()=>{
  let state=5
  const lots=new BlizzardLots(()=>(state=state*16807%2147483647)/2147483647),when={season:'winter',weather:'overcast',live:false}
  const share=(when:Parameters<BlizzardLots['at']>[1])=>{let had=0;for(let i=0;i<3000;i++){lots.reset();if(lots.at(2000,when)!==undefined)had++}return had/3000}
  assert.ok(Math.abs(share(when)-1/12)<.02)
  assert.ok(Math.abs(share({...when,weather:'snow'})-1/4)<.03)
  assert.ok(share({...when,weather:'snow',live:true})>.2)
  for(const other of [{season:'summer'},{season:'autumn'},{live:true}])assert.equal(share({...when,...other}),0)
  lots.fixed=100
  assert.equal(lots.at(5,{...when,season:'summer'}),105)
  lots.fixed=false
  assert.equal(lots.at(5,when),undefined)
})

test('A film can hurry the snow, and the gusts keep their pace',()=>{
  const lots=new BlizzardLots(),plan=new BlizzardPlan(4)
  Object.assign(lots,{fixed:18,hurry:12})
  const at=(ridden:number)=>lots.at(ridden,{season:'winter',weather:'overcast',live:false})!
  assert.ok(plan.laid(at(28))>.8&&plan.laid(at(2))<.02)
  let last=plan.gust(at(0),18)
  for(let t=0;t<=28;t+=1/60){const now=plan.gust(at(t),18+t);assert.ok(Math.abs(now-last)<.03);last=now}
})

test('After about one storm in three no tram has run yet, and the same storm always says the same',()=>{
  const many=Array.from({length:2000},(_,i)=>new BlizzardPlan(i+1)),share=many.filter(plan=>plan.rests).length/many.length
  assert.ok(share>.3&&share<.4,String(share))
  for(const plan of many.slice(0,50))assert.equal(new BlizzardPlan(plan.seed).rests,plan.rests)
})
