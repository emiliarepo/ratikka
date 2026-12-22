import {Raycaster,Vector3} from 'three'
import {geometry,geometryDir,platformModels,rideLift,walkingRoom,approach} from './fixtures/metro-geometry.mjs'
import {makeKamppiPublicD,kamppiWestPublic} from '../web/stations/metro/admission/native-kamppi-d.js'
import {westShafts} from '../web/stations/metro/kamppi/west-lift.js'
import {eastShafts,eastLiftV} from '../web/stations/metro/kamppi/east-lift-fit.js'
import {narinkkaWorld,eastHead,eastV,eastToe,eastLane,eastLevel,kamppiKStair,terminalV} from '../web/stations/metro/kamppi/east-fit.js'
import {eastHallPath,kamppiWestWalk} from './fixtures/kamppi-routes.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync as readFile} from 'node:fs'
import {gunzipSync as gzip} from 'node:zlib'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {M300_DOORS} from '../web/vehicles/m300/geometry.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
import {crossedStreetPortal,StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createKamppiEastStreet} from '../web/stations/metro/kamppi/east-street.js'
import {createKamppiWestStreet} from '../web/stations/metro/kamppi/west-street.js'
import {fitKamppiWestOwner,kamppiWestUpper,kamppiApron,kamppiDoorFascia,kamppiArchive,kamppiHallY,kamppiLocal,kamppiStation,kamppiThreshold,
  kamppiWestDoors,kamppiWestOwner,kamppiWestRun,kamppiWorld,westToe} from '../web/stations/metro/kamppi/west-fit.js'
const archive=process.env.RATIKKA_KAMPPI_ARCHIVE
const packed=(name:string)=>JSON.parse(gzip(readFile(join(archive!,'city',name))).toString())
const source:Station={id:kamppiStation,fi:'Kamppi',sv:'Kampen',
  entrances:[{id:'n14258325022',label:'A',landing:[-826.006,-15,113.847],x:-890,y:16.38,z:140},
    {id:'n256267084',label:'D',landing:[-746.323,-15,57.921],x:-658,y:10.16,z:32}],
  platform:[[-817.7186,-15,141.4596],[-718.3872,-15,74.1301],[-737.1104,-15,46.2804],[-836.5954,-15,113.3828]]}
