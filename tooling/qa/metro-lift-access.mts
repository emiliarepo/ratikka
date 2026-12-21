import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Box3,Group,Scene,Vector3,type Object3D} from 'three'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {createKulosaari} from '../web/metro/kulosaari/index.js'
import {hakaniemiAccess} from '../web/metro/east/hakaniemi-access.js'
import {itisLocal,itisWorld,ITAKESKUS} from '../web/metro/itakeskus/layout.js'
import {Ground} from '../web/core/spatial.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset,eastAccess,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {wholeMapNativeStreetRelease} from '../web/metro/access/whole-map-native-roster.js'
import {disposeUnadmittedNativeStreet,nativeStreetAdmission} from '../web/metro/access/native-activation.js'
import {registerNativeStreetRenderers} from '../web/metro/access/native-renderer.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {platformModels,withStationCanvas} from '../tests/fixtures/metro-geometry.mjs'
import {advanceWalkSupport,type StationContact} from '../web/metro/access/walk-surface.js'
import type {Point} from '../web/metro/stations/frame.js'
import {kalaNorthLift,kalaSouthLift} from '../web/metro/kalasatama/north-lift.js'
import {kalaGround,kalaSouthDeck,kalaWorld} from '../web/metro/kalasatama/street-a.js'
import {siiliLiftAccess} from '../web/metro/siilitie/lift.js'
import {siiliStudyLevels} from '../web/metro/siilitie/survey.js'
import {M300_DOORS} from '../web/metro/m300/geometry.js'
import {lowerHRoute} from '../web/metro/tapiola/h-route.js'
import {bMiddleZ} from '../web/metro/central/compass-side-bank.js'
import {narinkkaLocal,narinkkaWorld} from '../web/metro/kamppi/east-fit.js'
import {eastLiftEntry,eastLiftService,eastOtherLiftU,eastLiftU,eastLiftV} from '../web/metro/kamppi/east-lift-fit.js'
import {stationRooms} from '../web/metro/access/station-rooms.js'
import {createMappedCentralBank} from '../web/metro/central/mapped-bank.js'
import {prepareSourceEastAccess} from '../web/metro/access/source-east-atlas.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import {eastStation} from '../web/metro/east-access/geometry.js'
import {mountedSourceSornainenA} from '../web/metro/access/source-sorn-a.js'

type Stop={lobby:Point;cab:Point}
type Bank={name:string;stops:Stop[];kamppi?:boolean}
const distance=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
const fmt=(p:Point)=>p.map(n=>n.toFixed(2)).join(',')

// Paired fixed shutters locate candidate sills only. A mesh cannot prove a ride.
function banks(group:Object3D,c:StationContact){
  const found:Bank[]=[]
  group.updateMatrixWorld(true)
  group.traverse(g=>{
    const leaves=g.children.filter(o=>o.name==='Landing door leaf'||o.name.endsWith(' incline fixed landing shutter'))
    if(!leaves.length)return
    assert([4,6].includes(leaves.length),'Unexpected landing layout '+g.name)
    const incline=leaves[0].name!=='Landing door leaf'
    const sills:Vector3[]=[]
    for(let i=0;i<leaves.length;i+=2){
      const box=new Box3().setFromObject(leaves[i]).expandByObject(leaves[i+1])
      const p=box.getCenter(new Vector3())
      p.y=box.min.y-.015
      sills.push(p)
    }
    const stops=sills.map((p,i)=>{
      const axis=incline?p.clone().sub(sills[1-i]).setY(0).normalize():
        new Vector3(0,0,1).transformDirection(g.matrixWorld)
      const point=(d:number):Point=>p.clone().addScaledVector(axis,d).toArray()
      // Only the lobby offers a call. An open car offers its ride from inside.
      const [a,b]=[.47,-.47].map(d=>c.interaction?.(point(d))?.label)
      const sign=a?.startsWith('Call')||!a&&!b?.startsWith('Call')?1:-1
      return {lobby:point(sign*.47),cab:point(-sign*.91)}
    })
    if(!incline&&sills[0].clone().sub(sills[1]).setY(0).length()>1){
      for(const stop of stops){
        stop.cab[0]=(sills[0].x+sills[1].x)/2
        stop.cab[2]=(sills[0].z+sills[1].z)/2
      }
    }
    if(g.name==='Kaivotalo B incline'){
      stops.push({lobby:[-314.24,-.8,bMiddleZ],cab:[-315.7,-.8,bMiddleZ]})
    }
    found.push({name:g.name,stops})
  })
  return found
}

