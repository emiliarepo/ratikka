import test from 'node:test'
import assert from 'node:assert/strict'
import {FixedClock,STEP} from '../web/travel/drive.js'
import {Gait,type Floor,type GaitOptions} from '../web/core/gait.js'
import {runSpeed,stepWalker,walkSpeed,type Walker,type WalkInput} from '../web/core/stride.js'
import {headBob} from '../web/scene/bob.js'

type Seen=ReturnType<typeof record>
const record=(g:Gait,p:Walker&{y:number},dt:number)=>({x:g.x,z:g.z,floor:g.floor,speed:g.speed,facing:g.facing,effort:g.effort,landed:g.landed,rise:g.rise,dt,y:p.y,
  feet:g.feet.map(f=>({x:f.x,y:f.y,z:f.z,pitch:f.pitch,swinging:f.swinging}))})
/** Walk as the session does: whole ticks, and pictures in between. */
function walk(hz:number,plan:readonly (readonly [seconds:number,input:WalkInput])[],{floor=()=>0,uneven=0,...rest}:Omit<GaitOptions,'floor'>&{floor?:Floor;uneven?:number}={}){
  const clock=new FixedClock(),p={x:0,y:0,z:0,bearing:0},velocity={x:0,z:0},gait=new Gait(),seen:Seen[]=[]
  const ground={move(q:typeof p,x:number,z:number){q.x+=x;q.z+=z;q.y=floor(q.x,q.z,q.y)??q.y;return true}}
  let last={x:0,z:0}
  for(const [seconds,input] of plan)for(let i=0;i<seconds*hz;i++){
    const dt=(1+(i%2?uneven:-uneven))/hz
    clock.add(dt,step=>{
      const {x,z}=p
      stepWalker(p,velocity,input,step,ground)
      last={x:p.x-x,z:p.z-z}
    })
    const part=clock.left/STEP
    gait.advance(p,dt,{velocity,floor,ahead:{x:last.x*part,z:last.z*part},...rest})
    seen.push(record(gait,p,dt))
  }
  return {gait,seen}
}
const forward={forward:1},run={forward:1,run:true}
const between=(seen:readonly Seen[],value:(s:Seen)=>number)=>seen.slice(1).map((s,i)=>(value(s)-value(seen[i]))/s.dt)

