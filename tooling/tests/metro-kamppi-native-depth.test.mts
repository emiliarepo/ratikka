import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {Group,Scene} from 'three'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {Ground,hydrate} from '../web/core/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {createKamppiEastStreet} from '../web/metro/kamppi/east-street.js'
import {createKamppiWestStreet} from '../web/metro/kamppi/west-street.js'
import {kamppiEastNativeFrame,kamppiEastNativeSeaContains,kamppiEastNativeSeaCut,localKamppiEastNativeDepth} from '../web/metro/kamppi/east-native-frame.js'
import {eastHalf,eastHeight,eastPath,eastRun,eastVestibule,kamppiArchive,kamppiD,kamppiStation,narinkkaOwner,narinkkaWorld,narinkkaStart}
  from '../web/metro/kamppi/east-fit.js'
import {eastLiftCentre,eastLiftDepth,eastLiftEntry,eastLiftU,eastLiftV,eastOtherLiftU} from '../web/metro/kamppi/east-lift-fit.js'
import type {Point,Station} from '../web/metro/stations/frame.js'
import {auditNativeMouth} from './metro-mouth-audit.mjs'
import {sharedMountedDoors} from './metro-joined-mount.mjs'
import {eastApron,eastLevel} from '../web/metro/kamppi/east-fit.js'

const archive=process.env.RATIKKA_KAMPPI_ARCHIVE,rc=(p:string)=>JSON.parse(gunzipSync(readFileSync(join(archive!,'city',p))).toString())
test('D E/M native depth requires the exact locality, archive, mounted H72153, and origin D', ()=>{
  const url={hostname:'127.0.0.1',search:'?qa&kamppi-west-street&kamppi-east-street&kamppi-east-lift&kamppi-native-depth'}
  assert(localKamppiEastNativeDepth(kamppiArchive,url))
  assert(!localKamppiEastNativeDepth('3'.repeat(64),url))
  assert(!localKamppiEastNativeDepth(kamppiArchive,{...url,hostname:'ratikka.emiliarepo.dev'}))
  for(const required of ['qa','kamppi-east-street','kamppi-east-lift','kamppi-native-depth']){
    const flags=new URLSearchParams(url.search);flags.delete(required)
    assert(!localKamppiEastNativeDepth(kamppiArchive,{...url,search:flags.toString()}))
  }
})

