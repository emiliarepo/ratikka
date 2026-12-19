import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,Raycaster,Vector3} from 'three'
import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {readMetro,type MetroData} from '../web/metro/data.js'
import {createKulosaari} from '../web/metro/kulosaari/index.js'
import {stationFrame,type Station} from '../web/metro/stations/frame.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {createM300,M300_DOORS,M300_DOOR_WIDTH} from '../web/metro/m300/index.js'
import {metroService} from '../web/metro/service.js'

const path=process.env.METRO_FILE??'.local/metro-kulosaari/metro.rc'
test('only the island extension creates a Kulosaari transfer and level M300 thresholds',{skip:!existsSync(path)},()=>{
  const data=readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()))
  const station=data.stations.find(s=>s.id==='1000108')
  if(!station){
    assert.ok(data.directions.every(d=>!d.underpass&&!d.bridge))
    assert.ok(accessPoints(data.stations).every(p=>p.entrance!=='n733672112'))
    return
  }
  const [a]=accessPoints([station])
  assert.deepEqual([a.entrance,a.x,a.y,a.z],['n733672112',3375,10.52,-2098])
  checkDoors(data,station,false)
})

test('Kulosaari A leaves every M300 door and the full landing clear on the fitted island',{skip:!geometryDir},()=>{
  const data=gradePrototype(geometry([]).data)
  const station=data.stations.find(s=>s.id==='1000108')
  assert.ok(station)
  withStationCanvas(()=>checkDoors(data,station,true))
})

function checkDoors(data:MetroData,station:Station,nativeA:boolean){
  const routes=metroService(data).routes
  const frame=stationFrame(station),train=createM300()
  for(const quality of ['light','high'] as const){
    const hall=createKulosaari(station,quality,nativeA)
    hall.group.updateMatrixWorld()
    const [u,,v]=frame.local(station.entrances[0].landing)
    assert.ok(Math.abs(u-5)<.01&&Math.abs(v)<.01)
    const clear=(x:number,z:number)=>{
      for(const o of hall.obstacles)assert.ok(Math.hypot(x-o.x,z-o.z)>o.radius+.4)
    }
    for(let i=0;i<=10;i+=.25){
      const [x,,z]=frame.world([i,0,0])
      clear(x,z)
    }
    let count=0
    for(const route of routes){
      const stop=route.stops.find(s=>s.station==='1000108')!
      assert.equal(stop.side,'left')
      train.update(route,stop.s,1,stop.side)
      for(const i of M300_DOORS.keys()){
        const {x,y,z,tx,tz}=train.door(i,stop.side)
        const inward=new Vector3(tz,0,-tx)
        for(const dx of [-M300_DOOR_WIDTH/2,0,M300_DOOR_WIDTH/2]){
          const p=new Vector3(x+dx*tx,y,z+dx*tz)
          const [s,h,r]=frame.local(p.clone().addScaledVector(inward,1.8).toArray())
          assert.ok(Math.abs(1.8+Math.abs(r)-frame.half(s)-.08)<.001&&Math.abs(h)<.001)
          for(const height of [.08,1.1,2.1]){
            p.y=y+height
            assert.equal(new Raycaster(p,inward,0,2.4).intersectObject(hall.group).length,0)
          }
          p.addScaledVector(inward,1.8)
          clear(p.x,p.z)
          const hit=new Raycaster(p,new Vector3(0,-1,0)).intersectObject(hall.group)[0]
          assert.ok(Math.abs(hit.point.y-y)<.001)
        }
        count++
      }
    }
    assert.equal(count,24)
    let freed=0
    for(const o of hall.group.children)if(o instanceof Mesh)o.geometry.addEventListener('dispose',()=>freed++)
    hall.dispose()
    assert.equal(freed,4)
    assert.equal(hall.group.children.length,0)
  }
  train.dispose()
}
