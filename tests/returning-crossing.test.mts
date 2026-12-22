import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'

function track(x:number,slope=0){
  const points=Array.from({length:201},(_,i):Point=>[x+slope*(i-100),0,i-100])
  return new Route(String(x),{length:200,first:0,last:200,points,speed:points.map(()=>40),stops:[]})
}
const routes={left:track(-2.75),centre:track(0),branch:track(4.6,.65)}

function road(path:[number,number][],v:number){
  const p=path.map(([x,z]):Point=>[x,0,z])
  return [{w:1,v,p,next:[[0,[p.at(-1)!,[200,0,200],p[0]]]] as const}]
}

// Both approaches turn back across the tracks. The cycle then turns
// again, across the car's entry. At the shorter span it can already
// finish this manoeuvre within the ordinary forecast.
for(const hz of [15,60])for(const span of [6,7,8,9])for(const offset of [-.2,0,.2]){
  test('returning cycle clears the queue at span '+span+', car offset '+offset+' at '+hz+' Hz',()=>{
    const car=road([[30,1],[6,-4.8],[0,-5],[-5.5,-4],[-6.5,-3],[-6,0],[-4,2],[0,span-2],[140,span-2]],8)
    const cycle=road([[30,0],[6,-5.7],[0,-6],[-6,-5],[-7,-4],[-7,-2],[-6,1],[-4,3],
      [0,span-1],[4.5,span],[6.5,span-1],[6.5,-3],[5.5,-5],[2,-6],[0,-140]],4.3)
    const traffic=createTraffic({version:1,modes:{car,cycle}},{surface:()=>null},routes,[
      {id:1,kind:'car',edge:0,s:15+offset,speed:3.8},
      {id:2,kind:'cycle',edge:0,s:24,speed:4.3}
    ])
    const inspect=()=>traffic.inspect({x:0,z:0},Infinity)
    for(let i=0;i<23*hz;i++){
      traffic.advance(1/hz,[])
      const [a,b]=inspect()
      assert.ok(!overlaps({...a,h:2.4,w:.97,y:0},{...b,h:1,w:.38,y:0},.2),'road clearance')
    }
    const [a,b]=inspect()
    assert.ok(a.x>20&&b.z< -20,JSON.stringify({a,b}))
  })
}
