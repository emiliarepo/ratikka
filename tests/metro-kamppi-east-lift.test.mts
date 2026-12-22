import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync as read} from 'node:fs'
import {gunzipSync as gun} from 'node:zlib'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {approach,geometry,geometryDir,platformModels,walkingRoom} from './fixtures/metro-geometry.mjs'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {createKamppiEastStreet} from '../web/stations/metro/kamppi/east-street.js'
import {createKamppiWestStreet} from '../web/stations/metro/kamppi/west-street.js'
import {createNarinkkaMetroLift} from '../web/stations/metro/kamppi/east-lift.js'
import {eastApron,eastLevel,eastPlatform,eastVestibule,kamppiKStair,terminalV,kamppiArchive,kamppiStation,
  narinkkaLocal,narinkkaStart,narinkkaWorld} from '../web/stations/metro/kamppi/east-fit.js'
import {eastHallPath,eastLiftCentre,eastLiftEWay,eastLiftEntry,eastLiftKWay} from './fixtures/kamppi-routes.mjs'
import {eastLiftAperture,eastLiftFace,eastLiftFits,eastLiftK,eastLiftRear,eastShafts,eastLiftU,eastLiftV,
  eastOtherLiftU} from '../web/stations/metro/kamppi/east-lift-fit.js'
import {createStations} from '../web/stations/parts/platforms/index.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {joinStationContact,StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'

const archive=process.env.RATIKKA_KAMPPI_ARCHIVE
const raw=(p:string)=>read(join(archive!,'city',p))
const rc=(p:string)=>JSON.parse(gun(raw(p)).toString())
const asWalker=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:2.45,pitch:-.38})
const at=(p:WalkPose):Point=>[p.x,p.y,p.z]
const upper=(u:number,v:number)=>narinkkaWorld([u,eastApron(u,v)??eastLevel,v])
const upperPath=[upper(.58,eastVestibule),upper(-2.0,eastVestibule),upper(-16,40.9),...eastLiftEWay.map(([u,v])=>upper(u,v))]
const name='H72153 east same-side E/M lift'

test(name+' opens each side only at its floor and rejects the jamb or an uncalled car',()=>{
  const w=createNarinkkaMetroLift(),{contact,snapshot}=w
  try{
    const start=eastLiftEntry(0),board=eastLiftCentre(0),base=eastLiftCentre(1),low=eastLiftEntry(1)
    const moment=(u:number,v:number,y=eastLevel)=>narinkkaWorld([u,y,v])
    const blocked=moment(eastLiftU,eastLiftV-1.34)
    const wrong=moment(eastLiftU,eastLiftV,eastLiftK)
    const offset=moment(eastLiftU+eastLiftAperture-.13,eastLiftFace-.07)
    const callA=moment((eastOtherLiftU+eastLiftU)/2,eastLiftFace+.53,eastPlatform)
    const passengerAtIdleNeighbor=moment(eastOtherLiftU,eastLiftFace+.44,eastPlatform)
    assert.equal(contact.interaction?.(passengerAtIdleNeighbor,true),undefined,'passive second car cannot impersonate the working shaft')
    assert.equal(contact.interaction?.(callA)?.label,'Call lift')
    assert.equal(contact.interaction?.(wrong,true),undefined)
    assert.equal(contact.floor(eastLiftEntry(2),wrong[0],wrong[2]),undefined)
    assert.equal(stationStep(contact,asWalker(low),base[0],base[2]),undefined)
    assert.ok(contact.obstructed(blocked,board))
    assert.ok(contact.obstructed(start,offset),'a nominal open leaf is not body width adjacent to the jamb')
    assert.equal(contact.interaction?.(start,true)?.handled,undefined)
    assert.equal(contact.canSave?.(board),false)
    assert.ok(contact.interaction?.(board,true)?.handled)
    assert.equal(snapshot().phase,'closing')
    assert.ok(contact.obstructed(board,blocked))
    assert.equal(contact.advanceSupport?.(board,21),eastLiftK)
    assert.deepEqual(snapshot().doors,[0,0,1])
    assert.ok(contact.interaction?.(wrong,true)?.handled)
    const keep=contact.advanceSupport?.(wrong,7)!
    assert.equal(snapshot().phase,'travelling')
    assert.ok(keep<eastLiftK&&keep>eastPlatform)
    assert.deepEqual(snapshot().doors,[0,0,0])
    assert.ok(contact.obstructed([board[0],keep,board[2]],low))
    assert.equal(contact.advanceSupport?.([board[0],keep,board[2]],14),eastPlatform)
    assert.deepEqual(snapshot().doors,[0,1,0])
    assert.ok(contact.interaction?.(base,true)?.handled)
    assert.equal(contact.advanceSupport?.(base,24),eastLevel)
    assert.deepEqual(snapshot().doors,[1,0,0])
    assert.equal(contact.interaction?.(callA,true)?.handled,true,'shared pier calls the actual H72153 car')
    assert.equal(contact.advanceSupport?.(callA,21),undefined,'empty call does not move a passenger who is outside the shaft')
    assert.deepEqual(snapshot().doors,[0,1,0])
  }finally{w.dispose()}
})

