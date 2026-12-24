import assert from 'node:assert/strict'
import test from 'node:test'
import {Backlog} from '../web/render/gpu/backlog.js'

function setup(){
  let clock=0
  const answers:(()=>void)[]=[]
  const queue={submit(){},onSubmittedWorkDone:()=>new Promise<undefined>(resolve=>{answers.push(()=>{resolve(undefined)})})} as unknown as GPUQueue
  const backlog=new Backlog(queue,()=>clock)
  return {backlog,answers,wait(ms:number){clock+=ms},
    draw(){queue.submit([]);backlog.mark()},
    async answer(){answers.shift()?.();await new Promise(resolve=>setImmediate(resolve))}}
}

test('a chip that keeps up never holds a frame',async()=>{
  const {backlog,draw,wait,answer}=setup()
  for(let i=0;i<100;i++){
    draw()
    wait(16)
    // Three frames on their way are usual.
    if(i>1)await answer()
    assert.equal(backlog.behind,false)
  }
  assert.equal(backlog.read(),48)
  assert.equal(backlog.worst,48)
})

test('frames wait while the chip is behind, long before 3 s, and go on after it',async()=>{
  const {backlog,draw,wait,answer}=setup()
  draw();wait(200);draw();wait(200)
  assert.equal(backlog.behind,false,'two slow ones may be on their way')
  draw()
  assert.equal(backlog.behind,true)
  await answer()
  assert.equal(backlog.behind,false)
  wait(900)
  assert.equal(backlog.behind,true,'one alone may not take this long either')
  await answer();await answer()
  assert.equal(backlog.age,0)
  assert.equal(backlog.behind,false)
  assert.equal(backlog.read(),1100)
  assert.equal(backlog.read(),0)
  assert.equal(backlog.worst,1100)
})

test('loading waits for what it handed over, and asks nothing when there was nothing',async()=>{
  const {backlog,draw,answers,answer}=setup()
  await backlog.caughtUp()
  assert.equal(answers.length,0)
  draw()
  let done=false
  const wait=backlog.caughtUp().then(()=>{done=true})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(done,false)
  await answer()
  await wait
  await backlog.caughtUp()
  draw()
  await backlog.caughtUp(5)
  assert.equal(answers.length,1,'patience ends without an answer')
})

test('an answer that never comes does not stop the game for ever',()=>{
  const {backlog,draw,wait}=setup()
  draw()
  wait(9000)
  assert.equal(backlog.behind,true)
  wait(1001)
  assert.equal(backlog.behind,false)
  assert.equal(backlog.worst,10_000)
})
