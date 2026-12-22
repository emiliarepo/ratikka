import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {Group,ShapeUtils,Vector2,Raycaster,Vector3} from 'three'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {advanceWalkSupport,stationStep} from '../web/stations/parts/access/walk-surface.js'
import {escalatorHeight} from '../web/stations/parts/escalator/index.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {alight} from './fixtures/metro-doors.mjs'
import {metroService} from '../web/travel/metro/service.js'
import {fitKivenlahtiStreet,kivenlahtiAccess,kivenlahtiRoom,open,sea} from '../web/stations/metro/kivenlahti/access.js'
import {back,banks,cars,front,hall,middle,platform,readers,readerV} from '../web/stations/metro/kivenlahti/plan.js'
import {createBores} from '../web/stations/tunnel/index.js'
import {espoonlahtiRoom} from '../web/stations/metro/espoonlahti/access.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {geometry,platformModels} from './fixtures/metro-geometry.mjs'
import {stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'2000111',fi:'Kivenlahti',sv:'Stensvik',entrances:[],platform:[
  [-17240.9603,-24,1538.8287],[-17160.5792,-24,1579.3117],
  [-17153.0047,-24,1564.8229],[-17233.2615,-24,1524.094]]}

const city=process.env.KIVEN_CITY
function packedTile(key='-90_8'){
  return hydrate(JSON.parse(gunzipSync(readFileSync(join(city!,'tiles',key+'.rc'))).toString()))
}

function streetFixture(){
  const ring:[number,number][]=[[-17152.886,1614.519],[-17138.208,1631],
    [-17115.254,1585.456],[-17127.212,1579.452],[-17124.365,1573.808],[-17134.955,1568.479],
    [-17146.808,1591.99],[-17142.599,1594.108]]
  const vertex=(i:number,y:number)=>[Math.round((ring[i][0]+17184)*100),y,Math.round((ring[i][1]-1632)*100)]
  const faces=ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[]).flatMap(f=>f.flatMap(i=>vertex(i,2193)))
  for(let i=0;i<ring.length;i++){
    const j=(i+1)%ring.length
    const base=i===0?1505:933
    faces.push(...vertex(i,base),...vertex(i,2193),...vertex(j,2193),...vertex(i,base),...vertex(j,2193),...vertex(j,base))
  }
  const id='bw925828083',canopy='bw1125017139'
  const rim:[number,number][]=[[-17156.55,1621.79],ring[1],ring[0]]
  const cap=(i:number,y:number)=>[Math.round((rim[i][0]+17184)*100),y,Math.round((rim[i][1]-1632)*100)]
  const awning=[...cap(0,1505),...cap(1,1505),...cap(2,1505)]
  for(let i=0;i<3;i++){
    const j=(i+1)%3
    awning.push(...cap(i,872),...cap(i,1505),...cap(j,1505),...cap(i,872),...cap(j,1505),...cap(j,872))
  }
  const tile:Tile={version:1,key:'-90_8',i:-90,k:8,x:-17280,z:1536,factor:1,dim:194,
    h:new Int16Array(193**2).fill(1013),ground:new Uint8Array(194**2),blocked:new Uint8Array(4657),
    edgePixels:null,props:[],plants:[],buildings:[{id,rings:[[ring]],tri:new Int16Array(faces)},
      {id:canopy,rings:[[rim]],tri:new Int16Array(awning)}],walls:[[id,[ring]],[canopy,[rim]]]}
  return tile
}

function nativeGround(tile:Tile){
  const ground=new Ground({cells:[tile.key],sea:0,materials:['ground']},{bridges:[],platforms:[],crossings:[]})
  ground.tiles.set(tile.key,tile)
  return ground
}

test('inclination including comb transitions',()=>{
  for(const {run,rise} of banks){
    const y=(s:number)=>escalatorHeight(s,run,rise)
    const angle=Math.atan(y(run/2+1)-y(run/2))*180/Math.PI
    assert.ok(angle>=29&&angle<=35)
    assert.equal(y(0),0)
    assert.equal(y(run),rise)
  }
})