test('Both escalators face down the centre of Kamppi and the health centre doors stay on their streets',()=>{
  const frame=stationFrame(source)
  for(const foot of [kamppiWestWalk(kamppiWestRun,0),narinkkaWorld([eastToe,-15,eastV])])
    assert(Math.abs(frame.local(foot)[2])<.1,'off centre by '+frame.local(foot)[2])
  const [x,y,z]=kamppiWestWalk(0,0)
  assert(Math.hypot(x+871.84178,y-16.56,z-147.323519)<.002,'bank left the mapped upper landing')
  const entries=[[-890.061,141.076],[-896.764,175.05],[-872.854,169.338]]
  for(const [i,d] of kamppiWestDoors.entries()){
    const [x,,z]=kamppiThreshold(d).point
    assert(Math.hypot(x-entries[i][0],z-entries[i][1])<.002)
  }
})
const letters=['A','B','C'] as const
type XY=readonly [number,number]
const corridors:Record<typeof letters[number],XY[]>={
  A:[[-11.639,-20.41],[-11.7,-8.13],[-11.35,-2.17]],
  B:[[-34.1,.69],[-23.1,.54],[-17.83,.21],[-13.26,.15],[-11.35,-2.17]],
  C:[[-13.12,8.2],[-13.11,5.63],[-12.53,2.45],[-11.35,-2.17]],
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
    const way=[b,...corridors[L].map(point),...([[-8.47,-6.05],[-5.24,-5.87],[-2.41,-6.57],[-.78,-6.28]] as const).map(point),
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
  const stuck=kamppiWestWalk(kamppiWestRun+3.52,1.79)
  const [s,,lat]=kamppiLocal(stuck)
  try{
    assert.ok(Math.abs(s-westToe-3.52)<.001)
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

test('West escalators carry an off-centre rider in the lane direction without changing the view',()=>{
  const [portal]=createKamppiWestStreet('high',source)
  try{
    for(const hz of [15,60])for(const lane of [-1.78,0,1.78])for(const side of [-.47,.47]){
      const down=lane>0,d=lane+side
      const p=from(kamppiWestWalk(down?.58:kamppiWestRun-.58,d))
      const walk=new StationWalkSurface(portal.contact,{x:0,z:0})
      for(let i=0;i<130*hz;i++){
        walk.step(p,{},1/hz)
        if(!portal.contact.carry?.([p.x,p.y,p.z]))break
      }
      const target=kamppiWestWalk(down?kamppiWestRun:0,d)
      assert(Math.abs(p.y-target[1])<.01&&Math.hypot(p.x-target[0],p.z-target[2])<.48,
        'stalled on '+d+' at '+kamppiLocal([p.x,p.y,p.z]))
      assert.equal(p.bearing,.23)
      assert.equal(p.pitch,.12)
      const end=down?kamppiWestRun+3.26:-1.6
      const step=kamppiWestWalk(down?kamppiWestRun+1.31:-.68,d)
      footRoute(walk,p,[step,kamppiWestWalk(end,d)],2.2/hz)
    }
  }finally{portal.dispose()}
})

test('reader rails stop a sideways crossing without blocking the lanes at either bank',t=>{
  const [west]=createKamppiWestStreet('light',source),[east]=createKamppiEastStreet('light',source)
  t.after(()=>{west.dispose();east.dispose()})
  const e=(s:number,d:number)=>narinkkaWorld([eastHead+s,eastLevel,eastV+d])
  for(const z of [-11.28,-4.87])
    assert(west.contact.obstructed(point([-5.98,z-.45]),point([-5.98,z+.45])))
  for(const z of [-10.22,-8.58,-7.12,-5.68])
    assert(!west.contact.obstructed(point([-5.91,z]),point([-4.83,z])))
  for(const side of [-1,1])
    assert(east.contact.obstructed(e(.69,side*eastLane),e(.69,side*eastLane*2)))
  for(const z of [-eastLane,0,eastLane])
    assert(!east.contact.obstructed(e(2.4,z),e(.07,z)))
})

test('Kamppi B curves into A past the blue wall without crossing the fare line',()=>{
  const [portal]=createKamppiWestStreet('high',source)
  try{
    const walk=new StationWalkSurface(portal.contact,{x:0,z:0})
    const bend=Array.from({length:15},(_,i):XY=>{
      const a=i*Math.PI/28
      return [-24.4+9.3*Math.sin(a),-10.8+9.3*Math.cos(a)]
    })
    const route:XY[]=[[-35.9,.61],[-31,-1.5],...bend,[-15.1,-17.5],[-11.75,-19.65],[-11.73,-23.48]]
    const p=from(point(route[0]))
    footRoute(walk,p,route.map(point),.053)
    footRoute(walk,p,route.reverse().map(point),.094)
    const q=from(point(bend[7]))
    for(let i=0;i<30;i++)walk.move(q,-.04,-.04)
    const [s,,d]=kamppiLocal([q.x,q.y,q.z])
    assert(Math.hypot(s+24.4,d+10.8)>8.39,'walked through the glazing')
  }finally{portal.dispose()}
})

test('The health centre basement clears the western incline and both moving lift cabins',{skip:!geometryDir},async()=>{
  const {ground}=geometry(['-5_0'])
  const tile=ground.tiles.get('-5_0')!
  const fitted=await fitKamppiWestOwner(tile,true)
  const shell=fitted.buildings.find(o=>o.id===kamppiWestOwner)!
  const mesh=shell.renderTri!
  const vertex=(i:number)=>new Vector3(tile.x+96+mesh[i]/100,mesh[i+1]/100,tile.z+96+mesh[i+2]/100)
  function clear([x,y,z]:Point){
    const ray=new Raycaster(new Vector3(x,y+.03,z),new Vector3(0,1,0)).ray
    for(let i=0;i<mesh.length;i+=9){
      const p=ray.intersectTriangle(vertex(i),vertex(i+3),vertex(i+6),false,new Vector3())
      assert(!p||p.y-y>2.42,'building through lower level at '+kamppiLocal([x,y,z]))
    }
  }
  for(const d of [-3,-2.18,-.43,0,.43,2.18,3])for(let s=0;s<kamppiWestRun;s+=.49)clear(kamppiWestWalk(s,d))
  for(const d of westShafts)for(const edge of [-.7,.7])clear(kamppiWorld([-4,10,d+edge]))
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
  assert.deepEqual(doors.map(d=>d.label),['A','B','C','D','Narinkka 1'])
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
  for(const d of doors.slice(0,4))for(const direction of [0,1] as const){
    const v=direction?.32:-.32,offset=v*.43
    const path=(p:XY)=>east(p[0],p[1])
    const inside=d.label==='D'?eastHallPath.slice(1).map(path):corridors[d.label as keyof typeof corridors].map(point).map(plan)
    const lane=d.label==='D'?eastV+offset:1.78+offset
    const bank=d.label==='D'?[east(eastHead+1,lane),east(-103,lane)]:[
      west(-8.56,-6.18),west(-5.24,-5.87),plan(kamppiWestWalk(-1.6,lane)),
      plan(kamppiWestWalk(kamppiWestRun,lane)),plan(kamppiWestWalk(kamppiWestRun+4.51,lane))]
    const outside=approach(d.threshold,d.label==='A'?2.48:1.75,v)
    const w=start(d,v,direction,d.label==='A'?2.48:1.75)
    const route=[approach(d.threshold,-1,v),...inside,...bank]
    if(d.label==='D'){
      w.walk(route.slice(0,-2))
      const {end,deck}=kamppiKStair
      const step=(u:number,d:number)=>east(u,terminalV(u)+d+offset)
      w.walk([step(-47.5,1.08),step(end+3,1.08)])
      assert.equal(w.person.y,deck)
      w.walk([step(end+2,-1.08),step(-48,-1.08),...bank])
    }else w.walk(route)
    if(d.label==='D'||d.label==='A'){
      const along=(f:number)=>d.label==='D'?east(eastHead-f,lane):plan(kamppiWestWalk(f,lane))
      const last=bank[bank.length-1]
      const comb=d.label==='A'?[along(kamppiWestRun)]:[]
      w.walk([...comb,along(38),along(32)])
      assert.ok(w.person.y> -14&&w.person.y<0)
      const at=w.at()
      w.resume()
      assert.deepEqual(w.at(),at)
      w.walk([along(38),...comb,last])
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
      w.walk([deck(21,-6),deck(21,k*14),...boarding,deck(83,k*15.46),deck(83,-k*14),deck(21,-k*14),deck(21,-6),bank[bank.length-1]])
    }
    w.walk([...route.slice(0,-1).reverse(),outside])
    assert.deepEqual(w.crossings,['in '+d.label,'out '+d.label])
    const ride=start(d,v,direction,d.label==='A'?2.48:1.75)
    const z=westShafts[direction]+offset,x=eastShafts[direction]+offset
    const landing=d.label==='D'?[...inside.slice(0,4),east(-93,40),east(x,eastLiftV+2.86),east(x,eastLiftV+1.8)]:
      [...inside,west(-9,4),west(-7,z),west(-5.84,z)]
    const car=d.label==='D'?east(x,eastLiftV):west(-4,z)
    const upper=d.label==='D'?eastLevel:kamppiWestUpper
    const bottom=d.label==='D'?[east(x,eastLiftV+2.46),east(x,eastLiftV+4.25)]:[west(-1,z),deck(-47,13.4),deck(-25,13.4),deck(6,13.4)]
    const approachPath=[approach(d.threshold,-1,v),...landing]
    const call:Point=d.label==='D'?narinkkaWorld([x,-15,eastLiftV+1.8]):kamppiWorld([-2.28,-15,z])
    assert.ok(d.contact.interaction?.(call,true)?.handled)
    assert.equal(d.contact.advanceSupport?.(call,26),undefined)
    ride.walk([...approachPath,26,car,rideLift(upper,-15),...bottom])
    assert.equal(ride.person.y,-15)
    if(d.label==='D'||d.label==='A'){
      if(d.label==='A'){
      ride.walk([deck(-25,13.4)])
      assert.equal(ride.resume().person.y,-15)
    }
    const path=d.label==='D'?[deck(101.84,11.93),deck(84,12),deck(84,-13)]:
        [deck(20,13.4),deck(20,-14)]
      ride.walk([...path,...path.slice(0,-1).reverse(),bottom.at(-1)!])
    }
    ride.walk([...bottom.slice(0,-1).reverse(),car,rideLift(upper,-15),...approachPath.reverse(),outside])
    assert.deepEqual(ride.crossings,['in '+d.label,'out '+d.label])
  }
})

test('Narinkka 1 walks the pavilion, both K approaches and the E hall from the same square',{skip:!geometryDir},t=>{
  const city=geometry(['-4_0','-4_-1']),{data}=city
  const doors=makeKamppiPublicD().build('high',data.stations,{vuorikatuCover:false})
  const [d,night]=doors
  assert.ok(night,'the terminal has its own entrance from Narinkka')
  assert.equal(d.contact,night.contact)
  assert.equal(d.group,night.group)
  t.after(()=>d.dispose())
  const station=data.stations.find(s=>s.id===kamppiStation)!
  const cuts=[d.stationRoomCut!(),...d.additionalStationRoomCuts!()]
  const art=platformModels([station],'high',false,data.stations,new Map([[station.id,cuts]]))
  t.after(()=>art.dispose())
  const start=walkingRoom(city,doors,undefined,art.obstacles)
  const at=(u:number,v:number):XY=>{
    const [x,,z]=narinkkaWorld([u,0,v])
    return [x,z]
  }
  const along=(u:number,d:number)=>at(u,terminalV(u)+d)
  const stairs=(side:number)=>[18.5,16,9,5,2.4].map(u=>along(u,side*1.08+.12))
  for(const direction of [0,1] as const){
    const offset=direction?.38:-.34,entrance=approach(night.threshold,-1.2,offset)
    const w=start(night,offset,direction,2.12)
    w.walk([entrance,...stairs(-1)])
    assert.equal(w.person.y,kamppiKStair.deck)
    w.walk([along(2.4,4.6),along(-29.3,4.6),along(-48.7,4.6),along(-88,4.6)])
    assert.equal(w.resume().person.y,kamppiKStair.deck)
    const car=eastShafts[direction]
    w.walk([at(car,eastLiftV-1.92),10,at(car,eastLiftV),25,at(car,eastLiftV+3.68)])
    assert.equal(w.person.y,-15)
    w.walk([at(car,eastLiftV)])
    w.lift(25)
    w.lift(25)
    w.walk([at(car,eastLiftV-2.03),
      along(-88,4.6),along(-48.7,4.6),along(2.24,4.6),...stairs(1).reverse(),entrance,approach(night.threshold,2.12,offset)])
    assert.deepEqual(w.crossings,['in Narinkka 1','out Narinkka 1'])
    const v=8.96+offset*.48,ride=start(night,offset,direction,2.12)
    const path=[entrance,at(20.3,13.8),at(19.65,v),at(17.91,v)]
    ride.walk([...path,at(15.96,v),11,at(13.71,v),along(1.5,-4.41)])
    assert.equal(ride.person.y,kamppiKStair.deck)
    ride.walk([at(13.71,v),at(15.96,v),11,...path.reverse(),approach(night.threshold,2.12,offset)])
    assert.deepEqual(ride.crossings,['in Narinkka 1','out Narinkka 1'])
    const across=start(night,offset,direction,2.12)
    across.walk([entrance,at(19.87,13.66),at(19.94,6.1+offset),at(1.1,6.1+offset),at(-49.4,6.1+offset),
      at(-49.4,16),at(-49.55,eastV),...eastHallPath.slice(1).reverse().map(([u,v])=>at(u,v)),approach(d.threshold,1.8,offset)])
    assert.deepEqual(across.crossings,['in Narinkka 1','out D'])
  }
})

test('Kamppi B and D share the E bus hall by the lift, escalators and fixed stair',{skip:!geometryDir},async t=>{
  const city=geometry(['-5_0','-4_0'])
  const doors=[kamppiWestPublic,makeKamppiPublicD()].flatMap(g=>g.build('high',city.data.stations,{vuorikatuCover:false}))
  const [,b,,d]=doors
  t.after(()=>{b.dispose();d.dispose()})
  await b.fitTile!(city.ground.tiles.get('-5_0')!)
  const start=walkingRoom(city,doors)
  const plan=([x,,z]:Point):XY=>[x,z]
  const west=(s:number,z:number)=>plan(kamppiWorld([s,0,z]))
  const east=(s:number,z:number)=>plan(narinkkaWorld([s,0,z]))
  for(const [i,lane] of [3.53,7.44,0].entries()){
    const v=i===1?-.28:.26,door=approach(b.threshold,-1.3,v)
    const w=start(b,v,0,1.9)
    const upper=[door,west(-31.5,.75+v),west(-31.5,4.27)]
    const stairs=(z:number)=>[west(-30.16,4.23),west(-30.16,z),west(-26,z),west(-15.27,z)]
    const car=[west(-32,4.82),west(-32,7.18),11,west(-32,7.18),west(-32,10.05)]
    const path=[...(lane?[west(-15.27,14.4)]:[west(-32,13.4)]),east(-249,40.5),east(-205,40.74),east(-141,40.6+v)]
    w.walk([...upper,...(lane?stairs(lane):car),...path])
    assert.equal(w.resume().person.y,10.335)
    const eastern=[east(-93.1,40.24),east(-38,40.41),east(-8,40.95),approach(d.threshold,-1.25,v)]
    w.walk(eastern)
    if(i===1){
      w.walk([approach(d.threshold,2.38,v)])
      assert.deepEqual(w.crossings,['in B','out D'])
      continue
    }
    w.walk([...eastern.slice(0,-1).reverse(),...path.reverse(),...(lane?stairs(5.43).reverse():car.reverse()),
      ...upper.reverse(),approach(b.threshold,1.9,v)])
    assert.deepEqual(w.crossings,['in B','out B'])
  }
})
