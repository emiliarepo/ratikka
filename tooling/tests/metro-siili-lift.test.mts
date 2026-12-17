import assert from 'node:assert/strict'
import {test} from 'node:test'
import {siiliLiftAccess, siiliLiftMotion} from '../web/metro/siilitie/lift.js'
import {siiliLocal, siiliStudyLevels as levels} from '../web/metro/siilitie/survey.js'

const next=(value:'street'|'hall')=>value==='street'?'hall':'street'
const idle=(value:'street'|'hall')=>value==='street'?levels.b:levels.platform
const towards=(p:readonly number[],q:readonly number[])=>Math.hypot(p[0]-q[0],p[2]-q[2])
for(const [name,frames] of [
  ['15Hz',[1/15]], ['60Hz',[1/60]], ['slow frames and pauses',[0,.037,1/90,1/72,.333,0,.001]],
] as const){
  test(`Siilitie lift does not drift, unseal or lose its exact destination over 128 journeys at ${name}`,()=>{
    let place:'street'|'hall'='hall', steps=0
    const lift=siiliLiftMotion(levels,place)
    const car=lift.state().car
    for(let n=0;n<128;n++){
      const to=next(place), dir=place==='street'?1:-1
      assert.equal(lift.state().available,place)
      assert.equal(lift.call(place,true),false)
      assert.equal(lift.call(to,false),false,'a non-passenger cannot send the occupied-car path')
      assert(lift.call(to,true))
      let state=lift.state(), legs=0
      assert.equal(state.phase,'closing')
      for(;state.available===undefined&&legs++<1500;){
        const dt=frames[steps++%frames.length]
        const p=lift.step(dt)
        if(dt===0)assert.deepEqual(p,state,'pause advances neither car nor gate')
        assert.equal(lift.call(to,true),false)
        assert(towards(p.car,car)<1e-10,'rider may never be moved laterally by the lift')
        assert.equal(p.car[1],p.y)
        assert(p.y>=levels.b&&p.y<=levels.platform)
        assert(p.doors.street*p.doors.hall===0)
        if(p.phase==='moving'){
          assert.equal(p.doors.street+p.doors.hall,0)
          assert.equal(p.level,undefined)
        }else {
          assert.equal(p.y,idle(p.level!),'shaft gates may not open between floors')
        }
        assert((p.y-state.y)*dir>=-1e-11)
        assert(Math.abs(p.y-state.y)<=1.161*dt+1e-10)
        state=p
        if(state.available!==undefined)break
      }
      assert(legs<1500,'no stuck closing/opening state')
      assert.equal(state.y,idle(to))
      assert.equal(state.level,to)
      assert.equal(state.available,to)
      assert.equal(state.doors[to],1)
      assert.equal(state.doors[place],0)
      place=to
    }
    assert.equal(place,'hall')
    assert.deepEqual(lift.state().car,car)
  })
}

test('Door approaches turn ninety degrees and meet one fixed car without horizontal repositioning',()=>{
  const floor=siiliLocal(siiliLiftAccess('street',levels,0))
  const upper=siiliLocal(siiliLiftAccess('hall',levels,0))
  const bottom=siiliLocal(siiliLiftAccess('street',levels,1))
  const top=siiliLocal(siiliLiftAccess('hall',levels,1))
  assert(towards(bottom,top)<1e-10)
  assert(Math.abs(bottom[2]-floor[2])<1e-10)
  assert(Math.abs(top[0]-upper[0])<1e-10)
  assert(towards(floor,bottom)>.25&&towards(upper,top)>.25)
  assert.equal(bottom[1],levels.b)
  assert.equal(top[1],levels.platform)
})

test('Oversize frames cannot move an idle lift or skip beyond the indicated floor',()=>{
  const lift=siiliLiftMotion(levels)
  assert.equal(lift.step(20).y,levels.b)
  assert.throws(()=>lift.step(-.15),/clock/)
  assert.throws(()=>lift.step(NaN),/clock/)
  assert(lift.call('hall',true))
  assert.equal(lift.step(20).available,'hall')
  assert.equal(lift.step(20).available,'hall')
  assert(lift.call('street',true))
  assert.equal(lift.step(20).available,'street')
  assert.equal(lift.step(20).y,levels.b)
})
