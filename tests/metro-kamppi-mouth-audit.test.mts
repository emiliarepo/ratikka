import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {sharedMountedDoors} from './metro-joined-mount.mjs'
import {createKamppiWestStreet} from '../web/stations/metro/kamppi/west-street.js'
import {kamppiApron,kamppiArchive,kamppiHallY,kamppiStation,kamppiWestDoors,kamppiWestOwner,kamppiWorld} from '../web/stations/metro/kamppi/west-fit.js'
import {createKamppiEastStreet} from '../web/stations/metro/kamppi/east-street.js'
import {eastApron,eastLevel,eastVestibule,kamppiD,narinkkaWorld,narinkkaStart} from '../web/stations/metro/kamppi/east-fit.js'
import {narinkkaOwner} from './fixtures/kamppi-routes.mjs'
import {deferKamppiNarinkka} from '../web/stations/metro/kamppi/west-policy.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
import {auditNativeMouth} from './metro-mouth-audit.mjs'

const archive=process.env.RATIKKA_KAMPPI_ARCHIVE
const packed=(file:string)=>JSON.parse(gunzipSync(read(join(archive!,'city',file))).toString())
const expectations=[
  {label:'A',entrance:'n14258325022',browser:'donor 36174e5 west aisle and A street return; no combined itinerary',end:2.21},
  {label:'B',entrance:'n14258325010',browser:'no full hardware route; automated native mouth and shared bank',end:.82},
  {label:'C',entrance:'n14258325016',browser:'no full hardware route; automated native mouth and shared bank',end:.82},
] as const

test('Kamppi west grouped mouth audit in the same exact 34-door mount', {skip:!archive},async t=>{
  assert.equal(createHash('sha256').update(read(join(archive!,'release.json'))).digest('hex'),kamppiArchive)
  const metro=packed('metro.rc'),paths=packed('paths.rc'),markers=(metro.stations as Station[])
  const by=(id:string)=>markers.find(s=>s.id===id)!
  const station=by(kamppiStation)
  const oldComponents=sharedMountedDoors(markers)
  const mounted=createKamppiWestStreet('light',station)
  const ids=new Set(markers.map(s=>s.id)),routes=new Set(Object.keys(routesFrom(paths)))
  const own=new StreetPortals([...oldComponents,...mounted],ids,routes)
  try{
    const previous=new StreetPortals(oldComponents,ids,routes)
    assert.deepEqual(own.doors.filter(d=>d.station!==kamppiStation),previous.doors)
    assert.equal(previous.doors.length,31);assert.equal(own.doors.length,34)
    assert.deepEqual(own.atStation(kamppiStation).map(p=>[p.label,p.entrance]),expectations.map(p=>[p.label,p.entrance]))
    assert.equal(own.componentsAt(kamppiStation).length,1)
    assert.ok(mounted.every(d=>d.contact===mounted[0].contact&&d.group===mounted[0].group&&!d.contact.advanceSupport))
    const east='n256267084'
    assert(!own.atStation(kamppiStation).some(p=>p.entrance===east))
    assert(deferKamppiNarinkka(kamppiStation,east,own))
    assert(!deferKamppiNarinkka(kamppiStation,east,previous))
    assert(!deferKamppiNarinkka('1000103',east,own))
    assert(mounted.every(d=>!deferKamppiNarinkka(kamppiStation,d.entrance,own)))
    const meshTile=hydrate(packed('tiles/-5_0.rc')),base=await previous.fitTile(meshTile),joined=await own.fitTile(meshTile)
    const i=base.buildings.findIndex(b=>b.id===kamppiWestOwner)
    assert(i>=0);assert.notEqual(base.buildings[i],joined.buildings[i])
    assert.equal(joined.buildings[i].tri,base.buildings[i].tri)
    assert.deepEqual(joined.ground,base.ground);assert.equal(joined.walls,base.walls)
    assert.ok(joined.buildings.every((b,index)=>index===i||b===base.buildings[index]))
    assert(station.platform.every(p=>p[1]===-15),'unchanged west island')
    const ground=new Ground(JSON.parse(read(join(archive!,'city','city.json')).toString()),paths)
    ground.passageContact=(from,x,z)=>own.pavement(from,x,z)
    ground.tiles.set(meshTile.key,joined)
    for(const [i,row] of expectations.entries())await t.test(row.label+' '+row.entrance+' exact native mouth',st=>{
      const f=kamppiApron(kamppiWestDoors[i])
      const at=(u:number,v=0):Point=>{const [x,z]=f.planar(u,v);return kamppiWorld([x,kamppiHallY(x,z),z])}
      const proof=auditNativeMouth(own,ground,kamppiStation,{entrance:row.entrance,at,apronEnd:row.end,
        ...(row.label==='A'?{approachControl:{from:[-891.214457432708,16.361182082548456,139.33266568755386],stride:.024}}:{})})
      st.diagnostic(JSON.stringify({mouth:row.entrance,automated:proof,hardware:row.browser}))
    })
  }finally{
    for(const owner of own.components)owner.dispose()
  }
})


