import {Raycaster,Vector3} from 'three'
import {geometry,geometryDir,platformModels,walkingRoom,approach} from './fixtures/metro-geometry.mjs'
import {makeKamppiPublicD,kamppiWestPublic} from '../web/metro/access/native-kamppi-d.js'
import {westShafts} from '../web/metro/kamppi/west-lift.js'
import {eastShafts,eastLiftV} from '../web/metro/kamppi/east-lift-fit.js'
import {narinkkaWorld,eastHead,eastV,eastHallPath,kamppiKStair} from '../web/metro/kamppi/east-fit.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync as readFile} from 'node:fs'
import {gunzipSync as gzip} from 'node:zlib'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {Ground,hydrate} from '../web/core/spatial.js'
import {M300_DOORS} from '../web/metro/m300/geometry.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import {stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'
import {crossedStreetPortal,StreetPortals} from '../web/metro/access/street-portal.js'
import {stationStep,StationWalkSurface,type WalkPose} from '../web/metro/access/walk-surface.js'
import {createKamppiWestStreet,kamppiWestWalk} from '../web/metro/kamppi/west-street.js'
import {fitKamppiWestOwner,kamppiApron,kamppiDoorFascia,kamppiArchive,kamppiHallY,kamppiLocal,kamppiStation,kamppiThreshold,
  kamppiWestDoors,kamppiWestOwner,kamppiWestRun,kamppiWorld} from '../web/metro/kamppi/west-fit.js'
const archive=process.env.RATIKKA_KAMPPI_ARCHIVE
const packed=(name:string)=>JSON.parse(gzip(readFile(join(archive!,'city',name))).toString())
const source:Station={id:kamppiStation,fi:'Kamppi',sv:'Kampen',
  entrances:[{id:'n14258325022',label:'A',landing:[-826.006,-15,113.847],x:-890,y:16.38,z:140},
    {id:'n256267084',label:'D',landing:[-746.323,-15,57.921],x:-658,y:10.16,z:32}],
  platform:[[-817.7186,-15,141.4596],[-718.3872,-15,74.1301],[-737.1104,-15,46.2804],[-836.5954,-15,113.3828]]}
const letters=['A','B','C'] as const
type XY=readonly [number,number]
const corridors:Record<typeof letters[number],XY[]>={
  A:[[-11.639,-11.4],[-11.35,-2.17]],
  B:[[-34.1,9.04],[-23.1,8.64],[-17.83,8.44],[-13.26,8.50],[-13.0,5.65],[-11.35,-2.17]],
  C:[[-13.12,15.18],[-13.11,11.63],[-12.53,7.45],[-11.35,-2.17]],
}
const point=([s,d]:XY):Point=>kamppiWorld([s,kamppiHallY(s,d),d])
const from=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:.23,pitch:.12})
function footRoute(w:Pick<StationWalkSurface,'move'>,p:WalkPose,targets:readonly Point[],step:number){
  for(const [x,y,z] of targets){
    let attempts=0,d=0
    while((d=Math.hypot(x-p.x,z-p.z))>.007){
      const n=Math.min(step,d)
      assert.ok(attempts++<2500&&w.move(p,n*(x-p.x)/d,n*(z-p.z)/d),
        'blocked '+JSON.stringify({at:kamppiLocal([p.x,p.y,p.z]),next:kamppiLocal([x,y,z])}))
    }
    assert.ok(Math.abs(p.y-y)<.18,'unexpected deck: '+p.y)
  }
}
for(const [i,L] of letters.entries())test('real Kamppi '+L+' door and common west bank in both directions, with no alternate deck',()=>{
  const doors=createKamppiWestStreet('high',source),portal=doors[i],apron=kamppiApron(kamppiWestDoors[i])
  try{
    assert.deepEqual(doors.map(d=>d.label),letters)
    assert.ok(doors.every(d=>d.group===portal.group&&d.contact===portal.contact))
    portal.group.updateMatrixWorld(true)
    for(const offset of [-.78,0,.78]){
      const eye=(u:number)=>new Vector3(...point(apron.planar(u,offset))).add(new Vector3(0,1.62,0))
      const outside=eye(apron.remote+.5),inward=eye(-2).sub(outside)
      const sight=new Raycaster(outside,inward.clone().normalize(),0,inward.length())
      assert.equal(sight.intersectObject(portal.group,true).length,0,L+' sightline across the threshold at '+offset)
    }
    const west=new StreetPortals(doors,new Set([source.id]),new Set(['7-0']))
    assert.equal(west.components.length,1)
    const a=point(apron.planar(.68,0)),b=point(apron.planar(-.43,0))
    assert.ok(crossedStreetPortal(portal.threshold,a,b,true))
    assert.ok(crossedStreetPortal(portal.threshold,b,a,false))
    assert.equal(west.crossing(a,from(b),true)?.entrance,portal.entrance)
    const miss=[point(apron.planar(.32,portal.threshold.halfWidth+.13)),
      point(apron.planar(-.28,portal.threshold.halfWidth+.13))] as const
    assert.equal(west.crossing(miss[0],from(miss[1]),true),undefined)
    const wrong:Point=[a[0],a[1]+3.1,a[2]],wrongIn:Point=[b[0],b[1]+3.1,b[2]]
    assert.equal(west.crossing(wrong,from(wrongIn),true),undefined)
    assert.equal(portal.contact.interaction?.(a),undefined)
    const platform=kamppiWestWalk(kamppiWestRun+3.26)
    const f=stationFrame(source),[x,y,z]=f.local(platform)
    assert.ok(x>10&&x<14&&y===0&&Math.abs(z)<f.half(x)-2)
    const way=[b,...corridors[L].map(point),...([[-7.2,-2.17],[-4.9,-1.2],[-2.78,1.97],[-.43,2.18]] as const).map(point),
      ...[.11,3,10,20,35,48,56.4,kamppiWestRun+.13,kamppiWestRun+1.58].map(u=>kamppiWestWalk(u)),platform]
    for(const dt of [.019,.059]){
      const p=from(a),walk=new StationWalkSurface(portal.contact,{x:0,z:0})
      footRoute(walk,p,[...way,...way.slice(0,-1).reverse(),a],dt)
      assert.equal(p.bearing,.23);assert.equal(p.pitch,.12)
    }
    const mid=kamppiWestWalk(kamppiWestRun*.5)
    const [,my]=mid
    const noLane=kamppiWestWalk(kamppiWestRun*.5,0)
    assert.ok(!stationStep(portal.contact,from(mid),noLane[0],noLane[2]),'crossed a lane separator')
    assert.ok(!portal.contains([mid[0],my+4.2,mid[2]]),'claimed a different deck above the shaft')
    assert.ok(!portal.contains([-658.77,10.22,31.50]),'claimed the other D hall')
  }finally{portal.dispose()}
})

