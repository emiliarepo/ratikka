import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {metroLayer} from '../web/kartta/index.js'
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

const path=process.env.METRO_FILE??'web/city/metro.rc'
test('surface pins use the exact packed street approaches and bearings',{skip:!existsSync(path)},()=>{
  const data=readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()))
  const points=accessPoints(data.stations)
  const {entrances}=metroLayer(data,points,()=>true)
  assert.equal(entrances.length,points.length)
  assert.equal(new Set(entrances.map(e=>e.name)).size,points.length)
  assert.ok(entrances.every(e=>e.street.length>0),'identify the surroundings of every packed exit')
  if(data.stations.length>=7){
    const doors=entrances.filter(e=>e.station==='1000107').sort((a,b)=>a.z-b.z)
    assert.equal(doors.length,2)
    assert.match(doors[0].street,/Hermannin rantatie .*pohjoinen.*Hermanstads strandväg .*norr/)
    assert.match(doors[1].street,/Hermannin rantatie .*etelä.*Hermanstads strandväg .*söder/)
  }
  for(const [i,{x,z,bearing,station,entrance,label}] of points.entries()){
    const row=entrances[i]
    assert.deepEqual([row.x,row.z,row.bearing,row.station,row.entrance,row.label],[x,z,bearing,station,entrance,label])
    assert.equal(row.sv,data.stations.find(s=>s.id===station)?.sv)
  }
})
