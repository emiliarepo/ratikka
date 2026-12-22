import test from 'node:test'
import assert from 'node:assert/strict'
import {createSteady,cuts,settled,type Cut,type Cuts,type Settled} from '../web/core/steady.js'
import {createCadence} from '../web/render/cadence.js'

type Frame=readonly [gap:number,page:number]
const balanced:readonly Cut[]=['reflections','pixels','shadows']

/** A phone whose frame depends on what is left out and on the time in ms. */
function phone(draw:(out:Cuts,at:number,frame:number)=>Frame,parts:readonly Cut[]=balanced){
  const steps:string[]=[],changes:number[]=[],saves:Settled[]=[]
  let at=0,frame=0,last=''
  const steady=createSteady(()=>new Set(parts),line=>steps.push(line),state=>saves.push(state))
  steady.choose('balanced')
  return {steady,steps,changes,saves,ride(seconds:number){
    for(const end=at+seconds*1000;at<end;){
      const [gap,page]=draw(steady.out,at,frame++)
      at+=gap
      steady.frame(gap,page)
      const now=[...steady.out].join()
      if(now!==last){changes.push(Math.round(at/1000));last=now}
    }
    return last
  }}
}
/** Refreshes of a 60 Hz screen, as a recording shows them. */
const refreshes=(ms:number)=>Math.ceil(ms/16.67)*16.67

test('a phone at a steady 6 fps loses what costs the most, one part at a time',()=>{
  const p=phone(out=>[165-(out.has('pixels')?70:0)-(out.has('shadows')?40:0),6])
  assert.equal(p.ride(20),'pixels,shadows')
  assert.match(p.steps[0],/^6 fps, page 6 ms a frame: reflections off$/)
  assert.match(p.steps[1],/reflections off: 6 to 6 fps, no help, back on/)
  assert.ok(p.steps.includes('full resolution off: 6 to 11 fps, kept'))
  assert.ok(p.changes[0]<=7,'five seconds of rest, then at once')
  p.ride(200)
  assert.equal(p.steps.filter(s=>s.includes('nothing left')).length,1)
  assert.equal(p.saves.at(-1)?.poor,true,'the next start can suggest Light')
})

test('frames longer than a quarter of a second count when they come in a row',()=>{
  assert.equal(phone(out=>[out.has('pixels')?300:480,5],['pixels']).ride(14),'pixels')
  const cadence=createCadence()
  let ratio:number|undefined
  for(let i=0;i<20&&ratio===undefined;i++)ratio=cadence.sample(.33)
  assert.equal(ratio,.7)
  const calm=createCadence()
  for(let i=0;i<200;i++)assert.notEqual(calm.sample(i%50?.0334:.33),.7)
})

test('a hitch, a pause and a page put aside change nothing',()=>{
  const p=phone((_,at,i)=>[i%400===399?900:i%1000===500?20000:16.7,4])
  p.ride(120)
  assert.deepEqual(p.steps,[])
  const start=phone((_,at)=>[at<4500?200:16.7,4])
  start.ride(30)
  assert.deepEqual(start.steps,[])
  const loading=phone(()=>[200,4])
  for(let i=0;i<20;i++){loading.ride(4);loading.steady.pause()}
  assert.deepEqual(loading.steps,[])
})

test('Low Power Mode at 30 is a good ride',()=>{
  const p=phone((_,at,i)=>[i%20===0?50:33.3,6])
  p.ride(600)
  assert.deepEqual(p.steps,[])
})

test('a phone held up by the page keeps its resolution',()=>{
  const p=phone(out=>[60-(out.has('shadows')?18:0),50])
  assert.equal(p.ride(30),'shadows')
  assert.ok(!p.steps.some(s=>s.includes('resolution')))
})

test('a phone that warms up steps down when it has to',()=>{
  const p=phone((out,at)=>{
    const heat=1+Math.min(1,at/240000)*1.4
    return [refreshes(26*heat*(out.has('pixels')?.62:1)),5]
  })
  assert.equal(p.ride(20),'')
  p.ride(280)
  assert.deepEqual([...p.steady.out],['pixels'])
  assert.ok(p.changes[0]>50)
})

test('recovery waits longer after each failure, and does not flicker',()=>{
  const p=phone(out=>[out.has('pixels')?30:55,5],['pixels'])
  p.ride(1800)
  const waits=p.steps.flatMap(s=>/next try after (\d+) s/.exec(s)?.[1]??[]).map(Number)
  assert.deepEqual(waits.slice(0,5),[40,80,160,300,300])
  assert.ok(p.changes.length<=20,`${p.changes.length} changes in half an hour`)
})

test('parts come back once the phone has cooled',()=>{
  const p=phone((out,at)=>[at<40000?90-(out.has('pixels')?35:0)-(out.has('shadows')?25:0):17,5])
  p.ride(30)
  assert.equal(p.steady.out.size,2)
  assert.equal(p.ride(90),'')
  assert.equal(p.steady.out.size,0)
})

test('the next ride starts where the last one held, until the player chooses anew',()=>{
  const slow=(out:Cuts):Frame=>[out.has('pixels')?30:80,5]
  const first=phone(slow,['pixels'])
  first.ride(14)
  const saved:unknown=JSON.parse(JSON.stringify(first.saves.at(-1)))
  assert.ok(settled(saved))
  const next=phone(slow,['pixels'])
  next.steady.choose('high',saved)
  assert.equal(next.steady.out.size,0)
  next.steady.choose('balanced',saved)
  assert.deepEqual([...next.steady.out],['pixels'])
  next.steady.choose('high')
  assert.equal(next.steady.out.size,0)
  for(const bad of [null,{},{chosen:'x',out:['trams'],wait:20000,poor:false},{chosen:'x',out:[],wait:1,poor:false}])
    assert.equal(settled(bad),false)
  assert.equal(cuts.length,4)
})
