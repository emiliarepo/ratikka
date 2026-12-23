import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {hydrate} from '../web/town/ground/spatial.js'
import {vuorikatuLegacyCover} from '../web/town/landmarks/kaisa/index.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import {createRuoholahtiStreet} from '../web/stations/metro/ruoholahti/street.js'
import {geometryDir} from './fixtures/metro-geometry.mjs'

function packed(file:string){
  const bytes=readFileSync(join(geometryDir!,file))
  return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
}

test('The exact frozen archive keeps Central L, University F and Ruoholahti lifts independently gated',{skip:!geometryDir},async()=>{
  const stations=packed('metro.rc').stations as Station[]
  const station=(id:string)=>stations.find(t=>t.id===id)!
  const parts=packed('paths.rc').kaisa as Parameters<typeof vuorikatuLegacyCover>[0]
  const cover=vuorikatuLegacyCover(parts)
  assert.equal(stations.length,16)
  assert.equal(cover?.size,17,'only the precise 17-panel old Vuorikatu cover is replaceable')
  assert.equal(vuorikatuLegacyCover(parts?.filter(p=>p!==cover?.values().next().value)),undefined)
  const uni=station('1000104'),ruoho=station('1000101')
  const sets=[
    createCentralStreetPortals('light',true,true,true,true,true,true,true,true),
    createCentralStreetPortals('light',true,true,true,true,true,true,true),
    createCentralStreetPortals('light',true,true,true,true,true,false,true,true),
    createUniversityPublicPortals('light',uni,true,!!cover),
    createUniversityPublicPortals('light',uni,true,false),
    createRuoholahtiStreet('light',ruoho,true).doors,
    createRuoholahtiStreet('light',ruoho,false).doors,
  ] as const
  try{
    const [central,oldCentral,noK,university,oldUni,lifts,oldRuoho]=sets
    assert.equal(central.find(d=>d.label==='K')?.group,central.find(d=>d.label==='L')?.group)
    assert.equal(central.find(d=>d.label==='K')?.contact,central.find(d=>d.label==='L')?.contact)
    for(const d of central.filter(d=>d.label==='K'||d.label==='L')){
      assert.equal(d.replaces,undefined)
      assert.equal(d.fitTile,undefined)
    }
    assert.ok(!oldCentral.some(d=>d.label==='L'))
    assert.ok(!noK.some(d=>d.label==='L'||d.label==='K'||d.label==='J'))
    assert.deepEqual(central.map(d=>d.label),['A','B','O','E','S','F','D','D','G','G','H','K','L'])
    assert.deepEqual(university.map(d=>d.label),['B','A','F'])
    assert.deepEqual(oldUni.map(d=>d.label),['B','A'])
    assert.equal(university[2].contact,university[0].contact)
    assert.deepEqual(lifts.map(d=>d.entrance),oldRuoho.map(d=>d.entrance))
    assert.deepEqual(lifts.map(d=>d.threshold),oldRuoho.map(d=>d.threshold))
    assert.equal(lifts[0].additionalStationRoomCuts?.().length,1)
    assert.ok(lifts[0].contact.advanceSupport&&lifts[0].contact.interaction)
    assert.equal(oldRuoho[0].additionalStationRoomCuts,undefined)
    assert.equal(oldRuoho[0].contact.interaction,undefined)
    const registry=new StreetPortals([...central,...university,...lifts],new Set(stations.map(s=>s.id)),new Set(['12-0','3-0']))
    const tile=hydrate(packed('tiles/-10_3.rc')),fit=await registry.fitTile(tile)
    assert.equal(fit.walls,tile.walls)
    for(const [i,b] of tile.buildings.entries()){
      if(b.id==='b745638'){
        assert.notEqual(fit.buildings[i],b)
        assert.equal(fit.buildings[i].tri,b.tri)
      }else assert.equal(fit.buildings[i],b)
    }
    for(const id of ['1000101','1000104'])assert.ok(station(id).platform.every(p=>p[1]===-22))
  }finally{
    for(const doors of sets)for(const group of new Set(doors.map(d=>d.group)))
      doors.find(d=>d.group===group)!.dispose()
  }
})