for(const hz of [30,60,120]){
  test(`${hz} Hz: uneven frames still show an even walk`,()=>{
    const speeds=between(walk(hz,[[2,forward]],{uneven:.12}).seen.slice(hz),s=>-s.z)
    assert.ok(Math.max(...speeds)-Math.min(...speeds)<.02,`${Math.min(...speeds)} to ${Math.max(...speeds)}`)
  })
  test(`${hz} Hz: a shoe on the ground stays where it is, and a stop ends on both feet`,()=>{
    const {seen,gait}=walk(hz,[[2,forward],[1,{right:1}],[2,run],[1.5,{}]])
    for(let i=1;i<seen.length;i++)for(const k of [0,1]){
      const a=seen[i-1].feet[k],b=seen[i].feet[k]
      // Only the ankle moves, over the ball of the foot. Whoever breaks out of a side step into a run may take the shoe along
      // that the leg cannot leave behind.
      const most=i>3*hz&&i<3.25*hz?.07:.006,slip=Math.hypot(b.x-a.x,b.z-a.z)
      if(!a.swinging&&!b.swinging&&Math.abs(a.pitch)+Math.abs(b.pitch)<.02)assert.ok(slip<most,`${slip} m at ${i/hz} s`)
    }
    for(const [k,f] of gait.feet.entries()){
      assert.equal(f.swinging,false)
      assert.ok(Math.abs(f.pitch)<.01&&Math.hypot(f.x-gait.x,f.z-gait.z)<.2)
      assert.ok(((f.x-gait.x)*Math.cos(gait.facing)-(f.z-gait.z)*Math.sin(gait.facing))*(k?1:-1)>0,'on its own side')
    }
  })
  test(`${hz} Hz: steps come at the pace of a person, one foot after the other`,()=>{
    for(const [input,least,most] of [[forward,124,134],[run,168,204]] as const){
      const steps=walk(hz,[[1,input],[60,input]]).seen.slice(hz).map(s=>s.landed).filter(Boolean)
      assert.ok(steps.length>=least&&steps.length<=most,`${steps.length} steps a minute`)
      for(let i=1;i<steps.length;i++)assert.equal(steps[i],-steps[i-1])
    }
  })
  test(`${hz} Hz: the body turns round without a snap`,()=>{
    const {seen,gait}=walk(hz,[[1,forward],[1,{forward:-1}]])
    assert.ok(Math.max(...between(seen,s=>s.facing).map(Math.abs))<14)
    assert.ok(Math.abs(Math.abs(gait.facing)-Math.PI)<.01)
  })
  test(`${hz} Hz: a stair is a ramp for the eye and treads for the feet`,()=>{
    for(const way of [1,-1]){
      const floor:Floor=(_x,z)=>z>-3?0:way*.16*(Math.floor((-3-z)/.32)+1)
      const {seen}=walk(hz,[[4,forward]],{floor}),climb=between(seen,s=>s.floor*way)
      assert.ok(Math.min(...climb)>-1e-9&&Math.max(...climb)<1.5,`${Math.max(...climb)}`)
      for(const s of seen.slice(hz*2)){
        assert.ok(Math.abs(s.floor-s.y)<.2)
        for(const f of s.feet)if(!f.swinging&&Math.abs(f.pitch)<.05)assert.ok(Math.abs(f.y-Math.round(f.y/.16)*.16)<.01,`${f.y}`)
      }
    }
  })
}
test('an escalator or lift carries a person who stands, and shows no steps',()=>{
  const gait=new Gait(),p={x:0,y:0,z:0,bearing:0}
  gait.advance(p,0)
  for(let i=0;i<120;i++){
    p.z-=.5/60;p.y+=.3/60
    gait.advance(p,1/60,{velocity:{x:0,z:0}})
    assert.equal(gait.landed,0)
    assert.ok(Math.abs(gait.floor-p.y)<1e-9)
    for(const f of gait.feet)assert.ok(Math.abs(f.z-p.z)<1e-9&&Math.abs(f.y-p.y)<1e-9)
  }
  assert.ok(gait.effort<1e-9)
})
test('a jump to another place starts afresh, and somebody who stands turns with their eyes',()=>{
  const {gait}=walk(60,[[1,run]])
  gait.advance({x:90,y:3,z:0,bearing:1},1/60)
  assert.deepEqual([gait.x,gait.floor,gait.facing,gait.effort],[90,3,-1,0])
  for(let i=0;i<90;i++)gait.advance({x:90,y:3,z:0,bearing:-.6},1/60,{look:true})
  assert.ok(Math.abs(gait.facing-.6)<.01)
  for(const f of gait.feet)assert.ok(Math.abs(f.yaw-.6)<.6)
})
test('the head follows the steps: gently in a walk, a little more in a run, and not at all with reduced motion',()=>{
  const swing=(speed:number)=>{
    const gait=new Gait(),p={x:0,y:0,z:0,bearing:0},y:number[]=[]
    for(let i=0;i<180;i++){
      p.z-=speed/60
      gait.advance(p,1/60)
      if(i>90)y.push(headBob(gait,0,false).y)
    }
    assert.deepEqual(headBob(gait,0,true),{y:0,side:0,ahead:0,pitch:0,roll:0,fov:0})
    return Math.max(...y)-Math.min(...y)
  }
  const calm=swing(walkSpeed),quick=swing(runSpeed)
  assert.ok(calm>.025&&calm<.05,`${calm}`)
  assert.ok(quick>calm&&quick<.08,`${quick}`)
})
test('a run carries the body as high as standing, and does not begin with a squat',()=>{
  for(const hz of [30,60,120]){
    const rise=walk(hz,[[4,run]]).seen.map(s=>s.rise),steady=rise.slice(hz*2)
    assert.ok(Math.abs(steady.reduce((a,b)=>a+b)/steady.length)<.015)
    assert.ok(Math.min(...rise)>-.06,`${Math.min(...rise)}`)
  }
})
test('somebody who stops at a kerb puts both feet down and leaves them there',()=>{
  for(let edge=0;edge<.6;edge+=.03){
    // The way that a second and a half of walking takes, and a kerb somewhere under the feet.
    const {seen:far}=walk(60,[[1.5,forward],[1,{}]]),end=far[far.length-1].z
    const {seen}=walk(60,[[1.5,forward],[4,{}]],{floor:(_,z)=>z<end-.3+edge?.12:0})
    assert.equal(seen.slice(-120).filter(s=>s.landed).length,0,`kerb at ${edge.toFixed(2)}`)
  }
})

for(const hz of [15,60])test(`${hz} Hz: turning into the aisle keeps a planted foot still, riding carries it along`,()=>{
  const gait=new Gait(),speed=1.3
  let worst=0,planted=0
  for(let i=0;i<2*hz;i++){
    const time=i/hz,x=speed*Math.max(0,time-1),z=speed*Math.max(0,1-time)
    const yaw=-Math.min(Math.PI/2,4.1*Math.max(0,time-1))
    const before=gait.feet.map(f=>({...f}))
    gait.follow({x,y:0,z,yaw},{walked:speed*time,time,speed,run:0,chance:.4})
    if(time<=1||time>1.4)continue
    for(const [j,f] of gait.feet.entries()){
      const a=before[j]
      if(f.swinging||a.swinging||Math.max(Math.abs(f.pitch),Math.abs(a.pitch))>.12)continue
      planted++
      worst=Math.max(worst,Math.hypot(f.x-a.x,f.z-a.z))
    }
  }
  assert.ok(planted>0&&worst<.012,`${planted} planted samples, ${worst} m slip`)
  gait.reset()
  for(let i=0;i<=hz;i++){
    gait.follow({x:0,y:0,z:i*3/hz,yaw:0},{walked:0,time:i/hz,speed:0,run:0,chance:0})
    for(const foot of gait.feet)assert.ok(Math.abs(foot.z-i*3/hz)<.05)
  }
})
