import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash,generateKeyPairSync,sign} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Group,Scene} from 'three'
import {section} from '../web/bridges/index.js'
import {Session} from '../web/core/session.js'
import {Ground,hydrate} from '../web/core/spatial.js'
import {stepWalker,type WalkInput} from '../web/core/stride.js'
import {MetroClient} from '../web/metro/client.js'
import type {MetroSave} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import {activateReleasedEast,decodeEastAsset,eastAccess,verifyEastInventory} from '../web/metro/east-access/contract.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {easternRooms} from '../web/metro/east-access/rooms.js'
import {publishedEastDock} from '../web/metro/east-access/dock-study.js'
import {m300DoorFrame} from '../web/metro/m300/geometry.js'
import {stockGeometry,type MetroStock} from '../web/metro/stock.js'
import type {Plan} from '../web/metro/access/passage.js'
import {doorwayOffsets,HERTSI,type AccessRoute} from '../web/metro/east-access/geometry.js'
import {fitEastTile} from '../web/metro/east-access/masks.js'
import {releasedEast,releasedMetroFiles,type MetroReleaseFiles} from '../web/metro/east-access/release.js'
import {prepareLocalHertsiWalk} from '../web/metro/access/local-hertsi-walk.js'
import {exactLocalCorridorStatement,localBaseCompanion,localBaseRevision,localCorridorPurpose,localCorridorRoles} from '../web/metro/access/signed-local-corridor.js'
import {HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,HERTSI_PORTALS,hertsiLocal,hertsiWorld} from '../web/metro/hertsi/survey.js'
import type {Point} from '../web/metro/stations/frame.js'
import type {Underground} from '../web/metro/world.js'

