import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {hydrate} from '../web/town/ground/spatial.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'

const exact=process.env.METRO_SIMONKATU_TILE
test('D requires its true F junction, shares one contact model and does not remove the neighboring canopy',{skip:!exact},async()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(exact!)).toString()))
  const sealed=createCentralStreetPortals('light',true,true,true,false,true)
  const ready=createCentralStreetPortals('light',true,true,true,true,true)
  try{
    assert.ok(!sealed.some(d=>d.label==='D'))
    const doors=ready.filter(d=>d.label==='D')
    assert.deepEqual(doors.map(d=>d.entrance),['n4642650077','n296044102'])
    assert.equal(doors[0].group,doors[1].group)
    assert.equal(doors[0].streetSurface,doors[1].streetSurface)
    assert.equal(doors[0].fitTile,doors[1].fitTile)
    assert.deepEqual(doors[0].replaces,['b784838'])
    const verified=await doors[0].fitTile!(tile)
    assert.strictEqual(verified,tile)
    assert.ok(verified.buildings.some(b=>b.id==='b831677'))
    assert.ok(verified.walls?.some(([b])=>b==='b831677'))
    const n=doors[0].threshold.point
    assert.equal(doors[0].streetSurface!(n[0],n[2],n[1])?.source,'n4642650077')
    assert.equal(doors[0].streetSurface!(n[0],n[2],n[1]+1),undefined)
    const b=tile.buildings.find(d=>d.id==='b784838')!
    const modified={...b,tri:b.tri.slice()};modified.tri[0]++
    await assert.rejects(doors[0].fitTile!({...tile,buildings:tile.buildings.map(d=>d===b?modified:d)}),/revision changed/)
  }finally{for(const xs of [sealed,ready])for(const g of new Set(xs.map(d=>d.group)))xs.find(d=>d.group===g)!.dispose()}
})
