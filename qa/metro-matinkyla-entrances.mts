import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import type {StreetMapApproach} from '../web/stations/parts/access/street-portal.js'
import {westDoors} from '../web/stations/metro/matinkyla/west.js'
import {niittykumpuDoors} from '../web/stations/metro/niittykumpu/access.js'
import type {Entrance,Point} from '../web/stations/parts/platforms/frame.js'

// The west hall meets the island at the midpoint of its western edge.
const landing:Point=[-9173.1559,-20,-540.507]
const urheiluDoors=[
  {id:'n4104506147',label:'B',x:-9205.993,z:-557.193,side:1},
  {id:'n3995242872',label:'A',x:-9234.83,z:-558.37,side:-1},
].map(({id,label,x,z,side})=>{
  const y=3.74
  const entrance:Entrance={id,label,x,y,z,landing}
  return {entrance,point:{station:'2000104',entrance:id,label,x:x+side*1.24,y,z,bearing:side*Math.PI/2,key:'15-0'}}
})

// Keep this sidecar separate from the pinned track supplement. The hall
// constructors still require empty entrances and register their own doors.
export function packedEntrances():{
  notDeployable:true
  stations:{id:string;entrances:Entrance[]}[]
  points:StreetMapApproach[]
}{
  const groups=[westDoors,niittykumpuDoors,urheiluDoors]
  return structuredClone({
    notDeployable:true,
    stations:groups.map(doors=>({id:doors[0].point.station,entrances:doors.map(d=>d.entrance)})),
    points:groups.flatMap(doors=>doors.map(d=>d.point)),
  })
}

// Compare by station and door ID so file ordering never changes the pairing.
export function checkedCrossings(input:ReturnType<typeof packedEntrances>){
  const expected=packedEntrances()
  assert.equal(input.notDeployable,true)
  assert.equal(input.stations.length,expected.stations.length)
  assert.equal(input.points.length,expected.points.length)
  return expected.stations.flatMap(({id,entrances})=>{
    const station=input.stations.find(s=>s.id===id)
    assert.ok(station,id)
    assert.equal(station.entrances.length,entrances.length)
    return entrances.map(door=>{
      const entrance=station.entrances.find(e=>e.id===door.id)
      const point=input.points.find(p=>p.station===id&&p.entrance===door.id)
      assert.ok(entrance&&point,door.id)
      assert.deepEqual(entrance,door)
      assert.deepEqual(point,expected.points.find(p=>p.station===id&&p.entrance===door.id))
      return {entrance,point}
    })
  })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv[2]){
    const input=JSON.parse(readFileSync(process.argv[2],'utf8')) as ReturnType<typeof packedEntrances>
    const crossings=checkedCrossings(input)
    console.log(JSON.stringify({verifiedCrossings:crossings.length,notDeployable:true}))
  }else console.log(JSON.stringify(packedEntrances()))
}