for(const hz of [15,60])test('Kivenlahti A to both island sides and back at '+hz+' Hz',async()=>{
  const high=hz===60
  const fit=await fitKivenlahtiStreet(station,high?'high':'light','kiven-test',city?packedTile():streetFixture())
  assert.ok(fit.open,fit.reason)
  const {room,door,tile}=fit
  const streets=new StreetPortals([door],new Set([station.id]),new Set([door.surfaceKey]))
  const ground=nativeGround(tile)
  ground.passageSurface=streets
  ground.passageContact=(from,x,z)=>streets.pavement(from,x,z)
  let inside=false,crossings=0
  const {world,walk:{contact}}=room
  const scene=new Group(),frame=stationFrame(station)
  const island=platformModels([station],high?'high':'light',false,[station],new Map([[station.id,[]]]))
  scene.add(island.group)
  scene.updateMatrixWorld(true)
  // Check the screen itself before adding the divider, lifts and stair rails.
  function screen(end:number,v:number,h=1.32){
    const x=end>0?frame.length:0
    const origin=new Vector3(...frame.world([x-end*.5,h,v]))
    const dir=new Vector3(...frame.world([x,h,v])).sub(origin).normalize()
    return new Raycaster(origin,dir,0,.7).intersectObject(scene,true)[0]
  }
  assert.ok(screen(-1,0))
  assert.ok(screen(1,-8))
  assert.ok(screen(1,6.3))
  assert.ok(screen(1,0,4.2))
  for(const v of [-7.8,-6.8,-5,-3.2,.4,4.6,6.1]){
    assert.ok(!screen(1,v))
    assert.ok(!screen(1,v,4.18))
  }
  for(const v of [-1.65,6.5]){
    const [x,,z]=world(-.05,platform,v)
    assert.equal(contact.floor(world(-.15,platform,v),x,z),undefined)
  }
  scene.add(room.group)
  room.update(0)
  scene.updateMatrixWorld(true)
  const ray=new Raycaster()
  const [x,,z]=room.streetPoint(18)
  const {y,blocked,kind}=ground.surface(x,z)
  assert.ok(!blocked&&kind!=='metro-access')
  const p={x,y,z,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let ticks=0
  function clear(){
    scene.updateMatrixWorld(true)
    for(const [a,b,c] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.set(new Vector3(p.x,p.y+(b?.16:1.32),p.z),new Vector3(a,b,c))
      ray.far=b?1.88:.26
      const hit=ray.intersectObject(scene,true)[0]
      assert.ok(!hit,JSON.stringify({p,a,b,c,hit:hit?.point}))
    }
  }
  function move(x:number,z:number){
    const from=at()
    if(inside){
      const q=stationStep(contact,p,x,z)
      assert.ok(q,JSON.stringify({p,x,z}))
      ;[p.x,p.y,p.z]=q
    }else assert.ok(ground.move(p,x-p.x,z-p.z),JSON.stringify({p,x,z}))
    if(!inside)assert.ok(Math.abs(from[1]-p.y)<.05)
    if(streets.crossing(from,p,!inside,station.id)===door){inside=!inside;crossings++}
    if(++ticks%Math.ceil(hz)===0)clear()
  }
  function walk(u:number,v:number){
    walkTo(world(u,0,v))
  }
  function walkTo([x,,z]:Point){
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(upper:boolean,lane:number){
    const up=lane>=0,{run,y,rise}=banks[upper?1:0]
    const approach=(s:number)=>upper?walk(34.5-lane,banks[1].v+s):walk(s,-5+lane)
    approach(up?-.6:run+.6)
    approach(up?.01:run-.01)
    for(let i=0;i<60*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.equal((upper?drift.z:drift.x)>0,up)
      move(p.x+drift.x/hz,p.z+drift.z/hz)
    }
    assert.equal(p.y,up?y+rise:y)
    approach(up?run+2:-2)
  }
  function crossIsland(){
    walk(-4.8,-6.8)
    walk(-4.8,6.8)
  }
  function lift(up:boolean,v:number){
    walk(up?20.6:24.2,v)
    function wait(){
      for(let i=0;i<23*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%hz===0)clear()
      }
    }
    if(contact.interaction!(at(),true)?.handled)wait()
    walk(22.4,v)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.equal(p.y,up?hall:platform)
    walk(up?26:-4.8,v)
  }
  for(const v of cars){
    for(const [door,level,side] of [[back,hall,1],[front,platform,-1]]){
      for(const offset of [-.7,-.5,.5,.7]){
        const [x,y,z]=world(door+side*.3,level,v+offset)
        const step=stationStep(contact,{...p,x,y,z},...xz(door+side*.19,v+offset))
        assert.equal(!!step,Math.abs(offset)<.58,`door at ${level}, offset ${offset}`)
      }
    }
    const [x,y,z]=world(23.7,hall,v)
    const [a,,b]=world(23.59,hall,v)
    assert.equal(stationStep(contact,{...p,x,y,z},a,b),undefined)
  }
  assert.equal(contact.floor(world(27,middle,0),...xz(27,0)),middle)
  // Readers and barriers stop a body, and the gates between them stay open.
  for(const u of [...readers,25,38.6])assert.equal(contact.floor(world(u,hall,readerV+.6),...xz(u,readerV)),undefined)
  for(const u of [27,34.4,36.5])assert.equal(contact.floor(world(u,hall,readerV+.6),...xz(u,readerV)),hall)
  function xz(u:number,v:number):[number,number]{
    const [x,,z]=world(u,0,v)
    return [x,z]
  }
  function enter(){
    walkTo(door.streetStart!)
    walkTo(room.streetPoint(3))
    walkTo(room.streetPoint(-3.6))
    assert.ok(inside)
  }
  function exit(){
    walkTo(room.streetPoint(-3.6))
    walkTo(room.streetPoint(3))
    walkTo(door.streetStart!)
    walkTo(room.streetPoint(18))
    assert.ok(!inside)
    assert.equal(p.y,y)
  }
  for(const lane of [0,1.8]){
    enter()
    walk(36.3,33)
    ride(true,-1.8)
    walk(28,-2)
    walk(28,-6.8)
    ride(false,-1.8)
    crossIsland()
    walk(-4.8,-5+lane)
    ride(false,lane)
    walk(29,-2)
    walk(34.5-lane,-2)
    ride(true,lane)
    walk(34.5,33)
    exit()
  }
  for(const v of cars){
    enter()
    walk(27,32)
    walk(26,v)
    lift(false,v)
    crossIsland()
    walk(-4.8,v)
    lift(true,v)
    walk(27,32)
    exit()
  }
  assert.equal(crossings,8)
  room.dispose()
  island.dispose()
})

// Use the packed terminal and a straight outbound track with two departures.
for(const hz of [15,60])test('Kivenlahti QA passenger returns from A and boards the next M1 at '+hz+' Hz',()=>{
  const room=kivenlahtiRoom([station],'light')
  const frame=stationFrame(station),date='2026-12-14'
  const stations=[station,{...station,id:'2000110',fi:'Espoonlahti',sv:'Esboviken',
    platform:station.platform.map(point=>{
      const [x,y,z]=frame.local(point)
      return frame.world([x+600,y,z])
    })}]
  const track=(s:number):[number,number,number,number]=>[s,...frame.world([frame.length/2+s-200,-1.1,9.8])]
  const service=metroService({week:date,stations,directions:[{
    id:0,limits:[[0,80]],points:[track(0),track(1000)],
    stops:stations.map(({id},i)=>({station:id,code:id,stopId:id,s:200+600*i,side:'left'})),
    trips:[43200,43380].map(time=>({id:String(time),date,line:'M1',fi:'Espoonlahti',sv:'Esboviken',
      departures:[time,time+90],arrivals:[time,time+90]})),
  }]})
  const island=platformModels([station],'light',false,[station],new Map([[room.station,[]]]))
  const j=new MetroJourney(service,island.obstacles,undefined,new Map([[room.station,room.walk]]))
  j.start({mode:'ride',direction:0,index:0,time:43200})
  assert.ok(alight(j))
  const p=j.person,door={...p}
  room.update(p,j.clock)
  assert.ok(room.group.visible)
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  function walk(x:number,z:number){
    const steps=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=steps;i>0;i--){
      assert.ok(j.move(p,(x-p.x)/i,(z-p.z)/i),JSON.stringify({p,x,z}))
      j.advance(1/hz,{})
    }
  }
  function approach(u:number,v:number){
    const {x,z}=room.group.localToWorld(new Vector3(u,0,v))
    walk(x,z)
  }
  function ride(level:number){
    approach(22.4,4.6)
    assert.ok(j.lift(true)?.handled)
    for(let i=0;i<23*hz;i++)j.advance(1/hz,{})
    assert.equal(p.y,level)
  }
  approach(-4,6)
  approach(-4,4.6)
  ride(hall)
  approach(26,4.6)
  assert.equal(j.canBoard(),false)
  ride(platform)
  approach(-4,4.6)
  approach(-4,6)
  walk(door.x,door.z)
  j.advance(43380-8-j.clock,{})
  assert.ok(j.board())
  assert.equal(j.train!.run.trip.id,'43380')
  island.dispose()
  room.dispose()
})

