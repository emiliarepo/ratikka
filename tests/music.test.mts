import test from 'node:test'
import assert from 'node:assert/strict'
import {Score,choosePiece,silence,tracks,type ScoreContext,type TrackId} from '../web/audio/score.js'

interface TestNode {connect(destination:TestNode):TestNode}
interface Recording {duration:number;path:string}
function instrument(random=()=>.5){
  const starts:Recording[]=[],decoded:Recording[]=[],deferred:(()=>void)[]=[]
  const score=new Score<Recording,TestNode>({volume:1,music:.5,journeys:'sparse'},{
    read:async(url)=>({ok:true,status:200,arrayBuffer:async()=>new TextEncoder().encode(url.pathname).buffer}),random
  })
  const ctx={
    currentTime:0,state:'running',destination:{connect(g:TestNode){return g}},
    decodeAudioData:(data:ArrayBuffer)=>new Promise<Recording>(resolve=>deferred.push(()=>{
      const sound={duration:120,path:new TextDecoder().decode(data)}
      decoded.push(sound);resolve(sound)})),
    createGain:()=>({gain:{value:0,cancelScheduledValues(){},setTargetAtTime(v:number){this.value=v}},
      connect(g:TestNode){return g},disconnect(){}}),
    createBufferSource():ReturnType<ScoreContext<Recording,TestNode>['createBufferSource']>{
      return {buffer:null,onended:null,connect(g){return g},
        start(){assert.ok(this.buffer);starts.push(this.buffer)},stop(){},disconnect(){}}
    }
  } satisfies ScoreContext<Recording,TestNode>
  score.attach(ctx)
  return {score,starts,decoded,ctx,advance:async()=>{
    await new Promise(resolve=>setImmediate(resolve))
    const ready=deferred.shift()
    assert.ok(ready)
    ready()
  }}
}

/** Every piece that can follow another one in a scene. */
const following=(scene:Parameters<typeof choosePiece>[0],previous:Parameters<typeof choosePiece>[1]='',failed?:Set<TrackId>)=>
  new Set(Array.from({length:200},(_,i)=>choosePiece(scene,previous,()=>i/200,failed)))
const ids=Object.keys(tracks) as TrackId[]
const scenes=[{},{night:.9},{watery:.8},{night:.3,watery:.8},{night:.9,watery:.8},{weather:'rain'},{weather:'mist',night:.9},
  {season:'winter'},{season:'winter',night:.9},{weather:'snow'},{season:'autumn'},{below:true},{below:true,night:.9},{train:true}]

test('each place, hour and weather has its own pieces',()=>{
  for(const [scene,expected] of [
    [{},['tango','standing','window']],[{watery:.6},['tango','standing','window','bay']],[{season:'autumn'},['solo','standing','window']],
    [{night:.7},['empty','solo','escalator']],[{train:true},['tango','standing','window','escalator']],[{night:.7,watery:.6},['empty','solo','harbour']],[{weather:'rain',watery:.6},['solo','empty']],
    [{season:'winter'},['tango','standing','window','frost','kantele']],[{weather:'snow',night:.7},['empty','solo','escalator','frost','kantele']],
    [{below:true,weather:'rain',season:'winter'},['metro','escalator']],[{below:true,night:.7},['metro','escalator','empty']]
  ] as const)assert.deepEqual([...following(scene)].sort(),[...expected].sort())
  assert.equal(silence(false,'off',true),Infinity)
  assert.ok(silence(false,'sparse',false)>150)
  assert.ok(silence(false,'often',true)<24)
})

test('no piece or its sister version plays twice in a row',()=>{
  for(const scene of scenes)for(const previous of ids){
    const next=following(scene,previous)
    assert.ok(next.size&&!next.has(undefined))
    assert.ok(!next.has(previous),previous)
    if(previous==='tango'||previous==='solo')assert.ok(!next.has('tango')&&!next.has('solo'))
  }
})

test('the kantele is rare and belongs to winter',()=>{
  for(const scene of scenes){
    const share=Array.from({length:1000},(_,i)=>choosePiece(scene,'',()=>i/1000)).filter(id=>id==='kantele').length/1000
    if('season' in scene&&scene.season==='winter'||scene.weather==='snow')assert.ok(share>.05&&share<.17,String(share))
    else assert.equal(share,0)
  }
})

test('unavailable pieces stay out, and the last one left may repeat',()=>{
  const scene={weather:'rain'}
  assert.deepEqual([...following(scene,'solo',new Set(['solo']))],['empty'])
  assert.deepEqual([...following(scene,'empty',new Set(['solo']))],['empty'])
  assert.deepEqual([...following(scene,'',new Set(['solo','empty']))],[undefined])
})

