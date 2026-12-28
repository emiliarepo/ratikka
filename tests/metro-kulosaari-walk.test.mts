import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometry,geometryDir,walkingRoom} from './fixtures/metro-geometry.mjs'
import {createKulosaari} from '../web/stations/metro/kulosaari/index.js'
import {createKulosaariNativeA,fitKulosaariService,fitKulosaariShell,fitsKulosaariPassengerIsland,kuloTiles,kulosaariTerrainWouldCut} from '../web/stations/metro/kulosaari/native-a.js'
import {lobbyWorld,plan} from '../web/stations/metro/kulosaari/native-lobby.js'
import {doorway,gradePrototype,xy} from '../web/stations/metro/kulosaari/native-underpass.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {metroService} from '../web/travel/metro/service.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'
import type {Plan} from '../web/stations/parts/access/passage.js'

const room=(s:number,d:number):Plan=>{
  const [x,,z]=lobbyWorld([s,0,d])
  return [x,z]
}
test('Kulosaari A connects both pavements, moving escalators and the through lift to both M300 services',
  {skip:!geometryDir},async t=>{
  const fixture=geometry(['17_-11','17_-12','18_-11','18_-12'])
  for(const [path,digest] of Object.entries(kuloTiles))assert.equal(fixture.sha(path),digest)
  const {ground}=fixture,data=gradePrototype(fixture.data)
  const station=data.stations.find(s=>s.id==='1000108')!
  const island=createKulosaari(station,'high',true),door=createKulosaariNativeA(ground,station)
  t.after(()=>{island.dispose();door.dispose()})
  for(const [s,y] of [[plan.toe,plan.lower],[plan.head,plan.upper]]){
    for(let d=1.54;d<2.45;d+=.015){
      const [x,z]=room(s-.04,d)
      const step=stationStep(door.contact,{x,y,z,bearing:0,pitch:0},...room(s,d))
      assert.ok(step&&Math.abs(step[1]-y)<.002,'Continuous lift aisle beside the escalators at '+[s,d])
    }
  }
  const tile=ground.tiles.get('17_-11')!
  assert.notEqual(await fitKulosaariShell(tile),tile)
  for(const d of [-1.24,.39,1.97]){
    const [x,z]=room(15,d),{y}=ground.surface(x,z)
    assert.ok(kulosaariTerrainWouldCut(x,y,z),'Terrain crossing the escalator or shaft')
    assert.ok(!kulosaariTerrainWouldCut(x,plan.upper,z))
  }
  const post=plan.upperDoor+1.52
  assert.ok(door.contact.obstructed(lobbyWorld([post-.23,plan.upper,.255]),lobbyWorld([post+.23,plan.upper,.255])))
  for(const [key,packed] of ground.tiles)ground.tiles.set(key,await door.fitTile!(packed))
  const service=metroService(data)
  const start=walkingRoom({...fixture,data,service},[door],undefined,island.obstacles)
  function boardAndAlight(w:ReturnType<typeof start>,direction:0|1){
    const route=service.routes[direction],stop=route.stops.find(s=>s.station===station.id)!
    const index=direction?8:3
    const {sill,out,forward}=m300DoorFrame(route,stop.s,index,stop.side,1)!
    const target=(gap:number):Plan=>[sill.x+out.x*gap+forward.x*.16,sill.z+out.z*gap+forward.z*.16]
    w.walk([target(1.79),target(1.16)])
    for(let i=0;i<60*180&&!w.j.canBoard();i++)w.step()
    assert.ok(w.j.canBoard())
    const [x,z]=target(0)
    for(let i=0;i<60&&w.j.walking;i++){
      const angle=Math.atan2(x-w.person.x,w.person.z-z)-w.person.bearing
      w.step({forward:Math.cos(angle),right:Math.sin(angle)})
    }
    for(let i=0;i<60;i++)w.step()
    assert.ok(w.j.rider&&!w.j.crossing)
    for(let i=0;i<120&&w.j.rider&&!w.j.crossing;i++){
      const a=w.j.rider.bearing
      w.step({forward:-Math.sin(a),right:-Math.cos(a)})
    }
    for(let i=0;i<180&&w.j.crossing;i++)w.step()
    assert.ok(w.j.walking)
    assert.equal(w.j.station,station)
  }
  for(const direction of [0,1] as const)for(const lift of [true,false]){
    const offset=direction?.26:-.26,side=plan.liftD+offset*.44
    const a=plan.axis+.8+offset*.5,b=plan.axis-.8+offset*.5
    const w=start(door,offset,direction,1.6,24005)
    function resume(){
      const before={...w.person}
      w.resume()
      assert.deepEqual(w.person,before)
    }
    const junction=xy(doorway.s,.32)
    w.walk([junction,xy(direction?-5:65.75,.32),junction,room(-.89,-offset)])
    w.walk([room(1,-offset),room(8,0)])
    assert.equal(w.j.aboveMappedPlatform,true)
    assert.equal(w.j.canBoard(),false)
    resume()
    if(lift){
      w.walk([room(10,1.63),room(13,side)])
      assert.equal(door.contact.interaction?.(w.at()),undefined)
      w.go(room(plan.liftS,side))
      assert.equal(w.j.save(),null)
      w.walk([8.6,room(18,side)])
      resume()
      w.go(room(25.5,side))
    }else{
      w.walk([room(13,a),room(16,a)])
      resume()
      const y=w.person.y
      for(let i=0;i<100;i++)w.step()
      assert.ok(w.person.y>y+.38,'Up escalator carries a stationary rider')
      if(direction===1){
        w.go(room(11.5,a))
        assert.ok(Math.abs(w.person.y-plan.lower)<.02)
      }
      w.go(room(25.5,a))
    }
    const opening=.255+(direction?-1:1)*.86+offset*.55
    const turn=room(26,opening),link=room(33,opening)
    w.walk([turn,link,room(38,direction?-1.28:1.28)])
    assert.equal(w.j.aboveMappedPlatform,false)
    assert.ok(Math.abs(w.person.y-plan.upper)<.002)
    if(lift===(direction===1))boardAndAlight(w,direction)
    w.walk([link,turn])
    if(lift||direction){
      w.walk([room(25.5,side),room(plan.liftBack+.54,side)])
      if(!lift){
        for(let i=0;i<30;i++)w.step()
        const [x,y,z]=w.at()
        assert.ok(door.contact.obstructed(w.at(),lobbyWorld([plan.liftS,y,side])))
        w.lift(8.6)
        assert.ok(Math.hypot(w.person.x-x,w.person.z-z)<.03&&Math.abs(w.person.y-y)<.01)
      }
      w.walk([room(plan.liftS,side),8.6,room(13,side),room(10,1.63)])
    }else{
      w.walk([room(25.45,b),room(22,b)])
      resume()
      const y=w.person.y
      for(let i=0;i<100;i++)w.step()
      assert.ok(w.person.y<y-.38,'Down escalator carries a stationary rider')
      w.go(room(25.5,b))
      assert.ok(Math.abs(w.person.y-plan.upper)<.02)
      w.walk([room(13,b),room(10,b)])
    }
    w.walk([room(8,0),room(.75,-offset),room(-1.7,-offset),xy(doorway.s,.32)])
    assert.deepEqual(w.crossings,['in A','out A'])
    const exit=xy(direction?65.3:-4.5,.32)
    w.go(exit)
    assert.ok(Math.abs(w.person.y-ground.surface(...exit).y)<.12)
  }
})

