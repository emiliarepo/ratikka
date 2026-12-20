import {pathToFileURL} from 'node:url'
import type {StreetMapApproach} from '../web/metro/access/street-portal.js'
import {westDoors} from '../web/metro/matinkyla/west.js'
import {niittykumpuDoors} from '../web/metro/niittykumpu/access.js'
import type {Entrance,Point} from '../web/metro/stations/frame.js'

// The west hall meets the island at the midpoint of its western edge.
const landing:Point=[-9173.1559,-20,-540.507]
const urheiluDoors=[
  {id:'n4104506147',label:'A',x:-9205.993,z:-557.193,side:1},
  {id:'n3995242872',label:'B',x:-9234.83,z:-558.37,side:-1},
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

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(packedEntrances()))