function walk(j:MetroJourney,points:readonly Point[],speed:number){
  const p=j.person
  for(const [x,y,z] of points){
    let i=0
    for(;;){
      const dx=x-p.x,dz=z-p.z,remain=Math.hypot(dx,dz),d=Math.min(speed,remain)
      if(remain<.004)break
      assert.ok(i++<18000&&j.move(p,dx*d/remain,dz*d/remain),
        'blocked '+JSON.stringify({at:narinkkaLocal(at(p)),target:narinkkaLocal([x,y,z]),step:d}))
    }
    assert.ok(Math.abs(p.y-y)<.019)
  }
}

test(name+' actual route from D upper hall to the exact unchanged native island and back at 15/60Hz',{skip:!archive},()=>{
  assert.equal(createHash('sha256').update(read(join(archive!,'release.json'))).digest('hex'),kamppiArchive)
  const service=metroService(rc('metro.rc')),station=service.stations.find(s=>s.id===kamppiStation)!
  assert.ok(eastLiftFits(station))
  const [old]=createKamppiEastStreet('high',station)
  const [withLift]=createKamppiEastStreet('high',station,true),west=createKamppiWestStreet('high',station)
  const portals=new StreetPortals([...west,withLift],new Set([station.id]),new Set(['7-0']))
  assert.equal(portals.components.length,2)
  assert.deepEqual(portals.doors.map(p=>p.label),['A','B','C','D'])
  assert.equal(old.threshold,withLift.threshold,'the actual exterior aperture remains unchanged')
  assert.equal(old.streetStart,withLift.streetStart)
  assert.equal(old.contact.interaction,undefined)
  assert.equal(old.contains(upper(-82,40.02)),false)
  assert.equal(withLift.contains(upper(-82,40.02)),true)
  assert.equal(withLift.additionalStationRoomCuts?.().length,2)
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  const ctx=new Proxy<Record<string,unknown>>({},{get(t,k:string){
    return t[k]??(k==='createImageData'?(width:number,height:number)=>({data:new Uint8Array(width*height*4)}):
      ()=>({addColorStop(){}}))
  }})
  const art=(()=>{
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
    try{return createStations([station],'high',false,[station],new Map([[station.id,[withLift.stationRoomCut!(),...(withLift.additionalStationRoomCuts?.()??[]),west[0].stationRoomCut!()]]]))}
    finally{if(previous)Object.defineProperty(globalThis,'document',previous);else Reflect.deleteProperty(globalThis,'document')}
  })()
  try{
    const ground=new Ground(JSON.parse(raw('city.json').toString()),rc('paths.rc')),tile=hydrate(rc('tiles/-4_0.rc'))
    ground.tiles.set(tile.key,tile);ground.passageContact=(p,x,z)=>portals.pavement(p,x,z)
    const [a,y,b]=narinkkaStart,pav={x:a,y:ground.surface(a,b,y).y,z:b}
    const dst=upper(-.19,eastVestibule),steps=217
    const dx=(dst[0]-a)/steps,dz=(dst[2]-b)/steps
    for(let i=0;i<steps;i++)assert.ok(ground.move(pav,dx,dz),'unchanged D pavement overlap '+i)
    const mapped={contains:(p:Point)=>withLift.contains(p)||west[0].contains(p),contact:joinStationContact(withLift.contact,west[0].contact)}
    for(const fps of [15,60]){
      const j=new MetroJourney(service,art.obstacles,undefined,new Map([[station.id,mapped]]))
      j.station=station
      j.person={...asWalker(dst),...pav}
      const startClock=j.clock
      walk(j,[...upperPath,eastLiftCentre(0)],fps===15?.067:.018)
      const aboard=at(j.person)
      assert.ok(mapped.contact.interaction?.(aboard,true)?.handled)
      assert.equal(j.save(),null,'must not write a persistent save in this moving cabin')
      let last=aboard[1]
      for(let step=0;step<21*fps;step++){
        j.advance(1/fps,{})
        assert.ok(j.person.y<=last+1e-8)
        assert.equal(j.person.x,aboard[0]);assert.equal(j.person.z,aboard[2])
        assert.equal(j.person.pitch,-.38);assert.equal(j.person.bearing,2.45)
        last=j.person.y
      }
      assert.ok(Math.abs(j.person.y-eastPlatform)<1e-8)
      const island=narinkkaWorld([eastLiftU,eastPlatform,eastLiftFace+2.17])
      walk(j,[eastLiftEntry(1),island,eastLiftEntry(1),eastLiftCentre(1)],.026)
      assert.ok(mapped.contact.interaction?.(at(j.person),true)?.handled)
      for(let frame=0;frame<24*fps;frame++)j.advance(1/fps,{})
      assert.ok(Math.abs(j.person.y-eastLevel)<1e-8)
      walk(j,[eastLiftEntry(0),...upperPath.slice().reverse()],.044)
      assert.ok(j.clock>startClock+41.99)
      const K=eastLiftKWay[0],p=narinkkaWorld([K[0],eastLiftK,K[1]])
      assert.equal(mapped.contact.interaction?.(p)?.label,'Call lift')
      assert.equal(mapped.contains(p),true)
    }
  }finally{art.dispose();old.dispose();withLift.dispose();west[0].dispose()}
})

