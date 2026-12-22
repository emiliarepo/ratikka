import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {dwell as departureDwell,week} from '../web/travel/metro/service.js'
import {planTapiola,cabChange,modeledTailClear,type Source} from '../qa/metro-tapiola-turnback.mjs'
import {TapiolaReplay} from '../qa/tapiola-interlocking.mjs'

const sourceFile='.local/tapiola-turnback-plan.json'
const exact=existsSync(sourceFile)?JSON.parse(readFileSync(sourceFile,'utf8')) as Source:null
// Orthogonal, uncalibrated plan fixture. Only the optional exact source
// gate can describe the real turnback's curves, spans and timetable.
const fixture:Source={
  schema:1,status:'plan-only-unverified-height-no-public-access',
  westApproach:[[440,0],[150,0],[100,20],[0,20]],
  eastApproach:[[0,20],[100,20],[150,40],[440,40]],
  reverse:[0,20],holding:{west:262,east:140,eastRelease:185},
  westMainConflict:[0,255],eastMainConflict:[155,443],
  clearance:{entryAgainstEntireEast:4,reverseAfterEastRelease:4},
  facts:{behindFork:21,aheadOfBuffer:190},
  events:[
    {id:'w1',line:'M2',direction:1,access:'drop-off only',arrive:300,depart:300},
    {id:'e1',line:'M2',direction:0,access:'pick-up only',arrive:600,depart:600},
    {id:'w2',line:'M2',direction:1,access:'drop-off only',arrive:630,depart:630},
    {id:'e2',line:'M2',direction:0,access:'pick-up only',arrive:930,depart:930},
    {id:'through-from-U',line:'M2',direction:0,access:'through',arrive:730,depart:760},
  ],
}

function advance(replay:TapiolaReplay,target:number,cadence:number[]){
  let i=0
  while(replay.clock<target-1e-8){
    replay.step(Math.min(cadence[i++%cadence.length],target-replay.clock))
    assert.ok(i<500000,'bounded progress')
  }
}
function near(a:number,b:number,limit=.001){assert.ok(Math.abs(a-b)<limit,a+' != '+b)}
const realCadences=[[1/15],[1/60],[.79,.018,.38,.07,.45]]

