import assert from 'node:assert/strict'
import test from 'node:test'
import {createWakeLock} from '../web/screensaver/wake.js'

function page(){
  const on=new Set<()=>void>()
  return {hidden:false,addEventListener:(_:string,f:()=>void)=>{on.add(f)},removeEventListener:(_:string,f:()=>void)=>{on.delete(f)},
    turn(hidden:boolean){this.hidden=hidden;for(const f of on)f()},on}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve))

test('the screen lock comes back with the page and is given back at the end',async()=>{
  const doc=page();let asked=0,held=0
  const wake=createWakeLock(doc,async()=>{asked++;held++;return {release:async()=>{held--}}})
  await settle()
  assert.deepEqual([asked,held],[1,1])
  doc.turn(true);assert.equal(asked,1)
  doc.turn(false);await settle()
  assert.deepEqual([asked,held],[2,1])
  wake.release();await settle()
  assert.equal(held,0)
  assert.equal(doc.on.size,0)
})

test('a refused lock, or a browser without one, is no failure',async()=>{
  const refused=createWakeLock(page(),async()=>{throw Error('low battery')})
  await settle();refused.release()
  createWakeLock(page(),undefined).release()
})
