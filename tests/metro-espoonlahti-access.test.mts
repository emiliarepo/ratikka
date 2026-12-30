import './fixtures/quick-rays.mjs'
import {complete} from '../web/core/works.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {Group,Raycaster,Vector3} from 'three'
import {crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {advanceWalkSupport,stationStep} from '../web/stations/parts/access/walk-surface.js'
import {espoonlahtiAccess,espoonlahtiRoom,open} from '../web/stations/metro/espoonlahti/access.js'
import {cars,centre,cutOutline,foot,hall,head,platform,solmutori,square,transfer,type StreetFit} from '../web/stations/metro/espoonlahti/plan.js'
import {alaHall} from '../web/stations/parts/platforms/ala.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'
import {Batch,stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'2000110',fi:'Espoonlahti',sv:'Esboviken',entrances:[],platform:[
  [-16215.983,-13.5,2205.8809],[-16154.5337,-13.5,2271.6379],
  [-16143.1609,-13.5,2261.158],[-16203.8311,-13.5,2194.6815]]}

const fits:StreetFit[]=[
  {entrance:'n9620280842',point:[-16087.213,20,2339.537],outward:-2.315,halfWidth:1.5,clearApron:3},
  {entrance:'n9610710878',point:[-16078.275,12.87,2250.828],outward:.826,halfWidth:1.5,clearApron:3},
  {entrance:'n9620280839',point:[-16299.807,22.37,2172.881],outward:-1.827,halfWidth:1.5,clearApron:3},
  {entrance:'n9610710880',point:[-16195.54,12.27,2123.469],outward:.826,halfWidth:1.5,clearApron:3},
]

const terminalFit:StreetFit={entrance:'n10595932733',point:[-16218.897,12.86,2095.749],outward:.826,halfWidth:1.5,clearApron:3}

const city=process.env.MATINKYLA_CITY
test('E needs both shells at the terminal while A–D work without the tower',{skip:!city},async t=>{
  for(const mode of ['original','duplicate','moved','missing']){
    const changed=mode==='missing'||mode==='moved'
    const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
    async function read(key:string){
      const tile=hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/'+key+'.rc')).toString()))
      const tower=tile.buildings.find(b=>b.id==='bw1047713696')
      if(tower&&mode==='duplicate'){
        const more=new Int16Array(tower.tri.length+9)
        more.set(tower.tri)
        more.set(tower.tri.subarray(0,9),tower.tri.length)
        tower.tri=more
      }
      if(tower&&mode==='moved')tower.tri[0]++
      if(mode==='missing')tile.buildings=tile.buildings.filter(b=>b.id!=='bw1047713696')
      ground.tiles.set(key,tile)
      return tile
    }
    const room=await open({stations:[structuredClone(station)],quality:'light',ground,reader:{read},suppressed:new Set()})
    t.after(()=>room.dispose())
    assert.equal(room.points.map(p=>p.label).sort().join(''),changed?'ABCD':'ABCDE')
    for(const [key,owner] of [['-85_11','bw972283013'],['-85_10','bw1047713696']]){
      const source=ground.tiles.get(key)!
      const fitted=await room.street.fitTile!(source)
      if(changed&&key==='-85_10')assert.equal(fitted,source)
      else assert.ok(fitted.buildings.find(b=>b.id===owner)?.renderTri)
    }
  }
})

for(const hz of [15,60])for(const west of [true,false])test('Espoonlahti '+(west?'C–E':'A–B')+' '+hz+' Hz',()=>{
  const high=hz===60,room=espoonlahtiAccess(station,high?'high':'light',[...fits,terminalFit])
  const {walk:{contact}}=room,group=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  complete(alaHall('espoonlahti',{frame,solid,tiles,dots,high,boards:signs(station,[station]),block(){},bench(){}},
    0xcccccc,room.opening))
  const releases=[solid,tiles,dots].map(batch=>batch.finish(group))
  group.add(room.group)
  const {world,layout}=west?room.west:room.east,{lift}=layout
  const [x,y,z]=world(-.4,platform,0),p={x,y,z,bearing:0,pitch:0}
  const at=():Point=>[p.x,p.y,p.z]
  room.update(3)
  group.updateMatrixWorld(true)
  const ray=new Raycaster()
  function clear(){
    assert.ok(room.walk.contains(at()))
    for(const [a,b,c] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.set(new Vector3(p.x,p.y+(b?.16:1.32),p.z),new Vector3(a,b,c))
      ray.far=b?1.88:.26
      const hit=ray.intersectObject(group,true)[0]
      assert.ok(!hit,JSON.stringify({p,hit:hit?.point}))
    }
  }
  for(const w of [-5.1,-3.8,-2,0,1.9,4.1,5.5]){
    const origin=new Vector3(...world(-.6,platform+1.6,w))
    ray.set(origin,new Vector3(...world(.6,platform+1.6,w)).sub(origin).normalize())
    ray.far=1.2
    const blocked=w< -4.8||w>5.2
    assert.equal(ray.intersectObject(group,true).length>0,blocked)
    const [x,,z]=world(.1,platform,w)
    assert.equal(contact.floor(at(),x,z),blocked?undefined:platform)
  }
  let ticks=0
  function move(x:number,z:number){
    assert.ok(room.walk.contains([x,p.y,z]),JSON.stringify({p,x,z}))
    const q=stationStep(contact,p,x,z)
    assert.ok(q,JSON.stringify({p,x,z}))
    ;[p.x,p.y,p.z]=q
    if(++ticks%hz===0)clear()
  }
  function walk(u:number,w:number){
    const [x,,z]=world(u,0,w)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(lane:number){
    const up=lane>=0,w=centre+(west?lane:-lane)
    walk(up?2:head+2,w)
    walk(up?foot+.01:head-.01,w)
    let angle=0
    for(let i=0;i<100*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      const y=p.y
      move(p.x+drift.x/hz,p.z+drift.z/hz)
      angle=Math.max(angle,Math.atan2(Math.abs(p.y-y)*hz,Math.hypot(drift.x,drift.z))*180/Math.PI)
    }
    assert.ok(Math.abs(angle-30)<.01,String(angle))
    assert.equal(p.y,up?hall:platform)
    walk(up?head+2:2,w)
  }
  function car(up:boolean,w:number,local=false){
    const approach=(d:number)=>local?(west?walk(transfer.u,transfer.w-d):walk(84+d,10)):walk(lift+d,w)
    function wait(){
      for(let i=0;i<16*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%hz===0){
          group.updateMatrixWorld(true)
          clear()
        }
      }
      group.updateMatrixWorld(true)
      clear()
    }
    approach(up?-1.8:1.8)
    if(contact.interaction!(at(),true)?.handled)wait()
    approach(0)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.equal(p.y,local?(up?(west?square:solmutori):hall):(up?hall:platform))
    approach(up?1.8:-1.8)
  }
  for(const w of cars){
    const [x,,z]=world(lift+1.1,hall,w)
    const [a,,b]=world(lift+1.2,hall,w)
    assert.equal(stationStep(contact,{...p,x:a,y:hall,z:b},x,z),undefined)
  }
  walk(2,0)
  for(const lane of [0,1.8]){
    ride(lane)
    ride(-1.8)
  }
  function doorWalk(upper:boolean){
    const door=upper?layout.high:layout.low
    const portal=room.portals('fixture').find(p=>p.label===door.label)
    assert.ok(portal,door.label)
    const atDoor=(d:number,v=0)=>{const [u,w]=door.at(d,v);return world(u,door.y,w)}
    walk(...door.at(-3.5))
    walk(...door.at(-1))
    assert.equal(contact.interaction!(at()),undefined)
    walk(...door.at(2.8))
    assert.ok(crossedStreetPortal(portal.threshold,atDoor(-.1),atDoor(.1),false))
    assert.ok(crossedStreetPortal(portal.threshold,atDoor(.1),atDoor(-.1),true))
    assert.ok(portal.streetSurface!(p.x,p.z,p.y))
    assert.equal(portal.streetSurface!(p.x,p.z,p.y+1),undefined)
    assert.equal(contact.floor([p.x,p.y+1,p.z],p.x,p.z),undefined)
    const [a,,b]=atDoor(.05,1.35)
    assert.equal(portal.streetMove!(at(),a,b),false)
    assert.equal(contact.floor(at(),a,b),undefined)
    const [i,h,j]=atDoor(-3.5,1.4)
    assert.equal(contact.floor([i,h,j],i,j),undefined)
    walk(...door.at(-1))
    walk(...door.at(-3.5))
  }
  function terminal(){
    const portal=room.portals('fixture').find(p=>p.label==='E')
    assert.ok(portal,'Espoonlahti E on Espoonlahdenkatu')
    assert.equal(portal.entrance,terminalFit.entrance)
    // From D's junction, follow the mapped mall corridor, then the return through both walls.
    const turns=[[-16217,2142],[-16226.179,2121.214],[-16233.308,2108.82],[-16229.958,2105.674],
      [-16225.722,2101.874],[-16218.897,2095.749],[-16217.753,2094.719]] as const
    for(const [x,z] of turns)walk(...room.west.plan(x,z))
    const [x,y,z]=portal.streetStart!
    walk(...room.west.plan(x,z))
    assert.ok(Math.abs(y-p.y)<.001)
    assert.ok(portal.streetSurface!(x,z,y))
    for(const [x,z] of [...turns].reverse())walk(...room.west.plan(x,z))
    walk(47.5,36)
  }
  function change(up:boolean){
    const route=west?[[56,-4],[68,-25]]:[[56,6],[66,10],[80,10]]
    const top=west?[[68,-33],[75,-43],[79,-44]]:[[89,10],[95,6]]
    if(up){
      for(const [u,w] of route)walk(u,w)
      car(true,0,true)
      for(const [u,w] of top)walk(u,w)
      assert.equal(contact.interaction!(at()),undefined)
      doorWalk(true)
    }else{
      for(const [u,w] of top.reverse())walk(u,w)
      car(false,0,true)
      for(const [u,w] of route.reverse())walk(u,w)
    }
  }
  for(const w of cars){
    walk(2,w)
    car(true,w)
    walk(56,w)
    const low=west?[[56,6],[47.5,36]]:[[56,8],[35.6,36]]
    for(const [u,v] of low)walk(u,v)
    if(west)terminal()
    doorWalk(false)
    for(const [u,v] of low.reverse())walk(u,v)
    walk(56,w)
    change(true)
    change(false)
    walk(56,w)
    car(false,w)
    walk(2,w)
    walk(-.4,w)
    walk(2,w)
  }
  if(west){
    ride(0)
    walk(56,6)
    walk(47.5,36)
    terminal()
    walk(56,6)
    walk(56,centre)
    ride(-1.8)
  }
  ride(0)
  walk(56,west?0:6)
  const {lane,bank}=layout
  for(const offset of west?[0,1.8]:[-.9]){
    for(const up of [true,false]){
      const v=up?offset:west?-1.8:.9
      if(up)walk(65,west?-19:6)
      walk(...lane(up?-bank.run-1:1,v))
      walk(...lane(up?-bank.run+.01:-.01,v))
      for(let i=0;i<hz*40;i++){
        const drift=advanceWalkSupport(contact,p,1/hz)
        if(!drift)break
        move(p.x+drift.x/hz,p.z+drift.z/hz)
      }
      assert.equal(p.y,up?layout.high.y:hall)
      walk(...lane(up?1:-bank.run-1,v))
      if(up){
        walk(west?80:92,west?-43:6)
        doorWalk(true)
        walk(west?80:92,west?-43:6)
      }else walk(65,west?-19:6)
    }
  }
  for(const release of releases)release()
  room.dispose()
})

test('the Lippulaiva halls stay inside the mapped building',()=>{
  // OSM 972283013. The south-west wall and both sides of the arm that carries C.
  const room=espoonlahtiAccess(station,'light'),{west,east}=room
  const [,,upper]=west.layout.floors,{high,bank,lane}=west.layout
  const half=bank.lanes*.9
  const arm=[...upper.plan,...[-half,half].flatMap(v=>[lane(0,v),lane(-bank.run,v)])].map(([u,w])=>high.local(u,w))
  for(const [d,v] of arm){
    assert.ok(v<5,JSON.stringify([d,v]))
    if(d>-14.2)assert.ok(v>-6,JSON.stringify([d,v]))
  }
  for(const [,w] of east.layout.floors[1].plan)assert.ok(w>-7.5)
  for(const [,w] of east.layout.passage)assert.ok(w>5.2)
  // Shop windows widen the ground cut. Openings keep their line.
  const cut=cutOutline({plan:[[0,0],[10,0],[10,4],[0,4]],open:[1]},.34)
  for(const [i,point] of [[0,[-.34,-.34]],[1,[10,-.34]],[2,[10,4.34]],[3,[-.34,4.34]]] as const)
    for(const k of [0,1] as const)assert.ok(Math.abs(cut[i][k]-point[k])<1e-9)
  room.dispose()
})

test('Espoonlahti loopback connects both platform ends without a street crossing',()=>{
  const room=espoonlahtiRoom([station],'light')
  const {world,length}=stationFrame(station)
  for(const end of [0,length]){
    const direction=end===0?-1:1
    const inside=world([end-direction*.3,0,-1.9])
    const [x,,z]=world([end+direction*.3,0,-1.9])
    assert.ok(room.walk.contains(inside))
    assert.equal(room.walk.contact.floor(inside,x,z),platform)
  }
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  room.dispose()
})

for(const hz of [15,60])test('Lippulaiva · east hall to C and back at '+hz+' Hz',()=>{
  const room=espoonlahtiAccess(station,'light')
  const {east,west,walk:{contact,contains}}=room
  const [x,y,z]=east.world(56,hall,3)
  const p={x,y,z,bearing:0,pitch:0}
  const at=():Point=>[p.x,p.y,p.z]
  function walk([x,,z]:Point){
    const steps=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=steps;i>0;i--){
      const next=stationStep(contact,p,p.x+(x-p.x)/i,p.z+(z-p.z)/i)
      assert.ok(next,JSON.stringify(p))
      assert.ok(contains(next))
      assert.equal(next[1],hall)
      ;[p.x,p.y,p.z]=next
    }
  }
  const frame=stationFrame(station)
  const mid=frame.world([frame.length/2,hall-platform,-10.5])
  const route=[east.world(56,hall,3),east.world(55,hall,10.5),mid,
    west.world(54.5,hall,10.5),west.world(56,hall,3),west.world(56,hall,-4),west.world(68,hall,-25)]
  for(const point of route)walk(point)
  walk(west.world(68,hall,-27))
  assert.equal(contact.interaction!(at()),undefined)
  for(const point of route.reverse())walk(point)
  for(const offset of [-7.9,-13.1]){
    const [x,,z]=frame.world([frame.length/2,0,offset])
    assert.equal(contact.floor(mid,x,z),undefined)
  }
  assert.equal(contact.floor([mid[0],platform,mid[2]],mid[0],mid[2]),undefined)
  room.dispose()
})

