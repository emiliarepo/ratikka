import {test} from 'node:test'
import assert from 'node:assert/strict'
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

test('every commuter train station and track keeps its shape',{skip},()=>{
  const rata=withStationCanvas(()=>createRata(read('paths.rc')))
  assert.ok(rata)
  const parts=new Map<string,string[]>()
  for(const part of rata.group.children){
    const rows=parts.get(part.name)??[]
    parts.set(part.name,rows)
    rows.push(shape(part))
  }
  compare('rata',Object.fromEntries([...parts].map(([name,rows])=>[name,rows.length+' '+digest(rows.sort())])))
})
