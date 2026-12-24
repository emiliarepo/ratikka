import test from 'node:test'
import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {SECONDS,wide,wideAt} from '../web/town/adverts/wide-show.js'
import {departures,faces} from '../web/town/landmarks/central-tracks/screens.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {advertCases} from '../web/stations/rail/advert-cases.js'
import type {Canopy} from '../web/stations/rail/canopy.js'

test('every wide picture is small, and all of them take turns',()=>{
  for(const name of wide)assert.ok(statSync(new URL('../web/adverts/laaja'+name+'.webp',import.meta.url)).size<46e3,name)
  const round=wide.map((_,i)=>wideAt(i*SECONDS+.5))
  assert.deepEqual(round,[...wide])
  assert.equal(wideAt(wide.length*SECONDS),wide[0])
  assert.equal(wideAt(-1),wide.at(-1))
})
test('three screens face the station building, and the trains see two and the departures',()=>{
  assert.equal(faces.filter(f=>f.d>0&&!f.board).length,3)
  assert.equal(faces.filter(f=>f.d<0&&!f.board).length,2)
  assert.equal(faces.filter(f=>f.board).length,1)
})
test('the departure board lists the trains in the order they leave, also over midnight',()=>{
  const sign=(time:string)=>({line:'K',to:['Kerava','Kervo'] as const,time,struck:false,notes:[]})
  const order=(now:number,times:string[])=>departures(new Map(times.map((t,i)=>[i+1,sign(t)])),now*3600).map(r=>r.time)
  assert.deepEqual(order(10,['12:10','9:58','12:05']),['9:58','12:05','12:10'])
  assert.deepEqual(order(23.8,['0:04','23:51','23:58']),['23:51','23:58','0:04'])
  assert.deepEqual(order(47.8,['0:04','23:51','23:58']),['23:51','23:58','0:04'])
  assert.deepEqual(order(22,['5:03','22:06','21:59','15:59']),['21:59','22:06','5:03','15:59'],'the first trains of tomorrow come last')
})
const roof=(name:string):Canopy=>({id:'a',name,width:6,axis:[[0,10,0],[0,10,100]]})
const posts=Array.from({length:12},(_,i)=>3+i*8.5)
test('a case stands by a post, blocks people and leaves room at a stair house',()=>{
  const cases=(name:string,open?:number)=>{
    const m=new StationBatch()
    const hang=advertCases([{roof:roof(name),posts,wells:open?[{id:'w',house:'h',points:[[0,10,open],[0,5,open+12]],width:3,steps:20,open:9}]:[]}],m,()=>10)
    return {hang,spots:m.solid.rounded().map(({z})=>z)}
  }
  assert.equal(cases('Kilo').hang,undefined)
  const free=cases('Leppävaara').spots
  assert.equal(free.length,2)
  assert.ok(Math.abs(free[0]-(posts[2]-.45))<.3&&Math.abs(free[1]-(posts[4]+.45))<.3,String(free))
  // A mast of the wires stands right in front of the first case.
  const m=new StationBatch()
  m.solid.post([0,10,18.7],.14,7,0)
  advertCases([{roof:roof('Leppävaara'),posts}],m,()=>10)
  const [,first]=m.solid.rounded()
  assert.ok(first.z>22,String(first.z))
  for(const z of cases('Leppävaara',18).spots)assert.ok(z<14||z>28,String(z))
})