test('Espoonlahti closes unverified street openings and rejects mismatched fits',()=>{
  const room=espoonlahtiAccess(station,'light',[
    {...fits[0],point:[-16087.213,10.06,2339.537]}, {...fits[1],clearApron:2},
    {...fits[2],outward:0}, {...fits[3],halfWidth:1}, {...fits[3],entrance:'E'},
  ])
  assert.deepEqual(room.portals('fixture'),[])
  room.group.updateMatrixWorld(true)
  for(const end of [room.west,room.east])for(const door of [end.layout.low,end.layout.high]){
    const [u,w]=door.at(-.6)
    const inside=end.world(u,door.y,w)
    assert.equal(room.walk.contact.interaction!(inside),undefined)
    const [x,,z]=door.point
    assert.equal(room.walk.contact.floor(inside,x,z),undefined)
    const origin=new Vector3(...inside)
    origin.y+=1.6
    const ray=new Raycaster(origin,new Vector3(x,origin.y,z).sub(origin).normalize(),0,1)
    assert.ok(ray.intersectObject(room.group,true).length)
  }
  room.dispose()
})

test('A fit opens only its own threshold and leaves the terminal outside the room',()=>{
  const room=espoonlahtiAccess(station,'light',[fits[1]])
  const portals=room.portals('fixture')
  assert.deepEqual(portals.map(p=>p.label),['B'])
  const [x,y,z]=portals[0].threshold.point
  assert.ok(Math.hypot(x+16078.275,z-2250.828)<.001)
  assert.equal(y,12.87)
  for(const [x,z] of [[-16218.897,2095.749],[-16229.958,2105.674],[-16271.5,2054.449]]){
    assert.equal(room.walk.contains([x,hall,z]),false)
    assert.equal(room.walk.contact.floor([x,hall,z],x,z),undefined)
  }
  room.dispose()
})

