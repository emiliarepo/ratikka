import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash,webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,Raycaster,Scene,Vector3} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {section} from '../web/bridges/index.js'
import {readReleasedEastService} from '../web/metro/data.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import {releasedEast,releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast} from '../web/metro/east-access/contract.js'
import {createKulosaariNativeA,fitKulosaariPrivate,fitKulosaariShell,kuloTiles,kulosaariNativeA,kulosaariStudyRequested,
  kulosaariTerrainWouldCut} from '../web/metro/kulosaari/native-a.js'
import {doorway} from '../web/metro/kulosaari/native-underpass.js'
import {lobbyWorld,plan} from '../web/metro/kulosaari/native-lobby.js'
import {StreetPortals,type StreetPortal} from '../web/metro/access/street-portal.js'
import {StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {createKulosaari} from '../web/metro/kulosaari/index.js'
import {gradePrototype,xy,sl,fitted} from '../web/metro/kulosaari/native-underpass.js'
import type {Point} from '../web/metro/stations/frame.js'
import {createMetrosilta} from '../web/metrosilta/index.js'
import {kulosaariFormationOwner} from '../web/metro/kulosaari/rail-aperture.js'
import {bindKulosaariWestPassengerStudy,checkNativePassengerBoard,checkNativePassengerArrival} from '../web/metro/access/native-passenger-receiver.js'
import {nativePassengerAperture} from '../web/metro/access/native-passenger-aperture.js'
import {selectedNativeStreetRelease} from '../web/metro/access/native-release-config.js'
import {centralOwnedNativeOrigin} from '../web/metro/central/railway-native-depth.js'
import {createKalasatamaStreetA,kalaNorthA,kalaStreetStation} from '../web/metro/kalasatama/street-a.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {M300_DOORS,m300DoorFrame} from '../web/metro/m300/geometry.js'
import type {MappedStationWalk} from '../web/metro/journey.js'

const archive=process.env.KULOSAARI_CITY
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex')
function load(city:string){
  const raw=(f:string)=>readFileSync(join(city,f))
  assert.equal(sha(raw('../release.json')),'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const read=(f:string)=>JSON.parse((f.endsWith('.rc')?gunzipSync(raw(f)):raw(f)).toString())
  for(const [key,sha256] of Object.entries(kuloTiles))assert.equal(sha(raw(key)),sha256)
  const rel=read('../release.json')
  for(const key of ['metro.rc','city.json','paths.rc','traffic.rc'])assert.equal(sha(raw(key)),rel[key],key)
  const grounds=new Ground(read('city.json'),read('paths.rc'),section)
  for(const file of Object.keys(kuloTiles)){
    const t=hydrate(read(file));grounds.tiles.set(t.key,t)
  }
  const metro=readReleasedEastService(read('metro.rc'),
    {manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit},
    rel['tiles/-41_-3.rc'])
  return {grounds,metro}
}
const station='1000108',quality='high'
const pose=(p:Point)=>({x:p[0],y:p[1],z:p[2],bearing:1.37,pitch:-.06})
const pos=(p:ReturnType<typeof pose>):Point=>[p.x,p.y,p.z]
test('Kulosaari private registry is not granted by a naked URL, remote host, no QA, absent authentic pair or wrong city',()=>{
  assert.equal(kulosaariStudyRequested({hostname:'example.com',search:'?qa&kulosaari-native-a'}),false)
  assert.equal(kulosaariStudyRequested({hostname:'127.0.0.1',search:'?kulosaari-native-a'}),false)
  assert.equal(kulosaariStudyRequested({hostname:'127.0.0.1',search:'?qa'}),false)
  assert.equal(kulosaariStudyRequested({hostname:'127.0.0.1',search:'?qa&kulosaari-native-a'}),true)
  assert.equal(fitKulosaariPrivate(undefined,undefined,{hostname:'127.0.0.1',search:'?qa&kulosaari-native-a'}),undefined)
})
test('real CAD doorway volume cuts only the authenticated owner’s relevant bits',{skip:!archive},async()=>{
  assert.ok(archive)
  globalThis.crypto??=webcrypto as unknown as Crypto
  const {grounds}=load(archive),tile=grounds.tiles.get('17_-11')!
  const source=tile.buildings.find(s=>s.id==='b771667')!
  const fitted=await fitKulosaariShell(tile)
  const next=fitted.buildings.find(s=>s.id===source.id)!
  assert.notEqual(next,source)
  assert.equal(next.tri,source.tri)
  assert.ok(next.renderTri&&next.renderSource)
  for(let i=0;i<12;i++){
    if([4,5,8,9].includes(i))continue
    const matches:number[][]=Array.from(next.renderSource).map((f,k)=>[f,k]).filter(([v])=>v===i)
    assert.equal(matches.length,1)
    const j=matches[0][1]*9
    assert.deepEqual(Array.from(next.renderTri.slice(j,j+9)),Array.from(source.tri.slice(i*9,i*9+9)))
  }
  assert.ok(fitted.buildings.every((b,k)=>b===next||b===tile.buildings[k]))
  assert.equal(await fitKulosaariShell(grounds.tiles.get('17_-12')!),grounds.tiles.get('17_-12'))
  await assert.rejects(()=>fitKulosaariShell({...tile,buildings:tile.buildings.filter(x=>x!==source)}))
  for(let s=8.2;s<31.5;s+=.15)for(const d of [-3.1,-1.2,1.2,2.8]){
    const [x,z]=xy(s,d),o=grounds.surface(x,z)
    if(o.kind==='asphalt')assert.equal(kulosaariTerrainWouldCut(x,o.y,z),false)
  }
})
test('ordinary CPU registry handoff from both existing pavements through the same recessed A and onto the original island, then reverse',{skip:!archive},()=>{
  assert.ok(archive)
  const {grounds,metro}=load(archive),rail=gradePrototype(metro),st=rail.stations.find(s=>s.id===station)!
  const a=createKulosaariNativeA(grounds,st)
  const sim=new MetroJourney(metroService(rail),[],undefined,new Map([[station,{contact:a.contact,contains:a.contains}]]))
  sim.station=st
  sim.mode='walk'
  const notNative=new MetroJourney(metroService(metro),[])
  notNative.station=metro.stations.find(s=>s.id===station)!
  notNative.mode='walk'
  notNative.person=pose(lobbyWorld([.65,fitted.floor,0]))
  assert.equal(notNative.aboveMappedPlatform,false,'legacy authority remains unchanged outside exact mounted route')
  const registry=new StreetPortals([a],new Set([station]),new Set(['12-0']))
  for(const side of [-1,1]){
    const outside=lobbyWorld([-.24,fitted.floor,side*1.15]),inside=lobbyWorld([.23,fitted.floor,side*1.15])
    assert.equal(registry.crossing(outside,pose(inside),true,station),undefined,'glass never grants entry')
    assert.equal(registry.crossing(inside,pose(outside),false,station),undefined,'glass never grants exit')
    assert.ok(a.contact.obstructed(outside,inside),'fixed neighboring glass remains solid')
    const wrong=(p:Point):Point=>[p[0],p[1]+1,p[2]]
    assert.equal(registry.crossing(wrong(outside),pose(wrong(inside)),true,station),undefined)
  }
  const root=new Group(),island=createKulosaari(st,quality,true)
  root.add(a.group,island.group)
  const geometry=new Ground(grounds.meta,JSON.parse(gunzipSync(readFileSync(join(archive,'paths.rc'))).toString()),section)
  geometry.tiles=new Map(grounds.tiles)
  geometry.passageContact=(from,x,z)=>registry.pavement(from,x,z)
  geometry.passageSurface=registry
  let handoffs=0,baselines=0,steps=0,liftFrames=0,interlocks=0
  try{
    for(const hertz of [15,60])for(const south of [true,false])for(const stepFree of [false,true]){
      root.updateMatrixWorld(true)
      const p0=xy(south?-4.52:65.32,.72),original=grounds.surface(...p0)
      const p=pose([p0[0],original.y,p0[1]])
      assert.ok(!original.blocked&&!original.missing)
      const qualityStep=2.1/hertz
      const indoor=new StationWalkSurface(a.contact,{x:0,z:0})
      let after=false
      function drive(x:number,z:number){
        const [start,,origin]=pos(p),n=Math.ceil(Math.hypot(x-start,z-origin)/qualityStep)
        for(let i=1;i<=n;i++){
          const at=pos(p)
          const X=start+(x-start)*i/n,Z=origin+(z-origin)*i/n
          const ok=after?indoor.move(p,X-p.x,Z-p.z):geometry.move(p,X-p.x,Z-p.z)
          assert.ok(ok,JSON.stringify({south,hertz,stepFree,after,at,X,Z,route:registry.pavement(at,X,Z),contact:a.contact.floor(at,X,Z),body:a.contact.obstructed(at,[X,at[1],Z]),ground:geometry.surface(X,Z,at[1])}))
          const crossing=registry.crossing(at,p,!after,station)
          if(crossing){
            assert.equal(crossing,a);after=!after;handoffs++
          }
          steps++
          assert.equal(p.bearing,1.37);assert.equal(p.pitch,-.06)
        }
      }
      const corridor=(s:number,d=.72)=>drive(...xy(s,d))
      const room=(x:number,z:number)=>{const [a,,b]=lobbyWorld([x,0,z]);drive(a,b)}
      function lift(up:boolean){
        const side=up?-1:1
        const stop=up?plan.liftFront:plan.liftBack
        const from=up?plan.lower:plan.upper
        const target=up?plan.upper:plan.lower
        room(stop+side*.38,plan.liftD)
        assert.ok(a.contact.interaction)
        assert.equal(a.contact.interaction(pos(p))?.hint,'Lift ready')
        room(plan.liftS,plan.liftD)
        const command=a.contact.interaction(pos(p),true)
        assert.deepEqual(command,{label:up?'Lift to platforms':'Lift to ticket hall',handled:true})
        let rise=0
        const before=pos(p)
        for(let i=0;i<Math.ceil(8.3*hertz);i++){
          const y=a.contact.advanceSupport?.(pos(p),1/hertz)
          if(y!==undefined){
            assert.ok((y-p.y)*(up?1:-1)>-1e-5&&Math.abs(y-p.y)<.10)
            if(Math.abs(y-p.y)>1e-5)rise++
            p.y=y
          }
          if(Math.abs(p.y-from)> .27&&Math.abs(p.y-target)>.27&&i%Math.ceil(hertz/10)===0){
            for(const s of [plan.liftFront,plan.liftBack]){
              const [x,,z]=lobbyWorld([s+(s<plan.liftS?-.05:.05),p.y,plan.liftD])
              assert.ok(a.contact.obstructed(pos(p),[x,p.y,z]),JSON.stringify({s,y:p.y,stage:'moving lift is not a walkable chute'}))
              interlocks++
            }
          }
          liftFrames++
        }
        assert.ok(rise>hertz*5)
        assert.ok(Math.abs(p.y-target)<.01&&p.x===before[0]&&p.z===before[2])
        room((up?plan.liftBack:plan.liftFront)-side*.38,plan.liftD)
      }
      corridor(doorway.s)
      corridor(doorway.s,2.14)
      room(.58,0)
      assert.ok(after,'the route must cross the actual threshold')
      sim.person={...p}
      assert.ok(sim.aboveMappedPlatform,'below-platform hall shall never board or open wait shortcut')
      assert.equal(sim.wait(),false)
      assert.equal(sim.canBoard(),false)
      assert.deepEqual(sim.person,p)
      const lane=plan.axis+.80
      room(8,0)
      if(stepFree){
        room(13,plan.liftD);lift(true)
        room(plan.upperTurn,plan.upperSide);room(plan.head+.65,plan.upperSide)
      }else{room(13,lane);room(plan.head+.55,lane)}
      const opening=stepFree?1.05:-.68
      room(plan.head+.75,opening);room(plan.upperDoor+.25,opening)
      sim.person={...p}
      assert.ok(sim.aboveMappedPlatform,'at platform height but before the genuine island')
      assert.equal(sim.canBoard(),false)
      room(plan.linkEnd+.26,opening)
      sim.person={...p}
      assert.equal(sim.aboveMappedPlatform,false,'the existing island retains normal platform use')
      assert.ok(p.y===fitted.deck||Math.abs(p.y-fitted.deck)<.001)
      const hit=new Raycaster(new Vector3(p.x,p.y+.55,p.z),new Vector3(0,-1,0),0,1).intersectObject(island.group)[0]
      assert.ok(hit&&Math.abs(hit.point.y-fitted.deck)<.001,'not a duplicate station deck')
      baselines++
      room(plan.upperDoor+.25,opening);room(plan.head+.75,opening)
      if(stepFree){
        room(plan.head+.65,plan.upperSide);room(plan.upperTurn,plan.upperSide)
        lift(false);room(13,plan.liftD)
      }else{room(plan.head+.50,lane);room(13,lane)}
      room(8,0)
      room(.30,0);room(-.72,0)
      assert.ok(!after,'no unresolved second scene or exit handoff')
      corridor(doorway.s,.72)
      drive(...p0)
      assert.ok(Math.abs(p.y-original.y)<.001)
    }
    assert.equal(handoffs,16);assert.equal(baselines,8);assert.ok(liftFrames>2400);assert.ok(interlocks>200)
    console.log('Actual registry contact (not a hardware receipt)',{steps,handoffs,baselines,liftFrames,interlocks})
  }finally{a.dispose();island.dispose()}
})


test('the four old railway skins open only at the real aperture; rail tops and nearby siblings stay exact',{skip:!archive},()=>{
  assert.ok(archive)
  const {metro}=load(archive),rail=gradePrototype(metro)
  const paths=JSON.parse(gunzipSync(readFileSync(join(archive,'paths.rc'))).toString())
  assert.equal(kulosaariFormationOwner(metro.directions),false,'stock rail is not the corrected owner')
  assert.equal(kulosaariFormationOwner(rail.directions),true)
  assert.equal(kulosaariFormationOwner(rail.directions.slice().reverse()),false)
  assert.equal(kulosaariFormationOwner(rail.directions.map(d=>({...d,points:d.points.map(p=>p[1]>3370&&p[1]<3372?
    [p[0],p[1],p[2]+.011,p[3]]:p)}))),false,'changed fitted control row')
  assert.throws(()=>createMetrosilta(new Group(),paths.metrosilta,true,metro.directions,true),/exact fitted track pair/)
  const stock=new Group(),cut=new Group()
  const a=createMetrosilta(stock,paths.metrosilta,true,rail.directions,false)
  const b=createMetrosilta(cut,paths.metrosilta,true,rail.directions,true)
  const [mx,mz]=xy(48.6,.72)
  a?.update({x:mx,z:mz});b?.update({x:mx,z:mz})
  stock.updateMatrixWorld(true);cut.updateMatrixWorld(true)
  const owner='Kulosaaren rata'
  const original=stock.getObjectByName(owner),fixed=cut.getObjectByName(owner)
  assert.ok(original instanceof Mesh&&fixed instanceof Mesh)
  assert.equal(fixed.castShadow,original.castShadow,'retained geometry still casts native shadows')
  for(const other of stock.children.filter(o=>o.name!==owner)){
    assert.ok(other instanceof Mesh)
    const match=cut.getObjectByName(other.name)
    assert.ok(match instanceof Mesh)
    for(const attr of ['position','color','normal'])
      assert.deepEqual(match.geometry.getAttribute(attr).array,other.geometry.getAttribute(attr).array,other.name)
    assert.deepEqual(match.geometry.index?.array,other.geometry.index?.array,other.name)
  }
  function ray(object:Mesh,s:number,d:number,y:number,north:boolean){
    const [x,z]=xy(s,d),[X,Z]=xy(s+(north?1:-1),d)
    return new Raycaster(new Vector3(x,y,z),new Vector3(X-x,0,Z-z).normalize(),0,42).intersectObject(object)
      .filter(q=>{const [s]=sl(q.point.x,q.point.z);return s>40.8&&s<56.7})
      .map(q=>q.distance)
  }
  let positives=0,controls=0
  for(const north of [true,false]){
    const s=north?24:61
    for(const d of [-3.7,-2.85,-1,.75,1.85,2.65])for(const y of [7.97,8.22,8.77,9.3,9.97,10.47]){
      const before=ray(original,s,d,y,north),after=ray(fixed,s,d,y,north)
      assert.equal(before.length,4,JSON.stringify({s,d,y,before}))
      assert.deepEqual(after,[],JSON.stringify({s,d,y,before,after}))
      positives++
    }
    for(const [d,y] of [[-6,9.2],[4.09,9.2],[.75,10.8],[.75,11.25],[.75,7.60]]){
      const before=ray(original,s,d,y,north),after=ray(fixed,s,d,y,north)
      assert.ok(before.length>0&&before.length===after.length&&
        before.every((q,i)=>Math.abs(q-after[i])<.0001),JSON.stringify({d,y,before,after}))
      controls++
    }
  }
  function railAboveSkirt(object:Mesh){
    const p=object.geometry.getAttribute('position'),i=object.geometry.index!
    const rows:string[]=[]
    for(let a=0;a<i.count;a+=3){
      const u=[i.getX(a),i.getX(a+1),i.getX(a+2)]
      if(u.some(j=>p.getY(j)<11.65))continue
      rows.push(u.map(j=>[p.getX(j),p.getY(j),p.getZ(j)].join(',')).join(';'))
    }
    return rows.sort()
  }
  const oldTops=railAboveSkirt(original)
  assert.ok(oldTops.length>1000)
  assert.deepEqual(railAboveSkirt(fixed),oldTops,'stock rail above the cut remains exact')
  console.log('Native rail underpass caster, old four skins removed only in real section',{positives,controls})
})


test('all eight actual timetabled Ride journeys cross the grade fit continuously, without changing service',{skip:!archive},()=>{
  assert.ok(archive)
  const {metro}=load(archive),old=metroService(metro),now=metroService(gradePrototype(metro))
  let total=0,open=0
  for(const hz of [15,60])for(const direction of [0,1] as const)for(const line of ['M1','M2'] as const){
    const index=now.routes[direction].stations.findIndex(s=>s.fi===(direction?'Herttoniemi':'Kalasatama'))
    const plan={mode:'ride' as const,index,time:302400,direction,line}
    const a=new MetroJourney(now,[]),b=new MetroJourney(old,[])
    a.start(plan);b.start(plan)
    const run=a.train!.run,offset=a.train!.offset
    let lo=Infinity,hi=-Infinity,frames=0,doors=0
    for(let k=0;k<hz*300;k++){
      a.advance(1/hz,{});b.advance(1/hz,{})
      const f=a.train!,g=b.train!,p=(f.path??a.route).pose(f.s),q=(g.path??b.route).pose(g.s)
      assert.equal(f.run,run);assert.equal(f.offset,offset);assert.equal(f.run.id,g.run.id)
      assert.deepEqual([f.s,f.speed,f.doors,f.stop,f.next,a.clock,p.x,p.z],
        [g.s,g.speed,g.doors,g.stop,g.next,b.clock,q.x,q.z])
      if(f.speed>.02)assert.equal(f.doors,0)
      if(f.stop!==undefined&&a.route.stops[f.stop]?.station===station&&f.doors>.96){
        assert.equal(f.speed,0);assert.equal(p.y,fitted.rail);doors++
      }
      if(p.x>=3184&&p.x<=3597){lo=Math.min(lo,p.x);hi=Math.max(hi,p.x);frames++}
      if(doors&&(direction?p.x<3140:p.x>3630))break
    }
    assert.ok(hi-lo>407&&frames>hz*25&&doors>hz*4)
    total+=frames;open+=doors
  }
  assert.equal(total,15514);assert.equal(open,2584)
})


test('only genuine westbound Kulosaari M1/M2 doors can board the original Stage service, then alight on the exact adjacent Kalasatama deck',{skip:!archive},async()=>{
  assert.ok(archive)
  const {grounds,metro}=load(archive)
  const fromArchive=(key:string)=>readFileSync(join(archive,key==='release.json'?'../release.json':key))
  const app=JSON.parse(fromArchive('metro-world.rc').toString()).core.appSourceSha256
  const release=(await releasedMetroFiles(sha(fromArchive('release.json')),app,async k=>Uint8Array.from(fromArchive(k)).buffer))!
  const data=await activateReleasedEast(release),graded=gradePrototype(data)
  data.stations=graded.stations;data.directions=graded.directions
  const service=metroService(data),route=service.routes[1]
  const i=route.stops.findIndex(s=>s.stopId==='1420602'),k=route.stops.findIndex(s=>s.stopId==='1100602')
  assert.equal(k,i+1)
  const street=data.stations.find(x=>x.id===kalaStreetStation)!
  const origin=createKulosaariNativeA(grounds,data.stations.find(x=>x.id===station)!)
  const to=createKalasatamaStreetA('high',street,true,true).doors
  const receiver=to.find(d=>d.entrance===kalaNorthA)!
  const scene=new Scene(),registry=new StreetPortals([origin,...to],new Set([station,kalaStreetStation]),new Set(['12-0','13-0']))
  const world={registry,scene,data}
  assert(!selectedNativeStreetRelease.contract.doors.some(d=>d.entrance===kulosaariNativeA||d.station===station),
    'Kulosaari does not inherit the other stations’ reviewed street authority')
  assert.equal(centralOwnedNativeOrigin(scene,registry.doors,origin),false,'no added existing room role')
  assert.equal(bindKulosaariWestPassengerStudy(world,service,origin),undefined,'real geometry must be mounted')
  scene.add(origin.group,receiver.group)
  assert.equal(bindKulosaariWestPassengerStudy(world,service,{...origin}),undefined)
  assert.equal(bindKulosaariWestPassengerStudy(world,metroService(metro),origin),undefined)
  assert.equal(bindKulosaariWestPassengerStudy({...world,scene:new Scene()},service,origin),undefined)
  assert.equal(bindKulosaariWestPassengerStudy({...world,data:{...data}},service,origin),undefined)
  const wrongOrigin={...origin}
  const impostor=new StreetPortals([wrongOrigin,...to],new Set([station,kalaStreetStation]),new Set(['12-0','13-0']))
  assert.equal(bindKulosaariWestPassengerStudy({...world,registry:impostor},service,wrongOrigin),undefined,
    'a registered copy still is not the source room fitted to this service island')
  assert.equal(bindKulosaariWestPassengerStudy(world,service,receiver),undefined,'no reverse binding')
  const bound=bindKulosaariWestPassengerStudy(world,service,origin)
  assert.ok(bound)
  const former=Object.getOwnPropertyDescriptor(globalThis,'document')
  const ctx=new Proxy<Record<string,unknown>>({},{get(values,key:string){return values[key]??
    (key==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):()=>({addColorStop(){}}))}})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  let island:ReturnType<typeof createKulosaari>,kala:ReturnType<typeof createKalasatama>
  try{
    island=createKulosaari(route.stations[i],'high',true)
    kala=createKalasatama('high',true)
  }finally{if(former)Object.defineProperty(globalThis,'document',former);else Reflect.deleteProperty(globalThis,'document')}
  const terrain=[...island.obstacles,...kala.obstacles]
  scene.add(island.group,kala.group);scene.updateMatrixWorld(true)
  const mapped=(p:typeof origin):MappedStationWalk=>({contact:p.contact,contains:p.contains,
    platformDeckAt:p.platformDeckAt,blocksNativePlatformAt:p.blocksNativePlatformAt})
  const rooms=new Map([[station,mapped(origin)],[kalaStreetStation,mapped(receiver)]])
  const originalStop=route.stations[i],receive=route.stations[k]
  const supported=(x:Point,group:Group)=>{
    const ray=new Raycaster(new Vector3(x[0],x[1]+.55,x[2]),new Vector3(0,-1,0),0,1)
    return ray.intersectObject(group).some(r=>Math.abs(r.point.y-x[1])<.012)
  }
  try{
    let frames=0
    for(const hz of [15,60])for(const line of ['M1','M2'] as const){
      const active=new MetroJourney(service,terrain,undefined,rooms)
      const {run,offset,depart}=route.next(i,302400,undefined,line)
      const last=run.calls[k].depart+offset
      // Match a normal launch just before arrival, then naturally wait in
      // place. CPU placement specifies only the exact tested platform point.
      active.start({mode:'walk',index:i,direction:1,time:run.calls[i].arrive+offset-3,entrance:origin.entrance})
      const idx=M300_DOORS.indexOf(-11.055)
      const m=m300DoorFrame(route,route.stops[i].s,idx,'left',1)!
      const foot=m.sill.clone().addScaledVector(m.out,1.26)
      active.person={x:foot.x,y:originalStop.platform[0][1],z:foot.z,bearing:1.2,pitch:-.05}
      const at:Point=[active.person.x,active.person.y,active.person.z]
      assert.ok(supported(at,island.group),'genuine rendered Kulosaari boarding curb')
      assert.ok(active.nativePlatformFoot(1,i,at))
      const control=pose(at)
      assert.ok(active.move(control,0,0)&&active.nearerTrack()===1)
      const onA=(foot:readonly [number,number,number],p:typeof origin)=>p===origin&&active.nativePlatformFoot(1,i,foot)
      const onB=(foot:readonly [number,number,number],p:StreetPortal)=>p===receiver&&active.nativePlatformFoot(1,k,foot)
      const live=()=>({clock:active.clock,changes:active.changes})
      let permit
      for(let n=0;n<25*hz;n++){
        active.advance(1/hz,{})
        const frame=active.frames(1).find(f=>f.stop===i&&f.run===run&&f.offset===offset)
        if(!frame||active.clock<depart-4.02)continue
        permit=checkNativePassengerBoard(bound,frame,idx,at,onA,live())
        assert.ok(permit,'a real moving scheduled service must open at exactly this active platform eye')
        assert.equal(checkNativePassengerBoard(bound,frame,idx,at,onA),undefined)
        assert.equal(checkNativePassengerBoard(bound,frame,idx,at,onA,{clock:active.clock+300}),undefined)
        // A visually open instant immediately before the actual scheduled
        // closing is insufficient to finish the continuous physical handoff.
        const remaining=Array.from({length:300},(_,n)=>n/100).find(t=>route.sample(run,depart-t,offset).doors>=.95)
        assert.notEqual(remaining,undefined)
        const late=depart-remaining!,closing=route.sample(run,late,offset)
        assert.ok(closing.doors>=.94&&route.sample(run,late+.94,offset).doors<.94)
        assert.equal(checkNativePassengerBoard(bound,closing,idx,at,onA,{clock:late}),undefined)
        assert.equal(checkNativePassengerBoard(bound,{...frame,doors:.9},idx,at,onA,live()),undefined)
        assert.equal(checkNativePassengerBoard(bound,{...frame,speed:.02},idx,at,onA,live()),undefined)
        assert.equal(checkNativePassengerBoard(bound,{...frame,s:frame.s+.05},idx,at,onA,live()),undefined)
        assert.equal(checkNativePassengerBoard(bound,frame,idx+1,at,onA,live()),undefined)
        const otherSide=m.sill.clone().addScaledVector(m.out,-3.3)
        assert.equal(checkNativePassengerBoard(bound,frame,idx,[otherSide.x,at[1],otherSide.z],()=>true,live()),undefined)
        assert.deepEqual([active.person.x,active.person.y,active.person.z],at)
        assert.ok(active.board(true,{run,offset,s:frame.s,door:M300_DOORS[idx]}))
        assert.deepEqual([active.person.x,active.person.y,active.person.z],at,'no pose or clock jump on board')
        assert.equal(active.nativeRideDoor?.runId,run.id)
        break
      }
      assert.ok(permit)
      assert.equal(active.mode,'ride')
      const t0=active.clock
      assert.ok(t0<depart&&t0>depart-4.1)
      assert.equal(active.takeOver(),false,'no conversion to detached manual mode')
      assert.equal(active.save(),null,'pilot native ride cannot corrupt normal Continue')
      let moving=false,crossed=0
      for(let n=0;n<230*hz;n++){
        active.advance(1/hz,{})
        frames++
        const f=active.train!
        assert.equal(f.run,run);assert.equal(f.offset,offset)
        if(f.speed>1){moving=true;assert.equal(f.doors,0)}
        if(f.s>route.stops[i].s&&f.s<route.stops[k].s)crossed++
        if(active.clock<last-4.02||f.stop!==k||f.speed!==0||f.doors<.94)continue
        assert.ok(moving&&crossed>50*hz)
        const target=active.nativeAlightFoot()!
        assert.equal(target.station,receive)
        const next:Point=[target.foot.x,target.foot.y,target.foot.z]
        assert.ok(supported(next,kala.group),'original raised Kalasatama platform owns the actual berth')
        const accepted=checkNativePassengerArrival(permit,f,next,onB,live())
        assert.ok(accepted&&accepted.portal===receiver&&accepted.stopId==='1100602')
        assert.equal(checkNativePassengerArrival(permit,{...f,s:f.s+.04},next,onB,live()),undefined)
        assert.equal(checkNativePassengerArrival(permit,{...f,offset:offset+1},next,onB,live()),undefined)
        assert.equal(checkNativePassengerArrival(permit,f,[next[0],next[1]-.15,next[2]],onB,live()),undefined)
        assert.equal(checkNativePassengerArrival({...permit},f,next,onB,live()),undefined)
        const pairedTracks=data.directions
        data.directions=pairedTracks.map(d=>d.id===1?{...d,stops:[...d.stops]}:d)
        try{
          assert.equal(checkNativePassengerArrival(permit,f,next,onB,live()),undefined,'the original bound stop array must still own the active Stage')
        }finally{data.directions=pairedTracks}
        receiver.group.removeFromParent()
        assert.equal(checkNativePassengerArrival(permit,f,next,onB,live()),undefined)
        scene.add(receiver.group)
        assert.ok(active.alight())
        assert.equal(active.station,receive);assert.equal(active.mode,'walk')
        assert.equal(active.nativeRideDoor,undefined)
        assert.deepEqual([active.person.x,active.person.y,active.person.z],next)
        assert.ok(active.move(active.person,0,0),'same real deck supports walking after release')
        const before=active.person
        assert.ok(Math.abs(active.clock-(last-4))<.13)
        assert.ok(nativePassengerAperture({rail:route,s:f.s,doorIndex:idx,side:'right',openness:f.doors,
          speed:f.speed,foot:next},()=>true))
        assert.equal(active.person,before)
        break
      }
      assert.equal(active.mode,'walk')
      assert.equal(active.station.id,kalaStreetStation)
    }
    console.log('Actual timetable original native door and directional floor; no renderer claim',{frames})
  }finally{origin.dispose();receiver.dispose();island.dispose();kala.dispose()}
})
