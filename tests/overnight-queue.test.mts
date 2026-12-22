import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {load} from '../qa/flow_sweep.mjs'
import {Cab,type DriveInput} from '../web/travel/drive.js'
import {Session} from '../web/travel/session.js'

const dir=process.env.RATIKKA_OVERNIGHT_FIXTURE
test('a cab released after reversing does not hold its own road queue on Line 8', {skip:!dir},()=>{
  assert.ok(dir)
  for(const [name,sha] of [['paths','baa222724f6d'],['traffic','fac36ca1c6cf'],['timetable','221cf918a4d1']]){
    assert.ok(createHash('sha256').update(readFileSync(join(dir,name+'.rc'))).digest('hex').startsWith(sha),'Unexpected fixture '+name)
  }
  const {routes,table,ground,traffic}=load(dir)
  const game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'drive',key:'8-1',index:8,time:1800})
  const cab=game.train
  assert.ok(cab instanceof Cab)
  const from=cab.s,goal=from+800
  assert.ok(Math.abs(from-3011.634)<.01)
  type Phase='approach'|'brake-1'|'reverse'|'brake-2'|'approach-2'|'stop-release'|'resume'
  const control:{phase:Phase;entered:number}={phase:'approach',entered:game.clock}
  const phase=()=>control.phase
  let reverse=0
  function enter(next:Phase){control.phase=next;control.entered=game.clock}
  for(let i=0;i<2400&&cab.s<goal;i++){
    const age=game.clock-control.entered
    let input:DriveInput={power:1}
    // Replay the real full-cab repro: two deliberate stops with a change
    // of direction, then release to uninterrupted traction.
    if(phase()==='approach'&&(cab.s-from>33||age>30))enter('brake-1')
    if(phase()==='brake-1'){
      input={brake:1}
      if(Math.abs(cab.speed)<=.02&&age>3&&cab.reverse()){reverse++;enter('reverse')}
    }
    if(phase()==='reverse'&&(age>12||cab.s<from+17))enter('brake-2')
    if(phase()==='brake-2'){
      input={brake:1}
      if(Math.abs(cab.speed)<=.02&&age>2&&cab.reverse()){reverse++;enter('approach-2')}
    }
    if(phase()==='approach-2'&&(cab.s-from>72||age>32))enter('stop-release')
    if(phase()==='stop-release'){
      input={brake:1}
      if(Math.abs(cab.speed)<=.02&&age>8)enter('resume')
    }
    game.advance(.1,input)
  }
  assert.equal(reverse,2,'both reversals must actually be accepted')
  assert.ok(cab.s>=goal,'cab did not leave road queue: '+cab.s+' of '+goal)
})
