import test from 'node:test'
import assert from 'node:assert/strict'
import {createFrameGuard,createStrain,relievable} from '../web/core/strain.js'
import {createCadence} from '../web/view/cadence.js'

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
  assert.deepEqual(play(createCadence(),3,()=>60),[1.25])
  assert.deepEqual(play(createCadence(),8,()=>60),[1.25,1.6])
  const earning=createCadence()
  earning.reset(true)
  assert.deepEqual(play(earning,9,()=>60),[])
  assert.deepEqual(play(earning,13,()=>60),[1.25,1.6])
  earning.reset(true)
  assert.deepEqual(play(earning,40,()=>12),[])
  // Too slow at the finest picture: go back one step and wait longer.
  assert.deepEqual(play(createCadence(),12,s=>s>1.5?40:60),[1.25,1.6,1.25])
})
