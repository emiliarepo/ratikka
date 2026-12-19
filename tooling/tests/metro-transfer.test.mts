import assert from 'node:assert/strict'
import {test} from 'node:test'
import {tramSession} from './fixtures/tram-session.mjs'
import {journeyCommand} from '../web/ui/journey-command.js'
import {metroGuidance} from '../web/ui/guidance.js'
import {isSessionSave} from '../web/core/session.js'
import {aaltoFactory} from '../web/metro/access/native-aalto.js'
import {keilaniemiGroup} from '../web/metro/access/native-keilaniemi.js'
import {keilaEnd} from '../web/metro/keilaniemi/native.js'
import {passage} from '../web/metro/passage/layout.js'
import {M300_DOORS} from '../web/metro/m300/index.js'
import type {Plan} from '../web/metro/access/passage.js'
import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'

test('Walk through A, use an open door, drive one stop and walk out of A in both directions',{skip:!geometryDir},async()=>{
  const world=geometry(['-35_-9','-37_-9','-36_-9','-37_-10','-36_-10','-34_-3','-34_-4'])
  const {data,ground,service}=world
  const [campus,keila]=data.stations.slice(1,3)
  const a=aaltoFactory.build('light',data.stations,{vuorikatuCover:false})
  const k=withStationCanvas(()=>keilaniemiGroup.build('light',data.stations,{vuorikatuCover:false}))
  for(const [key,t] of ground.tiles)ground.tiles.set(key,await a[2].fitTile!(await k[0].fitTile!(t)))
  const model=platformModels([campus,keila],'light',false,data.stations,new Map(),true,undefined,true)
  const start=walkingRoom(world,[...a,...k],undefined,model.obstacles)
  const {entrance,threshold:{point:[x,y,z],outward}}=a[0]
  const r=passage(campus,{entrance,x,y,z,bearing:outward},0)
  const at=(s:number,d=0):Plan=>{const p=r.sample(s,d);return [p.x,p.z]}
  const aPath=[at(.8,-.25),...r.flights.flatMap(f=>[
    at(f.s-1),at(f.s-.8,-.9),at(f.s+f.run+.65,-.9),at(f.s+f.run+1),
  ]),at(r.length)]
  const end=withStationCanvas(()=>keilaEnd(keila,false,k[0].threshold,k[2].threshold,'light'))
  const {m}=end
  const kPath=[approach(k[0].threshold,-1.7,.3),approach(k[0].threshold,-6),
    m.at(18,16),m.at(19,20),m.at(40,20),m.at(47,20),m.at(47,6),m.at(45,1.5),m.at(5.5,1.5),m.at(4,.3),m.at(-2,.3)]
  for(const hz of [15,60])for(const dir of [0,1] as const){
    const [entry,exit]=dir?[k[0],a[0]]:[a[0],k[0]],route=service.routes[dir]
    const i=route.stations.findIndex(s=>s.id===entry.station)
    const g=start(entry,.28,dir,1.5,25900)
    let j=g.j
    const city=tramSession('walk'),command=(name:string)=>journeyCommand(name,city,{journey:j,stepOff:()=>j.alight()})
    g.walk(dir?kPath:aPath)
    assert.equal(j.person,g.person)
    const slot=M300_DOORS.at(-1)!,p=route.pose(route.stops[i].s+slot)
    const near=(along:number):Plan=>[p.x+p.tz*2.86+p.tx*along,p.z-p.tx*2.86+p.tz*along]
    g.go(near(-1.1))
    for(let t=0;t<60*210&&!j.frames(dir).some(f=>f.stop===i&&f.doors===1);t++)g.step()
    assert(!j.canBoard(true),'beside a window')
    g.go(near(.13))
    assert(metroGuidance(j).board)
    assert(command('transfer')?.transition)
    assert.equal(j.nativeRideDoor?.door,slot)
    assert(!j.takeOver(),'still crossing the sill')
    j.advance(1,{})
    city.startOnFoot(j.clock,j.person)
    const ride=j.checkpoint(city)
    assert(ride?.surface&&isSessionSave(ride.surface,city.routes))
    j=g.resume()
    city.startOnFoot(j.clock,j.person,ride.surface)
    assert.equal(city.walker,j.person)
    assert.deepEqual(j.checkpoint(city),ride)
    assert(metroGuidance(j).take)
    assert(command('take')?.transition)
    assert.equal(j.checkpoint(city),null)
    assert(!j.toggleDoors(),'the driver is still in the aisle')
    for(let n=0;n<6*hz&&j.crossing;n++)j.advance(1/hz,{})
    assert.equal(metroGuidance(j).doorLabel,'Close doors')
    command('doors')
    assert(!j.doorOpen)
    const target=route.stops[i+1].s
    let continued=false
    for(let n=0;n<240*hz&&j.train!.stop!==i+1;n++){
      const f=j.train!
      j.advance(1/hz,target-f.s<=f.speed**2/2.5+.15?{brake:1}:{power:1})
      if(!continued&&f.speed>18){
        assert.match(command('doors')?.message??'',/stop/)
        const checkpoint=j.checkpoint(city)
        assert(checkpoint?.surface&&isSessionSave(checkpoint.surface,city.routes))
        const copy=g.resume()
        city.startOnFoot(copy.clock,copy.person,checkpoint.surface)
        assert.deepEqual(copy.checkpoint(city),checkpoint)
        assert.equal(copy.train?.s,j.train?.s)
        assert.equal(copy.train?.run,j.train?.run)
        assert.equal(copy.nativeRideDoor?.door,slot)
        assert.equal(copy.mode,'drive')
        j=copy
        continued=true
      }
    }
    assert(continued)
    assert.equal(j.train!.stop,i+1)
    assert(!j.alight())
    assert.equal(metroGuidance(j).doorLabel,'Open doors')
    command('doors')
    j.advance(1.7,{brake:1})
    j.advance(30,{brake:1})
    assert.equal(metroGuidance(j).action,'exit')
    command('transfer')
    assert(j.crossing)
    for(let n=0;n<6*hz&&!j.walking;n++)j.advance(1/hz,{})
    assert(j.walking)
    assert.equal(j.person,g.person)
    assert.equal(j.station.id,exit.station)
    g.walk([...(dir?aPath:kPath)].reverse())
    g.go(approach(exit.threshold,1.4,-.23))
    assert.deepEqual(g.crossings,['in A','out A'])
    assert(city.shareWalk(j.clock,j.person,j.walkVelocity))
    assert.equal(city.walker,j.person)
    const street=JSON.parse(JSON.stringify(j.streetCheckpoint(city.save()!)))
    assert(street.metroHolds.length>0)
    assert(isSessionSave(street,city.routes))
    const changed=j.changes.size
    assert(!j.loadStreet({...street,metroHolds:[{}]}))
    assert.equal(j.changes.size,changed)
    assert(j.loadStreet({mode:'menu'}))
    assert.equal(j.changes.size,0)
    assert(j.loadStreet(street))
    assert.deepEqual(JSON.parse(JSON.stringify(j.streetCheckpoint(city.save()!))),street)
  }
  end.dispose()
  a[0].dispose();a[2].dispose();k[0].dispose();model.dispose()
})
