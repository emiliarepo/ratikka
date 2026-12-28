import test from 'node:test'
import assert from 'node:assert/strict'
import {Stories} from '../web/life/stories.js'

const eye={x:0,y:2,z:0},forward={x:1,z:0},place={x:15,y:0,z:0}
function setup(history:string[]=[],quiet=false){
  const shown:string[]=[]
  const trip=new Stories({surface:(x,z)=>({x,z,y:0,kind:'pavement',blocked:z>3,tile:'0_0'})},
    history,items=>{if(items[0])shown.push(items[0])})
  trip.reset(()=>quiet?0:.8)
  trip.begin(-30,false,eye,forward)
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

const route={last:5000,nearest(x:number,z:number){
  return {x,z:0,y:0,s:x,distance:Math.abs(z),lateral:z,tx:1,tz:0,bearing:0,grade:0,curvature:0,limit:10}
}}
const sites=[{id:'door',x:200,z:10,gate:{}},{id:'roof',x:3000,z:10,gate:{}},
  {id:'hidden',x:1000,z:200,gate:{}},{id:'closed',x:2000,z:10,gate:{fromHour:17,toHour:18}}]
const day={season:'autumn',hour:12}

test('the route draw can skip an early site for a later one, after thirty quiet seconds',()=>{
  const {pass,shown,trip}=setup()
  const draws=[.4,.9,.01]
  trip.ride(route,0,sites,day,()=>draws.shift()??.95)
  pass(0,['roof'])
  pass(29,['roof'])
  assert.deepEqual(shown,[])
  pass(40,['door','hidden','closed'])
  pass(750,['roof'])
  pass(1200,['door'])
  assert.deepEqual(shown,['roof'])
})

test('the browser history rests familiar places for five trips, including quiet trips',()=>{
  const {pass,shown,trip}=setup(['roof'])
  for(let i=0;i<6;i++){
    trip.ride(route,0,sites,day,()=>.9)
    pass(0,[])
    pass(90,['roof'])
    assert.equal(shown.length,i===5?1:0)
  }
})
