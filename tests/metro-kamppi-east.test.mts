import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync as file} from 'node:fs'
import {gunzipSync as ungzip} from 'node:zlib'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {createKamppi} from '../web/town/landmarks/kamppi/index.js'
import {kamppiDLeaf} from '../web/town/landmarks/kamppi/facade.js'
import {createKamppiEastStreet} from '../web/stations/metro/kamppi/east-street.js'
import {createKamppiWestStreet} from '../web/stations/metro/kamppi/west-street.js'
import {eastApron,eastDeckJoin,eastHead,eastLane,eastLevel,eastPlatform,eastRun,eastToe,eastV,
  eastVestibule,eastVestibuleHalf,historicKamppiLevels,kamppiArchive,kamppiD,kamppiEastPackMatches,
  kamppiKStair,kamppiStation,narinkkaDoor,narinkkaLocal,narinkkaStart,narinkkaWorld} from '../web/stations/metro/kamppi/east-fit.js'
import {eastHallPath,eastPath,inEastHall,narinkkaOwner} from './fixtures/kamppi-routes.mjs'
import {crossedStreetPortal,joinStationContact,StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {createStations} from '../web/stations/parts/platforms/index.js'
import {stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
const root=process.env.RATIKKA_KAMPPI_ARCHIVE
const raw=(name:string)=>file(join(root!,'city',name))
const rc=(name:string)=>JSON.parse(ungzip(raw(name)).toString())
const st:Station={id:kamppiStation,fi:'Kamppi',sv:'Kampen',
  entrances:[{id:'n14258325022',label:'A',landing:[-826.006,-15,113.847],x:-890,y:16.38,z:140},
    {id:kamppiD,label:'D',landing:[-746.323,-15,57.921],x:-658,y:10.16,z:32}],
  platform:[[-817.7186,-15,141.4596],[-718.3872,-15,74.1301],[-737.1104,-15,46.2804],[-836.5954,-15,113.3828]]}
const p=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:1.18,pitch:.15})
const hall=(u:number,v:number)=>narinkkaWorld([u,eastApron(u,v)??eastLevel,v])
const route=eastHallPath.slice(1).map(([u,v])=>hall(u,v))
function walk(w:Pick<StationWalkSurface,'move'>,player:WalkPose,points:readonly Point[],pace:number){
  for(const dest of points){
    const [x,y,z]=dest
    for(let i=0;;i++){
      const dx=x-player.x,dz=z-player.z,remaining=Math.hypot(dx,dz),step=Math.min(pace,remaining)
      if(remaining<.004)break
      const at=narinkkaLocal([player.x,player.y,player.z])
      assert.ok(i<7000&&w.move(player,dx*step/remaining,dz*step/remaining),
        JSON.stringify({at,target:narinkkaLocal(dest),step,y}))
    }
    assert.ok(Math.abs(y-player.y)<.19)
  }
}
test('Kamppi east grade follows the section and actual stair sightline, not the 33m waypoint proxy',()=>{
  assert.ok(kamppiEastPackMatches(st))
  assert.ok(!kamppiEastPackMatches({...st,entrances:st.entrances.map(e=>e.id===kamppiD?{...e,x:e.x+12}:e)}))
  assert.deepEqual(historicKamppiLevels,{E:9.8,K:3.5,M:-13.5})
  // The lower end seen in a photograph.
  assert.ok(-91.016-eastToe>6.9)
  assert.ok(Math.abs(Math.atan2(eastLevel-eastPlatform,eastRun-2.15)*180/Math.PI-30.73)<.2)
  assert.ok(!inEastHall(kamppiKStair.start+1.1,kamppiKStair.centre))
  assert.ok(!inEastHall(-30,26),'do not draw a shortcut from Narinkka across private shops')
  const f=stationFrame(st)
  for(const d of [eastRun,eastRun+2,eastDeckJoin]){
    const [x,y,z]=f.local(eastPath(d))
    assert.ok(x>70&&x<106&&y===0&&Math.abs(z)<f.half(x)-4)
  }
})

test('All five platform doors under the Kamppi sign allow a turn back and stop the player at the frames',()=>{
  const [room]=createKamppiEastStreet('high',st,true)
  const surface=new StationWalkSurface(room.contact,{x:0,z:0})
  try{
    for(const lane of [-1.76,-.81,0,.81,1.76]){
      const offset=Math.abs(lane)===.81?.04:.15
      for(const q of [lane-offset,lane+offset]){
        const edge=eastPath(eastRun+3.46,q),middle=eastPath(eastRun+2.86,q),clear=eastPath(eastRun+1.78,q)
        const player=p(edge)
        walk(surface,player,[middle,edge,clear,edge],.053)
      }
    }
    for(const post of [-1.15,-.465,.465,1.15]){
      const [x,,z]=eastPath(eastRun+3,post)
      assert.equal(stationStep(room.contact,p(eastPath(eastRun+3.41,post)),x,z),undefined)
    }
  }finally{room.dispose()}
})

