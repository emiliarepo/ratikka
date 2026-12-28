import test from 'node:test'
import assert from 'node:assert/strict'
import {Stories} from '../web/life/stories.js'

const eye={x:0,y:2,z:0},forward={x:1,z:0},place={x:15,y:0,z:0}
function setup(history:string[]=[],quiet=false){
  const shown:string[]=[]
  const trip=new Stories({surface:(x,z)=>({x,z,y:0,kind:'pavement',blocked:z>3,tile:'0_0'})},
    history,items=>shown.push(items[0]))
  trip.reset(()=>quiet?0:.5)
  function pass(t:number,names:string[],walk=false,p=place){
    for(const now of [t,t+.1]){
      trip.begin(now,walk,eye,forward)
      for(const name of names)trip.show(name,p)
    }
  }
  return {trip,shown,pass}
}

test('two stories per journey, five minutes apart and never a repeat at a different door',()=>{
  const {pass,shown}=setup()
  pass(0,['door'])
  pass(299,['sofa'])
  pass(301,['door'],false,{...place,x:22})
  pass(302,['sofa'])
  pass(900,['roof'])
  assert.deepEqual(shown,['door','sofa'])
})

test('oldest sighting wins, unseen beats old, blocked and rear views spend nothing',()=>{
  const {pass,shown}=setup(['door','roof','sofa'])
  pass(0,['hidden'],false,{...place,z:10})
  pass(20,['behind'],false,{...place,x:-10})
  pass(601,['door','roof','sofa'])
  pass(905,['door','roof','sauna'])
  assert.deepEqual(shown,['sofa','sauna'])
})

test('interactive events spend places even on quiet journeys, walking has ten minute spacing',()=>{
  const {pass,trip,shown}=setup()
  trip.action('inspectors',1)
  pass(100,['door'])
  pass(302,['roof'])
  trip.action('fault',340)
  pass(800,['terrace'])
  assert.deepEqual(shown,['roof'])
  const quiet=setup([],true)
  quiet.trip.action('inspectors',0)
  quiet.pass(800,['door'])
  assert.deepEqual(quiet.shown,[])
  const walk=setup()
  for(const [i,t] of [1,502,602,1203].entries())walk.pass(t,[String(i)],true)
  assert.deepEqual(walk.shown,['0','2','3'])
})

test('a driving incident preempts an uncommitted offer and never cancels another incident',()=>{
  const {trip,shown,pass}=setup()
  trip.begin(0,false,eye,forward)
  trip.show('sofa',place)
  trip.begin(.1,false,eye,forward)
  trip.action('family',.1)
  assert.equal(trip.show('sofa',place),false)
  trip.action('inspectors',2)
  pass(650,['roof'])
  assert.deepEqual(shown,[])
})

test('a saved sighting gives unseen places a head start on the next ride',()=>{
  const first=setup()
  first.pass(1,['door'])
  const next=setup(first.shown)
  next.pass(2,['door'])
  next.pass(5,['roof'])
  next.pass(605,['door'])
  assert.deepEqual(next.shown,['roof','door'])
})
