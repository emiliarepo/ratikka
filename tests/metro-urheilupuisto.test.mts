import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Material,Mesh,Raycaster,Vector3} from 'three'
import type {NodeMaterial} from 'three/webgpu'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {advanceWalkSupport} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {alight,board} from './fixtures/metro-doors.mjs'
import {platformModels,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
import {open,urheiluCut,westHall} from '../web/stations/metro/urheilupuisto/index.js'

const station:Station={id:'2000104',fi:'Urheilupuisto',sv:'Idrottsparken',entrances:[],platform:[
  [-9173.5922,-20,-532.4783],[-9083.5994,-20,-531.3422],[-9082.7413,-20,-546.5614],[-9172.7196,-20,-548.5357],
]}

const empty=()=>new Ground({cells:[]},{bridges:[],platforms:[]})
function traveller(room:ReturnType<typeof westHall>,hz:number,x:number,z:number){
  const p={x,y:-20,z,bearing:0,pitch:0},dt=1/hz
  const at=():Point=>[p.x,p.y,p.z]
  const {contact}=room.walk
  const surface=new StationWalkSurface(contact,{x:0,z:0})
  function walk(x:number,z:number){
    const count=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.5)
    for(let i=count;i>0;i--){
      const before=at()
      assert.ok(surface.move(p,(x-p.x)/i,(z-p.z)/i),'blocked at '+before+' toward '+[x,z])
      assert.ok(Math.abs(before[1]-p.y)<.16)
    }
  }
  function lift(y:number){
    assert.equal(contact.interaction!(at(),true)?.handled,true,'lift at '+at())
    for(let i=0;i<19*hz;i++){
      const before=at()
      advanceWalkSupport(contact,p,dt)
      assert.ok(Math.abs(before[1]-p.y)<=2.24*dt)
      assert.equal(p.x,before[0])
      assert.equal(p.z,before[2])
    }
    assert.equal(p.y,y)
  }
  function ride(y:number){
    for(let i=0;i<hz*100;i++){
      const drift=advanceWalkSupport(contact,p,dt)
      if(!drift)break
      assert.ok(surface.move(p,drift.x*dt,drift.z*dt),'comb at '+at())
    }
    assert.equal(p.y,y)
  }
  return {walk,lift,ride,p,move:(dx:number,dz:number)=>surface.move(p,dx,dz)}
}

for(const hz of [15,60]){
  test('Urheilupuisto C transfers and closed street at '+hz+' Hz',t=>{
    const room=westHall(empty(),'light')
    t.after(()=>room.dispose())
    for(const [x,z] of [[-9074.26,-539.19],[-9074.29,-537.38]]){
      const {walk,lift,move,p}=traveller(room,hz,-9083.7,z)
      walk(x,z)
      lift(.64)
      assert.equal(room.walk.contact.floor([-9075.14,-20,z],-9075.05,z),undefined)
      walk(-9076,z)
      walk(-9076,-535.3)
      walk(-9074.35,-535.3)
      lift(3.64)
      walk(-9072.9,-535.3)
      assert.equal(move(.12,0),false)
      assert.equal(room.crossing([-9072.65,3.64,-535.09],{x:-9072.49,y:3.64,z:-535.09},false),undefined)
      walk(-9073.15,-535.3)
      walk(-9073.15,-533.4)
      walk(-9080,-533.4)
      assert.equal(p.y,.64)
      walk(-9076,-533.4)
      walk(-9076,-534.04)
      assert.equal(move(0,-.09),false)
      walk(-9076,-533.4)
      walk(-9073.15,-533.4)
      assert.equal(p.y,3.64)
      walk(-9073.15,-535.3)
      walk(-9074.35,-535.3)
      lift(.64)
      walk(-9076,-535.3)
      walk(-9076,z)
      walk(x,z)
      lift(-20)
      walk(-9083.7,z)
    }
  })

  test('Urheilupuisto C short lift can be recalled after taking the stairs at '+hz+' Hz',t=>{
    const room=westHall(empty(),'light')
    t.after(()=>room.dispose())
    const {walk,lift,move}=traveller(room,hz,-9083.7,-539.19)
    walk(-9074.26,-539.19)
    lift(.64)
    walk(-9080,-539.19)
    walk(-9080,-533.4)
    walk(-9073.15,-533.4)
    walk(-9073.15,-535.3)
    walk(-9073.55,-535.3)
    assert.equal(move(-.1,0),false)
    lift(3.64)
    walk(-9074.35,-535.3)
    lift(.64)
    walk(-9076,-535.3)
  })

  test('Urheilupuisto A/B both lifts and three moving lanes at '+hz+' Hz',t=>{
    const room=westHall(empty(),'light')
    t.after(()=>room.dispose())
    for(const [x,z] of [[-9218.514,-545.67],[-9218.528,-541.559]]){
      const {walk,lift}=traveller(room,hz,-9172.9,z)
      walk(x,z)
      lift(3.74)
      walk(-9231,z)
      walk(-9231,-558)
      walk(-9231,z)
      walk(x,z)
      lift(-20)
      walk(-9172.9,z)
    }
    for(const lane of [-1.42,0]){
      const {walk,ride}=traveller(room,hz,-9173,-536.7+lane)
      walk(-9187.7,-536.7+lane)
      ride(3.74)
      walk(-9231,-537.25+lane)
      walk(-9231,-535.83)
      walk(-9225.5,-535.83)
      ride(-20)
      walk(-9173,-535.28)
    }
  })
}

