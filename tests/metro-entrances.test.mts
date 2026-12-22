import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/travel/metro/data.js'
import {accessPoints} from '../web/stations/parts/entrances/index.js'
import type {Station} from '../web/stations/parts/platforms/index.js'

test('Kamppi A returns on the pavement, facing along the street',()=>{
  const station:Station={id:'1000102',fi:'Kamppi',sv:'Kampen',platform:[],entrances:[
    {id:'n14258325022',label:'A',x:-890,y:16.38,z:140,landing:[-826,-15,114]}
  ]}
  const [p]=accessPoints([station])
  assert.equal(p.x,-891)
  assert.equal(p.z,139)
  assert.ok(Math.abs(p.y-16.36)<.001)
  assert.ok(Math.sin(p.bearing)>.8&&Math.cos(p.bearing)>.4)
})

const path=process.env.METRO_FILE??'web/city/metro.rc'
test('each packed exit has a distinct nearby street transfer',{skip:!existsSync(path)},()=>{
  const {stations}=readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()))
  const points=accessPoints(stations)
  assert.equal(points.length,new Map([[3,6],[5,10],[6,15],[7,17],[8,18],[9,20],[10,21],[11,25],[12,27]]).get(stations.length))
  if(stations.length>=8){
    const door=points.find(p=>p.station==='1000108')
    assert.ok(door)
    assert.deepEqual([door.entrance,door.label,door.x,door.z],['n733672112','A',3375,-2098])
  }
  if(stations.length>=6){
    const kurvi=points.filter(p=>p.station==='1000106')
    assert.deepEqual(kurvi.map(p=>p.label),['A','B','C','D','E'])
    assert.equal(new Set(kurvi.map(p=>[p.x,p.z].join())).size,5)
  }
  if(stations.length>=7){
    const doors=points.filter(p=>p.station==='1000107').sort((a,b)=>a.z-b.z)
    assert.deepEqual(doors.map(p=>[p.entrance,p.label,p.x,p.z]),[
      ['n1110673069','A',1727,-1963],['n1721173720','A',1725,-1957]
    ])
    assert.ok(Math.cos(doors[0].bearing)>.9&&Math.cos(doors[1].bearing)<-.9)
  }
  assert.equal(new Set(points.map(p=>p.entrance)).size,points.length)
  for(const station of stations)for(const e of station.entrances){
    const p=points.find(p=>p.station===station.id&&p.entrance===e.id)
    assert.ok(p)
    assert.equal(p.label,e.label)
    if(e.id==='n4734044267'){
      assert.equal(p.x,-1769.45)
      assert.equal(p.z,753)
      assert.ok(Math.abs(p.y-3.771)<.001)
    }else{
      assert.ok(Math.hypot(p.x-e.x,p.z-e.z)<2)
      assert.ok(Math.abs(p.y-e.y)<.1)
    }
    assert.ok(Number.isFinite(p.bearing))
    if(station.id==='2000101')assert.equal(p.key,'15-0')
    else assert.ok(p.key==='12-0'||p.key==='12-1')
  }
})
