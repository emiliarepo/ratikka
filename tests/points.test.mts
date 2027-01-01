import test from 'node:test'
import assert from 'node:assert/strict'
import {SHARES,createPoints} from '../web/render/points.js'

/** A ride on Ultra, whose pictures take `draw(share of all points, second)` milliseconds. */
function ride(draw:(points:number,at:number)=>number){
  const shares:number[]=[]
  let share:number=SHARES[0],at=0
  const points=createPoints(next=>{share=next;shares.push(next)})
  return {points,shares,go(seconds:number){
    for(const end=at+seconds;at<end;){
      const gap=draw(share*share/SHARES[0]**2,at)
      at+=gap/1000
      points.frame(gap)
    }
    return share
  }}
}

test('a ride that keeps its pace keeps all its points',()=>{
  const fast=ride(()=>16.7),hitch=ride((_,at)=>at%20<.1?90:20)
  assert.equal(fast.go(300),SHARES[0])
  hitch.go(300)
  assert.deepEqual([...fast.shares,...hitch.shares],[])
})

test('heavy rain at night takes points away within seconds, and dry weather brings them back',()=>{
  const r=ride((points,at)=>at<60?6+44*points:16.7)
  assert.equal(r.go(10),SHARES[3])
  assert.equal(r.go(48),SHARES[3])
  assert.equal(r.go(80),SHARES[0])
  assert.deepEqual(r.shares,[SHARES[1],SHARES[2],SHARES[3],SHARES[2],SHARES[1],SHARES[0]])
})

test('one step is enough where it is enough',()=>{
  const r=ride(points=>2+26*points)
  assert.equal(r.go(300),SHARES[1])
  assert.deepEqual(r.shares,[SHARES[1]])
})

test('where the processor is what takes long, all points come back, and it asks less and less often',()=>{
  const r=ride(()=>40)
  assert.equal(r.go(10),SHARES[0])
  r.go(1800)
  assert.ok(r.shares.length<30,String(r.shares.length))
})

test('a place at the limit does not go back and forth',()=>{
  const r=ride(points=>points>.9?27:15)
  r.go(1800)
  assert.ok(r.shares.length<24,String(r.shares.length))
})

test('streets that load, hidden pages and films change nothing',()=>{
  const r=ride((_,at)=>at%3<2?60:1500)
  r.go(60)
  const film=ride(()=>900)
  film.points.hold()
  film.go(60)
  assert.deepEqual([...r.shares,...film.shares],[])
})
