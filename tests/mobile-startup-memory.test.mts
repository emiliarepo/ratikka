import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plannerSteps,queueMobileStartup} from '../web/render/mobile-startup.js'
import {CityView} from '../web/scene/city.js'

test('mobile bulk startup serializes fetch/decode and yields a paint between assets',async()=>{
  const events:string[]=[]
  let release!:()=>void
  const first=new Promise<void>(r=>{release=r})
  const enqueue=queueMobileStartup(true,async()=>{events.push('paint')})
  const a=enqueue(async()=>{events.push('a');await first;return 12})
  const b=enqueue(async()=>{events.push('b');return 15})
  await Promise.resolve()
  assert.deepEqual(events,['a'])
  release()
  assert.deepEqual(await Promise.all([a,b]),[12,15])
  assert.deepEqual(events.slice(0,3),['a','paint','b'])
})

test('a failed asset is rejected without blocking later work',async()=>{
  const enqueue=queueMobileStartup(true,async()=>{})
  const a=enqueue(async()=>{throw Error('missing asset')})
  const b=enqueue(async()=>true)
  await assert.rejects(a,/missing asset/)
  assert.equal(await b,true)
})

test('desktop starts both downloads synchronously without yielding',async()=>{
  let opened=0
  const enqueue=queueMobileStartup(false,async()=>{assert.fail('desktop should not wait for a paint')})
  const read=async()=>++opened
  const a=enqueue(read),b=enqueue(read)
  assert.equal(opened,2)
  assert.deepEqual(await Promise.all([a,b]),[1,2])
})

for(const api of ['IdleCallback','AnimationFrame'])test(`planner waits for quiet and Ride releases a pending request${api}`,async t=>{
  let now=0,visible=false,moving=false,ready=0
  t.mock.method(performance,'now',()=>now)
  const page=Object.assign(new EventTarget(),{getAnimations:()=>moving?[{playState:'running'}]:[]})
  const frames=new Set<()=>void>()
  const globals={
    document:page,PointerEvent:class extends Event{pointerId=1},
    [`request${api}`]:(fn:()=>void)=>{frames.add(fn);return fn},
    [`cancel${api}`]:(fn:()=>void)=>frames.delete(fn),
  }
  for(const [name,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else Reflect.deleteProperty(globalThis,name)})
  }
  const frame=async(ms:number)=>{
    now+=ms
    const callbacks=[...frames]
    frames.clear()
    callbacks.forEach(fn=>fn())
    await Promise.resolve()
    await Promise.resolve()
  }
  let ride!:()=>void
  const idle=plannerSteps(new Promise<void>(resolve=>{ride=resolve}),()=>visible)
  const first=idle().then(()=>ready++)
  await frame(1000)
  visible=true
  await frame(399)
  page.dispatchEvent(new Event('scroll'))
  await frame(399)
  moving=true
  await frame(500)
  moving=false
  await frame(399)
  assert.equal(ready,0)
  await frame(1)
  await first
  assert.equal(ready,1)
  // Small steps go on without a pause, until enough of them have come together or somebody touches the screen.
  now+=15
  await idle()
  assert.equal(frames.size,0,'no pause after so little work')
  now+=1
  const rested=idle().then(()=>ready++)
  assert.equal(frames.size,1,'a pause after 16 ms')
  await frame(0)
  await rested
  now+=1
  page.dispatchEvent(new Event('keydown'))
  const typed=idle().then(()=>ready++)
  await frame(399)
  assert.equal(ready,2,'a letter goes first')
  await frame(1)
  await typed
  ready=1
  page.dispatchEvent(new globals.PointerEvent('pointerdown'))
  const next=idle().then(()=>ready++)
  await frame(600)
  assert.equal(ready,1)
  ride()
  await next
  assert.equal(ready,2)
  assert.equal(frames.size,0)
})

test('the planner builds the skyline whose files are still on their way',async()=>{
  let left=0,built=0
  const horizon={update(){},async ready(){left=3},get waiting(){return left>0},pump(){left--;built++}}
  const city={expect(){},generation:1,desired:new Map(),active:new Map(),failed:new Set(),lod:()=>({coarse:1}),mobile:true,
    terminus:{underground:()=>true},rata:undefined,horizon}
  await CityView.prototype.approach.call(city as unknown as CityView,{x:0,z:0,tx:1,tz:0} as never,async()=>true)
  assert.equal(built,3)
})

test('tiles for the planner come six at a time, and on a ride two',()=>{
  const asked:string[]=[]
  const city={planned:false,preparing:false,mobile:true,fast:false,hurried:false,loaded:new Map(),pending:new Map(),loadQueue:[] as {key:string}[],
    select(){this.loadQueue=Array.from({length:9},(_,i)=>({key:'t'+i}));CityView.prototype.pump.call(this as unknown as CityView)},
    fetchTile(key:string){asked.push(key);return new Promise(()=>{})}}
  const at={x:0,z:0,tx:1,tz:0} as never
  city.select()
  assert.equal(asked.length,2)
  city.pending.clear()
  asked.length=0
  CityView.prototype.expect.call(city as unknown as CityView,at)
  assert.equal(asked.length,6)
})
