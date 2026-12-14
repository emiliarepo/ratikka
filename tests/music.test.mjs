import test from 'node:test'
import assert from 'node:assert/strict'
import {Score,choosePiece,silence} from '../web/audio/score.js'

function instrument(random=()=>.5){
  const starts=[],deferred=[]
  const score=new Score({volume:1,music:.5,journeys:'sparse'},{
    read:async(url)=>({ok:true,arrayBuffer:async()=>url.pathname}),random
  })
  const ctx={currentTime:0,state:'running',destination:{},
    decodeAudioData:data=>new Promise(r=>deferred.push(()=>r(data))),
    createGain:()=>({gain:{cancelScheduledValues(){},setTargetAtTime(v){this.value=v}},
      connect(){return this},disconnect(){}}),
    createBufferSource:()=>({
      connect(g){return g},start(){starts.push(this.buffer)},stop(){},disconnect(){}
    })}
  score.attach(ctx)
  return {score,starts,ctx,advance:async()=>{await new Promise(r=>setImmediate(r));deferred.shift()()}}
}

test('night, city and bay, with no back-to-back repeats',()=>{
  for(const [scene,track] of [[{night:.7},'night'],[{watery:.6},'bay'],[{},'city']]){
    assert.equal(choosePiece(scene,'',()=>0),track)
    assert.notEqual(choosePiece(scene,track,()=>.8),track)
  }
  assert.equal(silence(false,'off',true),Infinity)
  assert.ok(silence(false,'sparse',false)>150)
  assert.ok(silence(false,'often',true)<24)
})

test('no music after a late decode for the previous scene',async()=>{
  const {score,starts,advance}=instrument()
  const pending=score.update({})
  await new Promise(r=>setImmediate(r))
  score.scene(false)
  await advance()
  await pending
  assert.deepEqual(starts,[])
  assert.equal(score.request,null)
  assert.ok(score.next>40)
})

test('the first cue follows audio time and the next cue leaves room for city sounds',async()=>{
  for(const hz of [15,30,60,144]){
    const {score,starts,advance,ctx}=instrument()
    score.scene(false)
    for(let i=0;i<60*hz;i++){
      ctx.currentTime=i/hz
      score.update({clock:50000*i})
    }
    assert.equal(score.request,null)
    ctx.currentTime=70
    const pending=score.update({watery:.9})
    for(let i=0;i<300;i++)score.update({night:1})
    await advance()
    await pending
    assert.equal(starts.length,1)
    assert.equal(score.current,'bay')
    ctx.currentTime=183
    score.cue.source.onended()
    assert.equal(score.current,'')
    assert.ok(score.next>=343)
    score.settings.journeys='off'
    score.configure()
    ctx.currentTime=900
    assert.equal(score.update({}),undefined)
  }
})

test('a late onended event cannot silence the replacement piece',async()=>{
  const {score,ctx,advance}=instrument()
  const first=score.update({})
  await advance()
  await first
  const old=score.cue
  score.preview('night')
  await advance()
  await new Promise(r=>setImmediate(r))
  old.source.onended()
  assert.equal(score.current,'night')
  score.soften(2)
  const low=score.output.gain.value
  ctx.currentTime+=3
  score.update({})
  assert.ok(score.output.gain.value>low)
  score.dispose()
  assert.equal(score.current,'')
})

test('cancelled response never allocates a track body even when fetch ignores abort',async()=>{
  const {score,starts}=instrument()
  const response=new Response('superseded')
  let signal
  score.read=async(url,init)=>{
    assert.match(url.pathname,/\/audio\/tracks\/menu\.mp3$/)
    signal=init.signal
    return response
  }
  const task=score.update({})
  score.dispose()
  await task
  assert.equal(signal.aborted,true)
  assert.equal(response.bodyUsed,false)
  assert.deepEqual(starts,[])
  assert.equal(score.failed.size,0)
})

test('invalid dataset track IDs cannot interrupt a valid preview',async()=>{
  const {score,advance}=instrument()
  score.preview('bay')
  const request=score.request
  for(const id of [undefined,null,'__proto__','toString','../night',['bay']]){
    score.preview(id)
    assert.equal(score.request,request)
  }
  await advance()
  assert.equal(score.current,'bay')
  score.dispose()
})