test('Kivenlahti without a mapped room keeps the east screen closed',()=>{
  const island=platformModels([station],'light')
  island.group.updateMatrixWorld(true)
  const {world,length}=stationFrame(station)
  for(const v of [-5,4.6]){
    const origin=new Vector3(...world([length-.5,1.32,v]))
    const dir=new Vector3(...world([length,1.32,v])).sub(origin).normalize()
    assert.ok(new Raycaster(origin,dir,0,.7).intersectObject(island.group,true)[0])
  }
  island.dispose()
})

test('Kivenlahti rejects missing, stale, steep and obstructed approaches',async()=>{
  const tile=streetFixture(),reference=kivenlahtiAccess(station,'light')
  async function closed(input:Tile|undefined,reason:RegExp){
    const fit=await fitKivenlahtiStreet(station,'light','kiven-test',input)
    assert.equal(fit.open,false)
    assert.match(fit.reason,reason)
    const p=reference.streetPoint(-.45),[x,,z]=reference.streetPoint(-.15)
    assert.equal(fit.room.walk.contact.floor(p,x,z),undefined)
    assert.equal(fit.room.walk.contact.interaction!(p),undefined)
    assert.equal(fit.room.crossing(),undefined)
    fit.room.dispose()
  }
  await closed(undefined,/Missing/)
  await closed({...tile,buildings:[]},/alignment/)
  const owner=tile.buildings[0],tri=owner.tri.slice()
  await closed({...tile,buildings:[owner]},/canopy/)
  const awning=tile.buildings[1],stale=awning.tri.slice()
  stale[0]+=20
  await closed({...tile,buildings:[owner,{...awning,tri:stale}]},/canopy revision/)
  tri[0]+=20
  await closed({...tile,buildings:[{...owner,tri},awning]},/revision/)
  await closed({...tile,h:tile.h.map(()=>1100)},/level/)
  const [u,,v]=reference.streetPoint(1,6)
  await closed({...tile,walls:[...tile.walls!,['fence',[[[u,v],[u+1,v],[u,v+1]]]]]},/canopy/)
  const [x,,z]=reference.streetPoint(6)
  await closed({...tile,walls:[...tile.walls!,['fence',[[[x,z],[x+1,z],[x,z+1]]]]]},/Blocked/)
  const roof=new Int16Array([[x,z],[x+1,z],[x,z+1]].flatMap(([a,b])=>
    [Math.round((a+17184)*100),1210,Math.round((b-1632)*100)]))
  await closed({...tile,buildings:[...tile.buildings,{id:'roof',rings:[],tri:roof}]},/Obstructed/)
  reference.dispose()
})

