import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {Box3,Raycaster,Scene,Vector3} from 'three'
import {createAsema} from '../web/landmarks/asema/index.js'
import {railFrontage as arch,railFrontWorld as world} from '../web/landmarks/asema/hall-frontage.js'
import {StationWalkSurface,type WalkPose} from '../web/metro/access/walk-surface.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {asemaJRailSocket} from '../web/metro/central/asematunneli-east.js'
import {centralCompassNativeOrigin,centralOwnedNativeOrigin,centralRailwayNativeOrigin,localCentralCompassNativeDepth,localCentralRailwayNativeDepth} from '../web/metro/central/railway-native-depth.js'
import {railwayEastLining,railwayHallFrame} from '../web/metro/central/railway-hall-j.js'
import {createCentralEastStreetPortals} from '../web/metro/central/east-street-portals.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {centralStreetStation,localCentralStreet} from '../web/metro/central/street-runtime.js'
import {createRailwayFrontage,railwayForecourtHeight,railwayStreetDoors} from '../web/metro/central/railway-hall-frontage.js'

test('the eastern entrances share one physical K1 component, no production URL opts in',()=>{
  const bits='?qa&central-street&central-east-k&central-east-l&central-east-j'
  assert.equal(localCentralStreet('ratikka.emiliarepo.dev',bits),false)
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
    for(const x of [-53.74,-47.5,-41.50])assert.ok(cast(open,x,5.54).length>0)
  }finally{original.dispose();open.dispose()}
})

test('both exterior J crossings support the real stair grade and reject sealed panels and the wrong deck',()=>{
  const f=createRailwayFrontage()
  try{
    const front=(x:number)=>world([x,arch.floor,arch.face+.10])
    const back=(x:number)=>world([x,arch.floor,arch.face-.10])
    for(const {x} of arch.leaves){
      const p=front(x),q=back(x)
      assert.equal(f.contact.obstructed(p,q),false)
      assert.equal(f.contact.floor(p,q[0],q[2]),arch.floor)
      assert.equal(f.contact.floor([q[0],-22,q[2]],q[0],q[2]),undefined)
    }
    assert.equal(f.contact.obstructed(front(arch.archCenter),back(arch.archCenter)),true)
    const step=(z:number,y:number)=>{const [u,,v]=world([arch.archCenter,y,z]);return railwayForecourtHeight(u,v,y)}
    assert.equal(step(2.3,4.10),4.15)
    assert.equal(step(3.45,3.98),undefined) // lower decorative tread is under real square
    assert.equal(step(4.65,4.01),undefined)
    assert.equal(step(2.3,-22),undefined)
    assert.equal(railwayStreetDoors.length,2)
  }finally{f.dispose()}
})

for(const hz of [15,60])test(`the rendered railway front and true staircase join the one existing K1 at ${hz} Hz`,()=>{
  const east=createCentralEastStreetPortals(hz===60?'high':'light',true,true)
  const contact=east[0].contact,walk=new StationWalkSurface(contact,{x:0,z:0})
  try{
    for(const door of railwayStreetDoors){
      const rows=JSON.parse(readFileSync('qa/central-asematunneli-j-'+door.side+'-waypoints.json','utf8')) as
        {name:string;point:[number,number,number]}[]
      const interior=rows.slice(0,rows.findIndex(r=>r.name==='j-k1-retail-island')+1)
      const [x,y,z]=door.threshold.point,u=.032
      const p:WalkPose={x:x-door.threshold.outward[0]*u,y,z:z-door.threshold.outward[1]*u,bearing:0,pitch:.13}
      for(const q of [...interior,...interior.slice(0,-1).reverse(),
        {point:[p.x,p.y,p.z+u-.008] as const,name:'railway street threshold'}]){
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

test('the actual shared J floor and barrier stop at the visible lining before the intact exterior',()=>{
  const old=createAsema(true),branch=createCentralEastStreetPortals('high',true,true)
  const {world,local}=railwayHallFrame(asemaJRailSocket)
  try{
    const hall=branch[0];old.group.updateMatrixWorld(true);hall.group.updateMatrixWorld(true)
    for(const along of [10.50,14.80,18.20,24.0,28.25]){
      const eye=new Vector3(...world([along,6.8,5.4])),target=new Vector3(...world([along,6.8,12.4]))
      const ray=new Raycaster(eye,target.sub(eye).normalize(),.03,14)
      const dressed=ray.intersectObject(hall.group,true)[0],outside=ray.intersectObject(old.group,true)[0]
      assert.ok(dressed&&outside&&dressed.distance+.06<outside.distance,JSON.stringify([along,dressed?.distance,outside?.distance]))
      assert.ok(local(dressed.point.toArray())[2]<=railwayEastLining+.001)
    }
    const from=world([14.8,5.43,9.16]),out=world([14.8,5.43,9.81])
    assert.equal(hall.contact.obstructed(from,out),true)
    assert.equal(hall.contact.floor(from,out[0],out[2]),undefined)
    assert.equal(hall.contains(out),false)
  }finally{old.dispose();branch[0].dispose()}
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
    const flags=['qa','central-street','central-east-k','central-east-l','central-east-j','central-railway-native-depth']
    const revision='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
    for(const missing of [null,...flags]){
      const search='?'+flags.filter(f=>f!==missing).join('&')
      assert.equal(localCentralRailwayNativeDepth(revision,{hostname:'127.0.0.1',search}),!missing)
      assert(!localCentralRailwayNativeDepth(revision,{hostname:'ratikka.emiliarepo.dev',search}))
      assert(!localCentralRailwayNativeDepth('9'.repeat(64),{hostname:'127.0.0.1',search}))
    }
  }finally{west.dispose()}
})


test('the main Central A keeps native depth only with independent physical A and arcade B attached',()=>{
  const city=new Scene(),doors=createCentralStreetPortals('light',true,true)
  const [a,b]=doors
  city.add(a.group,b.group)
  try{
    assert.equal(centralCompassNativeOrigin(city,doors,a.entrance,true),a)
    assert(centralOwnedNativeOrigin(city,doors,a))
    assert(!centralOwnedNativeOrigin(city,doors,b))
    assert.equal(centralCompassNativeOrigin(city,doors,b.entrance,true),undefined,'unverified B inward is not armed')
    assert.equal(centralCompassNativeOrigin(city,doors,a.entrance,false),undefined)
    assert.equal(centralCompassNativeOrigin(city,[a],a.entrance,true),undefined)
    assert.equal(centralCompassNativeOrigin(city,[a,{...b,group:a.group}],a.entrance,true),undefined)
    city.remove(b.group)
    assert.equal(centralCompassNativeOrigin(city,doors,a.entrance,true),undefined)
    const flags=['qa','central-street','central-kaivotalo','central-tram-island','central-compass-native-depth']
    const revision='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
    for(const missing of [null,...flags]){
      const search='?'+flags.filter(f=>f!==missing).join('&')
      assert.equal(localCentralCompassNativeDepth(revision,{hostname:'127.0.0.1',search}),!missing)
      assert(!localCentralCompassNativeDepth(revision,{hostname:'ratikka.emiliarepo.dev',search}))
      assert(!localCentralCompassNativeDepth('9'.repeat(64),{hostname:'127.0.0.1',search}))
    }
  }finally{for(const door of doors)door.dispose()}
})
