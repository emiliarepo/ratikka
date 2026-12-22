import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Group,Scene} from 'three'
import {section} from '../web/town/bridges/index.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {activateReleasedEast,decodeEastAsset,eastAccess,verifyEastInventory} from '../web/stations/metro/admission/contract.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {easternAccessScene} from '../web/stations/metro/admission/scene.js'
import {easternRooms} from '../web/stations/metro/admission/rooms.js'
import {publishedEastDock} from '../web/stations/metro/admission/dock-study.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'
import {stockGeometry,type MetroStock} from '../web/vehicles/metro-stock.js'
import type {Plan} from '../web/stations/parts/access/passage.js'
import {HERTSI,type AccessRoute} from '../web/stations/metro/admission/geometry.js'
import {fitEastTile} from '../web/stations/metro/admission/masks.js'
import {releasedMetroFiles} from '../web/stations/metro/admission/release.js'
import {prepareSourceHertsiWalk} from '../web/stations/metro/admission/local-hertsi-walk.js'
import {HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,HERTSI_PORTALS,hertsiLocal,hertsiWorld} from '../web/stations/metro/hertsi/survey.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

import {approach,geometry,geometryDir,walkingNetwork,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {joinStationContact} from '../web/stations/parts/access/street-portal.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {hertsiFloor,hertsiRawFoot} from '../web/stations/metro/admission/hertsi-ground.js'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {hertsiPublicLabel,hertsiRoute} from '../web/stations/metro/hertsi/access.js'
import {createHerttoniemiStudy} from '../web/stations/metro/hertsi/model.js'

const archive=process.env.RATIKKA_METRO_PRIVATE_PACK
const names=Object.values(HERTSI_PORTALS)
type Pose={x:number;y:number;z:number;bearing:number;pitch:number}
const xyz=(p:Pose):Point=>[p.x,p.y,p.z]
const yaw=.697,pitch=-.306
const pose=([x,y,z]:Point):Pose=>({x,y,z,bearing:yaw,pitch})
function offset(r:AccessRoute,s:number,d=0,dy=0):Point{
  const u=Math.sin(r.outward),v=Math.cos(r.outward),[x,y,z]=r.street
  return [x+s*u+d*v,y+dy,z-s*v+d*u]
}
function stubDom(){
  const doc={getElementById(){return new globalThis.HTMLElement()},
    createElement:()=>({getContext:()=>new Proxy({},{get:(_t,k)=>
      ['createLinearGradient','createRadialGradient'].includes(String(k))?()=>({addColorStop(){}}):
      k==='measureText'?()=>({width:20}):k==='getImageData'?(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):()=>{}})})}
  const env={location:{hostname:'127.0.0.1',pathname:'/',search:'',hash:''},HTMLElement:class{},document:doc}
  const callbacks=Object.entries(env).map(([k,v])=>{
    const old=Object.getOwnPropertyDescriptor(globalThis,k)
    Object.defineProperty(globalThis,k,{configurable:true,value:v})
    return ()=>old?Object.defineProperty(globalThis,k,old):Reflect.deleteProperty(globalThis,k)
  })
  return ()=>{for(const restore of callbacks.reverse())restore()}
}
async function fixture(quality:'high'|'light'){
  assert(archive)
  const read=(name:string)=>readFileSync(join(archive,name==='release.json'?name:'city/'+name))
  const revision=createHash('sha256').update(read('release.json')).digest('hex')
  const source=JSON.parse(String(read('metro-world.rc'))).core.appSourceSha256
  const files=await releasedMetroFiles(revision,source,async n=>Uint8Array.from(read(n)).buffer)
  assert(files)
  const data=await activateReleasedEast(files), scene=new Scene(), landmarks=new Group()
  landmarks.name='landmarks'
  const ground=new Ground(files.city,await decodeEastAsset(await files.checked('paths.rc')),section)
  for(const id of ['23_-15','24_-15']){
    const tile=hydrate(await decodeEastAsset(await files.checked('tiles/'+id+'.rc')))
    ground.tiles.set(id,fitEastTile(tile,data))
  }
  const restore=stubDom()
  const east=(()=>{try{return eastAccess(data)!.scene(quality)}finally{restore()}})()
  scene.add(landmarks);landmarks.add(east.group);ground.eastAccess=east.street
  const binder=await prepareSourceHertsiWalk(files,data,scene)
  const mounted=binder.mounted(data,east,ground,scene,landmarks)
  assert(mounted)
  return {files,data,scene,landmarks,ground,east,binder,mounted}
}
function foot(f:Awaited<ReturnType<typeof fixture>>,q:Point):Point{
  const h=f.ground.surface(q[0],q[2],q[1])
  assert(!h.missing&&!h.blocked&&h.kind!=='water')
  return [q[0],h.y,q[2]]
}
test('exact archive, original contact, active Stage and four finite directions fail closed',{skip:!archive},async()=>{
  const f=await fixture('high'),{files,data,scene,landmarks,east,binder,mounted}=f
  try{
    assert.deepEqual(mounted.leaves.map(l=>l.route.id),names.map(e=>e.id))
    await assert.rejects(prepareSourceHertsiWalk({...files,revision:'bad'},data,scene),/archive changed/)
    await assert.rejects(prepareSourceHertsiWalk({...files,hashMap:{...files.hashMap,'tiles/24_-15.rc':'bad'}},data,scene),/archive changed/)
    await assert.rejects(prepareSourceHertsiWalk({...files,async checked(n:string){
      return n==='tiles/24_-15.rc'?new Uint8Array([1]).buffer:files.checked(n)
    }},data,scene),/tile changed/)
    assert.equal(binder.mounted({...data},east,f.ground,scene,landmarks),undefined)
    assert.equal(binder.mounted(data,east,f.ground,new Scene(),landmarks),undefined)
    for(const owner of mounted.leaves){
      const r=owner.route,other=mounted.leaves.find(o=>o!==owner)!
      for(const side of [-.31,0,.31]){
        const outside=foot(f,offset(r,.02,side)),inside=foot(f,offset(r,-.02,side)),before=foot(f,offset(r,.65,side)),
          after=foot(f,offset(r,.69,side))
        assert.equal(mounted.crossed(outside,inside),owner,r.key)
        assert.equal(mounted.crossed(outside,foot(f,offset(r,.001,side))),undefined)
        assert.equal(mounted.crossed(inside,outside),undefined)
        assert.equal(owner.returns(before,after),true,r.key)
        assert.equal(owner.returns(before,foot(f,offset(r,.669,side))),false)
        assert.equal(owner.returns(after,before),false)
        assert.equal(other.returns(before,after),false)
        assert.equal(owner.returns(outside,foot(f,offset(r,.085,side))),false)
        assert.equal(owner.returns([before[0],before[1]-3,before[2]],[after[0],after[1]-3,after[2]]),false)
      }
      assert.equal(mounted.crossed(offset(r,.02,.48),offset(r,-.02,.48)),undefined)
      assert.equal(mounted.crossed(offset(r,.02,0,-3),offset(r,-.02,0,-3)),undefined)
      assert.equal(mounted.crossed(offset(r,2.4),offset(r,-.05)),undefined)
    }
    const r=mounted.leaves[0].route,a=foot(f,offset(r,.02)),b=foot(f,offset(r,-.02))
    const tile=f.ground.tiles.get('24_-15')!;f.ground.tiles.delete('24_-15')
    assert.equal(mounted.crossed(a,b),undefined)
    f.ground.tiles.set(tile.key,tile)
    new Group().add(east.hertsiArtwork!)
    assert.equal(binder.mounted(data,east,f.ground,scene,landmarks),undefined)
    assert.equal(mounted.crossed(a,b),undefined)
    assert(!mounted.leaves[0].platform(r.landing))
    east.group.add(east.hertsiArtwork!)
  }finally{east.dispose()}
})

test('HSL lettering follows the street faces while both packed directions retain their sill IDs',()=>{
  assert.equal(hertsiPublicLabel('n418089230'),'B')
  assert.equal(hertsiPublicLabel('n418089231'),'A')
  for(const id of ['n11665735058','n11665735059'])assert.equal(hertsiPublicLabel(id),'C')
  assert.equal(hertsiPublicLabel('n418089232'),undefined)
})

test('A and B have screened light wells above a continuous platform at both ends of the hall',t=>{
  const art=withStationCanvas(()=>createHerttoniemiStudy('high','all',undefined,true))
  t.after(()=>art.dispose())
  const probe=eastMeshProbe(art.group,art.dynamic)
  const {hall,platform}=HERTSI_LEVELS
  const at=(x:number,y:number)=>hertsiWorld([x,y,3.83])
  const floor=(p:Point)=>probe.contact(p,p[0],p[2])
  for(const [inside,beyond,well] of [[-16,-16.55,-20],[9.4,10.05,16]]){
    assert.ok(Math.abs(floor(at(inside,hall))!-hall)<.001)
    assert.equal(floor(at(well,hall)),undefined)
    assert.ok(probe.body(at(inside,hall),at(beyond,hall)))
    assert.ok(!probe.body(at(inside,platform),at(beyond,platform)))
    assert.ok(Math.abs(floor(at(well,platform))!-platform)<.001)
  }
})

test('all four doors, both lift calls, both stair banks and moving belts support off-centre return walks',
  {skip:!geometryDir},t=>{
  const {ground,sha}=geometry(['24_-15'])
  assert.equal(sha('tiles/24_-15.rc'),'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f')
  const restore=stubDom()
  const art=(()=>{try{return createHerttoniemiStudy('light','all',undefined,true)}finally{restore()}})()
  t.after(()=>art.dispose())
  const probe=eastMeshProbe(art.group,art.dynamic)
  function start(name:keyof typeof HERTSI_PORTALS,d:number){
    const route=hertsiRoute(name,0),raw=hertsiRawFoot(route,ground)
    const contact=joinStationContact(art.contact,{floor:(from,x,z)=>hertsiFloor(probe,from,x,z,raw),obstructed:probe.body})
    const walk=new StationWalkSurface(contact,{x:0,z:0})
    const initial=offset(route,1.12,d)
    const p=pose([initial[0],ground.surface(initial[0],initial[2],initial[1]).y,initial[2]])
    function go(x:number,z:number){
      const [u,,v]=hertsiWorld([x,0,z])
      for(let n=Math.ceil(Math.hypot(u-p.x,v-p.z)/.103);n;n--){
        const y=p.y
        assert.ok(walk.move(p,(u-p.x)/n,(v-p.z)/n),name+' stopped '+hertsiLocal(xyz(p))+' '+probe.debug())
        assert.ok(Math.abs(y-p.y)<.205)
      }
    }
    let clock=0
    function wait(frames:number){
      for(let i=0;i<frames;i++){
        art.update(clock+=1/15)
        const y=p.y
        walk.step(p,{},1/15)
        assert.ok(Math.abs(y-p.y)<.205)
      }
      assert.equal(p.bearing,yaw)
      assert.equal(p.pitch,pitch)
    }
    function lift(expect:number){
      const {x,z}=p
      const inside=contact.ownsFloor?.(xyz(p))
      assert.equal(contact.interaction?.(xyz(p),true)?.handled,true)
      assert.ok(!contact.interaction?.(xyz(p),true)?.handled)
      wait(52)
      if(inside){
        assert.ok(p.y>7.5&&p.y<11.15)
        assert.equal(contact.canSave?.(xyz(p)),false)
      }else assert.ok(Math.abs(p.y-expect)<.01)
      wait(59)
      assert.deepEqual([p.x,p.z],[x,z])
      assert.ok(Math.abs(p.y-expect)<.01)
    }
    const [u,,v]=hertsiLocal(offset(route,-.31,d))
    go(u,v)
    function finish(){
      go(u,v)
      const [x,,z]=hertsiLocal(initial)
      go(x,z)
      assert.ok(Math.abs(ground.surface(p.x,p.z,p.y).y-p.y)<.01)
    }
    return {go,finish,wait,lift,p,route}
  }
  for(const key of ['A','B','C1','C2'] as const){
    const {go,route,p,finish}=start(key,.18)
    const chain=route.legs[0].slice(1).map(hertsiLocal)
    for(const [x,,z] of chain)go(x+.14,z-.087)
    assert.ok(Math.abs(p.y-6.9)<.01)
    for(const [x,,z] of chain.reverse())go(x+.14,z-.087)
    finish()
  }
  for(const key of ['A','C2'] as const){
    const {go,finish,lift}=start(key,-.15)
    const ab=key==='A'
    const shaft=ab?HERTSI_LIFTS.AB:HERTSI_LIFTS.C
    const lobby=()=>ab?go(-5.65,-.04):go(-111.58,.36)
    const car=()=>go(shaft.x,shaft.z-.14)
    const turn=()=>ab?go(-6.34,5.6):go(-111.79,-2.46)
    const checkVacant=(height:number)=>{
      for(const dx of [-.38,0,.38])for(const dz of [-.38,0,.38]){
        const q=hertsiWorld([shaft.x+dx,height,shaft.z+dz])
        assert.equal(probe.renderedFloor(q,q[0],q[2]),undefined,'Floor inside empty shaft '+shaft.id)
      }
    }
    turn();lobby();lift(11.78)
    checkVacant(HERTSI_LEVELS.platform)
    car();lift(6.9)
    checkVacant(HERTSI_LEVELS.hall)
    if(ab)go(-1.22,-.13)
    else go(-95,.36)
    car();lift(11.78)
    lobby();turn();finish()
  }
  const {go,p,wait,finish}=start('B',-.18)
  go(-.21,-5.62);go(-.21,.77);go(10.5,.77)
  assert.ok(Math.abs(p.y-6.9)<.01)
  go(-.21,.77);go(-.21,-.54);go(1.19,-.54)
  wait(265)
  assert.ok(p.y<6.92)
  go(10.4,-.54);go(10.4,3.3);go(-16.65,3.3);go(-16.65,1.24);go(-15.06,1.24)
  wait(265)
  assert.ok(p.y>11.76)
  go(-6.34,1.24);go(-6.34,-5.62);go(-.21,-5.62);finish()
})

test('the public island ends at a barrier between the two track openings',()=>{
  const art=withStationCanvas(()=>createHerttoniemiStudy('light','all',undefined,true))
  try{
    const probe=eastMeshProbe(art.group,art.dynamic)
    const {west,east}=HERTSI_PLATFORM_ART,{platform}=HERTSI_LEVELS
    for(const [edge,dir] of [[west,-1],[east,1]]){
      const cross=(z:number)=>probe.body(hertsiWorld([edge-dir*1.6,platform,z]),hertsiWorld([edge+dir*.2,platform,z]))
      for(const z of [-3.6,.38,4.14])assert.ok(cross(z),'Open platform end at '+[edge,z])
      for(const z of [-6.35,7.36])assert.ok(!cross(z),'Rail opening obstructed at '+[edge,z])
    }
  }finally{art.dispose()}
})

test('all four Herttoniemi thresholds reach M300 doors and both halls serve mixed stock on either track',{skip:!geometryDir},async t=>{
  const world=geometry(['24_-15'])
  const routes=verifyEastInventory(world.data,eastRoutes(true)).filter(r=>r.station===HERTSI)
  const {fit}=await publishedEastDock()
  const atlas=withStationCanvas(()=>easternAccessScene('high',fit,true,true))
  t.after(()=>atlas.dispose())
  const network=easternRooms(atlas,world.ground,routes)
  const start=walkingNetwork(world,atlas.obstacles,network.rooms,{
    crossing:(from,p,entering,id)=>network.crossing(from,xyz(p),entering,id),
  },atlas.platform)
  assert.deepEqual(network.gates.map(g=>g.label).sort(),['A','B','C','C'])
  const plan=([x,,z]:Point):Plan=>[x,z]
  const at=(x:number,z:number)=>plan(hertsiWorld([x,0,z]))
  function roundTrip(gate:typeof network.gates[number],d:0|1,stock:MetroStock){
    const c=gate.label==='C',off=d?.24:-.24
    const route=world.service.routes[d],index=route.stations.findIndex(s=>s.id===HERTSI)
    const run=route.runs.find(r=>r.stock===stock&&r.calls[index].depart>=25440)
    assert.ok(run)
    const call=run.calls[index]
    const w=start(gate,off,d,1.3,call.arrive-56)
    const path=[approach(gate.threshold,-.41,off),...gate.route.legs[0].slice(2).map(p=>{
      const [x,,z]=hertsiLocal(p)
      return at(x+.09,z+.43*off)
    })]
    const aisle=c?-89.68:-18.75
    path.push(at(aisle,c?.47:-.73),at(aisle,d?-3.37:3.58))
    w.walk(path.slice(0,2))
    const hall={...w.person}
    w.resume()
    assert.deepEqual(w.person,hall)
    w.walk(path.slice(2))
    const island={...w.person}
    const j=w.resume()
    assert.deepEqual(w.person,island)
    const stop=route.stops[index],train=stockGeometry(stock)
    const slot=c===(d===0)?1:train.doors.length-2
    const frame=m300DoorFrame(route,stop.s,slot,stop.side,1,train)!
    const out=(dist:number):Plan=>[frame.sill.x+frame.out.x*dist,frame.sill.z+frame.out.z*dist]
    w.go(out(1.95))
    w.go(out(1.13))
    assert.ok(Math.abs(w.person.y-6.9)<.02)
    while(j.clock<(call.arrive+call.depart)/2)w.step()
    assert.ok(j.canBoard())
    const {bearing,pitch}=w.person
    const forward=-frame.out.x*Math.sin(bearing)+frame.out.z*Math.cos(bearing)
    const right=-frame.out.x*Math.cos(bearing)-frame.out.z*Math.sin(bearing)
    for(let i=0;i<60&&j.walking;i++)w.step({forward,right})
    assert.equal(j.train?.run.id,run.id)
    assert.equal(j.direction,d)
    for(let i=0;i<120&&!j.canAlight();i++)w.step()
    assert.ok(j.canAlight()&&j.rider&&Math.abs(j.rider.x)<1.6)
    for(let i=0;i<160&&!j.walking;i++)w.step({forward:-forward,right:-right})
    assert.ok(j.walking)
    const [exitX,exitZ]=out(1.12)
    assert.ok(Math.hypot(w.person.x-exitX,w.person.z-exitZ)<.24)
    assert.ok(Math.abs(w.person.bearing-bearing)<.001)
    assert.equal(w.person.pitch,pitch)
    w.go(out(1.95))
    w.walk(path.reverse())
    w.go(approach(gate.threshold,1.4,off))
    assert.deepEqual(w.crossings,['in '+gate.label,'out '+gate.label])
  }
  for(const d of [0,1] as const){
    for(const gate of network.gates)roundTrip(gate,d,'M300')
    roundTrip(network.gates.find(g=>g.label==='A')!,d,'M100')
    roundTrip(network.gates.find(g=>g.label==='C')!,d,'M200')
  }
})
