import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {metroLayer} from '../web/ui/map/index.js'
import {drawnLines} from '../web/ui/map/network.js'
import {lineRows} from '../web/ui/lines/model.js'
import {metroDirection} from '../web/ui/finder/model.js'
import {Dispatch} from '../web/travel/metro/dispatch.js'
import {isMetroSave,MetroJourney} from '../web/travel/metro/journey.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {combinedEasternTracks,easternTracks} from '../web/scene/east-extension.js'
import {callAt,metroService} from '../web/travel/metro/service.js'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'
import {alight,board} from './fixtures/metro-doors.mjs'

const local=process.env.METRO_LOCAL??'.local'
const available=['geometry20/metro.rc','vuosaari.json','mellunmaki.json'].every(f=>existsSync(local+'/'+f))
test('Eastern corridors partition the dated trunk workings and keep the exact Itäkeskus rails',{skip:!available},async()=>{
  const base=await archivedTrunk()
  const keys=base.directions.map(d=>new Set(d.trips.map(t=>t.date+'/'+t.id)))
  for(const name of ['vuosaari','mellunmaki'] as const){
    const bytes=Uint8Array.from(readFileSync(local+'/'+name+'.json')).buffer
    const {branch,tracks}=await easternTracks(base,name,bytes)
    const data={...base,...tracks},service=metroService(data)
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
  assert.deepEqual(keys.map(s=>s.size),[0,0])
})

const bytes=(name:string)=>Uint8Array.from(readFileSync(local+'/'+name+'.json')).buffer

test('Both branches share Itäkeskus departures and keep their own terminal and save',{skip:!available},async()=>{
  const base=await archivedTrunk()
  const {tracks}=await combinedEasternTracks(base,bytes('vuosaari'),bytes('mellunmaki'))
  const data={...base,...tracks},service=metroService(data)
  assert.equal(service.stations.length,22)
  assert.equal(service.junction.size,3838)
  assert.equal(service.tapiola?.duties.length,876)
  assert.deepEqual(metroLayer(data,[],()=>true).services.map(s=>s.key).sort(),['M1-0','M1-1','M2-0','M2-1'])
  const layer=metroLayer(data,[],()=>true)
  const drawn=drawnLines(lineRows(layer.services.map(metroDirection),null),{routes:{}},layer.services)
  assert.deepEqual(drawn.map(r=>[r.line,r.stops.at(-1)!.name]).sort(),[['M1','Vuosaari'],['M2','Mellunmäki']])
  const j=new MetroJourney(service,[])
  for(const line of ['M1','M2'] as const){
    const route=service.forLine(line)[0],next=route.next(15,36000,undefined,line)
    j.start({mode:'walk',direction:0,index:15,time:next.depart-10,line:line==='M1'?'M2':'M1'})
    assert.equal(j.next()?.id,next.id)
    assert.ok(j.frames(0).some(f=>f.run.trip.line!==line))
    assert.ok(j.wait(0))
    assert.ok(board(j))
    assert.equal(j.train?.run.id,next.id)
    assert.equal(j.route.stations.at(-1)?.fi,line==='M1'?'Vuosaari':'Mellunmäki')
    const save=j.save()
    assert.ok(save)
    assert.ok(isMetroSave(save,service))
    const resumed=new MetroJourney(service,[])
    assert.ok(resumed.restore(save))
    assert.equal(resumed.train?.run.id,next.id)
    assert.equal(resumed.route,route)
    const dispatch=new Dispatch(service)
    const following=service.junction.get(next.run)!.next
    const clock=callAt(following,15).depart+30
    dispatch.protect(route,route.sample(next.run,next.depart-5,0),clock)
    assert.ok(dispatch.changes.get(following)?.shifts[15])
    const held=new Dispatch(service)
    assert.ok(held.load(service,dispatch.save(service,clock)))
    assert.equal(held.changes.get(following)?.shifts[15],dispatch.changes.get(following)?.shifts[15])
  }
})

test('Vuosaari rails stay on a continuous bridge across the missing sea cell in each direction',{skip:!available},async()=>{
  const base=await archivedTrunk()
  const {tracks}=await easternTracks(base,'vuosaari',bytes('vuosaari'))
  for(const route of metroService({...base,...tracks}).routes){
    const samples=route.direction.points.filter(([,x,,z])=>Math.floor(x/192)===47&&Math.floor(z/192)===-22)
    assert.ok(samples.length>50)
    const start=samples[0][0],end=samples.at(-1)![0]
    const bridge=route.direction.corridorSections!.find(s=>s.kind==='bridge'&&s.fromS<start&&s.toS>end)
    assert.ok(bridge)
    for(let s=bridge.fromS-5;s<bridge.toS+5;s++){
      const a=route.pose(s),b=route.pose(s+1)
      assert.ok(a.y-1.35>.2)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)<1.02)
      assert.ok(Math.abs(a.y-b.y)<.06)
    }
  }
})

test('Both eastern branches also join the complete western extension',{
  skip:!available||!['matinkyla','kivenlahti'].every(n=>existsSync(local+'/'+n+'.json')),
},async()=>{
  const trunk=await archivedTrunk()
  const base={...trunk,...await westernTracks(trunk,bytes('matinkyla'),bytes('kivenlahti'))}
  const {tracks}=await combinedEasternTracks(base,bytes('vuosaari'),bytes('mellunmaki'))
  const service=metroService({...base,...tracks})
  assert.equal(service.stations.length,30)
  assert.equal(service.junction.size,3838)
  for(const pair of service.corridors){
    assert.equal(pair[0].stations[0].fi,'Kivenlahti')
    assert.equal(pair[1].stations.at(-1)?.fi,'Kivenlahti')
    for(const route of pair)for(const run of route.runs){
      assert.equal(run.calls.length,run.trip.tapiolaCall==='through'?27:19)
    }
  }
})

test('Change eastbound trains at Itäkeskus and ride to the other branch at both rates',{skip:!available},async()=>{
  const base=await archivedTrunk()
  const {tracks}=await combinedEasternTracks(base,bytes('vuosaari'),bytes('mellunmaki'))
  const service=metroService({...base,...tracks})
  for(const hz of [15,60])for(const line of ['M1','M2'] as const){
    const j=new MetroJourney(service,[])
    j.start({mode:'ride',line,direction:0,index:14,time:36000})
    const incoming=j.train!.run
    for(let i=0;i<300*hz&&!(j.train?.stop===15&&j.canAlight());i++)j.advance(1/hz,{})
    assert.equal(j.station.fi,'Itäkeskus')
    assert.ok(alight(j))
    j.clock=callAt(incoming,15).depart+1
    assert.ok(j.wait(0))
    assert.ok(board(j))
    assert.equal(j.train!.run.trip.line,line==='M1'?'M2':'M1')
    for(let i=0;i<300*hz&&j.train?.stop!==16;i++)j.advance(1/hz,{})
    assert.equal(j.station.fi,line==='M1'?'Myllypuro':'Puotila')
  }
})
