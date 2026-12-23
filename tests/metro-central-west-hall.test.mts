import './fixtures/quick-rays.mjs'
import assert from 'node:assert/strict'
import {after,test} from 'node:test'
import {Group,InstancedMesh,Raycaster,Vector3,type Object3D} from 'three'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {joinStationContact} from '../web/stations/parts/access/street-portal.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js'
import {eastDoorway,hallLevel,inWestHall,northWell,southDoorway,southWell} from '../web/stations/metro/central/west-hall.js'

type XZ=readonly [number,number]
const doors=createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true,true)
const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
const parts=[...new Map(doors.map(d=>[d.group,d])).values()]
const contact=parts.map(p=>p.contact).reduce(joinStationContact,bank.contact)
const scene=new Group()
scene.add(bank.group,...parts.map(p=>p.group))
scene.updateMatrixWorld(true)
after(()=>{bank.dispose();for(const p of parts)p.dispose()})

// The moving steps are slow to test, so rays try them last.
const solid:Object3D[]=[],steps:Object3D[]=[]
scene.traverse(o=>{if('isMesh' in o)(o instanceof InstancedMesh?steps:solid).push(o)})
const cast=new Raycaster()
const hits=(from:Vector3,to:Vector3,far=120)=>{
  cast.set(from,to.normalize());cast.near=.001;cast.far=far
  return cast.intersectObjects(solid,false)
}
const points:XZ[]=[]
for(let x=-318.63;x<-305.4;x+=.87)for(let z=-75.3;z<-40.9;z+=.91)
  if([-.1,.1].every(e=>inWestHall(x+e,z)&&inWestHall(x,z+e)))points.push([x,z])

test('the hall has one floor and a ceiling everywhere, so nothing flickers or gapes',()=>{
  assert.ok(points.length>250,String(points.length))
  const faults:unknown[]=[]
  for(const [x,z] of points){
    const eye=new Vector3(x,hallLevel+1,z)
    const floors=new Set(hits(eye.clone(),new Vector3(0,-1,0),1.004).map(h=>`${h.object.parent?.name}/${h.object.id}: ${h.point.y.toFixed(3)}`))
    if(floors.size!==1)faults.push({x,z,floors:[...floors]})
    if(!hits(eye,new Vector3(0,1,0),8).length)faults.push({x,z,ceiling:false})
  }
  assert.deepEqual(faults,[])
})

test('no line of sight leaves the hall for the ground around it',()=>{
  const faults:unknown[]=[]
  for(const [x,z] of points.filter((_,i)=>i%31===0))for(let i=0;i<36;i++)for(const slope of [-.12,.03,.17,.31]){
    const a=i*Math.PI/18
    if(!hits(new Vector3(x,hallLevel+1.65,z),new Vector3(Math.cos(a),slope,Math.sin(a))).length&&
        !cast.intersectObjects(steps,false).length)
      faults.push({x,z,degrees:i*10,slope})
  }
  assert.deepEqual(faults,[])
})

test('the foot of the street escalators sees across the hall to exit B and the far balconies',()=>{
  const eye=new Vector3(-316.6,hallLevel+1.7,-76)
  for(const [x,z] of [[-313.2,-41.5],[-309.8,-40.6],[-306,-53],[-300,-46]]){
    const to=new Vector3(x,hallLevel+1.5,z),d=to.clone().sub(eye),far=d.length()
    // Glass guards and one round column do not close the view.
    const blocked=hits(eye.clone(),d,far).filter(h=>!('material' in h.object&&(h.object.material as {transparent?:boolean}).transparent))
    assert.equal(blocked.length,0,JSON.stringify({x,z,at:blocked[0]?.point.toArray()}))
  }
})

test('the foot of exit B opens onto the south balcony',()=>{
  const eye=new Vector3(-308.7,hallLevel+1.7,-39.2)
  for(const [x,z] of [[-306.2,-42.4],[-304.5,-45],[-309,-47]]){
    const d=new Vector3(x,hallLevel+1.5,z).sub(eye)
    assert.equal(hits(eye.clone(),d.clone(),d.length()).length,0,JSON.stringify({x,z}))
  }
})

for(const hz of [15,60])test(`every way through the hall can be walked in both directions at ${hz} Hz`,()=>{
  const foot:XZ=[-316.4,-74.6],a:XZ=[northWell.x-.35,-70.2],b:XZ=[southWell.x-.35,-49.6]
  const deck:XZ=[-309.5,-60],sokos:XZ=[-330,-58.2],exitB:XZ=[-308.7,-39.2],east:XZ=[eastDoorway.x+2,-74.1],south:XZ=[southDoorway.x+3,-44.6]
  const middle:XZ=[-315.6,-60]
  const corner:XZ=[-306.6,-41.8],past:XZ=[-304.4,-45]
  for(const end of [foot,a,b,deck,sokos,exitB,east,south,past]){
    const p={x:middle[0],y:hallLevel,z:middle[1],bearing:0,pitch:0},walk=new StationWalkSurface(contact,{x:0,z:0})
    const via:XZ[]=end===past?[[-313.2,-47],exitB,corner]:end===exitB||end===south?[[-313.2,-47],[-312.4,-44.6]]:end===east?[[-313.2,-73.8]]:end===sokos?[[-316,-58.2]]:[]
    const route=[...via,end,...[...via].reverse(),middle]
    for(const [x,z] of route){
      for(let i=0;Math.hypot(x-p.x,z-p.z)>.08;i++){
        assert.ok(i<40*hz,`stopped at ${p.x},${p.z} on the way to ${x},${z}`)
        p.bearing=Math.atan2(x-p.x,p.z-z)
        walk.step(p,{forward:Math.min(1,Math.hypot(x-p.x,z-p.z)*3)},1/hz)
        assert.ok(Math.abs(p.y-hallLevel)<.02,String(p.y))
      }
    }
  }
})

test('rails stop a walker at both wells',()=>{
  for(const [from,to] of [[[-310,-72.5],[-310,-71.6]],[[-309.4,-67.4],[-309.4,-68.4]],
    [[-309.4,-52.8],[-309.4,-51.8]],[[-310.9,-47.4],[-310.9,-48.3]]] as const)
    assert.ok(contact.obstructed([from[0],hallLevel,from[1]],[to[0],hallLevel,to[1]]),String([from,to]))
})
