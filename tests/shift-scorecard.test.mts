import test from 'node:test'
import assert from 'node:assert/strict'
import {tramSession} from './fixtures/tram-session.mjs'
import {Session,isSessionSave} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'
import {ShiftTracker} from '../web/travel/shift.js'
import {Cab, STEP} from '../web/travel/drive.js'
import {Route, type Point} from '../web/core/route.js'

const route = new Route('12-0', {
  line: '12',
  destination: 'Yliskylä',
  length: 300,
  first: 10,
  last: 290,
  points: Array.from({length: 301}, (_, x): Point => [x, 0, 0]),
  speed: Array(301).fill(40),
  stops: [
    {s: 10, side: 1, code: 'H0001', name: 'Start'},
    {s: 150, side: 1, code: 'H0002', name: 'Mid'},
    {s: 290, side: 1, code: 'H0003', name: 'End'}
  ],
  serviceCount: 3
})

test('ShiftTracker awards 100% (A) for smooth stops and deducts for emergency brakes, overspeed, and wheel slip', () => {
  const tracker = new ShiftTracker(route)
  const cab = new Cab(route, 10)

  // Serve stop 0 and stop 1 smoothly.
  cab.stop = 0
  cab.doors = 1
  tracker.sample(STEP, cab, route)
  cab.stop = 1
  tracker.sample(STEP, cab, route)
  cab.stop = 2
  tracker.sample(STEP, cab, route)

  const clean = tracker.summary()
  assert.equal(clean.stopsServed, 3)
  assert.equal(clean.totalStops, 3)
  assert.equal(clean.comfort, 100)
  assert.equal(clean.grade, 'A')
  assert.equal(clean.summaryLine, '3/3 stops · Smoothness 100% (A)')

  // Now simulate 2 emergency brakes, 4 s of overspeed (> 43 km/h), and 3 s of wheel slip.
  cab.doors = 0
  cab.speed = 13.5 // 48.6 km/h > 40 + 3
  cab.slip = 0.6
  for (let i = 0; i < 120 * 4; i++) {
    cab.emergency = i === 10 || i === 100
    tracker.sample(STEP, cab, route)
  }

  const rough = tracker.summary()
  assert.equal(rough.hardBrakes, 2)
  assert.ok(rough.overspeedSeconds >= 3.9)
  assert.ok(rough.slipSeconds >= 3.9)
  assert.ok(rough.comfort < 85, `expected comfort < 85, got ${rough.comfort}`)
  assert.notEqual(rough.grade, 'A')

  assert.deepEqual(new ShiftTracker(route,tracker.save()).summary(),rough)
})

test('a stop on the full brake costs a little, and one that lets go in time costs nothing',()=>{
  const line=new Route('soft',{line:'12',length:600,first:0,last:600,points:Array.from({length:601},(_,x):Point=>[x,0,0]),
    speed:Array<number>(601).fill(60),stops:[{s:0,side:1},{s:600,side:1}]})
  const stop=(brake:(speed:number)=>number)=>{
    const cab=new Cab(line,100,{speed:9,holding:false})
    for(let i=0;i<120*40;i++){
      cab.step(STEP,{brake:brake(cab.speed)})
      cab.scorecard.sample(STEP,cab,line)
    }
    assert.equal(cab.speed,0)
    return cab.scorecard
  }
  const full=stop(()=>1),eased=stop(v=>v>1.6?.8:Math.max(.15,.4*v))
  assert.ok(full.rough>.9&&full.rough<=1,`${full.rough}`)
  assert.equal(eased.rough,0)
  assert.equal(full.summary().comfort,99)
  assert.equal(new ShiftTracker(line,full.save()).rough,full.rough)
})

function atPlatform(){
  const game=tramSession()
  assert.ok(game.train instanceof Cab)
  game.train.toggleDoors()
  for(let i=0;i<60;i++)game.advance(1/15)
  assert.equal(game.shiftSummary()?.stopsServed,1)
  return game
}

test('a fresh drive clears the previous trip even on the same line',()=>{
  const game=atPlatform()
  game.start({mode:'drive',key:game.key,time:120})
  assert.equal(game.shiftSummary()?.stopsServed,0)
})

test('the total counts the route being driven from the first drive',()=>{
  const key='13-0',routes={[key]:new Route(key,{line:'13',length:300,first:10,last:290,
    points:Array.from({length:301},(_,x):Point=>[x,0,0]),speed:Array(301).fill(40),
    stops:[{s:10,side:1,code:'A'},{s:290,side:1,code:'B'}]})}
  const game=new Session(routes,new Timetable(routes,{week:'2026-12-07',routes:{[key]:[]}}))
  game.start({mode:'drive',key,time:120,index:1})
  assert.equal(game.shiftSummary()?.totalStops,2)
})

for(const park of [false,true])test('Continue keeps the score of a '+(park?'parked':'driven')+' cab',()=>{
  const game=atPlatform(),score=game.shiftSummary()
  if(park)assert.ok(game.alight())
  const save:unknown=JSON.parse(JSON.stringify(game.save()))
  const fresh=tramSession()
  assert.ok(isSessionSave(save,fresh.routes))
  fresh.start(save)
  if(park)assert.ok(fresh.board())
  assert.deepEqual(fresh.shiftSummary(),score)
})

test('Continue rejects a score with a stop outside the driven route or invalid penalties',()=>{
  const game=atPlatform(),save=game.save()
  assert.ok(save?.mode==='drive'&&save.manual.score)
  for(const patch of [{served:[-1]},{served:[game.route.serviceCount]},{slipSeconds:-1},{hardBrakes:.5},{inHardBrake:0}]){
    const manual:unknown={...save.manual,score:{...save.manual.score,...patch}}
    assert.equal(isSessionSave({...save,manual},game.routes),false)
  }
})
