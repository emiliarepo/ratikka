import test from 'node:test'
import assert from 'node:assert/strict'
import {Route, type Point} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'
import {DriverShift} from '../web/travel/driver-shift.js'
import {journeyCommand} from '../web/ui/journey-command.js'

const make = (key: string, line: string, destination: string) =>
  new Route(key, {
    line, destination, length: 100, first: 10, last: 90,
    points: Array.from({length: 101}, (_, x): Point => [x, 0, 0]),
    speed: Array(101).fill(30),
    stops: [{s: 10, side: 1, code: 'H1', name: 'A'}, {s: 90, side: 1, code: 'H2', name: 'B'}],
    serviceCount: 2
  })

const routes = {'3-0': make('3-0', '3', 'Kuusitie'), '2-1': make('2-1', '2', 'Olympia'), '12-0': make('12-0', '12', 'Yliskylä'), '12-1': make('12-1', '12', 'Kamppi')}
const turns = {'3-0': {to: '2-1', reverse: false}, '12-0': {to: '12-1', reverse: true}}
const next = (key: keyof typeof routes) =>
  Session.prototype.continuation.call({table: {turns}, routes, key, route: routes[key]} as unknown as Session)

test('a loop that changes line names the new line without a cab change', () => {
  const c = next('3-0')
  assert.equal(c?.line, '2')
  assert.equal(c?.lineChange, true)
  assert.equal(c?.reverse, false)
  assert.match(c?.how ?? '', /loop/)
})

test('a stub terminus asks for a cab change and the opposite direction', () => {
  const c = next('12-0')
  assert.equal(c?.key, '12-1')
  assert.equal(c?.lineChange, false)
  assert.equal(c?.reverse, true)
  assert.match(c?.how ?? '', /Change cab/)
})

test('the checkpoint requested by a cab change already belongs to the next trip',()=>{
  const keys=['12-0','12-1','12-0']
  const legs=keys.map((key,i)=>({key,line:'12',arrive:[100+i*200,200+i*200],depart:[120+i*200,220+i*200]}))
  const shift=new DriverShift(legs)
  const table=new Timetable(routes,{week:'2026-12-07',routes:Object.fromEntries(Object.keys(routes).map(k=>[k,[]]))})
  const game=new Session(routes,Object.assign(table,{turns}))
  game.start({mode:'drive',key:keys[0],index:1,time:200})
  game.onward=shift.onward
  shift.observe(1,200,{...game.drivenCar()!,doorsOpen:true})
  const before=shift.result()
  const effect=journeyCommand('reverse',game)
  assert.ok(effect?.save)
  const checkpoint=JSON.parse(JSON.stringify({...game.save(),shift:shift.save()}))
  const restored=DriverShift.restore(checkpoint.shift)
  assert.equal(checkpoint.key,keys[1])
  assert.equal(restored?.leg.key,checkpoint.key)
  assert.equal(restored?.onward,keys[2])
  assert.deepEqual(restored?.result(),before)
  assert.equal(journeyCommand('reverse',game)?.save,undefined)
  assert.equal(shift.trip,1)
})
