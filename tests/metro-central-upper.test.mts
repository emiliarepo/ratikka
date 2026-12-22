import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCompassSideBank} from '../web/stations/metro/central/compass-side-bank.js'
import {joinCentralContact} from '../web/stations/metro/central/street-runtime.js'
import {Raycaster,Vector3} from 'three'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {centralStreetThreshold,centralTerrainCut,centralUpperFoot,centralUpperHead,
  centralUpperLocal,centralUpperRun,centralUpperWorld,
  createCentralUpperAccess} from '../web/stations/metro/central/upper-access.js'

// The concrete stair east of the upper escalators, as in the operator's December 2025 photo.
const centralUpperTreadOffset=2.7
const heading=Math.atan2(centralUpperHead[0]-centralUpperFoot[0],centralUpperFoot[2]-centralUpperHead[2])
for(const hz of [15,60])for(const direction of [1,-1])for(const d of [
    centralUpperTreadOffset,direction>0?.9:-.9,
  ])test(`upper bank ${d} walks ${direction} at ${hz} Hz`,()=>{
  const geometry=createCentralUpperAccess('light')
  try{
    const rise=centralUpperHead[1]-centralUpperFoot[1],from=direction>0?-.75:centralUpperRun+.65
    const [x,y,z]=centralUpperWorld([from,direction>0?0:rise,d])
    const bearing=heading+(direction>0?0:Math.PI),p={x,y,z,bearing,pitch:.23}
    const walker=new StationWalkSurface(geometry.contact,{x:0,z:0})
    let lastY=y
    for(let frame=0;frame<14*hz;frame++){
      const time=frame/hz,forward=time>1.3&&time<1.6?-.37:1
      geometry.update(time)
      walker.step(p,{forward},1/hz)
      assert.equal(p.bearing,bearing);assert.equal(p.pitch,.23)
      assert.ok(Math.abs(lastY-p.y)<.184+1e-6,'skipped a rendered tread')
      const mesh=geometry.renderedFloor([p.x,p.y,p.z],p.x,p.z)
      const error=d===centralUpperTreadOffset?.002:.17
      assert.ok(mesh!==undefined&&Math.abs(mesh-p.y)<error,`contact differs from visible tread at ${JSON.stringify(p)}; mesh ${mesh}`)
      lastY=p.y
      const [s,,lat]=centralUpperLocal([p.x,p.y,p.z])
      assert.ok(Math.abs(lat-d)<1e-7,'player forced off the walking line')
      if(direction>0?s>centralUpperRun+.51:s<-.65){
        assert.ok(Math.abs(p.y-(direction>0?centralUpperHead[1]:centralUpperFoot[1]))<.002)
        return
      }
    }
    assert.fail(JSON.stringify(p))
  }finally{geometry.dispose()}
})

test('normal doorway rays and contact agree; adjacent panes are solid controls',()=>{
  const geometry=createCentralUpperAccess('high')
  try{
    const [ox,oy,oz]=centralStreetThreshold.point,[fx,fz]=centralStreetThreshold.outward
    const point=(u:number,v:number)=>({x:ox-u*fz+v*fx,y:oy,z:oz+u*fx+v*fz,bearing:2.9,pitch:-.13})
    for(const [u,open] of [[-.7,true],[.7,true],[-2.2,false],[2.2,false]] as const){
      const a=point(u,.5),b=point(u,-.54)
      const near=new Raycaster(new Vector3(a.x,a.y+1.55,a.z),new Vector3(-fx,0,-fz),0,.95)
      const sight=near.intersectObject(geometry.group,true)
      const pose=stationStep(geometry.contact,a,b.x,b.z)
      assert.equal(!sight.length,open,'doorway drawing differs from its opening')
      assert.equal(!!pose,open,'body crossed a fixed pane or hit a false backing plate')
    }
    assert.equal(centralTerrainCut(150,150,192),'')
    assert.match(centralTerrainCut(-384,-192,192),/discard/)
  }finally{geometry.dispose()}
})

test('reaches the side-stair joining mouth by walking through the authored gallery turn',()=>{
  const geometry=createCentralUpperAccess('high')
  try{
    const y=centralUpperFoot[1]
    const p:WalkPose={x:-316.4,y,z:-74.8,bearing:0,pitch:.21}
    const walker=new StationWalkSurface(geometry.contact,{x:0,z:0})
    for(const [x,z] of [[-316.4,-73.9],[-312.08,-73.9],[-312.08,-71.03],[-311.50,-71.03]]){
      for(let attempts=0;Math.hypot(x-p.x,z-p.z)>.065;attempts++){
        const d=Math.hypot(x-p.x,z-p.z),n=Math.min(d,.04)
        assert.ok(attempts<700,'ordinary walking could not reach gallery corner')
        assert.ok(walker.move(p,(x-p.x)*n/d,(z-p.z)*n/d),`blocked near ${p.x},${p.z}`)
        assert.ok(Math.abs(p.y-y)<.002,'fell through gallery')
      }
    }
  }finally{geometry.dispose()}
})



// As-built correction: the real apron joins the high west end, and
// the moving bank drops east. Keep its tested body and view continuity.
for(const hz of [15,60])for(const direction of [1,-1])test(`A gallery joins the east-descending side bank at ${hz} Hz, ${direction}`,()=>{
  const geometry=createCentralUpperAccess('light'),bank=createCompassSideBank('A','light')
  try{
    const {head,foot,run,rise,tx,tz,world}=bank.frame
    assert.ok(head[0]<foot[0]&&head[1]>foot[1],'west end must be higher')
    const bearing=Math.atan2(tx,-tz)+(direction>0?0:Math.PI),lane=.9
    const [x,y,z]=world([direction>0?-.69:run+1.01,direction>0?0:rise,lane])
    const p={x,y,z,bearing,pitch:.16}
    const walker=new StationWalkSurface(joinCentralContact(geometry.contact,bank.contact),{x:0,z:0})
    for(let i=0;i<8*hz;i++){
      geometry.update(i/hz);bank.update(i/hz)
      walker.step(p,{forward:1},1/hz)
      assert.equal(p.bearing,bearing);assert.equal(p.pitch,.16)
      const [s]=bank.frame.local([p.x,p.y,p.z])
      if(direction>0?s>run+.62:s<-.65){
        assert.ok(Math.abs(p.y-(direction>0?-.8:-4.2))<.002,JSON.stringify(p))
        return
      }
    }
    assert.fail(JSON.stringify(p))
  }finally{geometry.dispose();bank.dispose()}
})
