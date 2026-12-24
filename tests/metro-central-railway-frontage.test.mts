import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {Box3,Raycaster,Scene,Vector3} from 'three'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {railFrontage as arch,railFrontWorld as world} from '../web/town/landmarks/asema/hall-frontage.js'
import type {WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {asemaJRailSocket,asemaJTerrainCut} from '../web/stations/metro/central/asematunneli-east.js'
import {centralCompassNativeOrigin,centralRailwayNativeOrigin} from '../web/stations/metro/central/railway-native-depth.js'
import {createRailwayHallJ,railwayHallFrame,railwayStairDoors} from '../web/stations/metro/central/railway-hall-j.js'
import {createCentralEastStreetPortals} from '../web/stations/metro/central/east-street-portals.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {centralK1AdditionalDoors} from '../web/stations/metro/admission/native-central-area.js'
import {wholeMapNativeStreetRelease} from '../web/stations/metro/admission/whole-map-native-roster.js'
import {centralStreetStation} from '../web/stations/metro/central/street-runtime.js'
import {railwayForecourtHeight,railwayForecourtStep} from '../web/stations/metro/central/railway-hall-frontage.js'

test('the eastern entrances share one physical K1 component, no production URL opts in',()=>{
  const privateDoors=createCentralEastStreetPortals('light',true,true)
  const old=createCentralEastStreetPortals('light')
  try{
    const useRegistry=(ps:typeof privateDoors)=>new StreetPortals(ps,new Set([centralStreetStation]),new Set(['12-0']))
    const now=useRegistry(privateDoors),before=useRegistry(old)
    assert.deepEqual(before.doors.map(p=>p.label),['K'])
    assert.deepEqual(now.doors.map(p=>[p.label,p.entrance]),[['K','n315285956'],['L','n189440704'],
      ['J','n315279614'],['J','n315279616']])
    assert.equal(now.components.length,1)
    const group=now.components[0]
    assert.equal(group.group.children.filter(c=>c.name.includes('one existing K1')).length,1)
    assert.deepEqual(group.replaces,undefined)
    assert.equal(group.fitTile,undefined)
    assert.equal(group.terrainCut(192,192,192),'')
  }finally{privateDoors[0].dispose();old[0].dispose()}
})

test('the release list holds the ways down where they are built, or no Metro room opens',()=>{
  for(const {id,threshold} of railwayStairDoors(asemaJRailSocket)){
    const listed=centralK1AdditionalDoors.find(door=>door.entrance===id)?.threshold
    assert.deepEqual([listed?.point,listed?.halfWidth],[threshold.point,threshold.halfWidth])
  }
})

test('the doors of Asematunneli stand exactly where the release list has them, or the game leaves the whole room out',()=>{
  const doors=createCentralEastStreetPortals('light',true,true,true)
  try{
    for(const {entrance,threshold} of doors){
      const listed=wholeMapNativeStreetRelease.contract.doors.find(door=>door.entrance===entrance)
      assert.ok(listed,entrance)
      assert.deepEqual([threshold.point,threshold.outward,threshold.halfWidth],[listed.threshold.point,listed.threshold.outward,listed.threshold.halfWidth],entrance)
    }
  }finally{doors[0].dispose()}
})

test('open only the two real south arch bays and keep neighboring exterior, roof and opaque center',()=>{
  const original=createAsema(),open=createAsema(true)
  const cast=(model:ReturnType<typeof createAsema>,x:number,y:number)=>{
    model.group.updateMatrixWorld(true)
    const a=new Vector3(...world([x,y,1])),b=new Vector3(...world([x,y,-2.05]))
    const ray=new Raycaster(a,b.sub(a).normalize(),.03,2.94)
    return ray.intersectObject(model.group,true)
  }
  try{
    assert.deepEqual(new Box3().setFromObject(original.group),new Box3().setFromObject(open.group))
    for(const {x} of arch.leaves){
      assert.ok(cast(original,x,5.54).length>0)
      assert.equal(cast(open,x,5.54).length,0)
      assert.ok(cast(open,x,8.61).length>0)
    }
    for(const x of [-53.66,-47.7,-46.3,-41.34])assert.ok(cast(open,x,5.54).length>0)
  }finally{original.dispose();open.dispose()}
})

test('people go up to the main doors over the stone and not in under it',()=>{
  const step=(z:number,y:number)=>{const [u,,v]=world([arch.archCenter,y,z]);return railwayForecourtHeight(u,v,y)}
  assert.equal(step(2.3,4.10),4.15)
  assert.equal(step(3.45,3.98),undefined) // the square begins before the landing
  assert.equal(step(4.65,4.01),undefined)
  assert.equal(step(2.3,-22),undefined)
  // Beside the portico the street lies up to 0.6 m lower. Nobody goes in under the stone from there.
  const beside=(y:number)=>{const [u,,v]=world([arch.archCenter+6.2,y,2.3]);return railwayForecourtStep(u,v,y)}
  assert.equal(beside(3.6),false)
  assert.equal(beside(3.8),4.15)
  assert.equal(beside(4.1),4.15)
  assert.equal(beside(-22),undefined)
})

for(const hz of [15,60])test(`the stairs in the railway hall join the one existing K1 at ${hz} Hz`,()=>{
  const east=createCentralEastStreetPortals(hz===60?'high':'light',true,true)
  const contact=east[0].contact,walk=new StationWalkSurface(contact,{x:0,z:0})
  try{
    for(const door of railwayStairDoors(asemaJRailSocket)){
      const rows=JSON.parse(readFileSync('qa/central-asematunneli-j-'+door.side+'-waypoints.json','utf8')) as
        {name:string;point:[number,number,number]}[]
      const interior=rows.slice(0,rows.findIndex(r=>r.name==='j-k1-retail-island')+1)
      const [x,y,z]=door.threshold.point,u=.032
      const p:WalkPose={x:x-door.threshold.outward[0]*u,y,z:z-door.threshold.outward[1]*u,bearing:0,pitch:.13}
      for(const q of [...interior,...interior.slice(0,-1).reverse(),
        {point:[p.x,p.y,p.z+u-.008] as const,name:'head of the stairs'}]){
        const [x,y,z]=q.point,dist=()=>Math.hypot(p.x-x,p.z-z)
        for(let i=0;i<39*hz&&dist()>.065;i++){
          p.bearing=Math.atan2(x-p.x,p.z-z)
          const yaw=p.bearing,j=p.y
          walk.step(p,{forward:Math.min(1,dist()*3.25)},1/hz)
          assert.equal(p.bearing,yaw);assert.equal(p.pitch,.13)
          assert.ok(Math.abs(j-p.y)<.20,JSON.stringify(p))
        }
        assert.ok(dist()<.08,JSON.stringify({q,p}))
        assert.ok(Math.abs(y-p.y)<.25,JSON.stringify({q,p}))
      }
    }
  }finally{east[0].dispose()}
})

test('the square is cut open for the stairs only under the stone landing',()=>{
  const open=createAsema(true),cast=new Raycaster(),down=new Vector3(0,-1,0)
  open.group.updateMatrixWorld(true)
  const [,from,to,half]=/t>([\d.]+)&&t<([\d.]+)&&abs\(w\)<([\d.]+)/.exec(asemaJTerrainCut())!.map(Number)
  const [a,,b]=asemaJRailSocket.point,[u,v]=asemaJRailSocket.east
  let hidden=0
  try{
    for(let x=arch.archCenter-7;x<=arch.archCenter+7;x+=.25)for(let z=0;z<6;z+=.1){
      const at=world([x,6,z]),dx=at[0]-a,dz=at[2]-b,t=dx*v-dz*u,w=dx*u+dz*v
      if(t<=from||t>=to||Math.abs(w)>=half)continue
      cast.set(new Vector3(...at),down);cast.far=2
      const hit=cast.intersectObject(open.group,true)[0]
      assert.ok(hit&&Math.abs(hit.point.y-arch.floor)<.01,`a hole in the square at ${x.toFixed(2)}, ${z.toFixed(2)}`)
      hidden++
    }
    assert.ok(hidden>800)
  }finally{open.group.removeFromParent()}
})

test('strict Central J render admission latches only one of the two real shared railway leaves',()=>{
  const city=new Scene(),doors=createCentralEastStreetPortals('light',true,true)
  const west=doors[2],east=doors[3]
  city.add(west.group)
  try{
    assert.equal(centralRailwayNativeOrigin(city,doors,west.entrance,true),west)
    assert.equal(centralRailwayNativeOrigin(city,doors,east.entrance,true),east)
    assert.equal(centralRailwayNativeOrigin(city,doors,west.entrance,false),undefined)
    assert.equal(centralRailwayNativeOrigin(city,doors,doors[0].entrance,true),undefined)
    assert.equal(centralRailwayNativeOrigin(new Scene(),doors,west.entrance,true),undefined)
    assert.equal(centralRailwayNativeOrigin(city,doors.slice(0,3),west.entrance,true),undefined)
  }finally{west.dispose()}
})

test('the main Central A keeps native depth only with independent physical A and arcade B attached',()=>{
  const city=new Scene(),doors=createCentralStreetPortals('light',true,true)
  const [a,b]=doors
  city.add(a.group,b.group)
  try{
    assert.equal(centralCompassNativeOrigin(city,doors,a.entrance,true),a)
    assert.equal(centralCompassNativeOrigin(city,doors,b.entrance,true),undefined,'unverified B inward is not armed')
    assert.equal(centralCompassNativeOrigin(city,doors,a.entrance,false),undefined)
    assert.equal(centralCompassNativeOrigin(city,[a],a.entrance,true),undefined)
    assert.equal(centralCompassNativeOrigin(city,[a,{...b,group:a.group}],a.entrance,true),undefined)
    city.remove(b.group)
    assert.equal(centralCompassNativeOrigin(city,doors,a.entrance,true),undefined)
  }finally{for(const door of doors)door.dispose()}
})

test('both escalators and the stairs of J keep a walker in the Metro from the floor below to the street doors',()=>{
  const j=createRailwayHallJ(asemaJRailSocket,'light'),{world}=railwayHallFrame(asemaJRailSocket)
  try{
    for(const d of [-2.76,-1.2,0,1.2,2.76])for(const way of [1,-1]){
      const from=way>0?9.4:20
      let at=world([from,way>0?0:3.9,d])
      for(let s=from;s>=9.4&&s<=20;s+=way*.05){
        const [x,,z]=world([s,0,d]),target=[x,at[1],z] as typeof at,y=j.contact.floor(at,x,z)
        assert.ok(j.contains(target),`${d} ${way} leaves the Metro at ${s.toFixed(2)}`)
        assert.ok(y!==undefined&&!j.contact.obstructed(at,[x,y,z]),`${d} ${way} stops at ${s.toFixed(2)}`)
        at=[x,y,z]
      }
    }
    // No slit in the floor between the last tread and the landing.
    for(let s=19.6;s<20.6;s+=.0005){
      const [x,y,z]=world([s,3.9,0])
      assert.ok(j.contact.floor([x,y,z],x,z)!==undefined,`no floor at ${s.toFixed(4)}`)
    }
  }finally{j.dispose()}
})
