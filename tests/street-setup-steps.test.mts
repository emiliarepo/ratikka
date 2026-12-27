import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic,createTrafficSteps} from '../web/life/traffic/index.js'
import {createWalkers,createWalkersSteps} from '../web/life/walkers/index.js'
import {createStreets,createStreetsSteps} from '../web/life/traffic/flow/streets.js'
import {build} from '../web/life/traffic/flow/net.js'
import {routesFrom,wholeRoutes} from '../web/core/route.js'

const sampleRoute=(id:number)=>{
  const points:Array<[number,number,number]>=[],speed:number[]=[],y=10
  for(let i=0;i<5000;i++){points.push([i*2,y,id*20]);speed.push(40)}
  return {points,speed,length:9998,first:0,last:9998,stops:[{name:'Stop '+id,code:'S'+id,s:100,side:1},{name:'End '+id,code:'E'+id,s:200,side:1}]}
}

test('sliced street setup yields incrementally and matches synchronous setup',()=>{
  const rawRoutes:Record<string,ReturnType<typeof sampleRoute>>={}
  for(let i=0;i<20;i++)rawRoutes[`${i+1}-0`]=sampleRoute(i)
  const paths=wholeRoutes({version:1,routes:rawRoutes,platforms:[],bridges:[],crossings:[]})
  const routes=routesFrom(paths)
  const carEdges=Array.from({length:80},(_,i)=>{
    const j=(i+1)%80
    return {p:[[i*10,10,0],[i*10+8,10,0]] as const,v:11,w:1,next:[[j,[[i*10+8,10,0],[j*10,10,0]]] as const] as const}
  })
  const trafficData={version:1,modes:{car:carEdges}}
  const ground={surface:()=>({y:10,kind:'road'}),tiles:new Map()} as unknown as Parameters<typeof createTraffic>[1]

  // With no routes to index, the cycle graph itself still has to share the frame.
  const bikes=createTrafficSteps({version:1,modes:{cycle:carEdges}},ground,{})
  assert.equal(bikes.next().done,false)
  let ready=bikes.next()
  while(!ready.done)ready=bikes.next()
  const ride=ready.value
  ride.advance(.1,[],{x:0,z:0},43200)
  const first=ride.inspect({x:0,z:0},1000)
  assert.ok(first.length)
  ride.begin()
  ride.advance(.1,[],{x:0,z:0},43200)
  assert.deepEqual(ride.inspect({x:0,z:0},1000),first)

  const steps=createTrafficSteps(trafficData,ground,routes,undefined,1)
  let yields=0,step=steps.next()
  while(!step.done){yields++;step=steps.next()}
  assert.ok(yields>=20,'createTrafficSteps should yield across routes and long point arrays')
  const synced=createTraffic(trafficData,ground,routes,undefined,1)
  step.value.advance(.1,[],{x:0,z:0},43200)
  synced.advance(.1,[],{x:0,z:0},43200)
  assert.deepEqual(step.value.inspect({x:0,z:0},200),synced.inspect({x:0,z:0},200))

  const setup=()=>[build([],[-1000,-1000,1000,1000]),{version:1,modes:{cycle:carEdges}},routes,
    ground as Parameters<typeof createStreets>[3],{relief:()=>10}] as const
  const streetSteps=createStreetsSteps(...setup())
  let streetYields=0,l=streetSteps.next()
  while(!l.done){streetYields++;l=streetSteps.next()}
  assert.ok(streetYields>=20,'the street network yields during cycle setup')
  const streets=createStreets(...setup())
  for(const city of [l.value,streets])city.advance(.1,[],{x:0,z:0},43200)
  const riders=streets.cycles!.inspect({x:0,z:0},1000)
  assert.ok(riders.length)
  assert.deepEqual(l.value.cycles!.inspect({x:0,z:0},1000),riders)

  const platforms=Array.from({length:80},(_,i)=>({
    track:'1-0',code:'S0',name:'Stop 0',side:1,start:90+i*.01,end:120+i*.01,width:3,s:100,
  }))
  const walkersData={version:1,loops:[{points:[[0,0,1],[10,0,2],[10,10,3],[0,10,4]] as const}]}
  const wSteps=createWalkersSteps(walkersData,ground as never,routes,{platforms:platforms as never})
  let wYields=0,w=wSteps.next()
  while(!w.done){wYields++;w=wSteps.next()}
  assert.ok(wYields>=2,'createWalkersSteps should yield across routes and platforms')
  const wSync=createWalkers(walkersData,ground as never,routes,{platforms:platforms as never})
  const frame={clock:43200,focus:{x:5,y:10,z:5},trams:[],cars:[],limit:10}
  assert.deepEqual(w.value.update(frame),wSync.update(frame))
})