for(const fps of [15,60])test('Kamppi through-car opens only the served landing at '+fps+' Hz',()=>{
  const {contact,snapshot,dispose}=createNarinkkaMetroLift()
  const at=(y:number,v=eastLiftV,offset=.17)=>narinkkaWorld([eastLiftU+offset,y,v])
  const K=kamppiKStair.deck
  try{
    const through=(y:number)=>y===K?[at(y,eastLiftRear+.04),at(y,eastLiftRear-.04)]:[at(y,eastLiftFace-.05),at(y,eastLiftFace+.04)]
    for(const [from,to,offset,name] of [[eastLevel,K,.59,'level K'],[K,eastPlatform,.17,'Metro'],[eastPlatform,eastLevel,.59,'level E']] as const){
      const on=at(from,eastLiftV,offset)
      const cue=contact.interaction?.(on)
      const centre=contact.interaction?.(at(from))
      assert.equal(cue?.label,'Ride to '+name)
      assert.deepEqual(cue,centre)
      assert.equal(contact.interaction?.(on,true)?.handled,true)
      assert.match(contact.interaction!(on)!.label,/^Change to /)
      assert.equal(contact.obstructed(...through(from) as [Point,Point]),false,'the doors still let people out')
      contact.advanceSupport?.(on,2.6)
      assert.equal(contact.interaction?.(on,true),undefined)
      assert.equal(contact.obstructed(...through(from) as [Point,Point]),true)
      let h=from
      for(let i=0;i<21*fps;i++){
        const next=contact.advanceSupport?.([on[0],h,on[2]],1/fps)!
        assert.ok(Math.abs(next-h)<=2.03/fps&&(next-h)*(to-from)>=0)
        if(next!==from&&next!==to)assert.deepEqual(snapshot().doors,[0,0,0])
        h=next
      }
      assert.equal(h,to)
      const rear=contact.obstructed(at(to,eastLiftRear+.05),at(to,eastLiftRear-.04))
      const front=contact.obstructed(at(to,eastLiftFace-.05),at(to,eastLiftFace+.04))
      assert.equal(rear,to!==K)
      assert.equal(front,to===K)
    }
    const waiting=eastLiftEntry(2)
    assert.equal(contact.interaction?.(waiting,true)?.handled,true)
    assert.equal(contact.advanceSupport?.(waiting,21),undefined)
    assert.deepEqual(snapshot().doors,[0,0,1])
  }finally{dispose()}
})

test('Both K aisles link D, the escalators and each rear car door to the Metro island',{skip:!geometryDir},t=>{
  const city=geometry(['-4_0']),station=city.data.stations.find(s=>s.id===kamppiStation)!
  const [door]=createKamppiEastStreet('high',station,true)
  const cuts=[door.stationRoomCut!(),...door.additionalStationRoomCuts!()]
  const art=platformModels([station],'high',false,city.data.stations,new Map([[station.id,cuts]]))
  t.after(()=>{art.dispose();door.dispose()})
  const start=walkingRoom(city,[door],undefined,art.obstacles)
  const xy=(u:number,v:number)=>{
    const [x,,z]=narinkkaWorld([u,0,v])
    return [x,z] as const
  }
  const {end,deck}=kamppiKStair
  const terminal=(u:number,d:number)=>xy(u,terminalV(u)+d)
  for(const direction of [0,1] as const){
    const u=eastShafts[direction],off=direction?.16:-.16
    const w=start(door,off,direction,1.75)
    const hall=[approach(door.threshold,-1,off),...eastHallPath.slice(1).map(([x,v])=>xy(x,v))]
    const aisle=(side:number)=>[end+3,-49,-89].map(x=>terminal(x,side*4.51+off))
    const entry=xy(u+off,eastLiftRear-.85),cab=xy(u+off,eastLiftV)
    w.walk([...hall,terminal(-47.5,1.08+off),terminal(end+3,1.08+off)])
    if(direction===1){
      w.walk([terminal(end+3,4.62),terminal(14.9,4.62),terminal(14.9,5.33)])
      assert.equal(w.person.y,deck)
    }
    w.walk([...aisle(1),entry])
    assert.equal(w.person.y,deck)
    assert.equal(w.resume().person.y,deck)
    const jamb=narinkkaWorld([u+.67,deck,eastLiftRear+.12])
    assert.equal(stationStep(door.contact,w.person,jamb[0],jamb[2]),undefined)
    w.walk([9,cab,24,xy(u+off,eastLiftFace+.88)])
    assert.equal(w.person.y,eastPlatform)
    w.walk([cab])
    w.lift(24)
    w.lift(24)
    assert.equal(w.person.y,deck)
    w.walk([cab,entry,...aisle(-1).reverse(),terminal(end+2,-1.08+off),terminal(-48,-1.08+off)])
    assert.equal(w.person.y,eastLevel)
    w.walk([...hall.reverse(),approach(door.threshold,1.75,off)])
    assert.deepEqual(w.crossings,['in D','out D'])
  }
})
