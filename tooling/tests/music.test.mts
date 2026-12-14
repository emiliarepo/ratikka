import test from 'node:test'
import assert from 'node:assert/strict'
import {Score,choosePiece,silence,type ScoreContext} from '../web/audio/score.js'

interface TestNode {connect(destination:TestNode):TestNode}
function instrument(random=()=>.5){
  const starts:ArrayBuffer[]=[],decoded:ArrayBuffer[]=[],deferred:(()=>void)[]=[]
  const score=new Score<ArrayBuffer,TestNode>({volume:1,music:.5,journeys:'sparse'},{
    read:async(url)=>({ok:true,status:200,arrayBuffer:async()=>new TextEncoder().encode(url.pathname).buffer}),random
  })
  const ctx={
    currentTime:0,state:'running',destination:{connect(g:TestNode){return g}},
    decodeAudioData:(data:ArrayBuffer)=>new Promise<ArrayBuffer>(resolve=>deferred.push(()=>{decoded.push(data);resolve(data)})),
    createGain:()=>({gain:{value:0,cancelScheduledValues(){},setTargetAtTime(v:number){this.value=v}},
      connect(g:TestNode){return g},disconnect(){}}),
    createBufferSource():ReturnType<ScoreContext<ArrayBuffer,TestNode>['createBufferSource']>{
      return {buffer:null,onended:null,connect(g){return g},
        start(){assert.ok(this.buffer);starts.push(this.buffer)},stop(){},disconnect(){}}
    }
  } satisfies ScoreContext<ArrayBuffer,TestNode>
  score.attach(ctx)
  return {score,starts,decoded,ctx,advance:async()=>{
    await new Promise(resolve=>setImmediate(resolve))
    const ready=deferred.shift()
    assert.ok(ready)
    ready()
  }}
}

test('night, city and bay, with no back-to-back repeats',()=>{
  for(const [scene,track] of [[{night:.7},'night'],[{watery:.6},'bay'],[{},'city']] as const){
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
    const {score,starts,decoded,advance,ctx}=instrument()
    score.scene(false)
    for(let i=0;i<60*hz;i++){
      ctx.currentTime=i/hz
      const simulation={clock:50000*i,night:0}
      score.update(simulation)
    }
    assert.equal(score.request,null)
    ctx.currentTime=70
    const pending=score.update({watery:.9})
    for(let i=0;i<300;i++)score.update({night:1})
    await advance()
    await pending
    assert.equal(starts.length,1)
    assert.equal(starts[0],decoded[0])
    assert.match(new TextDecoder().decode(starts[0]), /bay\.mp3$/)
    assert.equal(score.current,'bay')
    ctx.currentTime=183
    assert.ok(score.cue?.source.onended)
    score.cue.source.onended(new Event('ended'))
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
  assert.ok(old?.source.onended)
  old.source.onended(new Event('ended'))
  assert.equal(score.current,'night')
  score.soften(2)
  assert.ok(score.output)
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
  let signal:AbortSignal|undefined
  score.read=async(url,init)=>{
    assert.match(url.pathname,/\/audio\/tracks\/menu\.mp3$/)
    signal=init.signal
    return response
  }
  const task=score.update({})
  score.dispose()
  await task
  assert.ok(signal)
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
