import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Color} from 'three'
import {skip} from './fixtures/baseline.mjs'
import {metroRooms} from './fixtures/metro-rooms.mjs'
import {signBands} from './fixtures/sign-bands.mjs'
import {bandRed,bandWhite,metroRed,signPaper} from '../web/stations/parts/platforms/symbols.js'

const hex=(ink:readonly number[])=>'#'+new Color(...ink.map(x=>Math.min(1,x)) as [number,number,number]).getHexString()

test('the strip and the painted panels share their red and white',()=>{
  assert.equal(new Color(metroRed).getHex(),bandRed)
  assert.equal(new Color(signPaper).getHex(),bandWhite)
})

test('at every Metro station the name panel and the strip it sits on are one even band',{skip},async()=>{
  let stations:{fi:string;platform:readonly (readonly [number,number,number])[]}[]=[]
  const pairs=await signBands(async()=>{stations=(await metroRooms('high')).metro.stations})
  const centres=stations.map(({fi,platform})=>({fi,x:platform.reduce((sum,p)=>sum+p[0]/platform.length,0),z:platform.reduce((sum,p)=>sum+p[2]/platform.length,0)}))
  const at=([x,z]:readonly [number,number])=>centres.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b).fi
  const faults=new Set<string>(),compared=new Map<string,Set<string>>()
  for(const {at:place,kind,strip,panel,colours:[a,b],tops:[h,k]} of pairs){
    const station=at(place)
    compared.set(station,(compared.get(station)??new Set()).add(kind))
    if(a.some((x,i)=>Math.abs(x-b[i]!)>.02))
      faults.add(`${station}: the ${kind} strip is ${hex(a)} and its panel ${hex(b)}. Draw both with bandRed and bandWhite of platforms/symbols.ts at full light. ${strip} | ${panel}`)
    if(kind==='white'&&Math.abs(h-k)>.02)
      faults.add(`${station}: red meets white at ${h.toFixed(3)} on the strip and at ${k.toFixed(3)} on its panel. ${strip} | ${panel}`)
  }
  assert.deepEqual([...faults].sort(),[])
  assert.ok(compared.size>=21,'only '+compared.size+' stations have a strip with a panel')
})