test('C opening clears both approaches but keeps the side walls and lintel',t=>{
  const words:string[]=[]
  const room=withStationCanvas(()=>westHall(empty(),'high'),{fillText(text){words.push(text)}})
  for(const name of ['Jousenpuistonpolku','Bågparksstigen','Liput','C'])assert.ok(words.includes(name),name)
  t.after(()=>room.dispose())
  room.group.updateMatrixWorld(true)
  const cut=(...p:Point)=>room.openings.some(section=>section.every(plane=>plane.distanceToPoint(new Vector3(...p))<0))
  for(const z of [-539.19,-537.38]){
    assert.ok(cut(-9083.2,-18.3,z))
    const ray=new Raycaster(new Vector3(-9083.7,-18.3,z),new Vector3(1,0,0),0,9.1)
    assert.equal(ray.intersectObject(room.group).length,0)
    ray.far=11
    assert.ok(ray.intersectObject(room.group).length)
  }
  assert.ok(!cut(-9083.2,-18.3,-542)&&!cut(-9083.2,-16.7,-539)&&!cut(-9083.2,-20,-539))
  const vertical=new Raycaster(new Vector3(),new Vector3(0,1,0),0,1.8)
  for(const z of [-533.8,-533.4,-533])for(let i=0;i<=60;i++){
    const x=-9079.1+i*.1,y=.64+3*Math.min(1,i/51)
    vertical.ray.origin.set(x,y+.21,z)
    assert.equal(vertical.intersectObject(room.group).length,0,'stair clearance at '+[x,y,z])
  }
  vertical.far=3
  assert.ok(vertical.intersectObject(room.group).length)
  const {floor,obstructed}=room.walk.contact
  assert.ok(obstructed([-9222,3.74,-559.74],[-9222,3.74,-559.81]))
  assert.ok(!obstructed([-9223,3.74,-559.74],[-9223,3.74,-559.81]))
  assert.equal(floor([-9083.5,-20,-541],-9083.4,-541),undefined)
  assert.equal(floor([-9076,-20,-538],-9076,-535.3),undefined)
  assert.equal(floor([-9231,3.74,-560.15],-9231,-560.3),undefined)
  assert.equal(floor([-9205.2,3.74,-557.19],-9205,-557.19),undefined)
})

test('Urheilupuisto street hall closes above both doors and clears heads by the leaning glass',t=>{
  const room=westHall(empty(),'light')
  t.after(()=>room.dispose())
  room.group.updateMatrixWorld(true)
  const hit=(from:Point,way:Point,far:number)=>new Raycaster(new Vector3(...from),new Vector3(...way).normalize(),0,far)
    .intersectObject(room.group)
  const {floor}=room.walk.contact
  for(const z of [-554,-548,-541,-536.2])for(let x=-9236;x< -9226;x+=.5){
    assert.equal(floor([x,3.74,z],x,z),3.74,'floor at '+[x,z])
    assert.equal(hit([x,3.9,z],[0,1,0],1.95).length,0,'head room at '+[x,z])
    assert.ok(hit([x,3.9,z],[0,1,0],16).length,'open roof at '+[x,z])
  }
  for(const [x,z,side] of [[-9205.993,-557.193,1],[-9234.83,-558.37,-1]] as const){
    assert.equal(hit([x+side*4,5.3,z],[-side,0,0],8).length,0,'doorway at '+x)
    for(const offset of [-2.2,2.2])assert.ok(hit([x+side*4,5.3,z+offset],[-side,0,0],5).length,'jamb at '+[x,offset])
  }
  // Every side of the packed footprint has a wall down to the pavement.
  for(const [x,z] of [[-9222,-528],[-9222,-574],[-9200,-544],[-9246,-545],[-9194,-564],[-9246,-562]] as const)
    assert.ok(hit([x,3.72,z],[-9222-x,0,(z< -560?-562:-545)-z],16).length,'open side at '+[x,z])
})

