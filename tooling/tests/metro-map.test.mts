import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {metroLayer,passengerPath} from '../web/kartta/index.js'
import {readMetro,type MetroData} from '../web/metro/data.js'
import {accessPoints} from '../web/metro/entrances/index.js'

test('entrance identity survives repeated letters, omitted tiles and future stations',()=>{
  const stations=['One','Two','Three'].map((fi,i)=>({
    id:String(i),fi,sv:fi+' SV',platform:[],entrances:[
      {id:fi,label:'A',x:i,z:0,y:0,landing:[0,0,0] as [number,number,number]}
    ]
  }))
  const data:MetroData={stations,week:'',directions:[{
    id:0,trips:[],limits:[],points:[0,1,2,3,4].map(s=>[s,10*s,-15,-s]),
    stops:stations.map(({id},i)=>({station:id,s:i+1,side:'left',code:id,stopId:id}))
  }]}
  const points=stations.map(({id,fi},i)=>({station:id,entrance:fi,label:'A',x:i+.5,y:0,z:0,bearing:1,key:'12-0'}))
  const {entrances,path}=metroLayer(data,[...points,{...points[0],station:'1'}],x=>x!==1.5)
  assert.deepEqual(entrances.map(e=>e.name),['M One A','M Three A'])
  assert.deepEqual(path,[[10,-1],[20,-2],[30,-3]])
  assert.equal(entrances[1].x,2.5)
  assert.ok(!('key' in entrances[1]))
})

test('Kaivopiha map pin is an approach north toward B, not the Kaivokatu entrance',()=>{
  const station={
    id:'1000103',fi:'Rautatientori',sv:'Järnvägstorget',platform:[],entrances:[
      {id:'n1369465775',label:'B',x:-305,z:42,y:4.25,landing:[0,0,0] as [number,number,number]}
    ]
  }
  const point={
    station:station.id,entrance:'n1369465775',label:'B',x:-303.4,z:42,y:4.234,bearing:1.53,key:'12-0'
  }
  const {entrances:[row]}=metroLayer({
    stations:[station],week:'',directions:[{id:0,trips:[],limits:[],points:[[0,-325,-22,-55],[20,-305,-22,-57]],
      stops:[{station:station.id,s:9,side:'left',code:'x',stopId:'x'}]}]
  },[point],()=>true)
  assert.equal(row.towards,true)
  assert.match(row.name,/Kaivopiha \/ Brunnsgården · ↑ B/)
  assert.deepEqual([row.entrance,row.label,row.x,row.z,row.bearing],
    [point.entrance,point.label,point.x,point.z,point.bearing])
})

test('only registered physical doors can supplement a packed station inventory',()=>{
  const station={
    id:'1000103',fi:'Rautatientori',sv:'Järnvägstorget',platform:[],entrances:[
      {id:'n1369465775',label:'B',x:-305,z:42,y:4.25,landing:[0,0,0] as [number,number,number]}
    ]
  }
  const proxy={station:station.id,entrance:'n1369465775',label:'B',x:-303.4,z:42,y:4.234,bearing:1.53,key:'12-0'}
  const physical={...proxy,entrance:'public-kaivokatu',x:-308.51,z:-26.13,
    physicalPortal:{streetName:'Kaivokatu / Brunnsgatan'}}
  const unverified={...proxy,entrance:'not-a-door'}
  const unserved={...physical,entrance:'unknown-station',station:'not-a-station'}
  const offMap={...physical,entrance:'outside-streamed-city',x:2000}
  const {entrances}=metroLayer({
    stations:[station],week:'',directions:[{id:0,trips:[],limits:[],points:[[0,-325,-22,-55],[20,-305,-22,-57]],
      stops:[{station:station.id,s:9,side:'left',code:'x',stopId:'x'}]}]
  },[proxy,physical,unverified,unserved,offMap],x=>x<0)
  assert.deepEqual(entrances.map(p=>[p.entrance,p.towards,p.name]),[
    ['n1369465775',true,'M Rautatientori · Kaivopiha / Brunnsgården · ↑ B'],
    ['public-kaivokatu',false,'M Rautatientori B · Kaivokatu / Brunnsgatan']
  ])
})

