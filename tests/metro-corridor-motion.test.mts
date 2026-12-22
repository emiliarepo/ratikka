import {metroPrompt} from '../web/ui/prompt.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gradePrototype} from '../web/stations/metro/kulosaari/native-underpass.js'
import {metroService} from '../web/travel/metro/service.js'
import {withStationCanvas,geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {stationRooms} from '../web/stations/parts/access/station-rooms.js'
import {synchronousCorridorRooms as groups} from '../web/stations/metro/admission/whole-map-native-roster.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {sourceSornainenADoor as a} from '../web/stations/metro/admission/source-sorn-a.js'
import {createSornainenABank} from '../web/stations/metro/sornainen/a-bank.js'
import {createSornainenNorthApron} from '../web/stations/metro/sornainen/north-apron.js'
import {createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js'
import {bankHall} from '../web/stations/metro/central/hall.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {createKulosaari} from '../web/stations/metro/kulosaari/index.js'
import {createKulosaariNativeA} from '../web/stations/metro/kulosaari/native-a.js'
import {createStations} from '../web/stations/parts/platforms/index.js'
import {createTapiola} from '../web/stations/metro/tapiola/index.js'
import {H_HALL_Y} from '../web/stations/metro/tapiola/h-route.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {easternRooms} from '../web/stations/metro/admission/rooms.js'
import {easternAccessScene} from '../web/stations/metro/admission/scene.js'
import {verifyEastInventory} from '../web/stations/metro/admission/contract.js'
import {publishedEastDock} from '../web/stations/metro/admission/dock-study.js'
import {berthTolerance,MetroJourney} from '../web/travel/metro/journey.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'

test('Every served platform accepts the train doors and a walk after Continue',{skip:!geometryDir},async t=>{
  const {data:raw,ground}=geometry(['4_-11','17_-11','17_-12','24_-15','28_-21','28_-22','37_-24','38_-24','38_-25'])
  const data=gradePrototype(raw),service=metroService(data),{stations}=data
  const apron=createSornainenNorthApron(stations[10])!
  const kurvi=await createSornainenABank(apron,ground,ground.tiles.get('4_-11')!,a.threshold)
  assert.ok(kurvi)
  const {fit}=await publishedEastDock()
  const {portals,obstacles,atlas,walks,routes}=withStationCanvas(()=>{
    const doors=[...groups.build('light',stations,{vuorikatuCover:true},groups.contract.doors),
      kurvi.privatePortal('8-0')!,...kurvi.doors,createKulosaariNativeA(ground,stations[12])]
    const portals=new StreetPortals(doors,new Set(stations.map(s=>s.id)),new Set(doors.map(o=>o.surfaceKey)))
    const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
    const atlas=easternAccessScene('light',fit,true,true),routes=verifyEastInventory(data,eastRoutes(true))
    ground.eastAccess=atlas.street
    const east=easternRooms(atlas,ground,routes)
    const {mappedWalks:walks,openings}=stationRooms(stations,portals,[bankHall(bank)],id=>east.rooms.get(id))
    const [tap]=stations
    const tapiola=createTapiola(tap,'light',{platform:tap.platform[0][1],hall:H_HALL_Y,westHalf:-9,terminal:1},true,true)
    const models=[createStations(stations.slice(0,11),'light',true,stations,openings,{aaltoA:true,aaltoB:true,tapiola,sornainen:apron}),
      createKalasatama('light',true,true),createKulosaari(stations[12],'light',true),atlas]
    t.after(()=>{
      for(const model of [...models,...portals.components,bank,tapiola,apron])model.dispose()
    })
    return {portals,obstacles:models.flatMap(m=>m.obstacles),atlas,walks,routes}
  })
  const newJourney=()=>new MetroJourney(service,obstacles,atlas.platform,walks)
  assert.equal(walks.size,16)
  assert.ok(walks.get(stations[0].id)?.blocksNativePlatformAt)
  for(const direction of [0,1] as const){
    const route=service.routes[direction],j=newJourney()
    for(const stock of ['M100','M200','M300'] as const)for(const [i,stop] of route.stops.entries()){
      const geometry=stockGeometry(stock)
      const station=route.stations[i],y=station.platform[0][1],limit=berthTolerance(station,direction,stock)
      for(const k of geometry.doors.keys())for(const delta of [-limit,0,limit]){
        const gate=m300DoorFrame(route,stop.s+delta,k,stop.side,1,geometry)!
        assert.ok(Math.abs(gate.sill.y-y)<.195)
        for(const v of [-.43,.43]){
          const sill=gate.sill.clone().addScaledVector(gate.forward,v)
          assert.ok([1.12,.91,1.35].some(distance=>{
            const {x,z}=sill.clone().addScaledVector(gate.out,distance)
            return j.nativePlatformFoot(direction,i,[x,y,z])
          }),stock+' · '+station.fi+' · '+direction+' · door '+k+' · stop '+delta)
        }
      }
    }
    const first=route.stations[0]
    for(const stock of ['M100','M200','M300'] as const){
      const run=route.runs.find(r=>r.stock===stock&&r.trip.line===(stock==='M300'?'M2':'M1')&&r.calls[0].depart>25900)!
      const gate=m300DoorFrame(route,route.stops[0].s,11,route.stops[0].side,1,stockGeometry(stock))!
      const {x,z}=gate.sill.addScaledVector(gate.out,1.08).addScaledVector(gate.forward,.12)
      const entrance=portals.atStation(first.id)[0]?.entrance??routes.find(r=>r.station===first.id&&r.deck===direction)!.id
      j.start({mode:'walk',direction,index:0,time:run.calls[0].depart-8,entrance},
        {person:{x,y:first.platform[0][1],z,bearing:.7,pitch:-.07},velocity:{x:0,z:0}})
      assert.ok(j.board())
      j.advance(1,{})
      const ride=j.save()!
      assert.equal(j.stockFor(j.train!),stock)
      const passenger=newJourney()
      assert.ok(passenger.restore(JSON.parse(JSON.stringify(ride))))
      assert.equal(passenger.stockFor(passenger.train!),stock)
      assert.deepEqual(passenger.rider,j.rider)
      if(stock!=='M300'){
        const legacy=newJourney(),snapshot=structuredClone(ride)
        delete snapshot.train!.stock
        snapshot.train!.rider={...j.rider!,x:0,z:0}
        assert.ok(legacy.restore(snapshot))
        assert.equal(legacy.stockFor(legacy.train!),'M300')
        assert.deepEqual(legacy.rider,snapshot.train!.rider)
        snapshot.train!.stock=stock
        assert.equal(newJourney().restore(snapshot),false)
      }
      const rear=newJourney(),back=m300DoorFrame(route,route.stops[0].s,0,route.stops[0].side,1,stockGeometry(stock))!
      const foot=back.sill.addScaledVector(back.out,1.08)
      rear.start({mode:'walk',direction,index:0,time:run.calls[0].depart-8,entrance},
        {person:{x:foot.x,y:first.platform[0][1],z:foot.z,bearing:.7,pitch:-.07},velocity:{x:0,z:0}})
      assert.ok(rear.board())
      rear.advance(1,{})
      const resumed=newJourney()
      assert.ok(resumed.restore(JSON.parse(JSON.stringify(rear.save()))))
      assert.deepEqual(resumed.rider,rear.rider)
      assert.equal(resumed.takeOver(),false)
      assert.equal(resumed.needsFrontCar,stock!=='M300')
      assert.notEqual(metroPrompt(resumed,{served:false,departing:false})?.label,'Drive')
      assert.ok(resumed.alight())
      assert.ok(j.takeOver())
      j.advance(5,{})
      for(const [index,stop] of route.stops.entries()){
        if(!index)continue
        assert.ok(j.toggleDoors())
        for(let n=0;n<4800&&j.train!.stop!==index;n++){
          const {s,speed}=j.train!
          j.advance(1/15,stop.s-s<=speed*speed/2.5+.15?{brake:1}:{power:1})
        }
        assert.equal(j.train!.stop,index,route.stations[index].fi)
        assert.ok(j.toggleDoors())
        j.advance(2,{brake:1})
        const receiver=newJourney()
        assert.ok(receiver.restore(JSON.parse(JSON.stringify(j.save()))))
        assert.equal(receiver.stockFor(receiver.train!),stock)
        assert.ok(receiver.alight())
        receiver.advance(6,{})
        assert.ok(receiver.walking)
        assert.equal(receiver.station.id,stop.station)
        const walk=newJourney()
        assert.ok(walk.restore(JSON.parse(JSON.stringify(receiver.save()))),receiver.station.fi)
        assert.deepEqual(walk.person,receiver.person)
        if(stock!=='M300')break
        j.advance(13,{brake:1})
      }
    }
  }
})
