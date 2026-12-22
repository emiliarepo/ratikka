import test from 'node:test'
import assert from 'node:assert/strict'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {createSharing} from '../web/travel/sharing/index.js'

test('validate turn targets, flags and every XYZ sample before building berths',()=>{
  const valid={to:'b',reverse:true}
  for(const turn of [null,{...valid,to:7},{...valid,to:'constructor'},{...valid,reverse:1},
    {...valid,connector:'false'},...['bad',[[1,2]],[[1,2,3,4]],[[0,NaN,1]],Array(2)].map(via=>({...valid,via}))]){
    assert.throws(()=>dutyRoutes({},{a:turn}),/Invalid (turn|crossover)/)
    assert.throws(()=>new DutyTable({},{week:'2026-12-14',routes:{}},{a:turn}),/Invalid (turn|crossover)/)
  }
})

test('shared spans require distinct keys and dense pairs of increasing stations',()=>{
  const span={owner:'a',other:'b',knots:[[0,0],[1,1]]}
  for(const spans of [null,{},Array(1),[{...span,other:0}],[{...span,owner:''}],[{...span,other:'a'}],
    ...[Array(2),[[0,0],[1]],[[0,0],[1,2,3]],[[0,0],[1,Infinity]],[[0,0],[0,2]]].map(knots=>[{...span,knots}])]){
    assert.throws(()=>createSharing({version:1,spans}),/shared rail/)
  }
})

test('crossings require exactly two route keys and two nonnegative stations',()=>{
  for(const crossings of [{},null,Array(1),[[1,'b',0,1]],[['a','b',0,1,2]],[['a','b',0,'1']]]){
    assert.throws(()=>createSharing({version:1,spans:[],crossings}),/crossing/)
  }
  assert.equal(createSharing(null).map('a','b',1),null)
})