const city=process.env.MATINKYLA_CITY
test('Urheilupuisto packed paving and wall handoffs',{skip:!city},t=>{
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),{bridges:[],platforms:[]})
  for(const key of ['-49_-3','-48_-3']){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/'+key+'.rc')).toString()))
    ground.tiles.set(tile.key,tile)
  }
  assert.ok(urheiluCut(-48*192,-576,192))
  assert.ok(urheiluCut(-49*192,-576,192))
  assert.equal(urheiluCut(-47*192,-576,192),'')
  const room=westHall(ground,'light')
  t.after(()=>room.dispose())
  for(const [x,centre,side] of [[-9205.993,-557.193,1],[-9234.83,-558.37,-1]])for(const offset of [-.65,0,.65]){
    const z=centre+offset
    assert.equal(ground.surface(x,z).blocked,true)
    const p={x:x-side,y:3.74,z,bearing:0,pitch:0}
    const surface=new StationWalkSurface(room.walk.contact,{x:0,z:0})
    for(const inward of [false,true]){
      let crossings=0
      for(let i=0;i<45;i++){
        const from:Point=[p.x,p.y,p.z]
        const dx=(inward?-1:1)*side*.1
        assert.ok((p.x-x)*side>1.24?ground.move(p,dx,0):surface.move(p,dx,0))
        assert.ok(Math.abs(p.y-from[1])<.08)
        if(room.crossing(from,p,inward))crossings++
      }
      assert.equal(crossings,1)
    }
  }
  const exterior={x:-9071.34,y:3.63,z:-535.09}
  assert.equal(ground.move(exterior,-1.24,0),false)
  assert.equal(room.crossing([-9071.1,3.63,-535.09],exterior,true),undefined)
  assert.ok(ground.surface(-9072.58,-535.09).blocked)
  assert.ok(!ground.surface(-9071.34,-535.09).blocked)
})

for(const hz of [15,60])test('C connects the path to the garage lifts at '+hz+' Hz',{skip:!city},async t=>{
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),{bridges:[],platforms:[]})
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/-48_-3.rc')).toString()))
  ground.tiles.set(tile.key,tile)
  const room=await open({stations:[structuredClone(station)],quality:'light',ground,
    reader:{read:async key=>{assert.equal(key,tile.key);return tile}},suppressed:new Set()})
  t.after(()=>room.dispose())
  const door=room.points.find(p=>p.label==='C')
  assert.equal(door?.entrance,'n7249487158')
  const fitted=await room.street.fitTile!(tile)
  const garage=fitted.buildings.find(b=>b.id==='bw542621510')!
  assert.ok(garage.renderTri)
  const changed=new Set<number>()
  for(const [i,n] of garage.renderSource!.entries())if(garage.tri.slice(9*n,9*n+9).some((v,j)=>v!==garage.renderTri![9*i+j]))changed.add(n)
  assert.ok(changed.size&&[...changed].every(n=>n===27||n===42))
  room.group.updateMatrixWorld(true)
  for(const dz of [0,.45,-.45,1.75]){
    const ray=new Raycaster(new Vector3(-9073.02,5.15,-535.092+dz),new Vector3(1,0,0),0,1.5)
    assert.equal(ray.intersectObject(room.group).length>0,dz===1.75)
  }
  const p={x:-9069.563,y:3.61,z:-534.013,bearing:0,pitch:0}
  const surface=new StationWalkSurface(room.walk.contact,{x:0,z:0})
  let inside=false
  for(const inward of [true,false]){
    let crossed=0
    const path=[[-9069.563,-534.013],[-9072.585,-535.092],[-9073.15,-535.3]]
    for(const [x,z] of inward?path:path.reverse()){
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.6)
      for(let i=n;i>0;i--){
        const from:Point=[p.x,p.y,p.z]
        assert.ok((inside?surface:ground).move(p,(x-p.x)/i,(z-p.z)/i),String(from))
        assert.ok(Math.abs(from[1]-p.y)<.08)
        if(room.crossing(from,p,inward)?.id==='n7249487158'){inside=inward;crossed++}
      }
    }
    assert.equal(crossed,1)
  }
})

