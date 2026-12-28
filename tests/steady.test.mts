import test from 'node:test'
import assert from 'node:assert/strict'
import {createSteady,settled,type Settled} from '../web/render/steady.js'

function phone(draw:(level:number,at:number,frame:number)=>number,index=2){
  const changes:number[]=[],saves:Settled[]=[]
  let at=0,frame=0,level=index
  const steady=createSteady(steps=>{level=index-steps;changes.push(level)},()=>{},state=>saves.push(state))
  steady.choose(index)
  return {steady,changes,saves,ride(seconds:number){
    for(const end=at+seconds*1000;at<end;){
      const gap=draw(level,at,frame++)
      at+=gap
      steady.frame(gap)
    }
    return level
  }}
}

test('sustained slow frames take one graphics step at a time down to the minimum',()=>{
  const p=phone(()=>165)
  assert.equal(p.ride(20),0)
  assert.deepEqual(p.changes,[2,1,0])
  assert.equal(p.saves.at(-1)?.poor,true)
  assert.equal(phone(()=>480).ride(15),0)
})

test('a hitch, a pause and a page put aside change nothing',()=>{
  const p=phone((_,at,i)=>i%400===399?900:i%1000===500?20000:16.7)
  assert.equal(p.ride(120),2)
  assert.equal(phone((_,at)=>at<4500?200:16.7).ride(30),2)
  const loading=phone(()=>200)
  for(let i=0;i<20;i++){loading.ride(4);loading.steady.pause()}
  assert.deepEqual(loading.changes,[2])
})

test('a power cap at 30 fps keeps the chosen step',()=>{
  assert.equal(phone((_,at,i)=>i%20===0?50:33.3).ride(600),2)
})

test('recovery waits longer after each failure and never exceeds the choice',()=>{
  const p=phone(level=>level?55:30,1)
  p.ride(1800)
  assert.deepEqual(p.saves.filter(s=>s.steps).slice(0,5).map(s=>s.wait),[20000,40000,80000,160000,300000])
  assert.ok(p.changes.length<=22)
  assert.ok(p.changes.every(index=>index<=1))
})

test('a phone that warms up steps down, then recovers after cooling',()=>{
  const p=phone((_,at)=>at<50000?30:at<100000?90:17)
  assert.equal(p.ride(45),2)
  assert.equal(p.ride(50),0)
  assert.equal(p.ride(90),2)
})

test('only the same choice restores the saved reduction',()=>{
  const p=phone(()=>90)
  p.ride(14)
  const saved:unknown=JSON.parse(JSON.stringify(p.saves.at(-1)))
  assert.ok(settled(saved))
  const changes:number[]=[]
  const next=createSteady(steps=>changes.push(steps),()=>{},()=>{})
  next.choose(1,saved)
  next.choose(2,saved)
  next.choose(0)
  assert.deepEqual(changes,[0,2,0])
  for(const bad of [null,{},{...saved,steps:3},{...saved,chosen:'2'},{...saved,steps:-1},{...saved,wait:1}])
    assert.equal(settled(bad),false)
})

test('a phone does not fall to a step that needs other shaders, also not from an earlier visit',()=>{
  const changes:number[]=[],saves:Settled[]=[],lowest=(index:number)=>Math.min(index,1)
  const steady=createSteady(steps=>changes.push(steps),()=>{},state=>saves.push(state),lowest)
  steady.choose(2)
  for(let i=0;i<200;i++)steady.frame(165)
  assert.deepEqual(changes,[0,1])
  assert.equal(saves.at(-1)?.poor,true)
  steady.choose(1,{chosen:1,steps:1,wait:20000,poor:true})
  steady.choose(0)
  assert.deepEqual(changes,[0,1,0,0])
})
