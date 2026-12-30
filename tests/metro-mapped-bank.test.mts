import {test} from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh,PerspectiveCamera} from 'three'
import {createEscalator,escalatorHeight,createEscalatorView} from '../web/stations/parts/escalator/index.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {centralBankFoot,centralBankHead,centralBankLocal,centralBankRun,
  centralBankWorld,createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js'
const heading=Math.atan2(centralBankHead[0]-centralBankFoot[0],centralBankFoot[2]-centralBankHead[2])
for(const quality of ['light','high'] as const)for(const hz of [15,60])test(`straight Central bank walks both ways at ${hz} Hz, ${quality}`,()=>{
  const geometry=createMappedCentralBank(quality)
  try{
    for(const dir of [1,-1]){
      const foot=-2,head=centralBankRun+2,rise=centralBankHead[1]-centralBankFoot[1]
      const [x,y,z]=centralBankWorld(dir>0?[foot,0,-.9]:[head,rise,.9])
      const p={x,y,z,bearing:heading+(dir>0?0:Math.PI),pitch:.31}
      const yaw=p.bearing,walker=new StationWalkSurface(geometry.contact,{x:0,z:0})
      let previous=centralBankLocal([p.x,p.y,p.z]),finished=false
      for(let i=0;i<60*hz;i++){
        if(!(i%3))geometry.update(i/hz)
        // Briefly stop and back away after getting onto the flight.
        const time=i/hz
        const forward=time>6&&time<7?0:time>7&&time<7.7?-.65:1
        walker.step(p,{forward},1/hz)
        const q=centralBankLocal([p.x,p.y,p.z])
        assert.equal(p.bearing,yaw,'bank tried to steer the camera')
        assert.equal(p.pitch,.31,'bank tilted the camera')
        assert.ok(Math.abs(q[1]-previous[1])<.15,'vertical seam jumped')
        assert.ok(Math.abs(q[0]-previous[0])<.23,'horizontal seam jumped')
        assert.ok(Math.abs(q[2]-(dir>0?-.9:.9))<1e-8,'bank shifted the walker sideways')
        previous=q
        if(dir>0?q[0]>head:q[0]<foot){finished=true;break}
      }
      assert.ok(finished,JSON.stringify({dir,previous}))
    }
  }finally{geometry.dispose()}
})
test('the real bank stays straight and does not permit crossing to another moving lane',()=>{
  const g=createMappedCentralBank('light')
  try{
    for(const s of [-2,0,9,18,27,centralBankRun,centralBankRun+2])
      assert.ok(Math.abs(centralBankLocal(centralBankWorld([s,0,0]))[2])<1e-8)
    const start=centralBankRun/2
    const [x,y,z]=centralBankWorld([start,(centralBankHead[1]-centralBankFoot[1])*.5,-.9])
    const p={x,y,z,bearing:heading,pitch:0},walker=new StationWalkSurface(g.contact,{x:0,z:0})
    for(let i=0;i<60;i++)walker.step(p,{right:1},1/60)
    assert.ok(centralBankLocal([p.x,p.y,p.z])[2]<-.35,'crossed handrail')
  }finally{g.dispose()}
})

test('continuous contact is backed by the moving mesh in all four real lanes',()=>{
  let checked=0
  for(const quality of ['high','light'] as const){
    const fixture=createMappedCentralBank(quality)
    try{
      for(const clock of [0,.31,1.43]){
        fixture.update(clock)
        for(const lane of [-2.7,-.9,.9,2.7])for(const s of [.45,2,6,12,22,32,centralBankRun-.45]){
          const rise=centralBankHead[1]-centralBankFoot[1]
          const foot=centralBankWorld([s,escalatorHeight(s,centralBankRun,rise),lane])
          const y=fixture.renderedFloor(foot,foot[0],foot[2])
          assert.ok(y!==undefined&&Math.abs(y-foot[1])<.20,JSON.stringify({quality,clock,lane,s,y}))
          checked++
        }
      }
    }finally{fixture.dispose()}
  }
  assert.equal(checked,168)
});

test('a walker beside the main flight cannot see or walk under the moving treads',()=>{
  const mapped=createMappedCentralBank('light',true,new Set(['A','B']))
  try{
    for(const side of [-1,1])for(const x of [3.8,6.6,9,10.5]){
      const outside=centralBankWorld([x,0,side*4.12]),inside=centralBankWorld([x,0,side*3.21])
      assert.ok(mapped.contact.obstructed(outside,inside),String([side,x]))
    }
  }finally{mapped.dispose()}
})

test('nobody walks through the rails beside the ticket readers',()=>{
  const mapped=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const rise=centralBankHead[1]-centralBankFoot[1],end=centralBankRun
  try{
    for(const rail of [-1.8,0,1.8])for(const hz of [15,60])for(const [from,to] of [
      [[end+1,rail-.7],[end+1,rail+.7]],[[end+1,rail+.7],[end+1,rail-.7]],[[end+3,rail],[end,rail]],
    ]){
      const [x,y,z]=centralBankWorld([from[0],rise,from[1]]),[tx,,tz]=centralBankWorld([to[0],rise,to[1]])
      const p={x,y,z,bearing:Math.atan2(tx-x,z-tz),pitch:0},walker=new StationWalkSurface(mapped.contact,{x:0,z:0})
      for(let i=0;i<4.5*hz;i++){
        walker.step(p,{forward:1},1/hz)
        assert.ok(Math.abs(p.y-y)<.1,'climbed the lower tube')
      }
      const [s,,d]=centralBankLocal([p.x,p.y,p.z])
      assert.ok(s>end+1.9||(d-rail)*(from[1]-rail)>.02,JSON.stringify({rail,hz,s,d}))
      // The gap to the next rail stays open.
      const [gx,gy,gz]=centralBankWorld([end+3,rise,rail+.9])
      const q={x:gx,y:gy,z:gz,bearing:heading+Math.PI,pitch:0}
      for(let i=0;i<3*hz;i++)walker.step(q,{forward:1},1/hz)
      assert.ok(centralBankLocal([q.x,q.y,q.z])[0]<end+.1,'the gap is closed')
    }
  }finally{mapped.dispose()}
})

test('off-camera treads resume at the current clock on the first visible frame',()=>{
  const make=()=>createEscalator({run:18,rise:7,width:3,quality:'light'})
  const bank=make(),reference=make(),eye=new PerspectiveCamera(55,1,.1,500)
  const withEscalatorView=createEscalatorView(eye)
  const steps=bank.group.children.find(o=>o instanceof InstancedMesh)
  const expected=reference.group.children.find(o=>o instanceof InstancedMesh)
  try{
    assert.ok(steps&&expected)
    bank.group.position.set(100,0,-30)
    const version=steps.instanceMatrix.version
    withEscalatorView(()=>bank.update(200))
    assert.equal(steps.instanceMatrix.version,version)
    eye.position.x=109
    withEscalatorView(()=>bank.update(301.25))
    reference.update(301.25)
    assert.ok(steps.instanceMatrix.version>version)
    assert.deepEqual(steps.instanceMatrix.array,expected.instanceMatrix.array)
    eye.position.x=0
    withEscalatorView(()=>bank.update(302))
    bank.update(303)
    reference.update(303)
    assert.deepEqual(steps.instanceMatrix.array,expected.instanceMatrix.array)
  }finally{bank.dispose();reference.dispose()}
})