type Turn=readonly [number,number]
type Transfer={level:number;to:string;via:Turn[]}
const toH:Turn[]=lowerHRoute.slice(1,7).reverse().map(([x,,z])=>[x,z])
const west:Transfer={level:-17.2,to:'Helmakuja',via:[
  [-7942.17,-575.19],[-7941.52,-566.74],[-7942.82,-566.09],[-7941.52,-560.4],
  [-7830.61,-590.70],[-7829.07,-589.49],[-7828.42,-588.84],...toH,
]}
const north:Transfer={level:-2.2,to:'B 1',via:[[-6446.11,-710.60],[-6446.76,-711.25],[-6452.61,-709.30]]}
const transfers=new Map<string,Transfer>([
  ['Länsi · Väst 1',west],['Länsi · Väst 2',west],
  ['Itä · Öst',{level:-17.2,to:'Helmakuja',via:[[-7832.46,-606.48],[-7829.82,-596.74],...toH]}],
  ['Aalto B platform 2',{level:-12,to:'Aalto B street 1 incline',via:[
    [-6857.03,-1643.54],[-6866.13,-1649.39],[-6899.93,-1701.39],[-6903.83,-1705.29],
  ]}],
  ['B G 1',north],['B G 2',north],
])

// Look for a reversible walking connection. Search on a coarse grid but
// replay every segment, including the reverse, in at most 10 cm steps.
function connection(j:MetroJourney,from:Point,targets:Point[],deck?:0|1,via?:Turn[]){
  const original=j.station,direction=j.direction
  function reset(){j.station=original;j.direction=direction}
  function line(a:Point,b:Point,p={...j.person,x:a[0],y:a[1],z:a[2]}){
    const n=Math.ceil(distance(a,b)/.1)
    if(!n)return true
    const dx=(b[0]-a[0])/n,dz=(b[2]-a[2])/n
    for(let k=0;k<n;k++){
      if(!j.move(p,dx,dz)||Math.abs(p.y-from[1])>.045||j.mappedWalk?.contact.carry?.([p.x,p.y,p.z]))return false
    }
    return Math.abs(p.y-b[1])<.045
  }
  function replay(path:Point[]){
    reset()
    const p={...j.person,x:from[0],y:from[1],z:from[2]}
    for(let i=1;i<path.length;i++)if(!line(path[i-1],path[i],p))return false
    if(deck!==undefined&&original.platforms&&j.direction!==deck)return false
    for(let i=path.length-1;i>0;i--)if(!line(path[i],path[i-1],p))return false
    return distance([p.x,p.y,p.z],from)<.045
  }
  try{
    if(!targets.length)return
    if(via){
      const turns=via.map(([x,z]):Point=>[x,from[1],z])
      return targets.find(t=>replay([from,...turns,t]))
    }
    if(original.id==='1000103'&&Math.abs(from[1]+4.2)<.04){
      // The deep cars face the escalator bank. Walk around its head to
      // the gallery openings before turning back towards the street cars.
      for(const t of targets){
        const z=t[2]<-60?-79:-44.45
        const x=z===-79?-303.65:-302.34
        const via:Point[]=[[from[0],-4.2,-55.8],[x,-4.2,-55.8],[x,-4.2,z],[t[0],-4.2,z]]
        if(replay([from,...via,t]))return t
      }
    }
    if(original.id===ITAKESKUS&&deck!==undefined){
      const [x,y,z]=itisLocal(from)
      const lane=x<0?(z<10?.87:17.1):(z<10?4.52:17.04)
      for(const t of targets.slice().sort((a,b)=>distance(from,a)-distance(from,b)).slice(0,4)){
        const [u]=itisLocal(t)
        if(replay([from,itisWorld([x,y,lane]),itisWorld([u,y,lane]),t]))return t
      }
    }
    const score=(p:Point)=>Math.min(...targets.map(t=>distance(t,p)))
    const queue=[{p:from,path:[from],score:score(from)}],seen=new Set<string>()
    const grid=.65
    const limit=original.id===ITAKESKUS?18:deck===undefined?110:original.id==='1000101'||original.id==='1000103'?850:240
    for(let count=0;count<limit&&queue.length;count++){
      queue.sort((a,b)=>b.score-a.score)
      const {p,path}=queue.pop()!
      const ranked=targets.slice().sort((a,b)=>distance(a,p)-distance(b,p))
      for(const t of ranked.slice(0,2)){
        if((count===0||count%7===0||distance(t,p)<1.5)&&replay([...path,t]))return t
      }
      for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
        const q:Point=[p[0]+x*grid,p[1],p[2]+z*grid]
        const key=fmt(q)
        if(seen.has(key))continue
        reset()
        if(!line(p,q))continue
        seen.add(key)
        queue.push({p:q,path:[...path,q],score:score(q)+path.length*.18})
      }
    }
  }finally{reset()}
}