test('exact native island rejoins the same mapped west walk in both directions at centimetre steps',{skip:!archive},()=>{
  const data=packed('metro.rc'), service=metroService(data)
  const st=service.stations.find(s=>s.id===source.id)!
  const [portal]=createKamppiWestStreet('high',st)
  const j=new MetroJourney(service,[],undefined,new Map([[source.id,portal]]))
  j.station=st
  // Exact normal-input Chrome failure after walking back across the
  // existing platform. Journey.move owns both sides of this transition.
  const stuck:Point=[-820.5756279551313,-15,115.41238668851476]
  const [s,,lat]=kamppiLocal(stuck)
  try{
    assert.ok(Math.abs(s-kamppiWestRun-3.52)<.001)
    for(const step of [.002,.007,.011,.019,.034,.059,.087])
      for(const d of [-2.6,-2.18,0,lat,2.6]){
        const p=from(d===lat?stuck:kamppiWestWalk(kamppiWestRun+4.20,d))
        const near=kamppiWestWalk(kamppiWestRun+2.70,d),far=kamppiWestWalk(kamppiWestRun+4.20,d)
        footRoute(j,p,[near,far,near],step)
        assert.equal(p.bearing,.23);assert.equal(p.pitch,.12)
      }
  }finally{portal.dispose()}
})

test('west fitting refuses a moved landmark or different platform',()=>{
  assert.deepEqual(createKamppiWestStreet('light',{...source,platform:source.platform.map(p=>[p[0],p[1]+.43,p[2]])}),[])
  assert.deepEqual(createKamppiWestStreet('light',{...source,entrances:source.entrances.slice(1)}),[])
})