import {approach,geometry,geometryDir,walkingNetwork,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {joinStationContact} from '../web/metro/access/street-portal.js'
import {StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {hertsiFloor,hertsiRawFoot} from '../web/metro/east-access/hertsi-ground.js'
import {eastMeshProbe} from '../web/metro/east-access/mesh-probe.js'
import {hertsiPublicLabel,hertsiRoute} from '../web/metro/hertsi/access.js'
import {createHerttoniemiStudy} from '../web/metro/hertsi/model.js'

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
  const binder=await prepareLocalHertsiWalk(files,data,scene)
  const mounted=binder.mounted(data,east,ground,scene,landmarks)
  assert(mounted)
  return {files,data,scene,landmarks,ground,east,binder,mounted}
}
function foot(f:Awaited<ReturnType<typeof fixture>>,q:Point):Point{
  const h=f.ground.surface(q[0],q[2],q[1])
  assert(!h.missing&&!h.blocked&&h.kind!=='water')
  return [q[0],h.y,q[2]]
}
test('signed Herttoniemi walking role is distinct from render formation and absent on an old signed statement',async()=>{
  const walk='herttoniemi-original-a-b-c-pedestrian'
  const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex')
  const {publicKey,privateKey}=generateKeyPairSync('ed25519'),appSource='a'.repeat(64)
  assert.equal(localCorridorRoles.filter(r=>r===walk).length,1)
  assert(localCorridorRoles.includes('herttoniemi-exact-render-formation'))
  const key=publicKey.export({type:'spki',format:'der'}).toString('base64')
  for(const [roles,production,accepted] of [
    [localCorridorRoles,false,true],
    [localCorridorRoles.filter(r=>r!==walk),false,false],
    [localCorridorRoles,true,false],
  ] as const){
    // Canonical statement order; both variants are validly signed.
    const statement={appSource,baseCompanion:localBaseCompanion,baseRevision:localBaseRevision,productionApproved:production,roles}
    const signature=sign(null,Buffer.from(localCorridorPurpose+'\n'+JSON.stringify(statement)),privateKey).toString('base64')
    const bytes=new TextEncoder().encode(JSON.stringify({schema:localCorridorPurpose,publicationApproved:false,statement,signature}))
    const stamp:MetroReleaseFiles={appSource,revision:'b'.repeat(64),city:{},cityBytes:new ArrayBuffer(0),
      async checked(){throw Error('This statement test does not fetch archive roles')},hashMap:{'metro-world.rc':sha(bytes)}}
    assert.equal(await exactLocalCorridorStatement(stamp,bytes.buffer,key),accepted)
  }
})
test('exact archive, original contact, active Stage and four finite directions fail closed',{skip:!archive},async()=>{
  const f=await fixture('high'),{files,data,scene,landmarks,east,binder,mounted}=f
  try{
    assert.deepEqual(mounted.leaves.map(l=>l.route.id),names.map(e=>e.id))
    await assert.rejects(prepareLocalHertsiWalk({...files,revision:'bad'},data,scene),/archive changed/)
    await assert.rejects(prepareLocalHertsiWalk({...files,hashMap:{...files.hashMap,'tiles/24_-15.rc':'bad'}},data,scene),/archive changed/)
    await assert.rejects(prepareLocalHertsiWalk({...files,async checked(n:string){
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

for(const hz of [15,60]){
  test('ordinary open-world input A/B/C1/C2 at '+hz+' Hz retains pose, Stage contract and clocks',{skip:!archive},async t=>{
    const f=await fixture(hz===60?'high':'light'),{data,scene,landmarks,ground,east,mounted,binder}=f
    const restoreDom=stubDom()
    const dt=1/hz, localCorridor={hertsiWalk:binder,central(){return undefined},kala(){return undefined}}
    try{
      for(const leaf of mounted.leaves){
        const r=leaf.route, side=hz===60?.12:-.12
        const p=pose(foot(f,offset(r,1.50,side)))
        const time=317711.409, vel={x:0,z:0}, roads={clockCalls:0,seconds:0},
          take=Object.create(Session.prototype)
        const game:Session=Object.assign(take,{clock:time,mode:'walk',walker:p,velocity:vel,elapsed:0,
          refresh(){},advanceRoads(t:number){roads.clockCalls++;roads.seconds+=t},
          view:'walk'})
        const point={station:HERTSI,entrance:r.id,label:r.door,x:r.street[0],y:r.street[1],z:r.street[2]}
        const stage={scene,lens:{bird:false,free:false},camera:{position:{}},ctx:{night:0},game,localCorridor,
          city:{east,ground,layers:{landmarks}},
          sound:{resetSpeech(){},menu(){},context(){}},
          prepareEmergence(){assert.fail('must not prepare new scene')},emerge(){assert.fail('must not spawn a new scene')}}
        let input:WalkInput={},saves=0,kept=0,released=0,drawRequests=0,moves=0,maxStep=0
        const service=metroService(data)
        const forbidden=()=>assert.fail('unexpected fallback hall draw')
        const client=Object.assign(Object.create(MetroClient.prototype),{app:{stage,game,playing:true,hidden:false,
          input:{sample(){return input},clear(){assert.fail('ordinary walk must keep held input')}},
          settings:{quality:hz===60?1:0},score:{scene(){}},pages:{hide(){}},
          keepRegularCheckpoint(){kept++},save(){saves++},play(keep:boolean){assert(keep);released++}},
          entrances:{update(){}},sign:{},hud:{replaceChildren(){}},
          points:[point],eastRoutes:()=>eastAccess(data)!.routes,hall:{clear(){},draw:forbidden},
          mapLink(){},defaultService:service,data,marketHallOnly:[],
          update(){},resume(keep:boolean){assert(keep)},
        }) as MetroClient
        const sample=(q:Pose,to:Point,speed=1)=>{
          const dx=to[0]-q.x,dz=to[2]-q.z,len=Math.hypot(dx,dz),u=Math.sin(yaw),v=Math.cos(yaw)
          const m=speed*Math.min(1,len/(2.2*dt))/Math.max(len,.00001)
          return {forward:m*(dx*u-dz*v),right:m*(dx*v+dz*u)}
        }
        const move=(to:Point,present:()=>Pose,step:(n:number)=>void,done=()=>false,eps=.077)=>{
          for(let n=0;n<2700&&!done();n++){
            const from=xyz(present())
            if(Math.hypot(to[0]-from[0],to[2]-from[2])<eps)return
            input=sample(present(),to)
            step(n)
            const q=present(),d=Math.hypot(q.x-from[0],q.z-from[2])
            moves++;maxStep=Math.max(maxStep,d)
            assert.equal(q.bearing,yaw);assert.equal(q.pitch,pitch)
            assert(d<=2.2*dt+1e-6)
          }
          if(!done())assert.fail(r.key+' stalled at '+JSON.stringify(xyz(present()))+' targeting '+JSON.stringify(to))
        }
        client.surface()
        assert.equal(client.action('transfer'),false,'E may not enter the closest station')
        const index=service.routes[0].stations.findIndex(s=>s.id===HERTSI)
        client.begin({mode:'walk',time,direction:0,index,entrance:r.id})
        assert(!client.world,'a planner click cannot place the user inside a detached station')
        const unsupportedCold={mode:'walk',station:HERTSI} as MetroSave
        assert.equal(await client.prepareEastRestore(unsupportedCold),false)
        assert.equal(client.restore(unsupportedCold),false)
        move(offset(r,-.3,side),()=>p,()=>{
          stepWalker<Pose>(p,vel,input,dt,ground)
          assert(game.shareWalk(game.clock+dt));client.surface()
        },()=>!!client.world)
        assert(client.world,r.key+' original threshold entered')
        const w:Underground=client.world,j=w.journey
        assert.equal(w.east,undefined,'no detached station art instantiated')
        assert.equal(j.eastWalk?.shape,leaf.shape)
        assert.deepEqual(j.person,p);assert.deepEqual(j.walkVelocity,vel)
        assert.equal(j.clock,game.clock)
        let stagePose={...j.person}
        // Capture the actual runtime renderer contract without constructing
        // a renderer. The Stage callback here is a CPU-only session probe.
        w.render=(_display,_dt,_paused,keep,stageOwns)=>{
          assert(keep&&stageOwns);assert.equal(east.group.parent,landmarks)
          stagePose={...j.person};drawRequests++
          assert(game.shareWalk(j.clock,j.person,j.walkVelocity))
        }
        const run=(n:number)=>client.frame(n*100,dt)
        for(const q of r.legs[0].slice(1)){
          move(q,()=>j.person,run,()=>!j.eastWalk)
          if(!j.eastWalk)break
        }
        assert(!j.eastWalk&&leaf.platform(xyz(j.person)),r.key+' original island')
        const unchanged={pose:{...j.person},clock:j.clock}
        for(const key of ['wait','transfer','board','exits','metro-exit','reverse','east-lift']){
          assert(client.action(key))
          assert.deepEqual(j.person,unchanged.pose);assert.equal(j.clock,unchanged.clock)
        }
        assert.equal(client.save(),null)
        const chain=r.legs[0]
        // Keep walking on the island to the native return mouth. The
        // runtime picks up that real directional step, never a menu action.
        move(chain.at(-2)!,()=>j.person,run,()=>!!j.eastWalk)
        assert(j.eastWalk,r.key+' original directional return acquired')
        for(const q of [...chain.slice(0,-1).reverse(),offset(r,1.11,side)]){
          move(q,()=>client.world?j.person:p,run,()=>!client.world)
          if(!client.world)break
        }
        assert(!client.world,r.key+' original street session resumed')
        assert.equal(game.walker,p);assert.deepEqual(p,j.person);assert.deepEqual(game.velocity,j.walkVelocity)
        assert.equal(game.clock,j.clock);assert(game.clock>time)
        assert.equal(doorwayOffsets(r,xyz(p)).s>=.67,true)
        assert(Math.abs(game.clock-time-roads.seconds)<1e-6)
        assert(roads.clockCalls>100&&drawRequests>100&&moves>100&&maxStep>0)
        assert.equal(kept,1);assert.equal(released,1)
        assert.equal(saves,3) // outdoor before entry, blocked in save(), outdoor on exit
        assert.notDeepEqual(p,stagePose)
        const last={...p}
        assert(ground.move(p,.16*Math.sin(r.outward),-.16*Math.cos(r.outward)))
        assert(Math.hypot(p.x-last.x,p.z-last.z)>.159)
        t.diagnostic(r.key+': '+moves+' keyboard steps, '+drawRequests+' original Stage requests, max horizontal '+(100*maxStep).toFixed(3)+'cm/frame')
      }
    }finally{east.dispose();restoreDom()}
  })
}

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
  },{pack:releasedEast.metro,platform:atlas.platform,supports:(id,d)=>routes.some(r=>r.id===id&&r.deck===d)})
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
    assert.ok(j.canBoard(true))
    const {bearing,pitch}=w.person
    const forward=-frame.out.x*Math.sin(bearing)+frame.out.z*Math.cos(bearing)
    const right=-frame.out.x*Math.cos(bearing)-frame.out.z*Math.sin(bearing)
    for(let i=0;i<60&&j.walking;i++)w.step({forward,right})
    assert.equal(j.train?.run.id,run.id)
    assert.equal(j.nativeRideDoor?.door,train.doors[slot])
    assert.equal(j.direction,d)
    for(let i=0;i<120&&!j.canAlight();i++)w.step()
    assert.ok(j.canAlight()&&j.rider&&Math.abs(j.rider.x)<1.6)
    for(let i=0;i<160&&!j.walking;i++)w.step({forward:-forward,right:-right})
    assert.ok(j.walking)
    assert.equal(j.nativeRideDoor,undefined)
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
