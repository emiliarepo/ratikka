import assert from 'node:assert/strict'
import test from 'node:test'
import {abutments} from '../web/town/bridges/abutments.js'

// Runs south with the higher ground east of it. In front of it, a road at 10 m goes on between two heights.
const wall=(guard?:number)=>[1,[20,0,3,10.1, 20,40,3,10.1],...guard?[guard]:[]]
const road=(from:number,to:number,h=10)=>(x:number,z:number,y:number)=>x<20&&z>from&&z<to&&Math.abs(h-y)<1.6?h:undefined
const read=(rows:unknown[])=>rows.map(row=>{
  assert(Array.isArray(row)&&Array.isArray(row[1]))
  const p=row[1].map(Number)
  return {from:p[1],to:p[p.length-3],top:Math.round(p[3]*100)/100,guard:row[2]===undefined?undefined:Number(row[2])}
})

test('a railing opens where a road goes on from the top of the wall, and the wall ends below it',()=>{
  assert.deepEqual(read(abutments([wall(2)],road(10,30))),[
    {from:0,to:10,top:10.1,guard:2},{from:10,to:30,top:9.94,guard:undefined},{from:30,to:40,top:10.1,guard:2}])
})

test('a wall with a real drop in front of it keeps its railing',()=>{
  const row=wall(2)
  assert.deepEqual(abutments([row],()=>undefined),[row])
  // A road far below or far above says nothing, and neither does one behind the wall.
  for(const h of [3,8.9,11.5])assert.deepEqual(abutments([row],road(0,40,h)),[row])
  assert.deepEqual(abutments([row],(x,z,y)=>x>20?road(0,40)(x-20,z,y):undefined),[row])
})

test('a deck a little lower takes the railing but leaves the top of the wall',()=>{
  assert.deepEqual(read(abutments([wall(1)],road(-1,41,9.6))),[{from:0,to:40,top:10.1,guard:undefined}])
})

test('no short railing stays between two bridges, and other rows pass through',()=>{
  const two=(x:number,z:number,y:number)=>road(5,20)(x,z,y)??road(21,35)(x,z,y)
  assert.deepEqual(read(abutments([wall(2)],two)).map(r=>r.guard),[2,undefined,undefined,undefined,2])
  assert.deepEqual(abutments(['bad',[0,[1,2,3]]],two),['bad',[0,[1,2,3]]])
})