test('exact archived Kamppi west uses only registered source owner; preserved outside approaches and unchanged roof',{skip:!archive},async()=>{
  const manifest=readFile(join(archive!,'release.json'))
  assert.equal(createHash('sha256').update(manifest).digest('hex'),kamppiArchive)
  const st=(packed('metro.rc').stations as Station[]).find(x=>x.id===source.id)!
  assert.deepEqual(st.platform,source.platform)
  const t=hydrate(packed('tiles/-5_0.rc')),old=t.buildings.find(b=>b.id===kamppiWestOwner)!
  const changed=await fitKamppiWestOwner(t),match=changed.buildings.find(b=>b.id===old.id)!
  assert.notEqual(match,old);assert.strictEqual(match.tri,old.tri)
  assert.ok(match.renderTri?.length)
  assert.deepEqual(changed.buildings.filter(b=>b!==match),t.buildings.filter(b=>b!==old))
  assert.strictEqual(changed.walls,t.walls)
  const oldTs=old.renderTri??old.tri,src=old.renderSource
  const untouched=(p:ArrayLike<number>,ids?:Uint32Array)=>Array.from({length:p.length/9},(_,i)=>i).flatMap(i=>{
    const row=Array.from({length:9},(_,j)=>p[i*9+j])
    return Math.min(row[1],row[4],row[7])>2058?[[ids?.[i]??i,...row]]:[]
  })
  assert.ok(untouched(oldTs,src).length>3)
  assert.deepEqual(untouched(match.renderTri!,match.renderSource),untouched(oldTs,src))
  const alternate=old.tri.slice();alternate[0]++
  await assert.rejects(()=>fitKamppiWestOwner({...t,buildings:t.buildings.map(b=>b===old?{...old,tri:alternate}:b)}),/revision changed/)
  const geometry=createKamppiWestStreet('high',st),doors=new StreetPortals(geometry,new Set([source.id]),new Set(['7-0']))
  try{
    const ground=new Ground(JSON.parse(readFile(join(archive!,'city','city.json')).toString()),packed('paths.rc'))
    ground.tiles.set(t.key,t)
    ground.passageContact=(a,x,z)=>doors.pavement(a,x,z)
    for(const [i,portal] of geometry.entries()){
      const a=kamppiApron(kamppiWestDoors[i]),[x,y,z]=portal.streetStart!
      assert.ok(!ground.surface(x,z,y).blocked,'unusable street start '+portal.label)
      const [sx,sz]=a.planar(-.18,0),[end,,zed]=kamppiWorld([sx,y,sz])
      const native=(step:number,seed:{x:number;y:number;z:number})=>{
        const p={...seed},length=Math.hypot(end-p.x,zed-p.z),parts=Math.ceil(length/step)
        const dx=(end-p.x)/parts,dz=(zed-p.z)/parts
        for(let k=0;k<parts;k++)assert.ok(ground.move(p,dx,dz),
          portal.label+' native Ground small step '+step+' blocked at '+JSON.stringify(kamppiLocal([p.x,p.y,p.z])))
        assert.ok(Math.abs(p.y-portal.threshold.point[1])<.10)
      }
      for(const step of [.011,.019,.034,.059,.087])native(step,{x,y:ground.surface(x,z,y).y,z})
      if(portal.label==='A')native(.024,{x:-891.214457432708,y:16.361182082548456,z:139.33266568755386})
      const world=(p:XY)=>kamppiWorld([p[0],y,p[1]])
      for(const du of [.009,.024,.061]){
        const max=portal.label==='A'?2.21:.82
        const p=from(world(a.planar(-.28,0))),walk=new StationWalkSurface(portal.contact,{x:0,z:0})
        let crossed=false,arrived=false
        for(let u=-.28+du;u<=max;u+=du){
          const at=world(a.planar(u,0)),before:Point=[p.x,p.y,p.z]
          assert.ok(walk.move(p,at[0]-p.x,at[2]-p.z),
            portal.label+' cannot step out to public pavement at '+u)
          crossed ||= doors.crossing(before,p,false,source.id)===portal
          const here=ground.surface(p.x,p.z,p.y)
          if(crossed&&!here.missing&&!here.blocked&&here.kind!=='water'&&Math.abs(here.y-p.y)<.15){
            arrived=true;break
          }
        }
        assert.ok(crossed&&arrived,portal.label+' no physical overlap between authored exit and native city pavement')
      }
      const viewRight=[-Math.cos(portal.threshold.outward),-Math.sin(portal.threshold.outward)]
      for(const back of [false,true]){
        const [a,b]=kamppiDoorFascia(kamppiWestDoors[i],back).map(world)
        assert.ok(((b[0]-a[0])*viewRight[0]+(b[2]-a[2])*viewRight[1])*(back?-1:1)>1.6,'mirrored '+portal.label+' sign')
      }
      const [px,pz]=a.planar(.47,portal.threshold.halfWidth+.09),[qx,qz]=a.planar(-.26,portal.threshold.halfWidth+.09)
      assert.equal(doors.crossing(kamppiWorld([px,y,pz]),from(kamppiWorld([qx,y,qz])),true),undefined,
        'adjacent bay or solid wall admits '+portal.label)
      const d=kamppiThreshold(kamppiWestDoors[i])
      assert.ok(Math.hypot(...[d.point[0]-x,d.point[2]-z])<3)
    }
  }finally{geometry[0].dispose()}
})

