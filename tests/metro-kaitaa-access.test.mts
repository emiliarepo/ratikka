import './fixtures/quick-rays.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {occupied} from '../web/town/buildings/walls.js'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {advanceWalkSupport,stationStep} from '../web/stations/parts/access/walk-surface.js'
import {fitKaitaaStreet,kaitaaAccess,kaitaaRoom} from '../web/stations/metro/kaitaa/access.js'
import {cars,hall,platform} from '../web/stations/metro/kaitaa/plan.js'
import {Batch,stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
import {pesInterior} from '../web/stations/parts/platforms/finnoo-kaitaa.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'

// Packed Kivenlahti service-week fixture, northeast edge at indices 1 and 2.
const station:Station={id:'2000108',fi:'Kaitaa',sv:'Kaitans',entrances:[],platform:[
  [-14215.1875,-14.7,2270.9795],[-14151.8951,-14.7,2206.9946],
  [-14162.704,-14.7,2196.3905],[-14225.9411,-14.7,2260.43]]}

const city=process.env.KIVEN_CITY
function packedTile(){
  return hydrate(JSON.parse(gunzipSync(readFileSync(join(city!,'tiles/-74_11.rc'))).toString()))
}

function streetFixture(reference:ReturnType<typeof kaitaaAccess>){
  const corner=(d:number,l:number):[number,number]=>{
    const [x,,z]=reference.streetPoint(d,l)
    return [x,z]
  }
  const owner='bw989146920'
  const tile:Tile={version:1,key:'-74_11',i:-74,k:11,x:-14208,z:2112,factor:1,dim:194,
    h:new Int16Array(193**2).fill(1012),ground:new Uint8Array(194**2),blocked:new Uint8Array(4657),
    edgePixels:null,props:[],plants:[],buildings:[{id:owner,rings:[],tri:new Int16Array(25*9)}],
    walls:[[owner,[[corner(-1,-3),corner(0,-3),corner(0,3),corner(-1,3)]]]]}
  return {tile,corner}
}

function nativeGround(tile:Tile){
  const ground=new Ground({cells:[tile.key],sea:0,materials:['ground']},{bridges:[],platforms:[],crossings:[]})
  ground.tiles.set(tile.key,tile)
  return ground
}

for(const hz of [15,60])test('Kaitaa A and both boarding sides at '+hz+' Hz',async()=>{
  const fit=city?await fitKaitaaStreet(station,'light','kaitaa-test',packedTile()):undefined
  if(fit&&!fit.open)assert.fail(fit.reason)
  const room=fit?.room??kaitaaAccess(station,'light'),{world,walk:{contact}}=room
  const scene=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  const art=new Batch(frame.world)
  pesInterior('kaitaa',{frame,solid,tiles,dots,boards:signs(station,[station]),block(){},bench(){}},
    0xcccccc,art,room.opening)
  const releases=[solid,tiles,dots,art].map(b=>b.finish(scene))
  scene.add(room.group)
  room.update(0)
  scene.updateMatrixWorld(true)
  const ray=new Raycaster()
  const door=fit?.door??room.portal('kaitaa-test')
  const streets=new StreetPortals([door],new Set([station.id]),new Set([door.surfaceKey]))
  const [x,y,z]=door.streetStart!
  assert.ok(Math.abs(y-10.148)<.02)
  assert.equal(door.threshold.point[1],10.433)
  assert.equal(platform,station.platform[1][1])
  assert.ok(Math.hypot(x+14132.846,z-2162.292)<.01)
  assert.ok(Math.abs(streets.surface(x,z,y)!.y-y)<1e-6)
  assert.equal(streets.surface(x,z,platform),undefined)
  const [a,,b]=door.threshold.point
  assert.ok(Math.hypot(a+14137.661,b-2164.509)<.01)
  assert.equal(door.contact,contact)
  let inside=false
  const ground=nativeGround(fit?.tile??streetFixture(room).tile)
  ground.passageSurface=streets
  ground.passageContact=(from,x,z)=>streets.pavement(from,x,z)
  const [sx,,sz]=room.streetPoint(7,-.103)
  const start=ground.surface(sx,sz)
  assert.ok(!start.blocked&&start.kind!=='metro-access')
  const p={x:sx,y:start.y,z:sz,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let ticks=0
  function clear(){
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
    const hit=streets.crossing(from,p,!inside,station.id)
    if(hit){
      assert.equal(hit,door)
      inside=!inside
    }
    if(++ticks%Math.ceil(hz/4)===0){
      clear()
      if(hit||!inside&&ground.surface(x,z,p.y).kind==='metro-access'){
        ray.set(new Vector3(p.x,p.y+1.6,p.z),new Vector3(0,-1,0))
        ray.far=1.62
        const floor=ray.intersectObject(scene,true)[0]
        assert.ok(floor&&Math.abs(floor.distance-1.6)<.02)
      }
    }
  }
  function walk(u:number,v:number){walkTo(world(u,0,v))}
  function walkTo([x,,z]:Point){
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(up:boolean){
    const v=up?1.75:-.05
    walk(up?-19.6:27,v)
    walk(up?-19.19:26.49,v)
    let steepest=0
    for(let i=0;i<90*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.ok(room.walk.contains(at()))
      assert.equal(drift.x>0,up)
      const y=p.y
      move(p.x+drift.x/hz,p.z+drift.z/hz)
      steepest=Math.max(steepest,Math.atan2(Math.abs(p.y-y)*hz,Math.hypot(drift.x,drift.z))*180/Math.PI)
    }
    assert.ok(Math.abs(steepest-30)<.1,`Kaitaa incline ${steepest}°`)
    assert.equal(p.y,up?hall:platform)
    walk(up?30:-20,v)
  }
  function island(){
    walk(-5.41,-5.36)
    walk(-5.26,4.97)
  }
  function lift(up:boolean,v:number){
    walk(up?9.35:12.85,v)
    function wait(){
      for(let i=0;i<14*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%hz===0)clear()
      }
    }
    if(contact.interaction!(at(),true)?.handled)wait()
    walk(11.1,v)
    const back=world(up?12.12:10.08,p.y,v)
    assert.equal(stationStep(contact,p,back[0],back[2]),undefined,'opposite car face stays shut')
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.equal(p.y,up?hall:platform)
    walk(up?14:-5.33,v)
  }
  for(const v of cars){
    const [x,,z]=world(12.2,hall,v)
    assert.equal(stationStep(contact,{...p,y:hall,x:world(12.3,hall,v)[0],z:world(12.3,hall,v)[2]},x,z),undefined,
      'a car waiting at M leaves its upper landing shut')
  }
  for(const l of [-2,2]){
    const [a,,b]=room.streetPoint(.04,l)
    assert.equal(streets.pavement(room.streetPoint(.14,l),a,b),false)
    assert.equal(contact.floor(room.streetPoint(-.14,l),a,b),undefined)
  }
  walkTo(door.streetStart!)
  walkTo(room.streetPoint(-.6))
  assert.ok(inside)
  walk(35,-12)
  walk(31.94,-5.25)
  walk(30,-.05)
  ride(false)
  walk(-20,-5.36)
  island()
  walk(-20,4.97)
  walk(-20,1.75)
  ride(true)
  walk(31.94,-5.25)
  for(const v of cars){
    walk(19,-3.85)
    walk(14,v)
    lift(false,v)
    island()
    walk(-5.33,v)
    lift(true,v)
    walk(19,-3.85)
    walk(31.94,-5.25)
  }
  walk(35,-12)
  walkTo(room.streetPoint(-.6))
  assert.ok(inside)
  walkTo(door.streetStart!)
  assert.equal(inside,false)
  assert.ok(Math.abs(p.y-y)<1e-6)
  walkTo([sx,start.y,sz])
  assert.ok(Math.abs(p.y-start.y)<.001)
  assert.equal(inside,false)
  const blocked=(u:number,y:number,v:number)=>{
    const [x,,z]=world(u,y,v)
    assert.equal(contact.floor(world(u-.1,y,v),x,z),undefined)
  }
  assert.ok(room.walk.contains(world(-15,platform,.85)))
  blocked(-15,platform,.85)
  blocked(-.1,platform,.85)
  for(const v of [-1.5,0,1.75,3]){
    const [x,,z]=world(-9,platform,v)
    assert.equal(contact.floor(world(-9,platform,v-.1),x,z),platform)
    ray.set(new Vector3(x,platform+.16,z),new Vector3(0,1,0))
    ray.far=1.88
    assert.equal(ray.intersectObject(scene,true).length,0)
  }
  blocked(5,hall,-3)
  blocked(29,hall,.85)
  blocked(36,hall,-9)
  blocked(14,platform,-3)
  blocked(14,platform,.85)
  const end=frame.world([1,1.5,0])
  ray.set(new Vector3(...end),new Vector3(...frame.world([0,1.5,0])).sub(new Vector3(...end)).normalize())
  ray.far=1.1
  assert.ok(ray.intersectObject(scene,true).length,'southwest remains closed')
  assert.deepEqual(station.entrances,[])
  room.dispose()
  for(const release of releases)release()
})

test('Kaitaa loopback closes the outer A doors without registering a street crossing',()=>{
  const room=kaitaaRoom([station],'light')
  const reference=kaitaaAccess(station,'light')
  const {contact}=room.walk
  for(const lateral of [-1,0,1]){
    const from=reference.streetPoint(-.4,lateral)
    const [x,,z]=reference.streetPoint(-.2,lateral)
    assert.ok(room.walk.contains(from))
    assert.equal(contact.interaction!(from),undefined)
    assert.equal(contact.floor(from,x,z),undefined)
    assert.equal(reference.walk.contact.floor(from,x,z),hall)
  }
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  const [x,,z]=station.platform[1]
  room.update({x,z},0)
  assert.ok(room.group.visible)
  room.update({x:x+500,z},1)
  assert.ok(!room.group.visible)
  room.dispose()
  reference.dispose()
})

test('Kaitaa A rejects diagonal jamb cuts and wrong-level approaches',()=>{
  const room=kaitaaAccess(station,'light'),door=room.portal('kaitaa-test')
  const streets=new StreetPortals([door],new Set([station.id]),new Set([door.surfaceKey]))
  for(const s of [-1,1]){
    const from=room.streetPoint(.4,s*1.6),[x,,z]=room.streetPoint(-.4,s*.9)
    assert.equal(streets.pavement(from,x,z),false)
    assert.ok(door.contact.obstructed(from,[x,hall,z]))
    assert.ok(door.contact.obstructed([x,hall,z],from))
  }
  const [x,,z]=room.streetPoint(.05),[a,,b]=room.streetPoint(-.05)
  for(const y of [platform,hall-1,hall+1,NaN]){
    assert.equal(streets.surface(x,z,y),undefined)
    assert.equal(streets.crossing([x,y,z],{x:a,y,z:b,bearing:0,pitch:0},true),undefined)
    assert.equal(door.contact.floor([x,y,z],a,b),undefined)
  }
  room.group.updateMatrixWorld(true)
  for(const l of [-2,-1,0,1,2])for(const h of [.3,1.3,1.7,2.1,2.8]){
    const start=new Vector3(...room.streetPoint(1,l)),end=new Vector3(...room.streetPoint(-1,l))
    start.y=end.y=hall+h
    const ray=new Raycaster(start,end.sub(start).normalize(),0,2)
    assert.equal(!!ray.intersectObject(room.group,true).length,Math.abs(l)>1.5||h>2.55)
  }
  assert.equal(door.terrainCut(0,0,192),'')
  assert.ok(door.terrainCut(-14208,2112,192))
  room.dispose()
})

test('Kaitaa A falls back to the closed room on unsafe or stale tiles',async()=>{
  const reference=kaitaaAccess(station,'light')
  const {tile,corner}=streetFixture(reference)
  async function closed(input:Tile|undefined,reason:RegExp){
    const fit=await fitKaitaaStreet(station,'light','kaitaa-test',input)
    assert.equal(fit.open,false)
    assert.match(fit.reason,reason)
    const p=reference.streetPoint(-.4),[x,,z]=reference.streetPoint(-.2)
    assert.equal(fit.room.walk.contact.floor(p,x,z),undefined)
    assert.equal(fit.room.crossing(),undefined)
    assert.equal(fit.room.walk.contact.interaction!(p),undefined)
    fit.room.dispose()
  }
  await closed(undefined,/Missing/)
  await closed({...tile,h:new Int16Array(193**2).fill(1150)},/level/)
  await closed({...tile,walls:[...tile.walls!,['fence',[[corner(3,-1),corner(3,1),corner(3.1,1)]]]]},/Blocked/)
  const canopy=(y:number)=>new Int16Array([corner(2,-1),corner(2,1),corner(4,0)].flatMap(([x,z])=>
    [x-tile.x-96,y,z-tile.z-96].map(v=>Math.round(v*100))))
  const roof=(y:number)=>({...tile,buildings:[...tile.buildings,{id:'roof',rings:[],tri:canopy(y)}]})
  await closed(roof(12),/Obstructed/)
  await closed(roof(14),/revision changed/)
  await closed({...tile,buildings:[]},/alignment/)
  reference.dispose()
})

test('Kaitaa A crosses the packed pavement and opens only the doorway',{skip:!city},async()=>{
  const raw=packedTile()
  const ground=nativeGround(raw)
  const fit=await fitKaitaaStreet(station,'light','kaitaa-test',raw)
  assert.ok(fit.open,fit.reason)
  const {room,door,tile}=fit
  room.group.updateMatrixWorld(true)
  const streets=new StreetPortals([door],new Set([station.id]),new Set([door.surfaceKey]))
  const [a,,b]=door.threshold.point
  assert.ok(ground.surface(a,b).blocked)
  const [x,y,z]=door.streetStart!
  assert.ok(Math.abs(ground.surface(x,z).y-y)<.02)
  assert.deepEqual(tile.walls!.slice(0,raw.walls!.length),raw.walls)
  for(const [x,z] of [[-14125.85,2188.1],[-14147.745,2161.705],[-14150.36,2155.61]]){
    assert.ok(!occupied(raw,x,z)&&occupied(tile,x,z))
    const ray=new Raycaster(new Vector3(x,16,z),new Vector3(0,-1,0))
    const roof=ray.intersectObject(room.group,true)[0]?.point.y
    assert.ok(roof>ground.surface(x,z).y+2.1&&roof<ground.surface(x,z).y+3.6)
  }
  // The paths between the two north shelters and beside the east one.
  for(const [x,z] of [[-14149.12,2158.59],[-14124,2183],[-14132.85,2162.29]])
    assert.ok(!occupied(tile,x,z))
  const material=new MeshBasicMaterial({side:DoubleSide})
  function shell(tri:ArrayLike<number>){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(Float32Array.from(tri,
      (n,i)=>n*.01+(i%3===0?tile.x+96:i%3===2?tile.z+96:0)),3))
    return new Mesh(geometry,material)
  }
  const owner=raw.buildings.findIndex(o=>o.id==='bw989146920')
  for(const [i,o] of tile.buildings.entries())if(i!==owner)assert.equal(o,raw.buildings[i])
  assert.equal(tile.buildings[owner].rings,raw.buildings[owner].rings)
  const before=shell(raw.buildings[owner].tri),after=shell(tile.buildings[owner].renderTri!)
  for(const l of [-2,-1,0,1,2])for(const h of [.15,1.3,1.7,2.1,2.8]){
    const start=new Vector3(...room.streetPoint(1,l)),end=new Vector3(...room.streetPoint(-1,l))
    start.y=end.y=hall+h
    const ray=new Raycaster(start,end.sub(start).normalize(),0,2)
    assert.ok(ray.intersectObject(before).length)
    assert.equal(ray.intersectObject(after).length,0)
    assert.equal(!!ray.intersectObject(room.group,true).length,Math.abs(l)>1.5||h>2.55)
  }
  ground.tiles.set(tile.key,tile)
  ground.passageSurface=streets
  ground.passageContact=(from,x,z)=>streets.pavement(from,x,z)
  for(const hz of [15,60])for(const l of [-2,-1,0,1,2]){
    const [x,,z]=room.streetPoint(7,l)
    const native=ground.surface(x,z)
    assert.ok(!native.blocked&&native.kind!=='metro-access')
    const p={x,y:native.y,z,bearing:0,pitch:0}
    let inside=false,crossings=0
    function go(d:number){
      const [x,,z]=room.streetPoint(d,l)
      for(let n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65);n>0;n--){
        const from:Point=[p.x,p.y,p.z],dx=(x-p.x)/n,dz=(z-p.z)/n
        if(inside){
          const q=stationStep(door.contact,p,p.x+dx,p.z+dz)
          assert.ok(q)
          ;[p.x,p.y,p.z]=q
        }else if(!ground.move(p,dx,dz))return false
        assert.ok(Math.abs(p.y-from[1])<.08)
        if(streets.crossing(from,p,!inside,station.id)===door){inside=!inside;crossings++}
      }
      return true
    }
    if(Math.abs(l)>1.5){
      assert.ok(!go(-1))
      assert.equal(crossings,0)
      assert.ok(Math.hypot(p.x-x,p.z-z)>6)
    }else{
      assert.ok(go(-1)&&inside)
      assert.ok(go(7)&&!inside)
      assert.equal(crossings,2)
      assert.ok(Math.abs(p.y-native.y)<.001)
    }
  }
  before.geometry.dispose();after.geometry.dispose();material.dispose();room.dispose()
})

test('Kaitaa shows its own front only while the packed box is hidden',{skip:!process.env.KIVEN_CITY},async()=>{
  const {open}=await import('../web/stations/metro/kaitaa/access.js')
  const {Ground,hydrate}=await import('../web/town/ground/spatial.js')
  const {readFileSync}=await import('node:fs'),{gunzipSync}=await import('node:zlib')
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(process.env.KIVEN_CITY+'/tiles/-74_11.rc')).toString()))
  const ground=new Ground({cells:['-74_11'],sea:0,materials:[]},{bridges:[],platforms:[]})
  const stop:import('../web/stations/parts/platforms/frame.js').Station={id:'2000108',fi:'Kaitaa',sv:'Kaitans',entrances:[],platform:[
    [-14215.1875,-14.7,2270.9795],[-14151.8951,-14.7,2206.9946],[-14162.704,-14.7,2196.3905],[-14225.9411,-14.7,2260.43]]}
  const suppressed=new Set(['other'])
  const room=await open({stations:[stop],quality:'light',ground,suppressed,reader:{read:async()=>tile}})
  assert.equal(room.points.length,1)
  assert.deepEqual([...suppressed],['other','bw989146920'])
  room.dispose()
  assert.deepEqual([...suppressed],['other'])
})