test('Kivenlahti glazing, lintels and vestibule returns stop the body on both sides',async()=>{
  const raw=city?packedTile():streetFixture()
  const fit=await fitKivenlahtiStreet(station,'light','kiven-test',raw)
  assert.ok(fit.open,fit.reason)
  const {room,door,tile}=fit
  const streets=new StreetPortals([door],new Set([station.id]),new Set([door.surfaceKey]))
  room.group.updateMatrixWorld(true)
  const [x,,z]=door.threshold.point
  assert.ok(Math.hypot(x+17145.859,z-1622.346)<.01)
  const [a,,b]=door.streetStart!
  assert.ok(Math.hypot(a+17157.24,b-1635.731)<.02)
  assert.equal(streets.surface(a,b,platform),undefined)
  assert.equal(streets.surface(a,b,middle),undefined)
  for(const lateral of [-8,8]){
    const [u,y,v]=room.streetPoint(1,lateral)
    assert.ok(Math.abs((streets.surface(u,v,y)?.y??NaN)-y)<1e-8)
    assert.equal(streets.surface(u,v,middle),undefined)
  }
  assert.ok(door.terrainCut(-17280,1536,192))
  assert.equal(door.terrainCut(0,0,192),'')
  assert.deepEqual(tile.buildings,raw.buildings.filter(b=>b.id!=='bw1125017139'))
  assert.deepEqual(tile.walls,raw.walls!.filter(([id])=>id!=='bw1125017139'))
  assert.ok(nativeGround(raw).surface(x,z).blocked)
  for(const level of [middle,platform,hall+.4]){
    const [x,,z]=room.streetPoint(.1),[u,,v]=room.streetPoint(-.1)
    const from:Point=[x,level,z]
    assert.equal(door.contact.floor(from,u,v),undefined)
    assert.equal(streets.crossing(from,{x:u,y:level,z:v,bearing:0,pitch:0},true,station.id),undefined)
  }
  for(const d of [0,-2.5])for(const side of [-1,1]){
    for(const l of [-2,-1,0,1,2]){
      const p=room.streetPoint(d+side*.5,l),q=room.streetPoint(d-side*.5,l)
      assert.equal(door.contact.obstructed(p,q),Math.abs(l)>1.5)
      for(const h of [.15,1.3,2.1,2.8]){
        const origin=new Vector3(...p),target=new Vector3(...q)
        origin.y=target.y=hall+h
        const ray=new Raycaster(origin,target.sub(origin).normalize(),0,1)
        assert.equal(!!ray.intersectObject(room.group,true).length,Math.abs(l)>1.5||h>2.55)
      }
    }
    assert.ok(door.contact.obstructed(room.streetPoint(d+.45,side*1.6),room.streetPoint(d-.45,side*.9)))
    assert.ok(door.contact.obstructed(room.streetPoint(-1,side*2.7),room.streetPoint(-1,side*3.7)))
  }
  room.dispose()
})

