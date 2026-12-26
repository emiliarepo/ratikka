import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Raycaster,Vector3} from 'three'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {createTuomiokirkko} from '../web/town/landmarks/tuomiokirkko/index.js'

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

test('the backing reaches the cap at the joints on both sides of the Cathedral steps',()=>{
  const cathedral=createTuomiokirkko(1)
  for(const [sign,edge,z] of [[1,55.78,55.68],[-1,55.98,54.99]]){
    const width=edge-31.7
    const x=sign*(31.7+4*width/Math.ceil(width/2.29))
    for(const y of [13.8,13.88,13.935])
      singleFace(cathedral.group,new Vector3(x,y,z),new Vector3(0,0,1))
  }
  cathedral.dispose()
})

test('the first portal return shares its stone pier on both sides',()=>{
  const station=createAsema()
  for(const s of [-1,1])singleFace(station.group,new Vector3(-47.5+s*9.94,10.36,1.05),new Vector3(0,0,1))
  station.dispose()
})

test('the south road edge is closed once across the shops and street',()=>{
  const redi=createRedi()
  for(const x of [12,45,91,99,151,194]){
    for(const y of [11.95,12.67,13.43]){
      singleFace(redi.group,new Vector3(x,y,35),new Vector3(0,0,-1))
    }
  }
  redi.dispose()
})

test('the tower cap covers the ends of the corner and intermediate mullions',()=>{
  const redi=createRedi()
  for(const [x,z] of [[22.15,35.09],[25.11,35.187]]){
    singleFace(redi.group,new Vector3(x,91.2,z),new Vector3(0,1,0))
  }
  redi.dispose()
})

for(const quality of [0,1])test(`the Cathedral portico keeps light stone inside and out at detail ${quality}`,()=>{
  const church=createTuomiokirkko(quality)
  const shell=church.group.getObjectByName('Engel & Lohrmann')
  assert.ok(shell instanceof Mesh)
  const {color,position}=shell.geometry.attributes
  let corners=0
  for(let i=0;i<position.count;i++){
    if(Math.abs(Math.abs(position.getX(i))-11.5)>.001||Math.abs(position.getY(i)-31.29)>.001)continue
    if(Math.abs(Math.abs(position.getZ(i))-24.715)>.001)continue
    assert.ok(Math.min(color.getX(i),color.getY(i),color.getZ(i))>.5,'Shade the sky light instead of tinting the wall')
    corners++
  }
  assert.ok(corners>=4)
  church.dispose()
})