for(const quality of ['high','light'] as const)test('Kamppi A–D and four vertical cars return through the original pavement crossing at '+quality,{skip:!geometryDir},async t=>{
  const city=geometry(['-5_0','-4_0']),{data,ground}=city
  const station=data.stations.find(s=>s.id===kamppiStation)!
  const doors=[kamppiWestPublic,makeKamppiPublicD()].flatMap(g=>g.build(quality,data.stations,{vuorikatuCover:false}))
  assert.deepEqual(doors.map(d=>d.label),['A','B','C','D'])
  const components=[doors[0],doors[3]]
  const cuts=components.flatMap(d=>[d.stationRoomCut!(),...d.additionalStationRoomCuts!()])
  const model=platformModels([station],quality,false,data.stations,new Map([[kamppiStation,cuts]]))
  t.after(()=>{model.dispose();for(const d of components)d.dispose()})
  await fitKamppiWestOwner(ground.tiles.get('-5_0')!)
  const start=walkingRoom(city,doors,undefined,model.obstacles)
  const plan=([x,,z]:Point):XY=>[x,z]
  const west=(s:number,d:number)=>plan(kamppiWorld([s,0,d]))
  const east=(s:number,d:number)=>plan(narinkkaWorld([s,0,d]))
  const frame=stationFrame(station)
  const deck=(x:number,z:number)=>plan(frame.world([x,0,z]))
  for(const d of doors)for(const direction of [0,1] as const){
    const v=direction?.32:-.32,offset=v*.43
    const path=(p:XY)=>east(p[0],p[1])
    const inside=d.label==='D'?eastHallPath.slice(1).map(path):corridors[d.label as keyof typeof corridors].map(point).map(plan)
    const lane=d.label==='D'?eastV+offset:2.18+offset
    const bank=d.label==='D'?[east(eastHead+1,lane),east(-103,lane)]:[west(-5,0),west(-1.6,lane),west(62,lane)]
    const outside=approach(d.threshold,d.label==='A'?2.48:1.75,v)
    const w=start(d,v,direction,d.label==='A'?2.48:1.75)
    const route=[approach(d.threshold,-1,v),...inside,...bank]
    if(d.label==='D'){
      w.walk(route.slice(0,-2))
      const {centre,end,deck}=kamppiKStair
      w.walk([east(-47.5,centre+1.08+offset),east(end+3,centre+1.08+offset)])
      assert.equal(w.person.y,deck)
      w.walk([east(end+2,centre-1.08+offset),east(-48,centre-1.08+offset),...bank])
    }else w.walk(route)
    if(d.label==='D'||d.label==='A'){
      const along=(f:number)=>d.label==='D'?east(eastHead-f,lane):west(f,lane)
      const last=bank[bank.length-1]
      w.walk([along(38),along(32)])
      assert.ok(w.person.y> -14&&w.person.y<0)
      w.walk([along(38),last])
    }
    assert.equal(w.person.y,-15)
    if(d.label==='A'){
      const service=city.service.routes[direction]
      const stop=service.stops.find(s=>s.station===kamppiStation)!
      const side=stop.side==='left'?1:-1
      const boarding=M300_DOORS.map(d=>{
        const p=service.pose(stop.s+d)
        return [p.x+side*p.tz*2.86,p.z-side*p.tx*2.86] as const
      })
      const k=direction?-1:1
      if(direction)boarding.reverse()
      w.walk([deck(21,-6),deck(21,k*14),...boarding,deck(83,k*15.46),deck(83,-k*14),deck(21,-k*14),deck(21,-6),bank[2]])
    }
    w.walk([...route.slice(0,-1).reverse(),outside])
    assert.deepEqual(w.crossings,['in '+d.label,'out '+d.label])
    const ride=start(d,v,direction,d.label==='A'?2.48:1.75)
    const z=westShafts[direction]+offset,x=eastShafts[direction]+offset
    const landing=d.label==='D'?[...inside.slice(0,4),east(-93,40),east(x,24),east(x,22.94)]:
      [...inside,west(-9,4),west(-7,z),west(-5.84,z)]
    const car=d.label==='D'?east(x,eastLiftV):west(-4,z)
    const bottom=d.label==='D'?[east(x,23.6),east(-91.4,23.6)]:[west(-1,z),west(53,z)]
    const approachPath=[approach(d.threshold,-1,v),...landing]
    const call:Point=d.label==='D'?narinkkaWorld([x,-15,22.94]):kamppiWorld([-2.28,-15,z])
    assert.ok(d.contact.interaction?.(call,true)?.handled)
    assert.equal(d.contact.advanceSupport?.(call,26),undefined)
    ride.walk([...approachPath,26,car,26,...bottom])
    assert.equal(ride.person.y,-15)
    if(d.label==='D'||d.label==='A'){
      const path=d.label==='D'?[deck(101.84,-2.62),deck(101.84,.32),deck(84,.32),deck(84,13)]:
        [deck(16,frame.local(kamppiWorld([53,-15,z]))[2]),deck(16,-14)]
      ride.walk([...path,...path.slice(0,-1).reverse(),bottom[1]])
    }
    ride.walk([bottom[0],car,26,...approachPath.reverse(),outside])
    assert.deepEqual(ride.crossings,['in '+d.label,'out '+d.label])
  }
})
