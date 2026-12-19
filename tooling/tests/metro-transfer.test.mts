import assert from 'node:assert/strict'
import {test} from 'node:test'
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
  for(const dir of [0,1] as const){
    const [entry,exit]=dir?[k[0],a[0]]:[a[0],k[0]],route=service.routes[dir]
    const i=route.stations.findIndex(s=>s.id===entry.station)
    const g=start(entry,.28,dir,1.5,25900)
    let j=g.j
    g.walk(dir?kPath:aPath)
    assert.equal(j.person,g.person)
    const slot=M300_DOORS.at(-1)!,p=route.pose(route.stops[i].s+slot)
    const near=(along:number):Plan=>[p.x+p.tz*2.86+p.tx*along,p.z-p.tx*2.86+p.tz*along]
    g.go(near(-1.1))
    for(let t=0;t<60*210&&!j.frames(dir).some(f=>f.stop===i&&f.doors===1);t++)g.step()
    assert(!j.canBoard(true),'beside a window')
    g.go(near(.13))
    assert(j.board(true))
    assert.equal(j.nativeRideDoor?.door,slot)
    assert(!j.takeOver(),'still crossing the sill')
    j.advance(1,{})
    const ride=j.save()
    assert(ride)
    j=g.resume()
    assert.deepEqual(j.save(),ride)
    assert(j.takeOver())
    assert(!j.toggleDoors(),'the driver is still in the aisle')
    for(let n=0;n<360&&j.crossing;n++)j.advance(1/60,{})
    assert(j.toggleDoors())
    const target=route.stops[i+1].s
    let continued=false
    for(let n=0;n<240*60&&j.train!.stop!==i+1;n++){
      const f=j.train!
      j.advance(1/60,target-f.s<=f.speed**2/2.5+.15?{brake:1}:{power:1})
      if(!continued&&f.speed>18){
        const copy=g.resume()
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
    assert(j.toggleDoors())
    j.advance(1.7,{brake:1})
    assert(j.alight())
    for(let n=0;n<360&&!j.walking;n++)j.advance(1/60,{})
    assert(j.walking)
    assert.equal(j.person,g.person)
    assert.equal(j.station.id,exit.station)
    g.walk([...(dir?aPath:kPath)].reverse())
    g.go(approach(exit.threshold,1.4,-.23))
    assert.deepEqual(g.crossings,['in A','out A'])
  }
  end.dispose()
  a[0].dispose();a[2].dispose();k[0].dispose();model.dispose()
})
