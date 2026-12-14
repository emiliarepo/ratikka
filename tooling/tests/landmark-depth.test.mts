import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Raycaster,Vector3} from 'three'
import {createAsema} from '../web/landmarks/asema/index.js'
import {createTuomiokirkko} from '../web/landmarks/tuomiokirkko/index.js'

// Probe the exposed patch in model metres, independent of the survey rotation.
function singleFace(group:Group,point:Vector3,outward:Vector3){
  group.updateMatrixWorld()
  const origin=group.localToWorld(point.clone().addScaledVector(outward,.01))
  const direction=outward.clone().transformDirection(group.matrixWorld).negate()
  const hits=new Raycaster(origin,direction,0,.0101).intersectObject(group)
  assert.equal(hits.length,1,point.toArray().join(','))
  assert.ok(Math.abs(hits[0].distance-.01)<.0001)
}

test('each side of the clock shaft and lantern has one exposed skin',()=>{
  const station=createAsema()
  for(let i=0;i<4;i++){
    const normal=new Vector3(Math.sin(i*Math.PI/2),0,Math.cos(i*Math.PI/2))
    const across=new Vector3(normal.z,0,-normal.x)
    for(const [height,radius,offset] of [[22.31,3.94,.65],[45.16,2.65,1.91],[47.37,2.46,1.46]]){
      const p=new Vector3(4.49,height,-32.02).addScaledVector(normal,radius).addScaledVector(across,offset)
      singleFace(station.group,p,normal)
    }
  }
  station.dispose()
})

for(const quality of [0,1])test('terrace returns have one exposed skin at quality '+quality,()=>{
  const cathedral=createTuomiokirkko(quality)
  singleFace(cathedral.group,new Vector3(-29.2,14.102,51.985),new Vector3(1,0,0))
  singleFace(cathedral.group,new Vector3(31.84,11.455,57.871),new Vector3(1,0,0))
  singleFace(cathedral.group,new Vector3(-64.609,11.964,53.39),new Vector3(0,0,1))
  cathedral.dispose()
})