for(const dt of realCadences){
  test('Tapiola pocket: wait for a live main, preserve cabs and release same synthetic duty at '+dt[0],()=>{
    const plan=planTapiola(fixture),[a,b]=plan.duties
    const replay=new TapiolaReplay(plan,a.starts[0])
    assert.equal(plan.through.exceptionalM2,1)
    assert.equal(replay.admit(a.id,0,1,true),false)
    assert.equal(replay.admit(a.id,0,0,false),false)
    assert.ok(replay.claimThrough('west','M1-west-stalled'))
    assert.equal(replay.admit(a.id,0,0,true),false)
    assert.ok(!replay.clearMain('west','wrong'))
    assert.ok(replay.clearMain('west','M1-west-stalled'))
    assert.ok(replay.admit(a.id,0,0,true))
    assert.ok(!replay.claimThrough('west','cannot-follow-until-tail-clear'))
    advance(replay,a.starts[1]+1,dt)
    assert.ok(replay.claimThrough('west','M1-west-after-clear'))
    assert.equal(replay.frames()[0].stage,1)
    advance(replay,a.starts[1]+plan.motions[1].seconds+.5,dt)
    const reverse=replay.frames()[0]
    near(reverse.speed,0)
    near(reverse.x,fixture.reverse[0])
    near(reverse.z,fixture.reverse[1])
    advance(replay,replay.clock+cabChange-1,dt)
    assert.equal(replay.frames()[0].stage,1)
    near(replay.frames()[0].yaw,reverse.yaw)
    advance(replay,a.starts[2]+.5,dt)
    assert.equal(replay.frames()[0].stage,2)
    assert.ok(Math.cos(replay.frames()[0].yaw-reverse.yaw)<-.999,'same track with opposite cab')
    assert.ok(replay.claimThrough('east','M1-east-stalled'))
    advance(replay,b.starts[0]+30,dt)
    const wait=replay.frames()[0]
    assert.equal(wait.stage,2)
    near(wait.s,fixture.holding.east)
    near(wait.speed,0)
    assert.equal(replay.releasePassengerDuty(a.id,0),null)
    assert.equal(replay.admit(b.id,0,0,true),false)
    assert.ok(replay.clearMain('west','M1-west-after-clear'))
    assert.ok(replay.admit(b.id,0,0,true))
    advance(replay,replay.clock+plan.motions[0].seconds+1,dt)
    const next=replay.frames()[1]
    near(next.s,fixture.holding.west)
    near(next.speed,0)
    assert.equal(next.stage,0)
    assert.ok(replay.claimThrough('west','M1-west-with-both-off-main'))
    assert.ok(replay.clearMain('east','M1-east-stalled'))

    // Checkpoint both trains as one traverses the release boundary. Loading
    // and pausing move nothing and preserve the original holds after restore.
    const start=replay.clock
    advance(replay,start+plan.release-1,dt)
    assert.equal(replay.frames()[0].stage,3)
    assert.equal(replay.frames()[1].stage,0)
    const save=replay.checkpoint()
    const restored=TapiolaReplay.restore(plan,JSON.parse(JSON.stringify(save)))
    restored.step(500,true)
    assert.deepEqual(restored.checkpoint(),save)
    assert.deepEqual(restored.frames(),replay.frames())
    const overlapping=structuredClone(save)
    overlapping.trains[1].stage=1
    overlapping.trains[1].t=1
    assert.throws(()=>TapiolaReplay.restore(plan,overlapping),/contradictory checkpoint authority/)
    const finish=start+plan.motions[3].seconds+departureDwell+1
    advance(replay,finish,dt)
    advance(restored,finish,dt)
    assert.deepEqual(restored.frames(),replay.frames())
    assert.equal(restored.frames()[0].stage,4)
    assert.ok(restored.frames()[1].stage>=1)
    const outbound=restored.releasePassengerDuty(a.id,0)!
    assert.equal(outbound.train,a.id)
    assert.equal(outbound.outgoing,a.outgoing)
    assert.ok(outbound.late>0)
    assert.ok(!restored.claimThrough('east','cannot-enter-occupied-berth'))
    assert.ok(!restored.clearMain('east','other-departure'))
    const handed=TapiolaReplay.restore(plan,restored.checkpoint())
    assert.ok(handed.clearMain('east',outbound.owner))
    assert.ok(handed.claimThrough('east','can-enter-after-tail-clear'))
    assert.equal(handed.admit(a.id,0,0,true),false)
  })
}

test('reject collapsed turnback, too-short clearances and direction/access corruption',()=>{
  const geometry=structuredClone(fixture)
  geometry.clearance.reverseAfterEastRelease=0
  assert.throws(()=>planTapiola(geometry))
  const paths=structuredClone(fixture)
  paths.eastApproach=[[40,20],[100,20],[150,40],[440,40]]
  assert.throws(()=>planTapiola(paths))
  const flags=structuredClone(fixture)
  flags.events.at(-1)!.access='drop-off only'
  assert.throws(()=>planTapiola(flags))
})

test('exact source: all M2 termini fit without assuming a through vehicle is a terminator',{skip:!exact},()=>{
  const plan=planTapiola(exact!)
  assert.equal(plan.duties.length,876)
  assert.deepEqual(plan.through,{east:1043,west:1043,exceptionalM2:67})
  assert.equal(plan.clashes.length,0)
  assert.equal(plan.duties.filter(d=>d.late||d.arrivalHold).length,0)
  // Rehearse representative peak and repeat-boundary duties in supported
  // production-step cadence. Infinite through-train dwell is tested above.
  const sorted=plan.duties.toSorted((a,b)=>(a.depart-a.arrive)-(b.depart-b.arrive))
  for(const dt of realCadences)for(const d of [sorted[0],sorted[1],plan.duties[0],plan.duties.at(-1)!]){
    for(const cycle of [0,1]){
      const replay=new TapiolaReplay(plan,d.starts[0]+cycle*week)
      assert.ok(replay.admit(d.id,cycle,0,true))
      advance(replay,d.starts[3]+cycle*week+1,dt)
      const moving=replay.frames()[0]
      assert.equal(moving.stage,3)
      assert.ok(moving.speed>0&&moving.speed<=14)
      const loaded=TapiolaReplay.restore(plan,replay.checkpoint())
      assert.deepEqual(loaded.frames(),replay.frames())
      advance(loaded,d.depart+cycle*week+.25,dt)
      const leave=loaded.releasePassengerDuty(d.id,cycle)!
      assert.equal(leave.outgoing,d.outgoing)
      assert.ok(leave.late<=.25+1e-7)
    }
  }
})