test('from Narinkka E the left lane carries riders down, the middle and right lanes return to E',()=>{
  const [room]=createKamppiEastStreet('high',st,true)
  try{
    for(const lane of [eastLane,0,-eastLane]){
      const rider=p(eastPath(14,lane)),walk=new StationWalkSurface(room.contact,{x:0,z:0})
      for(let i=0;i<120;i++)walk.step(rider,{},1/60)
      const [u,,v]=narinkkaLocal([rider.x,rider.y,rider.z])
      assert.ok(lane>0?u<eastHead-14.4:u>eastHead-13.6)
      assert.ok(Math.abs(v-eastV-lane)<.01)
      assert.equal(rider.bearing,1.18)
    }
  }finally{room.dispose()}
})

for(const rate of [.009,.044,.086])test('real D to separated E hall and existing island round trip with '+rate+'m input steps',()=>{
  const [d]=createKamppiEastStreet('high',st),from=hall(.76,eastVestibule)
  const top=[hall(-50.59,eastV-eastLane),eastPath(-.74,-eastLane)]
  const stairs=[.17,1.1,8,17,28,38,44.5,44.99,46.15,47.97].map(s=>eastPath(s,-eastLane))
  try{
    const actor=p(from),sw=new StationWalkSurface(d.contact,{x:0,z:0})
    walk(sw,actor,[...route,...top,...stairs,...stairs.slice(0,-1).reverse(),...top.slice().reverse(),...route.slice().reverse(),from],rate)
    assert.equal(actor.bearing,1.18);assert.equal(actor.pitch,.15)
    assert.equal(d.contact.interaction,undefined)
    const pocket=narinkkaWorld([kamppiKStair.start+2,kamppiKStair.deck,kamppiKStair.centre])
    assert.ok(!d.contains(pocket)&&!stationStep(d.contact,p(pocket),pocket[0],pocket[2]))
    const tread=eastPath(19,-eastLane),divider=eastPath(19,-eastLane*.5)
    assert.ok(!stationStep(d.contact,p(tread),divider[0],divider[2]))
    assert.equal(crossedStreetPortal(narinkkaDoor,from,route[0],true),true)
    const x=hall(.32,eastVestibule+eastVestibuleHalf+.21),y=hall(-.30,eastVestibule+eastVestibuleHalf+.21)
    assert.equal(crossedStreetPortal(narinkkaDoor,x,y,true),false)
    assert.equal(d.terrainCut(-912,110,130),'','only the small east footprint owns a surface opening')
  }finally{d.dispose()}
})

test('existing Kamppi procedural facade opens only the real D leaf',()=>{
  assert.ok(Math.abs(narinkkaLocal(narinkkaDoor.point)[2]-kamppiDLeaf.centre)<1e-9)
  assert.equal(narinkkaDoor.halfWidth,kamppiDLeaf.half)
  const old=createKamppi(2),current=createKamppi(2,true)
  const ray=(a:number,b:number,h:number,v:number,group:typeof old.group)=>{
    const A=new Vector3(...narinkkaWorld([a,h,v])),B=new Vector3(...narinkkaWorld([b,h,v]))
    const cast=new Raycaster(A,B.clone().sub(A).normalize(),.02,A.distanceTo(B)-.02)
    group.updateMatrixWorld(true)
    return !!cast.intersectObject(group,true).length
  }
  try{
    assert.ok(ray(2,-1,11.84,eastVestibule,old.group))
    assert.ok(!ray(2,-1,11.84,eastVestibule,current.group))
    for(const lateral of [-4.2,2.46,4.09])assert.ok(ray(2,-1,11.84,eastVestibule+lateral,current.group))
    assert.ok(ray(2,-1,20,eastVestibule,current.group))
    assert.equal(old.group.children.length,current.group.children.length)
  }finally{old.dispose();current.dispose()}
})