test('the route stops exactly at the boarding positions between track samples',()=>{
  const points:[number,number,number,number][]=[[0,-40,1,0],[40,0,1,0],[60,0,1,20],[80,20,1,20]]
  const stops=[25,49,61.25].map(s=>({s,station:'stop',side:'left' as const,code:'xx',stopId:'x'}))
  assert.deepEqual(passengerPath({points,stops,trips:[],id:0,limits:[]}),{
    path:[[-15,0],[0,0],[0,20],[1.25,20]],locations:[[-15,0],[0,9],[1.25,20]]
  })
})

const path=process.env.METRO_FILE??'web/city/metro.rc'
test('surface pins use the exact packed street approaches and bearings',{skip:!existsSync(path)},()=>{
  const data=readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()))
  const points=accessPoints(data.stations)
  const {entrances,services}=metroLayer(data,points,()=>true)
  assert.deepEqual(services.map(s=>s.key).sort(),['M1-0','M1-1','M2-0','M2-1'])
  for(const {path,stops} of services){
    assert.equal(stops.length,data.stations.length)
    for(const i of [0,-1]){
      const {x,z}=stops.at(i)!
      assert.deepEqual(path.at(i),[x,z])
    }
  }
  assert.equal(entrances.length,points.length)
  assert.equal(new Set(entrances.map(e=>e.name)).size,points.length)
  assert.ok(entrances.every(e=>e.street.length>0),'identify the surroundings of every packed exit')
  if(data.stations.length>=7){
    const doors=entrances.filter(e=>e.station==='1000107').sort((a,b)=>a.z-b.z)
    assert.equal(doors.length,2)
    assert.match(doors[0].street,/Hermannin rantatie .*pohjoinen.*Hermanstads strandväg .*norr/)
    assert.match(doors[1].street,/Hermannin rantatie .*etelä.*Hermanstads strandväg .*söder/)
  }
  if(data.stations.some(s=>s.id==='2000101')){
    const rows=entrances.filter(e=>e.station==='2000101')
    assert.deepEqual(rows.map(e=>[e.label,e.street]),[
      ['A','Keilaniementori'],['B','Keilaportti'],['F','Keilasatama'],['G','Keilaranta']
    ])
  }
  for(const [i,{x,z,bearing,station,entrance,label}] of points.entries()){
    const row=entrances[i]
    assert.deepEqual([row.x,row.z,row.bearing,row.station,row.entrance,row.label],[x,z,bearing,station,entrance,label])
    assert.equal(row.sv,data.stations.find(s=>s.id===station)?.sv)
  }
})

import {westernTracks} from '../web/metro/west-extension.js'
import {readReleasedEastService} from '../web/metro/data.js'
import {metroService} from '../web/metro/service.js'
const supplement=process.env.METRO_WEST_FILE
test('Matinkylä keeps both eastern branches and ends westbound M2 at Tapiola',{skip:!supplement},async()=>{
  const base=JSON.parse(gunzipSync(readFileSync('.local/geometry20/metro.rc')).toString())
  const trunk=readReleasedEastService(base,base.releaseWorld,'0'.repeat(64))
  const bytes=Uint8Array.from(readFileSync(supplement!))
  const data={...trunk,...await westernTracks(trunk,bytes.buffer)}
  assert.equal(trunk.stations.length,16)
  assert.equal(data.stations.length,19)
  const [east,west]=data.directions
  const fromWest=east.trips.filter(t=>t.departures.length===19&&t.line==='M2')
  assert.equal(fromWest.length,67)
  assert.ok(fromWest.every(t=>t.fi==='Mellunmäki'))
  assert.ok(fromWest.some(t=>t.date==='2026-12-14'&&t.departures[0]===22*3600+180))
  assert.equal(west.trips.filter(t=>t.fi==='Kivenlahti'&&t.line==='M1'&&t.departures.length===19).length,1043)
  assert.equal(west.trips.filter(t=>t.fi==='Tapiola'&&t.line==='M2'&&t.departures.length===16).length,876)
  const {services}=metroLayer(data,[],()=>true)
  const service=metroService(data)
  for(const s of services){
    assert.equal(s.stops.length,s.key==='M2-1'?16:19)
    assert.equal(s.destination,s.id===0?'Itäkeskus':s.line==='M2'?'Tapiola':'Matinkylä')
    for(let i=0;i<s.stops.length-1;i++){
      const slot=service.routes[s.id].next(i,43200,undefined,s.line)
      assert.equal(slot.trip.line,s.line)
      assert.ok(slot.run.first<=i&&i<slot.run.last)
    }
  }
  bytes[0]^=1
  await assert.rejects(westernTracks(trunk,bytes.buffer),/Unrecognised/)
})