test('exact source: dynamic authorities for all 876 turnbacks in a full pinned service week',{skip:!exact},()=>{
  const plan=planTapiola(exact!)
  const actions:{at:number;order:number;go:()=>void}[]=[]
  let replay=new TapiolaReplay(plan,0)
  const add=(at:number,order:number,c:()=>void)=>actions.push({at,order,go:c})
  const counts={admitted:0,handedOff:0,mainWindows:0}
  for(const [side,direction] of [['west',1],['east',0]] as const){
    const calls=plan.throughCalls.filter(c=>c.direction===direction).sort((a,b)=>a.arrive-b.arrive)
    // An overlapped interval is one continuous occupation, not a series
    // of instantaneous releases that a return train could exploit.
    const windows:{start:number;end:number}[]=[]
    for(const c of calls){
      const last=windows.at(-1),start=c.arrive-60,end=c.depart+60
      if(last&&start<=last.end)last.end=Math.max(last.end,end)
      else windows.push({start,end})
    }
    windows.forEach((w,i)=>{
      const owner=side+'-through-'+i
      add(w.start,1,()=>{assert.ok(replay.claimThrough(side,owner),owner+' waits unexpectedly');counts.mainWindows++})
      add(w.end,0,()=>assert.ok(replay.clearMain(side,owner)))
    })
  }
  for(const d of plan.duties){
    add(d.starts[0],2,()=>{
      assert.ok(replay.admit(d.id,0,0,true),d.id+' cannot admit')
      counts.admitted++
    })
    let owner=''
    add(d.depart+.1,2,()=>{
      const released=replay.releasePassengerDuty(d.id,0)
      assert.ok(released,d.id+' misses departure')
      assert.equal(released.outgoing,d.outgoing)
      assert.ok(released.late<=.10001)
      owner=released.owner
      counts.handedOff++
    })
    add(d.depart+modeledTailClear,0,()=>assert.ok(replay.clearMain('east',owner)))
  }
  for(const a of actions.sort((a,b)=>a.at-b.at||a.order-b.order)){
    if(replay.frames().length)advance(replay,a.at,[.33])
    else replay=TapiolaReplay.restore(plan,{...replay.checkpoint(),clock:a.at})
    a.go()
  }
  assert.equal(counts.admitted,876)
  assert.equal(counts.handedOff,876)
  assert.ok(counts.mainWindows>=2000)
  assert.deepEqual(replay.frames(),[])
  assert.deepEqual(replay.checkpoint().main,{})
})

test('Tapiola renderer fixture cannot become a game pack or add a fake entrance',{
  skip:!existsSync('.local/tapiola-ref/render-only.json')||!existsSync('.local/metro-aalto/metro.rc'),
},async()=>{
  const {readMetro}=await import('../web/travel/metro/data.js')
  const {gunzipSync}=await import('node:zlib')
  const fixture=JSON.parse(readFileSync('.local/tapiola-ref/render-only.json','utf8'))
  assert.equal(fixture.schema,'ratikka:tapiola-render-only:v1')
  assert.equal(fixture.playable,false)
  assert.equal(fixture.geometryAcceptedForRuntime,false)
  assert.throws(()=>readMetro(fixture),/Invalid metro coverage/)
  const baseline=JSON.parse(gunzipSync(readFileSync('.local/metro-aalto/metro.rc')).toString())
  assert.equal(readMetro(baseline).stations.length,12)
  baseline.stations.unshift(fixture.stationFixture)
  assert.throws(()=>readMetro(baseline),/Invalid metro station/)
})