test('archived Narinkka ground, same east deck and untouched west access coexist in native movement',{skip:!root},()=>{
  const manifest=file(join(root!,'release.json'))
  assert.equal(createHash('sha256').update(manifest).digest('hex'),kamppiArchive)
  const svc=metroService(rc('metro.rc')),station=svc.stations.find(s=>s.id===st.id)!
  assert.deepEqual(station.platform,st.platform)
  const d=createKamppiEastStreet('high',station)[0],west=createKamppiWestStreet('high',station)
  try{
    const portals=new StreetPortals([...west,d],new Set([st.id]),new Set(['7-0']))
    assert.equal(portals.components.length,2)
    assert.deepEqual(portals.atStation(st.id).map(x=>x.label),['A','B','C','D'])
    assert.deepEqual(portals.roomExits(st.id,narinkkaWorld([-10,eastLevel,41])).map(q=>q.label),['D'])
    assert.deepEqual(portals.roomExits(st.id,[-882.5,16.566,151.99]).map(q=>q.label),['A','B','C'])
    const ground=new Ground(JSON.parse(raw('city.json').toString()),rc('paths.rc'))
    const t=hydrate(rc('tiles/-4_0.rc'));ground.tiles.set(t.key,t)
    const packed=t.buildings.find(b=>b.id===narinkkaOwner)
    assert.ok(packed&&packed.tri.length>0,'exact custom render owner belongs to the frozen tile')
    ground.passageContact=(at,x,z)=>portals.pavement(at,x,z)
    const [x,y,z]=narinkkaStart
    assert.equal(ground.surface(x,z,y).blocked,false)
    for(const step of [.009,.019,.039,.077]){
      const player={x,y:ground.surface(x,z,y).y,z},path=hall(-.19,eastVestibule)
      const total=Math.hypot(path[0]-x,path[2]-z),n=Math.ceil(total/step)
      for(let i=0;i<n;i++)assert.ok(ground.move(player,(path[0]-x)/n,(path[2]-z)/n),
        'ground ingress '+JSON.stringify(narinkkaLocal([player.x,player.y,player.z]))+' '+step)
      const w=new StationWalkSurface(d.contact,{x:0,z:0}),here={...p(path),...player}
      let surfaced=false
      for(let u=-.19+step;u<1.05;u+=step){
        const at=hall(u,eastVestibule)
        assert.ok(w.move(here,at[0]-here.x,at[2]-here.z))
        const back=ground.surface(here.x,here.z,here.y)
        if(u>0&&!back.missing&&!back.blocked&&Math.abs(back.y-here.y)<.15){surfaced=true;break}
      }
      assert.ok(surfaced)
    }
    const journey=new MetroJourney(svc,[],undefined,new Map([[st.id,{
      contact:joinStationContact(d.contact,west[0].contact),contains:at=>d.contains(at)||west[0].contains(at),
    }]]))
    journey.station=station
    for(const mm of [.003,.011,.019,.038,.074])
      for(const lane of [-eastLane,0,eastLane]){
        const from=eastPath(eastDeckJoin+.63,lane),inward=eastPath(eastDeckJoin-.64,lane)
        const player=p(from)
        walk(journey,player,[inward,from,inward],mm)
      }
  }finally{d.dispose();west[0].dispose()}
})


test('D aisle witness steers clear of native benches; the original stopped pose remains blocked',{skip:!root},()=>{
  const svc=metroService(rc('metro.rc')),station=svc.stations.find(s=>s.id===st.id)!
  const [d]=createKamppiEastStreet('high',station),[w]=createKamppiWestStreet('high',station)
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  const ctx=new Proxy<Record<string,unknown>>({},{get(t,k:string){
    return t[k]??(k==='createImageData'?(width:number,height:number)=>({data:new Uint8Array(width*height*4)}):
      ()=>({addColorStop(){}}))
  }})
  const metroArt=()=>{
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
    try{return createStations([station],'high',false,[station],new Map([[st.id,[w.stationRoomCut!(),d.stationRoomCut!()]]]))}
    finally{
      if(previous)Object.defineProperty(globalThis,'document',previous)
      else Reflect.deleteProperty(globalThis,'document')
    }
  }
  const art=metroArt()
  try{
    const j=new MetroJourney(svc,art.obstacles,undefined,new Map([[st.id,{
      contact:joinStationContact(d.contact,w.contact),contains:at=>d.contains(at)||w.contains(at),
    }]]))
    j.station=station
    const bad=stationFrame(station).world([90.01,0,-10.052])
    const bench=art.obstacles.find(o=>o.radius===.64&&Math.hypot(bad[0]-o.x,bad[2]-o.z)<.42)
    assert.ok(bench,'the crowded aisle control must encounter the original bench')
    const from=narinkkaWorld([eastToe-4.67,eastPlatform,eastV-eastLane])
    const clear=narinkkaWorld([eastToe-4.67,eastPlatform,eastV+.61])
    const aim=p(from)
    walk(j,aim,[clear,from],.013)
    const stuck=p([-758.8722617168025,-15,68.0631673519753]),l=Math.hypot(bad[0]-stuck.x,bad[2]-stuck.z)
    assert.equal(j.move(stuck,(bad[0]-stuck.x)/l*.018,(bad[2]-stuck.z)/l*.018),false)
  }finally{art.dispose();d.dispose();w.dispose()}
})
