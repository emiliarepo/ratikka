import {levels} from '../web/render/levels.js'
import assert from 'node:assert/strict'
import {test,type TestContext} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {TileReader} from '../web/town/ground/files.js'
import {cellKey,type Tile} from '../web/town/ground/spatial.js'
import {CityView} from '../web/scene/city.js'
import {MetroClient} from '../web/scene/metro-client.js'
import type {MetroJourney,MetroSave} from '../web/travel/metro/journey.js'
import {tramSession} from './fixtures/tram-session.mjs'
import {journeyCommand} from '../web/ui/journey-command.js'
import {metroPrompt} from '../web/ui/prompt.js'
import {isSessionSave} from '../web/travel/session.js'
import {aaltoFactory} from '../web/stations/metro/admission/native-aalto.js'
import {keilaniemiGroup} from '../web/stations/metro/admission/native-keilaniemi.js'
import {keilaEnd} from '../web/stations/metro/keilaniemi/native.js'
import {passage} from '../web/stations/parts/passage/layout.js'
import {M300_DOORS} from '../web/vehicles/m300/index.js'
import type {Plan} from '../web/stations/parts/access/passage.js'
import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'

async function retryOnBoard(t:TestContext,journey:MetroJourney,ride:MetroSave){
  assert(ride.train)
  const before=JSON.stringify(ride),game=tramSession('walk')
  const {x,z}=journey.service.routes[ride.direction].pose(ride.train.s),key=cellKey(x,z)
  const tile=readFileSync(join(geometryDir!,'tiles',key+'.rc'))
  let reads=0,plays=0,readied=0
  t.mock.method(globalThis,'fetch',async(url:URL)=>{
    assert(url.pathname.endsWith('/tiles/'+key+'.rc'))
    return ++reads===1?new Response(null,{status:503}):new Response(tile)
  })
  const errors=t.mock.method(console,'error',()=>{})
  const active=new Map<string,{tile:Tile;level:number}>()
  const view:CityView=Object.assign(Object.create(CityView.prototype),{
    travel:{x:0,z:0},ground:{keys:new Set([key]),tiles:new Map()},fit:{},level:levels[1],reader:new TileReader(),generation:0,
    landmarks:[],failed:new Set(),active,pending:new Map(),loaded:new Map(),
    terminus:{prepare(){}},university:{prepare(){}},terrain:{cull(){},prepare(){},arrived(){return false},async ready(){}},
    horizon:{ready:async()=>{},update(){},pump(){},flush(){}},flora:{async ready(){}},
    hills:{update(){}},
    *making(tile:Tile,level:number){active.set(tile.key,{tile,level})},
  })
  const stage={routes:game.routes,sound:{context(){}},async openAllStations(){},prepareEmergence:view.prepare.bind(view),async prepareStreets(){readied++},display:{async together(draw:()=>void){draw();return false}}}
  const client:MetroClient=Object.assign(Object.create(MetroClient.prototype),{
    app:{stage,game,play(){plays++}},network:{journey,reset(){},render(){return true}},
  })
  await assert.rejects(client.continueJourney(ride),/Missing city tiles/)
  assert.match(String(errors.mock.calls[0]?.arguments[1]),/503/)
  assert.equal(plays,0)
  assert.equal(client.world,undefined)
  view.select(x,z)
  assert.equal(reads,1)
  assert.equal(JSON.stringify(ride),before)
  assert(!await client.continueJourney({...ride,train:{...ride.train,runId:'removed'}}))
  assert.equal(reads,1)
  assert(await client.continueJourney(ride))
  assert.equal(reads,2)
  assert.equal(plays,1)
  assert.equal(readied,1,'the streets are ready before the ride goes on')
  assert.equal(JSON.stringify(ride),before)
  assert.deepEqual(JSON.parse(JSON.stringify(journey.checkpoint(game))),ride)
}

