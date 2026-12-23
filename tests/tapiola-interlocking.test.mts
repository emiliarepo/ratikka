import assert from 'node:assert/strict'
import {test} from 'node:test'
import {dwell as departureDwell} from '../web/travel/metro/service.js'
import {planTapiola,cabChange,type Source} from '../qa/metro-tapiola-turnback.mjs'
import {TapiolaReplay} from '../qa/tapiola-interlocking.mjs'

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
