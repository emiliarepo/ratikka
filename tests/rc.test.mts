import {gzipSync} from 'node:zlib'
import {fetchCity} from '../web/town/ground/files.js'
import {decodeBase64} from '../web/town/ground/edges/index.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {routesFrom} from '../web/core/route.js'
import {Timetable} from '../web/travel/service.js'

const key='13-1',week='2026-12-14'
const route={first:0,last:20,length:20,points:[[0,0,0],[20,0,0]],speed:[30,30],
  stops:[{s:0,side:1},{s:20,side:-1}]}
const paths={version:1,routes:{[key]:route}}
const trip={date:week,trip_id:'loop',arrivals:[100,160],departures:[100,160]}
const schedule={version:1,week,routes:{[key]:[trip]}}

test('wrong RC data fails at the route or timetable boundary',()=>{
  const routes=routesFrom(paths)
  assert.equal(new Timetable(routes,schedule).byId.size,1)
  assert.throws(()=>routesFrom(schedule),/paths.rc 13-1/)
  assert.throws(()=>new Timetable(routes,paths),/timetable.rc/)
  assert.throws(()=>new Timetable(routes,{...schedule,routes:{}}),/timetable.rc.*13-1/)
})

test('malformed samples and trip times identify the offending route',()=>{
  const load=(changes:Record<string,unknown>)=>routesFrom({...paths,routes:{[key]:{...route,...changes}}})
  assert.throws(()=>load({speed:[30]}),/paths.rc 13-1.*speed/)
  assert.throws(()=>load({points:[[0,0,0],[1,null,0]]}),/paths.rc 13-1.*XYZ/)
  assert.throws(()=>load({stops:[]}),/paths.rc 13-1.*stops/)
  assert.throws(()=>load({pose:42}),/paths.rc 13-1/)
  const routes=routesFrom(paths)
  for(const arrivals of [[100],[100,null],[100,Infinity],[100,160,200]]){
    const data={...schedule,routes:{[key]:[{...trip,arrivals}]}}
    assert.throws(()=>new Timetable(routes,data),/timetable.rc 13-1 loop.*2 arrivals/)
  }
})

test('reject non-records, missing samples, reserved names and invalid stop metadata',()=>{
  for(const data of [null,[],{}, {...paths,version:'1'}, {...paths,routes:[]},
    {...paths,routes:{constructor:route}}, {...paths,routes:{['__proto__']:route}}])
    assert.throws(()=>routesFrom(data),/paths.rc/)
  for(const change of [{speed:[30,,]}, {speed:[30,0]}, {speed:[30,Infinity]},
    {speed:new Uint8Array([30,30])}, {points:[[0,0,0],,]}, {points:[[0,0],[1,1]]},
    {points:[[0,0,0],[1,'2',3]]}, {points:[[0,0,0],[1,NaN,3]]}, {length:Infinity},
    {last:-1}, {first:21}, {serviceCount:1.5}, {destination:1}, {line:13},
    {stops:[route.stops[0],,]}, ...[{s:NaN},{s:0},{s:21},{side:0},{code:4},{offset:'3'}]
      .map(change=>({stops:[route.stops[0],{...route.stops[1],...change}]}))])
    assert.throws(()=>routesFrom({...paths,routes:{[key]:{...route,...change}}}),/paths.rc 13-1/)
})

test('check bridge bounds and turn flags, including sparse inputs',()=>{
  for(const bridges of [null,{},[,],[{s0:1}],[{r0:NaN,r1:2}],[{ranges:{[key]:[1,2,3]}}],
    [{ranges:{[key]:[1,,]}}],[{ranges:{[key]:[2,1]}}]])
    assert.throws(()=>routesFrom({...paths,bridges}),/bridge/)
  assert.throws(()=>routesFrom({...paths,turns:{[key]:{connector:1}}}),/turn/)
  const r=routesFrom({...paths,bridges:[{name:'span',ranges:{[key]:[3,9]}}]})[key]
  assert.equal(r.bridgeAt(3)?.name,'span')
  assert.equal(r.bridgeAt(10),undefined)
})

test('reject malformed weeks, trip records, sparse arrays and direct chart input',()=>{
  const routes=routesFrom(paths)
  const table=new Timetable(routes,schedule)
  for(const data of [null,[],{...schedule,version:2},{...schedule,week:'2026-02-29'}])
    assert.throws(()=>new Timetable(routes,data),/timetable.rc/)
  for(const rows of [null,{},[,],[null],[{...trip,date:'2026-12-32'}],[{...trip,trip_id:7}],
    ...[null,{},[1,,],[100,'2'],[NaN,1],[1,-Infinity],[1]].map(departures=>[{...trip,departures}])])
    assert.throws(()=>new Timetable(routes,{week,routes:{[key]:rows}}),/timetable.rc.*13-1/)
  // JS callers can still pass a sparse array to the typed chart API.
  const chart=table.charts[key]
  assert.throws(()=>Reflect.apply(chart.bind,chart,[{...trip,arrivals:[100,,]}]),/2 arrivals/)
  assert.throws(()=>new Timetable(routes,{week,routes:{[key]:[trip,trip]}}),/Duplicate service/)
})

test('published times stay separate from the extra physical leg',()=>{
  const stops=[...route.stops,{s:30,side:1}]
  const routes=routesFrom({...paths,turns:{[key]:{connector:true}},
    routes:{[key]:{...route,length:30,last:30,points:[[0,0,0],[30,0,0]],stops}}})
  const table=new Timetable(routes,{week,routes:{[key]:[trip],unused:null}})
  const run=table.byId.get(week+'/'+key+'/loop')
  assert.ok(run)
  assert.equal(run.trip,trip)
  assert.equal(run.trip.arrivals.length,2)
  assert.equal(run.arrive.length,3)
  assert.ok(run.arrive[2]>run.depart[1])
  assert.equal(table.charts[key].sample(run,run.arrive[2]).stop,2)
  assert.deepEqual(table.next(key,1,90),[])
})

test('RC loading accepts plain or compressed JSON split inside headers and UTF-8',async t=>{
  const city={label:'Hämeentie · Östra centrum'}
  const plain=Buffer.from(JSON.stringify(city)),compressed=gzipSync(plain)
  const url=new URL('https://example.invalid/city/paths.rc')
  let data=plain
  t.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({
    start(controller){
      controller.enqueue(new Uint8Array())
      for(const byte of data)controller.enqueue(Uint8Array.of(byte))
      controller.close()
    }
  })))
  assert.deepEqual(await fetchCity(url),city)
  data=compressed
  assert.deepEqual(await fetchCity(url),city)
  data=compressed.subarray(0,-4)
  await assert.rejects(fetchCity(url))
  data=Buffer.alloc(0)
  await assert.rejects(fetchCity(url),/Empty city file/)
})

test('base64 preserves binary samples and rejects malformed data',()=>{
  const data=Buffer.from(Array.from({length:65537},(_,i)=>i%256))
  assert.deepEqual(decodeBase64(data.toString('base64')),new Uint8Array(data))
  assert.throws(()=>decodeBase64('invalid!'))
})