test('Urheilupuisto keeps the unmapped island closed and clears only the C doorway',t=>{
  const room=westHall(empty(),'light')
  t.after(()=>room.dispose())
  for(const mapped of [false,true]){
    const openings=mapped?new Map([[station.id,room.openings]]):undefined
    const model=platformModels([station],'light',false,[station],openings)
    t.after(()=>model.dispose())
    model.group.updateMatrixWorld(true)
    for(const z of [-542,-539.19,-537.38,-535]){
      const ray=new Raycaster(new Vector3(-9084.5,-18.4,z),new Vector3(1,0,0),0,3)
      const blocked=ray.intersectObject(model.group).some(({object,point})=>{
        assert.ok(object instanceof Mesh&&object.material instanceof Material)
        assert.equal(!!(object.material as NodeMaterial).maskNode,mapped)
        return !mapped||!room.openings.some(planes=>planes.every(plane=>plane.distanceToPoint(point)<0))
      })
      assert.equal(blocked,!mapped||z===-542||z===-535,'wall at '+z)
    }
  }
})

// A straight test track and two departures isolate the real island and contact handoffs.
for(const hz of [15,60])test('Urheilupuisto passenger crosses both ends and boards again at '+hz+' Hz',t=>{
  const room=westHall(empty(),'light'),frame=stationFrame(station),date='2026-12-14'
  const stations=[station,{...station,id:'2000103',fi:'Tapiola',sv:'Hagalund',
    platform:station.platform.map(([x,y,z]):Point=>[x+600,y,z])}]
  const track=(s:number):[number,number,number,number]=>[s,...frame.world([frame.length/2+s-200,-1.1,9.8])]
  const service=metroService({week:date,stations,directions:[{
    id:0,limits:[[0,80]],points:[track(0),track(1000)],
    stops:stations.map(({id},i)=>({station:id,code:id,stopId:id,s:200+600*i,side:'left'})),
    trips:[43200,43500].map(time=>({id:String(time),date,line:'M1',fi:'Tapiola',sv:'Hagalund',
      departures:[time,time+90],arrivals:[time,time+90]})),
  }]})
  const island=platformModels([station],'light',false,[station],new Map([[room.station,room.openings]]))
  t.after(()=>{room.dispose();island.dispose()})
  const j=new MetroJourney(service,island.obstacles,undefined,new Map([[room.station,room.walk]]))
  j.start({mode:'ride',direction:0,index:0,time:43200})
  assert.ok(alight(j))
  const p=j.person,door={...p}
  function walk(x:number,z:number){
    const steps=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=steps;i>0;i--){
      assert.ok(j.move(p,(x-p.x)/i,(z-p.z)/i),JSON.stringify({p,x,z}))
      j.advance(1/hz,{})
    }
  }
  function lift(y:number){
    assert.ok(j.lift(true)?.handled)
    for(let i=0;i<18*hz;i++)j.advance(1/hz,{})
    assert.equal(p.y,y)
  }
  walk(door.x,-535.9)
  walk(-9084.8,-535.9)
  walk(-9084.8,-537.38)
  walk(-9074.29,-537.38)
  lift(.64)
  walk(-9076,-537.38)
  walk(-9076,-535.3)
  walk(-9074.35,-535.3)
  lift(3.64)
  walk(-9073.1,-535.3)
  assert.equal(j.canBoard(),false)
  walk(-9074.35,-535.3)
  lift(.64)
  walk(-9076,-535.3)
  walk(-9076,-537.38)
  walk(-9074.29,-537.38)
  lift(-20)
  walk(-9084.8,-537.38)
  walk(-9084.8,-543.8)
  walk(-9183,-543.8)
  walk(-9183,-536)
  walk(door.x,-536)
  walk(door.x,door.z)
  j.advance(43500-8-j.clock,{})
  assert.ok(board(j))
  assert.equal(j.train!.run.trip.id,'43500')
})
