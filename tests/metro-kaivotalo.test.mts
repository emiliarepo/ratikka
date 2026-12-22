import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Raycaster,Vector3} from 'three'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {centralKaivotaloThreshold,kaivotaloDoorId,kaivotaloFoot,kaivotaloHead,kaivotaloLocal,
  kaivotaloRun,kaivotaloWorld,createCentralKaivotaloAccess} from '../web/stations/metro/central/kaivotalo-access.js'

// The stone stair beside the escalators.
const kaivotaloStoneLane=-2.69
const heading=Math.atan2(kaivotaloHead[0]-kaivotaloFoot[0],kaivotaloFoot[2]-kaivotaloHead[2])
for(const hz of [15,60])for(const dir of [1,-1])for(const lane of [kaivotaloStoneLane,.9*dir]){
  test(`actual B upper flight ${lane} walks ${dir} at ${hz} Hz`,()=>{
    const b=createCentralKaivotaloAccess('high'),rise=kaivotaloHead[1]-kaivotaloFoot[1]
    try{
      const [x,y,z]=kaivotaloWorld(dir>0?[-.71,0,lane]:[kaivotaloRun+.49,rise,lane])
      const bearing=heading+(dir<0?Math.PI:0),p:WalkPose={x,y,z,bearing,pitch:.2}
      const w=new StationWalkSurface(b.contact,{x:0,z:0})
      let last=y
      for(let i=0;i<12*hz;i++){
        b.update(i/hz);w.step(p,{forward:1},1/hz)
        assert.equal(p.bearing,bearing);assert.equal(p.pitch,.2)
        assert.ok(Math.abs(p.y-last)<.181,'skipped a visible tread')
        const hit=b.renderedFloor([p.x,p.y,p.z],p.x,p.z)
        assert.ok(hit!==undefined&&Math.abs(hit-p.y)<(lane===kaivotaloStoneLane?.002:.17))
        last=p.y
        const [s,,d]=kaivotaloLocal([p.x,p.y,p.z])
        assert.ok(Math.abs(d-lane)<1e-7)
        if(dir>0?s>kaivotaloRun+.54:s<-.58)return
      }
      assert.fail(JSON.stringify(p))
    }finally{b.dispose()}
  })
}
test('real B door is independent of the legacy Kaivopiha route, with actual open rays and solid side panes',()=>{
  const b=createCentralKaivotaloAccess('light')
  try{
    const [x,y,z]=centralKaivotaloThreshold.point,[u,v]=centralKaivotaloThreshold.outward
    assert.equal(kaivotaloDoorId,'n2261292458')
    for(const [d,open] of [[-.64,true],[.64,true],[-2,false],[2,false]] as const){
      const a={x:x+d*v+.41*u,y,z:z-d*u+.41*v,bearing:1.55,pitch:.1}
      const trace=new Raycaster(new Vector3(a.x,y+1.4,a.z),new Vector3(-u,0,-v),0,.87)
      const hits=trace.intersectObject(b.group,true)
      const step=stationStep(b.contact,a,a.x-.9*u,a.z-.9*v)
      assert.equal(!hits.length,open)
      assert.equal(!!step,open)
    }
  }finally{b.dispose()}
})
test('actual B gallery goes from its west balcony to the correct upper flight',()=>{
  const b=createCentralKaivotaloAccess('light'),y=kaivotaloFoot[1]
  try{
    const p={x:-312.9,y,z:-49.7,bearing:1.55,pitch:.1}
    const w=new StationWalkSurface(b.contact,{x:0,z:0})
    for(const [x,z] of [[-312.36,-49.7],[-312.34,-39.55],[-309,-39.55],[-309,-38.1]]){
      for(let i=0;Math.hypot(x-p.x,z-p.z)>.065;i++){
        const d=Math.hypot(x-p.x,z-p.z),n=Math.min(d,.04)
        assert.ok(i<700)
        assert.ok(w.move(p,(x-p.x)*n/d,(z-p.z)*n/d),`blocked near ${p.x},${p.z}`)
        assert.ok(Math.abs(p.y-y)<.002)
      }
    }
  }finally{b.dispose()}
})