test('a walking shoulder stops at each metal escalator skirt while both belts still carry off-centre riders',
  {skip:!geometryDir},t=>{
  const {ground,data}=geometry(['17_-11','17_-12'])
  const station=gradePrototype(data).stations.find(s=>s.id==='1000108')!
  const door=createKulosaariNativeA(ground,station)
  t.after(()=>door.dispose())
  const mid=(plan.toe+plan.head)/2,y=(plan.lower+plan.upper)/2
  for(const lane of [plan.axis-.8,plan.axis+.8])for(const side of [-1,1]){
    const [x,z]=room(mid,lane+.19*side)
    const p={x,y,z,bearing:.2,pitch:0}
    assert.ok(stationStep(door.contact,p,...room(mid,lane+.24*side)))
    assert.equal(stationStep(door.contact,p,...room(mid,lane+.35*side)),undefined)
  }
})

test('both regional services use the island mounted at Kulosaari A',{skip:!geometryDir},t=>{
  const {ground,data}=geometry(['17_-11','17_-12'])
  const fitted=gradePrototype(data),station=fitted.stations.find(s=>s.id==='1000108')!
  const door=createKulosaariNativeA(ground,station)
  t.after(()=>door.dispose())
  // The regional planner copies the unfitted archive before the door is built.
  const joined={...data,stations:[...data.stations],vuosaariDirections:[...data.directions]}
  assert.ok(!fitsKulosaariPassengerIsland(door,joined.stations.find(s=>s.id===station.id)!))
  fitKulosaariService(joined,[door])
  assert.ok(fitsKulosaariPassengerIsland(door,joined.stations.find(s=>s.id===station.id)!))
  for(const branch of [joined.directions,joined.vuosaariDirections]){
    for(const [i,d] of branch.entries()){
      assert.equal(d.stops,data.directions[i].stops)
      assert.equal(d.trips,data.directions[i].trips)
      assert.deepEqual(d.points,fitted.directions[i].points)
    }
  }
})
