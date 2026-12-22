import test from 'node:test'
import assert from 'node:assert/strict'
import {HeadBob} from '../web/scene/bob.js'
import {Avatar} from '../web/life/people/index.js'
import {runSpeed,walkSpeed} from '../web/core/stride.js'

test('HeadBob produces stride-synced bobbing, strafe roll, and sprint FOV',()=>{
  const bob=new HeadBob()
  let minY=Infinity,maxY=-Infinity,minSide=Infinity,maxSide=-Infinity,walkFov=0
  for(let i=0;i<120;i++){
    const o=bob.sample(1/60,0,-walkSpeed,0,false)
    if(i>30){
      minY=Math.min(minY,o.y);maxY=Math.max(maxY,o.y)
      minSide=Math.min(minSide,o.side);maxSide=Math.max(maxSide,o.side)
      walkFov=Math.max(walkFov,o.fov)
    }
  }
  assert.ok(maxY-minY>.05&&maxY-minY<.1,'walking vertical bob should be 5-10cm peak-to-peak')
  assert.ok(maxSide-minSide>.025&&maxSide-minSide<.05,'walking lateral sway should be 2.5-5cm peak-to-peak')
  assert.ok(walkFov<.6,'walking should not trigger large sprint FOV')

  // Running widens FOV and increases vertical bounce.
  let runMinY=Infinity,runMaxY=-Infinity,runFov=0
  for(let i=0;i<120;i++){
    const o=bob.sample(1/60,0,-runSpeed,0,false)
    if(i>40){
      runMinY=Math.min(runMinY,o.y);runMaxY=Math.max(runMaxY,o.y)
      runFov=Math.max(runFov,o.fov)
    }
  }
  assert.ok(runMaxY-runMinY>maxY-minY,'running bob should be livelier than walking')
  assert.ok(runFov>2.4&&runFov<=3.3,'running should add gentle sprint FOV kick')

  // Strafing right tilts roll negatively (leaning into the strafe).
  const strafe=new HeadBob()
  let avgRoll=0
  for(let i=0;i<120;i++){
    const o=strafe.sample(1/60,walkSpeed,0,0,false)
    if(i>=60)avgRoll+=o.roll/60
  }
  assert.ok(avgRoll<-.008,'rightward strafe should gently tilt horizon')
})

test('HeadBob disables completely under reduced motion or camera cut',()=>{
  const bob=new HeadBob()
  for(let i=0;i<30;i++)bob.sample(1/60,0,-runSpeed,0,false)
  const reduced=bob.sample(1/60,0,-runSpeed,0,true)
  assert.deepEqual(reduced,{y:0,side:0,pitch:0,roll:0,fov:0})

  for(let i=0;i<30;i++)bob.sample(1/60,0,-runSpeed,0,false)
  const cut=bob.sample(1/60,0,-runSpeed,0,false,true)
  assert.deepEqual(cut,{y:0,side:0,pitch:0,roll:0,fov:0})
})

test('Avatar tracks full runSpeed without tripping teleport reset',()=>{
  const avatar=new Avatar({surface:()=>({blocked:false,y:0})})
  const p={x:0,y:0,z:0,bearing:0}
  avatar.sample(p,1/60)
  let prevPhase=0
  for(let i=0;i<60;i++){
    p.z-=runSpeed/60
    const s=avatar.sample(p,1/60)
    assert.ok(s.footing.phase>prevPhase,'gait phase must advance continuously at full runSpeed')
    prevPhase=s.footing.phase
  }
  const final=avatar.sample(p,0)
  assert.ok(final.footing.run>.9,'avatar run blend should reach >0.9 at runSpeed')
})
