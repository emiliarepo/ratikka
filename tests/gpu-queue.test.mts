import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameQueue} from '../web/render/gpu/queue.js'

/** A card that finishes the oldest frame when told to, and a clock that stands still. */
function card(){
  const frames:{resolve():void,reject(error:Error):void}[]=[]
  const queue=new FrameQueue(()=>new Promise<void>((resolve,reject)=>{frames.push({resolve,reject})}))
  const settle=()=>new Promise(resolve=>setImmediate(resolve))
  return {queue,async finish(){frames.shift()?.resolve();await settle()},async lose(){frames.shift()?.reject(Error('lost'));await settle()}}
}

test('two frames may wait for the card, and a third is left out until one is done',async()=>{
  const {queue,finish}=card(),now=performance.now()
  assert.equal(queue.full(now),false)
  queue.add(now)
  assert.equal(queue.full(now+16),false)
  queue.add(now+16)
  assert.equal(queue.full(now+33),true)
  await finish()
  assert.equal(queue.full(now+50),false)
})

test('a card that never answers holds the game up once, and then no more',()=>{
  const {queue}=card()
  queue.add(0)
  queue.add(16)
  assert.equal(queue.full(480),true)
  for(let t=500;t<2000;t+=16){
    assert.equal(queue.full(t),false)
    queue.add(t)
  }
})

test('a card that speaks again counts again, and a lost one does not stop the game',async()=>{
  const {queue,finish,lose}=card()
  for(const t of [0,16])queue.add(t)
  assert.equal(queue.full(500),false)
  queue.add(500)
  await finish()
  assert.equal(queue.full(performance.now()),true)
  await lose()
  await lose()
  assert.equal(queue.full(performance.now()),false)
})

test('an empty canvas and a loading cover get their picture at once',()=>{
  const {queue}=card()
  queue.add(0)
  queue.add(16)
  queue.owe()
  assert.equal(queue.full(33),false)
  queue.add(33)
  assert.equal(queue.full(50),true)
})

test('before the picture changes its size, the card finishes all it was given',async()=>{
  const {queue,finish}=card(),now=performance.now()
  queue.add(now)
  assert.equal(queue.empty,false)
  queue.drain()
  queue.add(now+16)
  await finish()
  assert.equal(queue.full(now+33),true,'one frame still holds the old picture')
  await finish()
  assert.equal(queue.empty,true)
  assert.equal(queue.full(now+50),false)
  queue.add(now+50)
  assert.equal(queue.full(now+66),false,'after that two may wait again')
})