test('Kamppi D has its own native mouth and group without changing any of the 36 existing doors',{skip:!archive},async t=>{
  assert.equal(createHash('sha256').update(read(join(archive!,'release.json'))).digest('hex'),kamppiArchive)
  const metro=packed('metro.rc'),paths=packed('paths.rc'),stations=metro.stations as Station[]
  const station=stations.find(q=>q.id===kamppiStation)!,ids=new Set(stations.map(q=>q.id)),routes=new Set(Object.keys(routesFrom(paths)))
  const west=[...sharedMountedDoors(stations,true),...createKamppiWestStreet('light',station)]
  const [d]=createKamppiEastStreet('light',station)
  const previous=new StreetPortals(west,ids,routes),registry=new StreetPortals([...west,d],ids,routes)
  try{
    assert.equal(previous.doors.length,36);assert.equal(registry.doors.length,37)
    assert.deepEqual(registry.doors.filter(q=>q!==d),previous.doors)
    assert.deepEqual(registry.atStation(kamppiStation).map(q=>q.label),['A','B','C','D'])
    assert.equal(registry.componentsAt(kamppiStation).length,2)
    const [w]=previous.componentsAt(kamppiStation)
    assert.notEqual(w.contact,d.contact);assert.notEqual(w.group,d.group)
    assert(!d.contact.advanceSupport&&!d.contact.interaction)
    assert(!deferKamppiNarinkka(kamppiStation,kamppiD,registry))
    assert(deferKamppiNarinkka(kamppiStation,kamppiD,previous))
    const map=registry.mapPoints([]).find(q=>q.entrance===kamppiD)!
    assert.deepEqual([map.x,map.y,map.z],narinkkaStart);assert.equal(map.station,kamppiStation)
    const tile=hydrate(packed('tiles/-4_0.rc')),base=await previous.fitTile(tile),joined=await registry.fitTile(tile)
    assert.equal(joined.walls,base.walls);assert.equal(joined.ground,base.ground)
    assert.ok(joined.buildings.some(b=>b.id===narinkkaOwner))
    assert.deepEqual(joined.buildings,base.buildings,'the authored facade fit cannot edit archived Narinkka collision or other buildings')
    const ground=new Ground(JSON.parse(read(join(archive!,'city','city.json')).toString()),paths)
    ground.passageContact=(from,x,z)=>registry.pavement(from,x,z)
    ground.tiles.set(joined.key,joined)
    const proof=auditNativeMouth(registry,ground,kamppiStation,{
      entrance:kamppiD,at:(u,v=0)=>narinkkaWorld([u,eastApron(u,eastVestibule+v)??eastLevel,eastVestibule+v]),apronEnd:1.06,
    })
    t.diagnostic(JSON.stringify({mouth:kamppiD,automated:proof,hardware:'donor 6a7b9b6 only; no combined itinerary'}))
  }finally{
    for(const owner of registry.components)owner.dispose()
  }
})