test('music sinks under speech and never starts over it',async()=>{
  const {score,ctx,advance,starts}=instrument()
  const pending=score.update({})
  await advance()
  await pending
  assert.ok(score.output)
  const full=score.output.gain.value
  score.speech(true)
  ctx.currentTime+=6
  score.update({})
  assert.ok(Math.abs(20*Math.log10(score.output.gain.value/full)+8)<.1)
  score.speech(false)
  score.update({})
  assert.ok(score.output.gain.value<full)
  ctx.currentTime+=.6
  score.update({})
  assert.equal(score.output.gain.value,full)
  score.cue?.source.onended?.(new Event('ended'))
  ctx.currentTime+=30
  score.speech(true)
  assert.equal(score.update({}),undefined)
  score.speech(false)
  const next=score.update({})
  await advance()
  await next
  assert.equal(starts.length,2)
})

test('going under the ground changes the music, a short underpass does not',async()=>{
  const {score,ctx,advance}=instrument(()=>.5)
  score.scene(false)
  ctx.currentTime=80
  const pending=score.update({})
  await advance()
  await pending
  const above=score.current
  assert.equal(above,'standing')
  score.previous=score.current='window'
  for(let i=0;i<70;i++){ctx.currentTime+=.1;score.update({below:true})}
  score.update({})
  assert.equal(score.current,'window')
  for(let i=0;i<90;i++){ctx.currentTime+=.1;score.update({below:true})}
  assert.equal(score.current,'')
  assert.ok(score.next-ctx.currentTime>10&&score.next-ctx.currentTime<25)
  ctx.currentTime=score.next
  const under=score.update({below:true})
  await advance()
  await under
  assert.ok(['metro','escalator'].includes(score.current))
  // A piece about to end finishes on the way up.
  score.current='metro'
  ctx.currentTime+=90
  for(let i=0;i<90;i++){ctx.currentTime+=.1;score.update({})}
  assert.equal(score.current,'metro')
})

test('a title piece is quieter on a trip',async()=>{
  const levels:number[]=[]
  for(const menu of [true,false]){
    const {score,ctx,advance}=instrument()
    score.scene(menu)
    ctx.currentTime=80
    const pending=score.update({})
    await advance()
    await pending
    assert.ok(score.cue&&score.output)
    levels.push(score.cue.gain.gain.value*score.output.gain.value)
  }
  const drop=20*Math.log10(levels[0]/levels[1])
  assert.ok(drop>6&&drop<8,String(drop))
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
    assert.match(starts[0].path,/window\.mp3$/)
    assert.equal(score.current,'window')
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
  score.preview('empty')
  await advance()
  await new Promise(r=>setImmediate(r))
  assert.ok(old?.source.onended)
  old.source.onended(new Event('ended'))
  assert.equal(score.current,'empty')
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
    assert.match(url.pathname,/\/audio\/tracks\/tango\.mp3$/)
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

test('the titles take turns and nothing repeats across a trip with one request per cue',async()=>{
  const {score,ctx,advance,starts}=instrument(()=>.9)
  const requested:string[]=[]
  const read=score.read
  score.read=(url,init)=>{requested.push(url.pathname);return read(url,init)}
  for(const [turn,id] of ['tango','window','standing','window','tango','window'].entries()){
    score.scene(turn%2===0)
    if(!score.menu){
      ctx.currentTime+=83
      assert.equal(score.update({}),undefined)
      ctx.currentTime++
    }
    const pending=score.update({})
    await advance()
    await pending
    assert.equal(score.current,id)
    assert.equal(requested.length,starts.length)
    assert.ok(requested.at(-1)?.endsWith('/'+id+'.mp3'))
  }
})

test('the title does not repeat the piece a trip ended with',async()=>{
  for(const [last,title] of [['tango','standing'],['solo','standing'],['standing','tango']] as const){
    const {score,advance}=instrument()
    score.previous=last
    const pending=score.update({})
    await advance()
    await pending
    assert.equal(score.current,title)
  }
})

test('mute during decode cancels playback and leaves the unheard title eligible',async()=>{
  const {score,advance,starts,ctx}=instrument()
  const pending=score.update({})
  await new Promise(resolve=>setImmediate(resolve))
  score.settings.muted=true
  score.configure()
  await advance()
  await pending
  assert.equal(score.output?.gain.value,0)
  assert.equal(starts.length,0)
  ctx.currentTime=400
  assert.equal(score.update({}),undefined)
  score.settings.muted=false
  score.configure()
  const resumed=score.update({})
  await advance()
  await resumed
  assert.equal(score.current,'tango')
  score.cue?.source.onended?.(new Event('ended'))
  assert.equal(score.next,413.5)
  ctx.currentTime=414
  const next=score.update({})
  await advance()
  await next
  assert.equal(score.current,'standing')
})