function edgeWalks(j:MetroJourney,from:Point){
  const hits:string[]=[]
  if(Math.abs(from[1]-j.station.platform[0][1])>.03)return hits
  for(const d of [0,1] as const){
    const physical=j.mappedWalk?.platformDeckAt?.(from)
    if(physical!==undefined&&physical!==d)continue
    const route=j.service.routes[d],index=j.index(d),stop=route.stops[index]
    const gap=stop.side==='left'?2.86:-2.86
    const targets=M300_DOORS.map((offset):Point=>{
      const p=route.pose(stop.s+offset)
      return [p.x+gap*p.tz,route.stations[index].platform[0][1],p.z-gap*p.tx]
    })
    const hit=connection(j,from,targets.filter(t=>j.nativePlatformFoot(d,index,t)&&distance(t,from)<70),d)
    if(hit)hits.push(d+'#'+targets.indexOf(hit))
  }
  return hits
}
function probe(j:MetroJourney,c:StationContact,bank:Bank,hz:number,pair:number[],registry:StreetPortals){
  const stops=bank.stops
  const first=pair.find(i=>c.interaction?.(stops[i].lobby)?.label?.startsWith('Call'))??pair[0]
  const last=pair.find(i=>i!==first)!
  const start=stops[first],end=stops[last]
  const [x,y,z]=start.lobby,p={x,y,z,bearing:0,pitch:0}
  j.person=p
  const foot=():Point=>[p.x,p.y,p.z]
  const cue=()=>j.lift()
  const steps:string[]=['call at '+fmt(start.lobby)],edges:string[]=[]
  const edge=()=>{if(hz===15)edges.push(...edgeWalks(j,foot()))}
  function check(ok:unknown,reason:string):asserts ok{
    if(!ok)throw Error(reason+' at '+fmt(foot())+' '+JSON.stringify(cue()))
  }
  function walk(to:Point){
    const from=foot(),n=Math.ceil(distance(from,to)/.055)
    for(let i=1;i<=n;i++){
      const moved=j.move(p,from[0]+(to[0]-from[0])*i/n-p.x,from[2]+(to[2]-from[2])*i/n-p.z)
      check(moved&&Math.abs(p.y-from[1])<.12,'blocked toward '+fmt(to))
    }
  }
  function enters(){
    const trial={...p}
    for(let i=0;i<36;i++)if(!j.move(trial,(start.cab[0]-x)/36,(start.cab[2]-z)/36))return false
    return true
  }
  let missingControl=false
  function press(destination?:number){
    const call=destination===undefined
    const from=foot()
    let control=cue(),alternate=false
    if(!call&&stops.length===3){
      const floors=bank.kamppi?['Narinkka','platform','bus terminal']:
        bank.name==='Kaivotalo B incline'?['Kaivokatu','Kompassitaso','Asematunneli']:
        bank.name==='Asema-aukio A'?['Asema-aukio','Kompassitaso','Asematunneli']:
        bank.name.startsWith('REDI ')?['3 ','1 ','2 ']:
        bank.name==='Helmakuja'?['1 ·','L ·','T ·']:['T ·','M ·','L ·']
      const floor=floors[destination]
      if(!control?.alternate)missingControl=true
      check(control?.alternate&&control.label!==control.alternate.label,'missing second destination')
      alternate=!!control?.alternate?.label.includes(floor)
      check(alternate||control?.label?.includes(floor),'missing '+floor)
    }
    const label=alternate?control?.alternate?.label:control?.label
    check(label&&label.startsWith('Call')===call,'missing '+(call?'call':'ride'))
    check(alternate?control?.alternate?.action():j.lift(true)?.handled,'rejected '+label)
    if(alternate)check(!control?.alternate?.action(),'duplicate alternate accepted')
    check(!j.lift(true)?.handled,'duplicate accepted')
    for(let i=0;i<hz*120;i++){
      const before=foot()
      advanceWalkSupport(c,p,1/hz)
      check(distance(before,foot())<3/hz,'jump')
      if(call){
        check(distance(from,foot())<.001,'caller moved')
        if(i%15===0&&!cue()&&enters()){
          // Passable doors still have a moment to run before the panel answers.
          for(let k=0;k<hz/2;k++)advanceWalkSupport(c,p,1/hz)
          return
        }
      }else if(distance(from,foot())>1&&cue()?.label){
        steps.push((alternate?'L ':'E ')+label)
        return
      }
    }
    throw Error('timeout '+label+' at '+fmt(foot()))
  }
  try{
    check(j.move(p,0,0),'unsupported lobby')
    edge()
    check(!enters(),'open shaft')
    check(cue()?.label?.startsWith('Call'),'no away car')
    const street=j.station.id==='1000106'&&bank.name.startsWith('Vaasanpuistikko')&&first===0
    if(street)check(registry.streetLift(p)?.label===cue()?.label,'no street call')
    press()
    walk(start.cab)
    press(last)
    check(Math.abs(end.cab[1]-p.y)<.03&&distance(end.cab,foot())<.65,'wrong arrival')
    walk(end.cab)
    walk(end.lobby)
    steps.push('exit')
    edge()
    walk(end.cab)
    press(first)
    check(Math.abs(start.cab[1]-p.y)<.03&&distance(foot(),start.cab)<.5,'wrong return')
    walk(start.cab)
    walk(start.lobby)
    steps.push('return exit')
  }catch(e){steps.push('FAIL '+String(e))}
  return {steps:steps.join(' > '),edges,missingControl,ok:steps.at(-1)==='return exit'}
}

