import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,Raycaster,Vector3} from 'three'
import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {localSurface,SIZE} from '../web/town/ground/spatial.js'
import {gradePrototype} from '../web/stations/metro/kulosaari/native-underpass.js'
import {createKulosaariNativeA} from '../web/stations/metro/kulosaari/native-a.js'
import {readMetro,type MetroData} from '../web/travel/metro/data.js'
import {createKulosaari} from '../web/stations/metro/kulosaari/index.js'
import {stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'
import {accessPoints} from '../web/stations/parts/entrances/index.js'
import {createMetroTrain,M300_DOORS,M300_DOOR_WIDTH,M300_WIDTH} from '../web/vehicles/m300/index.js'
import {metroService} from '../web/travel/metro/service.js'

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

test('Kulosaari ballast and M300 roof clear the station on both tracks without lowering either pavement',
  {skip:!geometryDir},async t=>{
  const {ground,data}=geometry(['17_-11','17_-12','18_-11','18_-12'])
  const grade=gradePrototype(data),station=grade.stations.find(s=>s.id==='1000108')!
  const portal=createKulosaariNativeA(ground,station),island=createKulosaari(station,'high',true)
  t.after(()=>{portal.dispose();island.dispose()})
  const {length,world}=stationFrame(station)
  const [x0,,z0]=world([0,0,0]),[x1,,z1]=world([1,0,0]),u=x1-x0,v=z1-z0
  for(const [key,tile] of ground.tiles){
    const h=tile.h.slice(),updated=await portal.fitTile!(tile)
    assert.deepEqual(tile.h,h)
    ground.tiles.set(key,updated)
    for(let i=0;i<h.length;i++)if(h[i]!==updated.h[i]){
      const x=tile.x+i%(SIZE+1)-x0,z=tile.z+Math.floor(i/(SIZE+1))-z0
      assert.equal(localSurface(tile,x+x0,z+z0).id,0)
      assert.ok(u*x+v*z>-4&&u*x+v*z<length+6)
      assert.ok(Math.abs(u*z-v*x)<7.85)
      assert.ok(updated.h[i]<h[i])
    }
  }
  const up=new Vector3(0,1,0)
  for(const route of metroService(grade).routes){
    const stop=route.stops.find(s=>s.station===station.id)!
    for(let k=-46;k<=46;k+=.25){
      const {x,y,z,tx,tz}=route.pose(stop.s+k)
      for(const d of [-1.22,-.762,.762,1.22]){
        const surface=ground.surface(x-tz*d,z+tx*d)
        assert.ok(!surface.missing&&surface.y<y-.14,'Ballast covered at '+[k,d,surface.y,y])
      }
      if(Number.isInteger(k))for(const d of [-M300_WIDTH/2,0,M300_WIDTH/2]){
        const p=new Vector3(x-tz*d,y+.16,z+tx*d)
        assert.equal(new Raycaster(p,up,0,3.54).intersectObjects([island.group,portal.group]).length,0)
      }
    }
  }
})

function checkDoors(data:MetroData,station:Station,nativeA:boolean){
  const routes=metroService(data).routes
  const frame=stationFrame(station),train=createMetroTrain()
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