test('Espoonlahti shares one contact across sloping approaches and holds a mismatched deck',()=>{
  const room=espoonlahtiAccess(station,'light',fits.map((fit,i)=>({
    ...fit,pavementY:i===0?10:fit.point[1]+.3,
  })))
  const doors=room.portals('15-0')
  assert.deepEqual(doors.map(d=>d.label),['D','C','B'])
  for(const door of doors){
    const [x,y,z]=door.streetStart!
    assert.equal(door.streetMove,doors[0].streetMove)
    assert.equal(door.streetSurface,doors[0].streetSurface)
    assert.ok(Math.abs(y-door.threshold.point[1]-.28)<.001)
    assert.ok(Math.abs(door.streetSurface!(x,z,y)!.y-y)<.001)
    assert.equal(door.streetSurface!(x,z,y-1),undefined)
  }
  room.dispose()
})

test('the mall can be rebuilt after leaving while lifts remain mounted',()=>{
  const room=espoonlahtiAccess(station,'light',fits,true)
  const count=()=>{let n=0;room.group.traverse(o=>{if(o.type==='Mesh')n++});return n}
  const cold=count(),near={x:-16216,z:2206}
  assert.ok(cold>0)
  room.residency(near,0)
  const full=count()
  assert.ok(full>cold)
  room.residency({x:0,z:0},1)
  assert.equal(count(),cold)
  room.residency(near,2)
  assert.equal(count(),full)
  room.dispose()
})