const supplements=process.env.KIVEN_SUPPLEMENTS
test('Monday M1 arrival, through lift and opposite-side departure',{skip:!supplements},async()=>{
  const {data}=geometry([])
  const bytes=(name:string)=>new Uint8Array(readFileSync(join(supplements!,name))).buffer
  const west=await westernTracks(data,bytes('matin-rebuilt22.json'),bytes('kiven-rebuilt22.json'))
  const service=metroService({...data,...west})
  const [terminal]=west.stations
  assert.deepEqual(terminal,station)
  for(const hz of [15,60]){
    const room=kivenlahtiRoom(west.stations,'light'),origin=espoonlahtiRoom(west.stations,'light')
    const island=platformModels([terminal],'light',false,[terminal],new Map([[terminal.id,[]]]))
    const bore=createBores(west.directions,west.stations,hz===15?'light':'high')
    bore.update(room.group.position.clone().setY(platform))
    bore.group.updateMatrixWorld(true)
    const ray=new Raycaster()
    const bank=banks[0]
    for(let i=1;i<=40;i++){
      const u=i*.25,y=bank.y+escalatorHeight(u,bank.run,bank.rise)
      const point=(v:number)=>room.group.localToWorld(new Vector3(u,y+.45,v))
      const origin=point(bank.v-1.8)
      ray.set(origin,point(bank.v-2.9).sub(origin).normalize())
      ray.far=1.09
      const hit=ray.intersectObject(bore.group,true)[0]
      assert.ok(!hit,JSON.stringify({u,liner:hit?.point}))
    }
    const groups=[bore.group,island.group,room.group]
    for(const group of groups)group.updateMatrixWorld(true)
    for(const dir of [0,1]){
      const route=service.routes[dir],stop=route.stops.find(s=>s.station===terminal.id)!
      for(let i=-65;i<=65;i++){
        const {x,y,z,tx,tz}=route.pose(stop.s+i)
        for(const side of [-1,1]){
          ray.set(new Vector3(x,y+2.25,z),new Vector3(-tz*side,0,tx*side))
          ray.far=1.62
          for(const group of groups){
            assert.ok(!ray.intersectObject(group,true).length,JSON.stringify({dir,i,side}))
          }
        }
      }
    }
    bore.dispose()
    const walks=new Map([room,origin].map(r=>[r.station,r.walk]))
    const j=new MetroJourney(service,island.obstacles,undefined,walks)
    j.start({mode:'ride',direction:1,index:service.routes[1].stops.length-2,time:43200,line:'M1'})
    const inbound=j.train!.run
    function advance(seconds:number){
      for(let i=0;i<seconds*hz;i++)j.advance(1/hz,{})
    }
    advance(inbound.calls.at(-1)!.arrive+2-j.clock)
    assert.equal(j.station.id,terminal.id)
    assert.ok(j.alight())
    advance(4)
    assert.ok(j.walking)
    assert.equal(j.nearerTrack(),1)
    assert.equal(j.canBoard(),false)
    const p=j.person
    function walk({x,z}:Vector3){
      for(let i=Math.ceil(Math.hypot(p.x-x,p.z-z)*hz/1.65);i>0;i--){
        assert.ok(j.move(p,(x-p.x)/i,(z-p.z)/i),JSON.stringify({p,x,z}))
        j.advance(1/hz,{})
      }
    }
    const go=(u:number,v:number)=>walk(room.group.localToWorld(new Vector3(u,0,v)))
    go(-5,-6)
    const v=cars[hz===15?0:1]
    go(-5,v)
    for(const level of [hall,platform]){
      go(22.4,v)
      assert.ok(j.lift(true)?.handled)
      advance(23)
      assert.equal(p.y,level)
      go(level===hall?26:-5,v)
    }
    const next=j.next(0)!,route=service.routes[0],stop=route.stops[0],stock=stockGeometry(next.run.stock)
    const door=m300DoorFrame(route,stop.s,stock.doors.length-1,stop.side,1,stock)!
    walk(door.sill.clone().addScaledVector(door.out,1.12))
    assert.ok(j.wait(0))
    assert.ok(j.board())
    advance(4)
    assert.equal(j.train!.run,next.run)
    assert.equal(j.direction,0)
    assert.equal(next.run.trip.line,'M1')
    island.dispose()
    room.dispose()
    origin.dispose()
  }
})

