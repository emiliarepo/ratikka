import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point,type RouteData} from '../web/core/route.js'
import {Timetable} from '../web/travel/service.js'

const points=Array.from({length:201},(_,i):Point=>[i*20,0,0])
const line=(stops:RouteData['stops'],passing=true)=>new Route('K',{length:4000,first:stops[0].s,last:stops[stops.length-1].s,
  points,speed:points.map(()=>100),stops,vehicle:'sm5',line:'K',destination:'Kerava',passing})
const trip={date:'2026-12-14',trip_id:'a',arrivals:[36000,36120],departures:[36000,36120]}
const table=(route:Route)=>new Timetable({K:route},{version:1,week:'2026-12-14',routes:{K:[trip]}})

test('a train leaves the map at line speed and is gone at the edge',()=>{
  const k=table(line([{s:40,side:1,code:'A',platform:'3'},{s:3960,side:1,edge:true}]))
  const run=k.runs.K[0][0],end=run.arrive[1]
  assert.equal(run.depart[1],end)
  const [last]=k.at(end-.1)
  assert.ok(last.speed>20&&last.doors===0)
  assert.ok(last.s>3950)
  assert.ok(k.at(end)[0].speed>20)
  assert.deepEqual(k.at(end+.1),[])
})
test('a train enters at line speed and stops at the platform',()=>{
  const k=table(line([{s:40,side:1,edge:true},{s:3960,side:1,code:'A',platform:'3'}]))
  const run=k.runs.K[0][0]
  assert.equal(run.arrive[0],run.start)
  assert.ok(k.at(run.start+.1)[0].speed>20)
  assert.deepEqual(k.at(run.start-.1),[])
  const [stopped]=k.at(run.arrive[1]+10)
  assert.equal(stopped.speed,0)
  assert.equal(stopped.doors,1)
})
test('a platform offers only trains that take passengers',()=>{
  const stops:RouteData['stops']=[{s:40,side:1,code:'A',platform:'3'},{s:3960,side:1,code:'B',platform:'3'}]
  assert.equal(table(line(stops)).nextAt('A/3',35000).length,0)
  assert.equal(table(line(stops,false)).nextAt('A/3',35000)[0].key,'K')
})