test('exact archived A/B/C and D keep independent halls; H72153 D is the only new native depth authority',{skip:!archive},async t=>{
  const packed=rc('metro.rc'),paths=rc('paths.rc'),ids=packed.stations as Station[]
  assert.equal(createHash('sha256').update(readFileSync(join(archive!,'release.json'))).digest('hex'),kamppiArchive)
  const station=ids.find(s=>s.id===kamppiStation)!,stations=new Set(ids.map(s=>s.id)),network=new Set(Object.keys(routesFrom(paths)))
  const all=[...sharedMountedDoors(ids,true),...createKamppiWestStreet('light',station)]
  const [plain]=createKamppiEastStreet('light',station),[lift]=createKamppiEastStreet('light',station,true)
  const base=new StreetPortals([...all,plain],stations,network)
  const combined=new StreetPortals([...all,lift],stations,network)
  const city=new Scene(),under=new Scene(),host=new Group(),room=new Group(),stock=new Group(),roads=new Group()
  const owned=combined.componentsAt(kamppiStation)
  city.add(...owned.map(d=>d.group),roads);under.add(room,stock)
  const display={localClippingEnabled:false}
  try{
    assert.equal(combined.doors.length,37)
    assert.deepEqual(base.doors.filter(q=>q!==plain),combined.doors.filter(q=>q!==lift))
    assert.deepEqual(combined.atStation(kamppiStation).map(d=>d.label),['A','B','C','D'])
    assert.equal(owned.length,2)
    assert.deepEqual(lift.threshold,plain.threshold)
    assert.equal(lift.entrance,kamppiD)
    assert.equal(lift.additionalStationRoomCuts?.().length,2)
    assert.equal(plain.additionalStationRoomCuts?.().length,0)
    assert(station.platform.every(p=>p[1]===-15))
    assert(!kamppiEastNativeFrame(true,false,true,kamppiStation,city,owned),'entering from A/B/C must stay unchanged')
    assert(!kamppiEastNativeFrame(true,true,false,kamppiStation,city,owned),'regular Ride must stay unchanged')
    assert(!kamppiEastNativeFrame(true,true,true,'1000103',city,owned))
    assert(!kamppiEastNativeFrame(true,true,true,kamppiStation,city,base.componentsAt(kamppiStation)))
    const stops:Point[]=[narinkkaStart,narinkkaWorld([-12,10.335,41]),eastLiftEntry(0),eastLiftCentre(0),
      [eastLiftCentre(0)[0],.2,eastLiftCentre(0)[2]],eastLiftCentre(1),eastLiftEntry(1)]
    for(const [i,at] of stops.entries()){
      assert(kamppiEastNativeFrame(true,true,true,kamppiStation,city,owned))
      let frames=0
      const ok=drawMetroInNativeStage(display,city,host,[stock,room],()=>{
        frames++
        assert(lift.group.parent===city&&room.parent===host&&stock.parent===host&&roads.visible)
        assert(display.localClippingEnabled&&host.parent===city)
        return i!==4
      })
      assert.equal(ok,i!==4,at.join('/'));assert.equal(frames,1)
      assert.equal(host.parent,null);assert.deepEqual(under.children,[room,stock]);assert(!display.localClippingEnabled)
    }
    city.remove(lift.group)
    assert(!kamppiEastNativeFrame(true,true,true,kamppiStation,city,owned),'detached donor mesh is not native')
    city.add(lift.group)
    const tile=hydrate(rc('tiles/-4_0.rc')),normal=await base.fitTile(tile),scoped=await combined.fitTile(tile)
    assert.equal(scoped.ground,normal.ground);assert.equal(scoped.walls,normal.walls)
    assert(scoped.buildings.some(b=>b.id===narinkkaOwner))
    assert.deepEqual(scoped.buildings,normal.buildings,'no new packed Narinkka, neighboring tram or rail cut')
    const ground=new Ground(JSON.parse(readFileSync(join(archive!,'city','city.json')).toString()),paths)
    ground.passageContact=(a,x,z)=>combined.pavement(a,x,z);ground.tiles.set(scoped.key,scoped)
    const audited=auditNativeMouth(combined,ground,kamppiStation,{
      entrance:kamppiD,at:(u,v=0)=>narinkkaWorld([u,eastApron(u,eastVestibule+v)??eastLevel,eastVestibule+v]),apronEnd:1.06,
    })
    t.diagnostic(JSON.stringify({mouth:kamppiD,automated:audited}))
  }finally{
    for(const p of combined.components)p.dispose()
    plain.dispose()
  }
})

test('the required local water exclusion is only both deep cars and actual sloped Gekko air',()=>{
  const [x,,z]=eastLiftCentre(0)
  assert(kamppiEastNativeSeaContains(x,z))
  const [a,,b]=narinkkaWorld([eastOtherLiftU,.20,eastLiftV])
  assert(kamppiEastNativeSeaContains(a,b))
  for(const q of [eastLiftEntry(0),eastLiftEntry(1),narinkkaStart,
      narinkkaWorld([eastLiftU,.20,eastLiftV-eastLiftDepth-.14])]){
    assert(!kamppiEastNativeSeaContains(q[0],q[2]),q.join('/'))
  }
  let bank=0
  const linear=eastHeight(19)-eastHeight(18)
  for(let d=0;d<=eastRun;d+=.075){
    const [x,,z]=eastPath(d),at=kamppiEastNativeSeaContains(x,z)
    if(at){
      bank++
      assert(d>14&&d<26,'water only intersects the midbank, not the real E or M combs')
      assert(Math.abs(eastHeight(d)-(eastHeight(18)+linear*(d-18)))<1e-6)
    }
    const [a,,b]=eastPath(d,eastHalf+.12)
    assert(!kamppiEastNativeSeaContains(a,b))
  }
  assert(bank>55&&bank<95)
  const shader=kamppiEastNativeSeaCut()
  assert.equal(shader.match(/discard;/g)?.length,2)
  assert.match(shader,/sqrt\(max\(0\.,1\.-keastW/)
})