test('Kivenlahti registers A only after the local street fits',async()=>{
  const terminal=structuredClone(station)
  const tile=city?packedTile():streetFixture(),suppressed=new Set<string>()
  const ground=new Ground({cells:[tile.key],sea:0,materials:['ground']},{bridges:[],platforms:[],crossings:[]})
  const site={stations:[terminal],quality:'light' as const,ground,suppressed}
  const closed=await open({...site,reader:{read:async()=>{throw Error('Missing tile')}}})
  assert.equal(closed.points.length,0)
  assert.equal(terminal.entrances.length,0)
  assert.equal(suppressed.size,0)
  closed.dispose()
  const room=await open({...site,reader:{read:async()=>tile}})
  if(city){
    for(let i=-91;i<=-89;i++)for(let k=7;k<=9;k++){
      if(i===-90&&k===8)continue
      const tile=packedTile(i+'_'+k)
      assert.equal(await room.street.fitTile!(tile),tile)
      assert.ok(!tile.walls?.some(([id])=>id==='bw1125017139'))
    }
  }
  assert.ok(sea([terminal]).includes('vSurface'))
  assert.deepEqual([...suppressed],['bw925828083'])
  assert.deepEqual(terminal.entrances.map(d=>d.id),[room.points[0].entrance])
  const {point:[x,y,z],outward}=(await fitKivenlahtiStreet(station,'light','15-0',tile)).door!.threshold
  for(const inward of [true,false]){
    const d=inward?.08:-.08,dx=d*Math.sin(outward),dz=-d*Math.cos(outward)
    const from:Point=[x+dx,y,z+dz],to={x:x-dx,y,z:z-dz,bearing:0,pitch:0}
    assert.equal(room.crossing(from,to,inward)?.id,room.points[0].entrance)
    assert.equal(room.crossing(from,to,!inward),undefined)
    assert.ok(typeof ground.passageContact?.(from,to.x,to.z)==='number')
  }
  room.dispose()
  assert.equal(suppressed.size,0)
})
