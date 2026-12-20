import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {checkedCrossings,packedEntrances} from '../qa/metro-matinkyla-entrances.mjs'
import {decodeTile,probe} from '../qa/metro-matinkyla-guards.mjs'
import {Ground,cellKey} from '../web/core/spatial.js'
import {westHall as matinkyla,fitMatinkylaWestTile} from '../web/metro/matinkyla/room.js'
import {westHall as niittykumpu} from '../web/metro/niittykumpu/room.js'
import {fitNiittykumpuTile} from '../web/metro/niittykumpu/openings.js'
import type {Point} from '../web/metro/stations/frame.js'
import {westernTracks} from '../web/metro/west-extension.js'
import {westHall as urheilupuisto} from '../web/metro/west/urheilupuisto.js'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'

test('offline records pair each mapped door with its own outward street handoff',()=>{
  const data=packedEntrances()
  assert.deepEqual(JSON.parse(JSON.stringify(data)),data)
  assert.equal(data.notDeployable,true)
  assert.deepEqual(data.stations.map(s=>[s.id,...s.entrances.map(e=>e.label+e.id)]),[
    ['2000106','Dn7896284964','En7883434396'],
    ['2000105','An4104677175','Cn5922413734'],
    ['2000104','An4104506147','Bn3995242872'],
  ])
  assert.equal(data.points.length,6)
  for(const s of data.stations)for(const e of s.entrances){
    const p=data.points.find(p=>p.station===s.id&&p.entrance===e.id)
    assert.ok(p)
    assert.equal(p.label,e.label)
    assert.equal(p.key,'15-0')
    assert.equal(p.bearing,Math.atan2(p.x-e.x,e.z-p.z))
  }
})

test('street handoffs tolerate reordering and reject lost, duplicated or shifted points',()=>{
  const data=packedEntrances()
  data.points.reverse()
  data.stations.reverse()
  assert.deepEqual(checkedCrossings(data),checkedCrossings(packedEntrances()))
  const removed=data.points.pop()!
  assert.throws(()=>checkedCrossings(data),assert.AssertionError)
  data.points.push(data.points[0])
  assert.throws(()=>checkedCrossings(data),assert.AssertionError)
  data.points.pop()
  data.points.push({...removed,x:removed.x+.1})
  assert.throws(()=>checkedCrossings(data),assert.AssertionError)
})

const root=process.env.MATINKYLA_HERTSI_CANDIDATE
test('six packed crossings match the halls and clear both city encodings',{skip:!root},async t=>{
  const bytes=readFileSync(root+'/matinkyla.json')
  const {stations}=await westernTracks(await archivedTrunk(),Uint8Array.from(bytes).buffer)
  const data=JSON.parse(JSON.stringify(packedEntrances())) as ReturnType<typeof packedEntrances>
  assert.equal(checkedCrossings(data).length,6)
  assert.deepEqual(stations.slice(0,3).map(s=>[s.id,s.entrances]),data.stations.map(s=>[s.id,[]]))
  const raw=(process.env.METRO_LOCAL??'.local')+'/matin40',compact=root+'/city'
  const ground=new Ground(JSON.parse(readFileSync(compact+'/city.json','utf8')),
    JSON.parse(gunzipSync(readFileSync(compact+'/paths.rc')).toString()))
  const rooms=[matinkyla(stations,'light'),niittykumpu(stations,'light',ground),urheilupuisto(ground,'light')]
  t.after(()=>rooms.forEach(r=>r.dispose()))
  for(const room of rooms){
    const station=stations.find(s=>s.id===room.station)!
    const packed=data.stations.find(s=>s.id===room.station)!
    const points=data.points.filter(p=>p.station===room.station)
    if('points' in room){
      assert.deepEqual(packed.entrances,station.entrances)
      assert.deepEqual(points,room.points)
    }else{
      const [a,,,d]=station.platform
      for(const e of packed.entrances)assert.ok(e.landing.every((v,i)=>Math.abs(v-(a[i]+d[i])/2)<1e-9))
    }
    for(const p of points){
      const key=cellKey(p.x,p.z),file='/tiles/'+key+'.rc'
      const tile=decodeTile(readFileSync(compact+file),key,'hPlanes')
      assert.deepEqual(tile,decodeTile(readFileSync(raw+file),key,'h'))
      const fitted=await fitMatinkylaWestTile(await fitNiittykumpuTile(tile))
      const surface=probe(fitted,p.x,p.z)
      assert.equal(surface.collision,false,p.entrance)
      assert.ok(Math.abs(surface.y-p.y)<.17,p.entrance)
      for(const inward of [true,false]){
        const dx=(inward?1:-1)*.001*Math.sin(p.bearing),dz=(inward?-1:1)*.001*Math.cos(p.bearing)
        const from:Point=[p.x+dx,p.y,p.z+dz],to={x:p.x-dx,y:p.y,z:p.z-dz}
        const hit=room.crossing(from,to,inward)
        assert.ok(hit&&hit.id===p.entrance)
        if('side' in hit){
          const door=packed.entrances.find(e=>e.id===hit.id)!
          assert.deepEqual([door.x,door.z,door.label],[hit.x,hit.z,hit.letter])
          assert.deepEqual([p.x,p.z,p.bearing],[hit.x+hit.side*1.24,hit.z,hit.side*Math.PI/2])
          assert.equal(room.walk.contact.floor([door.x,door.y,door.z],door.x,door.z),p.y)
        }
        assert.equal(room.crossing(from,to,!inward),undefined)
      }
    }
  }
})
