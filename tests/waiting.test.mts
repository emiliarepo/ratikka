import test from 'node:test'
import assert from 'node:assert/strict'
import type {DutyRun} from '../web/travel/duties.js'
import {RunSection} from '../web/travel/service.js'
import type {SessionTraffic} from '../web/travel/session.js'
import type {Priority} from '../web/travel/signals.js'
import {tramSession} from './fixtures/tram-session.mjs'

/** A rider on the last leg, which the timetable stops at 280 m from 185 s to 215 s. */
function planned(){
  const g=tramSession('ride')
  assert(g.ride)
  const run=g.ride.run as DutyRun,{route}=g
  run.layover=[{leg:new RunSection(route,225,280),start:160},{leg:new RunSection(route,280,325),start:215}]
  run.arrive[2]=240
  run.depart[2]=300
  const at=(local:number)=>{
    assert(g.ride)
    g.clock=g.ride.offset+local
    g.train=g.sample()
    return g
  }
  return {g,at}
}

test('a rider reads that the tram waits for its platform only while it stands there',()=>{
  const {at}=planned()
  assert.equal(at(110).waiting,undefined,'under way')
  assert.equal(at(163).waiting,undefined,'on the way to the waiting place')
  assert.equal(at(205).train.s,280)
  assert.equal(at(205).waiting,'platform')
  assert.equal(at(219).waiting,undefined,'moving up to the platform')
  assert.equal(at(260).waiting,undefined,'at the platform')
})

test('a signal ahead is named before the platform behind it',()=>{
  const {g,at}=planned()
  at(205)
  g.signals={room:()=>1} as unknown as Priority
  assert.equal(g.waiting,'signal')
})

test('a driver who is held reads what stands ahead',()=>{
  const g=tramSession()
  Object.assign(g.train,{s:190,speed:0})
  const ahead=(s:number)=>{g.traffic=[{uid:'ahead',key:'13-0',s,speed:0,doors:0,run:{start:0}} as unknown as SessionTraffic]}
  ahead(225)
  assert.equal(g.waiting,undefined,'nothing holds the tram')
  Object.assign(g,{held:'traffic'})
  assert.equal(g.waiting,'platform')
  ahead(213)
  assert.equal(g.waiting,'traffic','the tram ahead is not at the platform')
})

test('a driver who stops for a signal reads that, but not one who stands behind another tram',()=>{
  const g=tramSession(),signal=(room:number)=>{
    g.signals={room:()=>room,passed:()=>false,update(){}} as unknown as Priority
    Object.assign(g.train,{s:120,speed:0})
    g.advance(1/30,{})
    return g.waiting
  }
  assert.equal(signal(Infinity),undefined)
  assert.equal(signal(35),'signal')
  // The driver's own obstacle stands in for whatever is ahead.
  g.obstacle=()=>1
  assert.equal(signal(35),'traffic','the signal is for the tram in front')
  assert.equal(signal(3),'signal')
})