test('Walk through A, use an open door, drive one stop and walk out of A in both directions',{skip:!geometryDir},async t=>{
  const world=geometry(['-35_-9','-37_-9','-36_-9','-37_-10','-36_-10','-34_-3','-34_-4'])
  const {data,ground,service}=world
  const [campus,keila]=data.stations.slice(1,3)
  const a=aaltoFactory.build('light',data.stations,{vuorikatuCover:false})
  const k=withStationCanvas(()=>keilaniemiGroup.build('light',data.stations,{vuorikatuCover:false}))
  for(const [key,t] of ground.tiles)ground.tiles.set(key,await a[2].fitTile!(await k[0].fitTile!(t)))
  const model=platformModels([campus,keila],'light',false,data.stations,new Map(),{aaltoA:true,aaltoB:true})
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
    const prompt=(departing=false)=>metroPrompt(j,{served:false,departing})?.label
    g.walk(dir?kPath:aPath)
    assert.equal(j.person,g.person)
    const slot=M300_DOORS.at(-1)!,p=route.pose(route.stops[i].s+slot)
    const near=(along:number):Plan=>[p.x+p.tz*2.86+p.tx*along,p.z-p.tx*2.86+p.tz*along]
    g.go(near(-1.1))
    for(let t=0;t<60*210&&!j.frames(dir).some(f=>f.stop===i&&f.doors===1);t++)g.step()
    assert(!j.canBoard(),'beside a window')
    g.go(near(.13))
    assert.equal(prompt(),'Board')
    assert(command('transfer')?.transition)
    assert(!j.takeOver(),'still crossing the sill')
    j.advance(1,{})
    city.startOnFoot(j.clock,j.person)
    const ride=j.checkpoint(city)
    assert(ride?.surface&&isSessionSave(ride.surface,city.routes))
    await t.test(`Retry the same onboard save after a tile failure at ${j.station.fi}, ${hz} Hz`,child=>
      retryOnBoard(child,start(entry,.28,dir).j,JSON.parse(JSON.stringify(ride))))
    j=g.resume()
    city.startOnFoot(j.clock,j.person,ride.surface)
    assert.equal(city.walker,j.person)
    assert.deepEqual(j.checkpoint(city),ride)
    assert(j.canTakeOver)
    assert(command('take')?.transition)
    assert(j.settling&&!j.crossing)
    assert(j.toggleDoors()&&j.toggleDoors(),'the controls answer while the driver sits down')
    let sitting=0
    for(;j.settling;sitting++)j.advance(1/hz,{})
    assert(sitting/hz<=.7+1/hz,'seated after '+sitting/hz+' s')
    assert.equal(prompt(true),'Close doors')
    command('doors')
    assert(!j.doorOpen)
    const target=route.stops[i+1].s
    let continued=false
    for(let n=0;n<240*hz&&j.train!.stop!==i+1;n++){
      const f=j.train!
      j.advance(1/hz,target-f.s<=f.speed**2/2.5+.15?{brake:1}:{power:1})
      if(!continued&&f.speed>18){
        assert.match(command('doors')?.message??'',/Stop/)
        const checkpoint=j.checkpoint(city)
        assert(checkpoint?.surface&&isSessionSave(checkpoint.surface,city.routes))
        const copy=g.resume()
        city.startOnFoot(copy.clock,copy.person,checkpoint.surface)
        assert.deepEqual(copy.checkpoint(city),checkpoint)
        assert.equal(copy.train?.s,j.train?.s)
        assert.equal(copy.train?.run,j.train?.run)
        assert.equal(copy.mode,'drive')
        j=copy
        continued=true
      }
    }
    assert(continued)
    assert.equal(j.train!.stop,i+1)
    assert(!j.alight())
    assert.equal(prompt(),'Open doors')
    assert.equal(metroPrompt(j,{served:true,departing:false}),null,'do not reopen after serving the stop')
    command('doors')
    j.advance(1.7,{brake:1})
    j.advance(30,{brake:1})
    assert.equal(prompt(),'Step out')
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
