import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {metroLayer} from '../web/kartta/index.js'
import {easternTracks} from '../web/metro/east-extension.js'
import {journeySlot} from '../web/metro/menu-mode.js'
import {metroService} from '../web/metro/service.js'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'

const local=process.env.METRO_LOCAL??'.local'
const available=['geometry20/metro.rc','vuosaari.json','mellunmaki.json'].every(f=>existsSync(local+'/'+f))
test('Eastern corridors partition the dated trunk workings and keep the exact Itäkeskus rails',{skip:!available},async()=>{
  const base=await archivedTrunk()
  const keys=base.directions.map(d=>new Set(d.trips.map(t=>t.date+'/'+t.id)))
  const slots=new Set([journeySlot(base)])
  for(const name of ['vuosaari','mellunmaki'] as const){
    const bytes=Uint8Array.from(readFileSync(local+'/'+name+'.json')).buffer
    const {branch,tracks}=await easternTracks(base,name,bytes)
    const data={...base,...tracks},service=metroService(data)
    slots.add(journeySlot(data))
    const {services}=metroLayer(data,[],()=>true)
    const line=name==='vuosaari'?'M1':'M2'
    assert.deepEqual(services.map(s=>s.key),[line+'-0',line+'-1'])
    assert.equal(services[0].destination,name==='vuosaari'?'Vuosaari':'Mellunmäki')
    assert.equal(services[1].destination,'Tapiola')
    for(const d of tracks.directions){
      const i=d.id,trunk=base.directions[i],ext=branch.directions[i]
      const seam=trunk.points.at(i?0:-1)!
      const matches=d.points.filter(p=>p.slice(1).every((v,k)=>v===seam[k+1]))
      assert.equal(matches.length,1)
      assert.ok(d.points.every(([s],n)=>n?s>d.points[n-1][0]:s===0))
      assert.ok(d.corridorSections.every((c,n)=>!n||Math.abs(c.fromS-d.corridorSections[n-1].toS)<.002))
      assert.equal(d.stops.filter(s=>s.station==='1000111').length,1)
      assert.equal(d.trips.length,ext.trips.length)
      const originals=new Map(ext.trips.map(t=>[t.date+'/'+t.id,t]))
      for(const run of service.routes[i].runs){
        assert.ok(keys[i].delete(run.id),run.id)
        assert.deepEqual(i?run.trip.departures.slice(0,4):run.trip.departures.slice(-4),originals.get(run.id)?.departures)
        assert.equal(run.calls.length,19)
      }
      if(name==='mellunmaki'&&i)assert.equal(d.trips.filter(t=>t.line==='M1').length,87)
    }
    await assert.rejects(easternTracks(base,name,bytes.slice(1)),/Unrecognised/)
  }
  assert.equal(slots.size,3)
  assert.deepEqual(keys.map(s=>s.size),[0,0])
})
