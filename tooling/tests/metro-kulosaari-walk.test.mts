import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometry,geometryDir,walkingRoom} from './fixtures/metro-geometry.mjs'
import {createKulosaari} from '../web/metro/kulosaari/index.js'
import {createKulosaariNativeA,fitKulosaariShell,kuloTiles,kulosaariTerrainWouldCut} from '../web/metro/kulosaari/native-a.js'
import {lobbyWorld,plan} from '../web/metro/kulosaari/native-lobby.js'
import {doorway,gradePrototype,xy} from '../web/metro/kulosaari/native-underpass.js'
import {metroService} from '../web/metro/service.js'
import type {Plan} from '../web/metro/access/passage.js'

const room=(s:number,d:number):Plan=>{
  const [x,,z]=lobbyWorld([s,0,d])
  return [x,z]
}
test('Kulosaari A connects both underpass approaches, moving escalators and the through lift to the fitted island',
  {skip:!geometryDir},async t=>{
  const fixture=geometry(['17_-11','17_-12'])
  for(const [path,digest] of Object.entries(kuloTiles))assert.equal(fixture.sha(path),digest)
  const {ground}=fixture,data=gradePrototype(fixture.data)
  const station=data.stations.find(s=>s.id==='1000108')!
  const island=createKulosaari(station,'high',true),door=createKulosaariNativeA(ground,station)
  t.after(()=>{island.dispose();door.dispose()})
  const tile=ground.tiles.get('17_-11')!
  assert.notEqual(await fitKulosaariShell(tile),tile)
  for(const d of [-1.24,.39,1.97]){
    const [x,z]=room(15,d),{y}=ground.surface(x,z)
    assert.ok(kulosaariTerrainWouldCut(x,y,z),'Terrain crossing the escalator or shaft')
    assert.ok(!kulosaariTerrainWouldCut(x,plan.upper,z))
  }
  const start=walkingRoom({...fixture,data,service:metroService(data)},[door],undefined,island.obstacles)
  for(const direction of [0,1] as const)for(const lift of [true,false]){
    const offset=direction?.26:-.26,side=plan.liftD+offset*.44
    const a=plan.axis+.8+offset*.5,b=plan.axis-.8+offset*.5
    const w=start(door,offset,direction)
    w.walk([room(1,-offset),room(8,0)])
    assert.equal(w.j.aboveMappedPlatform,true)
    assert.equal(w.j.canBoard(),false)
    if(lift)w.walk([room(10,1.63),room(13,side),room(plan.liftS,side),8.6,room(25.5,side)])
    else{
      w.walk([room(13,a),room(16,a)])
      const y=w.person.y
      for(let i=0;i<100;i++)w.step()
      assert.ok(w.person.y>y+.38,'Up escalator carries a stationary rider')
      w.go(room(25.5,a))
    }
    const turn=room(26,.2+offset),link=room(33,.2+offset)
    w.walk([turn,link,room(38,direction?-1.28:1.28)])
    assert.equal(w.j.aboveMappedPlatform,false)
    assert.ok(Math.abs(w.person.y-plan.upper)<.002)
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
      const y=w.person.y
      for(let i=0;i<100;i++)w.step()
      assert.ok(w.person.y<y-.38,'Down escalator carries a stationary rider')
      w.walk([room(13,b),room(10,b)])
    }
    w.walk([room(8,0),room(.75,-offset),room(-1.7,-offset),xy(doorway.s,.32)])
    assert.deepEqual(w.crossings,['in A','out A'])
    const exit=xy(direction?65.3:-4.5,.32)
    w.go(exit)
    assert.ok(Math.abs(w.person.y-ground.surface(...exit).y)<.12)
  }
})
