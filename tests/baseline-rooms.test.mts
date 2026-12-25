import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {createRata} from '../web/stations/rail/index.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {metroRooms} from './fixtures/metro-rooms.mjs'
import {compare,digest,read,shape,skip} from './fixtures/baseline.mjs'

for(const quality of ['light','high'] as const)
  test('every station room keeps its shape at '+quality+' quality',{skip},async()=>{
    const was=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
    try{
      const {rooms}=await metroRooms(quality)
      compare('rooms-'+quality,Object.fromEntries([...rooms].map(([name,group])=>[quality+' '+name,shape(group)])))
    }
    finally{
      if(was)Object.defineProperty(globalThis,'document',was)
      else Reflect.deleteProperty(globalThis,'document')
    }
  })

type Stop={name:string,x:number,z:number}
/** The trains' stops, whose routes have letters. */
const trainStops=(routes:Record<string,{stops:Stop[]}>)=>
  Object.entries(routes).flatMap(([key,{stops}])=>/^[A-Z]/.test(key)?stops:[])

test('every commuter train station and track keeps its shape',{skip},()=>{
  const paths=read('paths.rc') as {routes:Parameters<typeof trainStops>[0]}
  const rata=withStationCanvas(()=>createRata(paths)),stops=trainStops(paths.routes)
  assert.ok(rata)
  const parts=new Map<string,string[]>(),box=new Box3(),centre=new Vector3()
  for(const part of rata.group.children){
    let name=part.name
    if(name==='Rautatieasema'){
      // Each station has a row of its own, named after the nearest stop.
      box.setFromObject(part).getCenter(centre)
      const far=(s:Stop)=>Math.hypot(s.x-centre.x,s.z-centre.z)
      name='Station '+stops.reduce((a,b)=>far(b)<far(a)?b:a).name
    }
    const rows=parts.get(name)??[]
    parts.set(name,rows)
    rows.push(shape(part))
  }
  compare('rata',Object.fromEntries([...parts].map(([name,rows])=>[name,rows.length+' '+digest(rows.sort())])))
})