const root=process.argv[2]
assert(root,'Pass the geometry20 city directory')
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const files=await releasedMetroFiles(revision,appSource,async name=>Uint8Array.from(readFileSync(join(root,name))).buffer)
assert(files)
const metro=await activateReleasedEast(files),pair=nativeStreetPair(metro)
const at={hostname:'localhost',search:''},stamp={revision,appSource}
const {contract,prepare}=wholeMapNativeStreetRelease
const admission=nativeStreetAdmission(at,stamp,pair,contract,metro.stations)
assert(admission.mode==='public'&&prepare)
const paths=await decodeEastAsset(await files.checked('paths.rc')) as {routes:Record<string,unknown>}
const meta=await decodeEastAsset(await files.checked('city.json')) as ConstructorParameters<typeof Ground>[0]
const scene=new Scene(),surfaceKeys=new Set(Object.keys(paths.routes))
const ready=await prepare({metro,files,scene,footing:new Ground(meta,paths),surfaceKeys})
const doors=withStationCanvas(()=>ready.build('light',metro.stations,{vuorikatuCover:true},admission.doors))
try{
  assert.deepEqual([...ready.unavailable??[]],[])
  const registry=new StreetPortals(doors,new Set(metro.stations.map(s=>s.id)),surfaceKeys,
    new Set(contract.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
    new Set(contract.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
  assert.equal(registerNativeStreetRenderers(registry,scene,metro,at,stamp,contract),doors.length)
  const east=eastAccess(metro)!
  const atlas=withStationCanvas(()=>east.scene('light'))
  const ground=new Ground(meta,paths)
  const central=withStationCanvas(()=>createMappedCentralBank('light',true,new Set(['A','B']),true))
  const prep=await prepareSourceEastAccess(files,metro,scene,{hertsi:true,siili:true,itis:['AB','C','D']})
  assert(prep)
  const landmarks=new Group()
  scene.add(landmarks,central.group,...registry.components.map(d=>d.group))
  landmarks.add(atlas.group)
  const mounted=prep.mount(atlas,ground,landmarks)
  ground.eastAccess=mounted.surface
  assert(mounted.live()&&mounted.itisWest())
  const {mappedWalks,openings}=stationRooms(metro.stations,registry,central,mounted.room)
  const models=platformModels(metro.stations.filter(s=>!eastStation(s.id)),'light',!!metro.helmakuja,metro.stations,openings,true,undefined,true,
    mountedSourceSornainenA(registry,scene,metro)?.apron)
  // The collision lists outlive the detached geometry. Keep only the
  // meshes used by the room contacts and the eastern floor probes.
  const obstacles=[...models.obstacles,...atlas.obstacles]
  models.dispose()
  const kala=withStationCanvas(()=>createKalasatama('light',true,true))
  obstacles.push(...kala.obstacles)
  kala.dispose()
  const kulo=withStationCanvas(()=>createKulosaari(metro.stations.find(s=>s.id==='1000108')!,'light',true))
  obstacles.push(...kulo.obstacles)
  kulo.dispose()
  const service=metroService(metro)
  const j=new MetroJourney(service,obstacles,{
    pack:east.pack,supports:(id,deck)=>east.routes.some(r=>r.station===id&&r.deck===deck),platform:atlas.platform},mappedWalks)
  assert.equal(metro.stations.length,16)
  // Detect disappearances, including a renamed mesh that discovery missed.
  const expected:Record<string,number>={
    '2000103':10,'2000102':8,'2000101':10,'1000119':4,'1000118':6,'1000101':2,
    '1000102':6,'1000103':7,'1000104':5,'1000105':3,'1000106':4,'1000107':5,
    '1000108':1,'1000109':2,'1000110':1,'1000111':4,
  }
  const changes=new Set<string>()
  let failures=0,total=0,missing=0
  for(const s of metro.stations){
    const cars:Bank[]=[],reached=new Set<string>()
    let runs=0,failed=0
    const gates=[...registry.atStation(s.id).filter(d=>registry.canEnter(d.entrance)&&registry.canExit(d.entrance)),
      ...mounted.gates.filter(g=>g.station===s.id&&mounted.canEnter(g.entrance))]
    const entrances=gates.map(({label,entrance,threshold:{point:[x,y,z],outward:a}})=>({
      label:label+'@'+entrance,inside:[x-.4*Math.sin(a),y,z+.4*Math.cos(a)] as Point}))
    console.log(s.fi,s.id,entrances.map(e=>e.label).join(' '))
    for(const door of s.entrances){
      const status=hakaniemiAccess(metro.week,s.id,door.id,door.label)
      if(status!=='platform')console.log('  excluded',door.id,status)
    }
    const rooms=registry.componentsAt(s.id).map(d=>({group:d.group,id:d.entrance}))
    if(s.id==='1000103')rooms.push({group:central.group,id:'central'})
    const room=mounted.room(s.id)
    if(room)rooms.push({group:s.id==='1000109'?atlas.hertsiArtwork!:s.id==='1000110'?atlas.siiliArtwork:atlas.itisArtwork,id:'east'})
    const c=mappedWalks.get(s.id)!.contact

    for(const {group,id} of rooms){
      const list=banks(group,c)
      if(s.id==='1000107')for(const l of [kalaNorthLift,kalaSouthLift])list.push({name:l===kalaNorthLift?'north':'south',
        stops:[kalaGround,kalaSouthDeck].map(y=>({cab:kalaWorld([l.u,y,l.v]),lobby:kalaWorld([l.door-.45,y,l.v])}))})
      if(id==='n256267084')for(const u of [eastLiftU,eastOtherLiftU])list.push({name:u===eastLiftU?'H72153':'Kamppi D west',kamppi:true,stops:([0,1,2] as const).map(f=>({cab:narinkkaWorld([u,eastLiftService[f],eastLiftV]),lobby:narinkkaWorld([u,eastLiftEntry(f)[1],narinkkaLocal(eastLiftEntry(f))[2]])}))})
      if(s.id==='1000110')list.push({name:'Siili B',stops:(['street','hall'] as const).map(f=>({cab:siiliLiftAccess(f,siiliStudyLevels,1),lobby:siiliLiftAccess(f,siiliStudyLevels,0)}))})
      cars.push(...list)
      for(const bank of list)for(const pair of bank.stops.length===3?[[0,1],[0,2],[1,2]]:[[0,1]]){
        const trips=[]
        for(const hz of [15,60]){
          const direction=hz===15?0:1
          j.start({mode:'walk',direction,index:service.routes[direction].stations.findIndex(t=>t.id===s.id),time:47000})
          const result=probe(j,c,bank,hz,pair,registry)
          if(result.missingControl)missing++
          runs++
          if(!result.ok)failed++
          trips.push(result)
          console.log(' ',bank.name,fmt(bank.stops[0].lobby),pair.join('-'),hz,result.steps,...result.edges)
        }
        if(trips.every(r=>r.ok))for(const hit of trips[0].edges)reached.add(hit[0])
      }
    }
    if(cars.length!==expected[s.id]){
      console.error(s.fi,'expected',expected[s.id],'cars, found',cars.length)
      failures++
    }
    total+=runs
    const linked=new Set<string>()
    const onPlatform=(p:Point)=>Math.abs(p[1]-s.platform[0][1])<.04
    for(const bank of cars){
      for(const {lobby} of bank.stops){
        if(onPlatform(lobby))continue
        const near=(p:Point)=>Math.abs(lobby[1]-p[1])<.045&&distance(lobby,p)<95
        const doors=entrances.filter(e=>near(e.inside))
        const hit=connection(j,lobby,doors.map(e=>e.inside))
        if(hit){
          const label=doors.find(e=>e.inside===hit)!.label
          linked.add(label)
          console.log('  door interior ↔',bank.name,fmt(lobby),label)
        }
        if(!bank.stops.some(t=>onPlatform(t.lobby)))continue
        const upper=cars.filter(b=>b!==bank&&!b.stops.some(t=>onPlatform(t.lobby)))
          .flatMap(b=>b.stops.filter(t=>near(t.lobby)).map(t=>({name:b.name,at:t.lobby})))
        if(upper.length){
          const route=transfers.get(bank.name)
          const required=route&&Math.abs(route.level-lobby[1])<.045?route:undefined
          const targets=upper.filter(b=>!required||b.name===required.to)
          const change=connection(j,lobby,targets.map(b=>b.at),undefined,required?.via)
          if(required&&change)changes.add(bank.name)
          console.log('  change',bank.name,fmt(lobby),change?'↔ '+upper.find(b=>b.at===change)!.name+' '+fmt(change):'unverified')
        }
      }
    }
    console.log('  interior link unverified',entrances.filter(e=>!linked.has(e.label)).map(e=>e.label).join(' ')||'none')
    console.log('SUMMARY',s.fi,cars.length,'cars',runs,'round trips',failed,'failed',
      ...[0,1].map(d=>d+'='+(reached.has(String(d))?'edge-return':'unverified')))
    failures+=failed+2-reached.size
  }
  central.dispose()
  atlas.dispose()
  console.log('Selector, street crossing, boarding and keyboard/touch controls unverified.')
  if(total!==196)console.error('Expected 196 lift round trips, observed',total)
  console.log(changes.size,'of',transfers.size,'required transfers returned,',missing,'round trips missing a control')
  if(failures||total!==196||changes.size!==transfers.size||missing)process.exitCode=1
}finally{disposeUnadmittedNativeStreet(doors);ready.dispose()}
