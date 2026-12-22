import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {hydrate} from '../web/town/ground/spatial.js'
import {vuorikatuLegacyCover} from '../web/town/landmarks/kaisa/index.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {fitUniversityEastThreshold} from '../web/stations/metro/university/east.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {opintoputkiArchive,opintoputkiReplaces} from '../web/stations/metro/university/opintoputki.js'
import {createKalasatamaStreetA} from '../web/stations/metro/kalasatama/street-a.js'
import type {Station} from '../web/stations/parts/platforms/frame.js'

const root=process.env.RATIKKA_METRO_PRIVATE_PACK
function read(file:string){
  const bytes=readFileSync(join(root!,'city',file))
  return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
}

test('Joined ownership is exact: K/L/J share only their hall, D and E retain the exact old B clip, and Kalasatama owns native A', {skip:!root}, async()=>{
  const marker=readFileSync(join(root!,'release.json'))
  assert.equal(createHash('sha256').update(marker).digest('hex'),opintoputkiArchive)
  const metro=read('metro.rc'),stations=metro.stations as Station[]
  const stopCodes=metro.directions.map((d:{id:number;stops:{station:string;code:string;stopId:string}[]})=>{
    const a=d.stops.find(r=>r.station==='1000107')!
    return [d.id,a.code,a.stopId,d.stops[0].station,d.stops.at(-1)?.station]
  })
  assert.deepEqual(stopCodes,[
    [0,'H0027','1100601','2000103','1000111'], // south/eastbound, Tapiola to Itäkeskus
    [1,'H0026','1100602','1000111','2000103'],
  ])
  const station=(id:string)=>stations.find(t=>t.id===id)!
  const cover=vuorikatuLegacyCover(read('paths.rc').kaisa)
  assert.equal(cover?.size,17)
  const j=createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true)
  const d=createUniversityPublicPortals('light',station('1000104'),true,true,true,true)
  const oldUni=createUniversityPublicPortals('light',station('1000104'),true,true,false)
  const kala=createKalasatamaStreetA('light',station('1000107')).doors
  const registry=new StreetPortals([...j,...d,...kala],new Set(stations.map(s=>s.id)),new Set(['12-0','3-0','13-0']))
  try{
    const east=j.filter(q=>q.label==='K'||q.label==='L'||q.label==='J')
    assert.deepEqual(east.map(q=>q.entrance),['n315285956','n189440704','n315279614','n315279616'])
    assert.equal(new Set(east.map(q=>q.group)).size,1)
    assert.ok(east.every(q=>q.contact===east[0].contact&&!q.replaces&&!q.fitTile))
    assert.deepEqual(d.map(q=>q.label),['B','A','F','D','E'])
    assert.deepEqual(d[0].replaces,[opintoputkiReplaces])
    assert.equal(registry.componentsAt('1000104').length,1)
    assert.deepEqual(kala.map(q=>q.entrance),['n1110673069','n1721173720'])
    assert.ok(kala.every(q=>q.aboveGround&&q.surfaceKey==='13-0'&&q.contact===kala[0].contact))
    assert.equal(registry.componentsAt('1000107').length,1)
    assert.notEqual(kala[0].group,d[0].group)
    const tile=hydrate(read('tiles/0_-2.rc'))
    const before=await oldUni[0].fitTile!(tile)
    const after=await registry.fitTile(tile)
    assert.equal(after.walls,tile.walls)
    const owner=tile.buildings.findIndex(q=>q.id==='b741008')
    assert.ok(owner>=0&&after.buildings[owner]!==tile.buildings[owner])
    assert.deepEqual(before.buildings[owner].renderTri,after.buildings[owner].renderTri)
    assert.deepEqual(before.buildings[owner].renderSource,after.buildings[owner].renderSource)
    // E's independently recorded building is the only additional fit in
    // the shared tile. Preserve both immutable input meshes, the B clip,
    // and reference equality for every unrelated shell.
    const eastOwner=tile.buildings.findIndex(q=>q.id==='b740978')
    assert.ok(eastOwner>=0&&after.buildings[eastOwner]!==tile.buildings[eastOwner])
    const standalone=await fitUniversityEastThreshold(tile)
    assert.equal(after.buildings[eastOwner].tri,tile.buildings[eastOwner].tri)
    assert.deepEqual(after.buildings[eastOwner].renderTri,standalone.buildings[eastOwner].renderTri)
    assert.deepEqual(after.buildings[eastOwner].renderSource,standalone.buildings[eastOwner].renderSource)
    for(const [i,q] of tile.buildings.entries())if(i!==owner&&i!==eastOwner)assert.equal(after.buildings[i],q)
  }finally{
    for(const q of registry.components)q.dispose()
    oldUni[0].dispose()
  }
})
