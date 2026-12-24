import test from 'node:test'
import assert from 'node:assert/strict'
import {createFrameGuard,createLessons,createStrain,relievable} from '../web/core/strain.js'
import {createCadence} from '../web/render/cadence.js'

function memory(){
  const values=new Map<string,string>()
  return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>void values.set(k,v),removeItem:(k:string)=>void values.delete(k)}
}

test('only a session that ends in the foreground without goodbye counts as a crash',()=>{
  const store=memory()
  createStrain(store).foreground(true)
  const second=createStrain(store)
  assert.equal(second.crashes,1)
  second.foreground(true)
  assert.equal(createStrain(store).crashes,2)
  second.foreground(false)
  assert.equal(createStrain(store).crashes,0)
  const failing=createStrain(store)
  failing.fail()
  failing.foreground(false)
  assert.equal(createStrain(store).crashes,1)
  const blocked=()=>{throw Error('blocked')}
  const none=createStrain({getItem:blocked,setItem:blocked,removeItem:blocked})
  none.foreground(true)
  assert.equal(none.crashes,0)
})

test('a phone remembers for a week how far it had to step down',()=>{
  const store=memory(),day=24*3600_000
  let now=1e12
  const visit=()=>createLessons(()=>JSON.parse(store.getItem('l')??'null') as unknown,note=>store.setItem('l',JSON.stringify(note)),()=>now)
  assert.equal(visit().steps,0)
  visit().learn(1)
  now+=6*day
  assert.equal(visit().steps,1)
  visit().learn(2)
  now+=6*day
  assert.equal(visit().steps,2,'each loss starts the week anew')
  now+=2*day
  assert.equal(visit().steps,0)
  visit().learn(3)
  visit().forget()
  assert.equal(visit().steps,0)
  for(const odd of [5,'x',{},{steps:'2',at:now},{steps:2},{steps:2,at:now+day}])assert.equal(createLessons(()=>odd,()=>{},()=>now).steps,0)
})

test('relief changes what is drawn, not what the player chose, one step at a time',()=>{
  const settings={quality:2,shadows:true,volume:1}
  const graphics=relievable(settings,[s=>({quality:s.quality-1}),()=>({quality:0,shadows:false})])
  const seen=()=>[graphics.view.quality,graphics.view.shadows,graphics.view.volume]
  graphics.ease(0)
  assert.equal(graphics.eased,false)
  assert.deepEqual(seen(),[2,true,1])
  graphics.ease()
  assert.deepEqual(seen(),[1,true,1])
  graphics.ease(5)
  assert.deepEqual(seen(),[0,false,1])
  assert.equal(settings.quality,2)
  settings.quality=1
  graphics.choose('quality')
  assert.deepEqual(seen(),[1,false,1])
})

test('one bad frame is forgiven and a broken game is not',()=>{
  const guard=createFrameGuard(3)
  assert.equal(guard.failed(),false)
  assert.equal(guard.first(),true)
  assert.equal(guard.failed(),false)
  guard.passed()
  assert.equal(guard.failed(),false)
  assert.equal(guard.failed(),false)
  assert.equal(guard.failed(),true)
})

function play(cadence:ReturnType<typeof createCadence>,seconds:number,fps:(scale:number)=>number,start=.91){
  const changes:number[]=[]
  let at=start
  for(let t=0;t<seconds;){
    const dt=1/fps(at),next=cadence.sample(dt)
    t+=dt
    if(next!==undefined){changes.push(next);at=next}
  }
  return changes
}

test('resolution falls only where fewer pixels buy frames',()=>{
  // Limited by pixels: the drop helps, so it stays.
  assert.deepEqual(play(createCadence(),12,s=>20/s**2),[.7])
  // Limited by the main thread: one trial, then the picture stays sharp.
  assert.deepEqual(play(createCadence(),40,()=>27),[.7,.91])
  assert.deepEqual(play(createCadence(),40,()=>50),[])
  assert.deepEqual(play(createCadence(),4,()=>60),[1.05])
})

const shaded=()=>{const c=createCadence();assert.equal(c.reset(true),1.3);return c}

test('a phone with sun shadows starts sharper, climbs once and settles for good',()=>{
  assert.deepEqual(play(shaded(),30,()=>60,1.3),[1.6])
  // Too slow for the finest step: two attempts, then never again.
  assert.deepEqual(play(shaded(),600,s=>s>1.5?40:60,1.3),[1.6,1.3,1.6,1.3])
  // Too slow even for the first step: today's sharpness within a second, no return.
  const old=play(shaded(),600,s=>s>1?35:60,1.3)
  assert.equal(old[0],.91)
  assert.ok(old.length<=3&&old.at(-1)===.91,old.join())
})

test('Low Power Mode at 30 keeps the sharp picture',()=>{
  assert.deepEqual(play(shaded(),120,()=>30,1.3),[.91,1.3])
})

test('a slow phone loses its shadows before its last pixels',()=>{
  const cadence=shaded()
  let at=1.3
  for(let t=0;t<20;t+=.05)at=cadence.sample(.05,false)??at
  assert.equal(at,.91)
  for(let t=0;t<3;t+=.05)at=cadence.sample(.05,true)??at
  assert.equal(at,.7)
})

test('a slow loading screen does not cost the ride its sharpness',()=>{
  const cadence=shaded()
  assert.deepEqual(play(cadence,60,s=>s>1?35:60,1.3).at(-1),.91)
  cadence.forgive()
  assert.deepEqual(play(cadence,4.5,()=>8,.91),[])
  assert.deepEqual(play(cadence,30,()=>60,.91),[1.3,1.6])
})
