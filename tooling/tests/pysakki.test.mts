import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {Ground,platformHeight,stopPostAlong,stopPostInset,type Platform} from '../web/core/spatial.js'
import {valmetSections,boardingPoints} from '../web/valmet/spec.js'
import {createWalkers} from '../web/walkers/index.js'
import {createStop} from '../web/stops/index.js'

const d:Platform & {code:string;s:number;side:1}={track:'3-0',code:'H0813',s:30,width:1.46,side:1,start:17.22,end:42.62,
  points:Array.from({length:17},(_,i)=>[17.22+i*25.4/16,5,0,1,0])}
const paths={bridges:[],platforms:[d]}
const ground=new Ground({cells:[]},paths)
const route=new Route(d.track,{length:60,first:0,last:60,stops:[d],points:Array.from({length:61},(_,x)=>[x,5,0]),speed:Array(61).fill(25)})

test('short kerb has five flat Valmet landings and a continuous walking strip',()=>{
  for(const p of boardingPoints(valmetSections(route,d.s))){
    const q=ground.surface(p.x,p.z+.35)
    assert.equal(q.object,d)
    assert.equal(q.blocked,false)
    assert.equal(q.y,5.27)
  }
  const p=ground.surface(d.start+.01,2)
  assert.ok(p.y<5)
  assert.ok(ground.move(p,25.38,0))
  assert.ok(p.y<5)
  assert.ok(ground.move(p,-25.38,0))
  assert.equal(ground.surface(d.s+stopPostAlong,1.35+d.width-stopPostInset).blocked,true)
  assert.equal(ground.surface(d.s,1.35+d.width+.01).object,undefined)
  assert.equal(platformHeight(2.3,40),.27)
  for(const width of [1.39,NaN,Infinity])assert.throws(()=>createStop({width}),RangeError)
})

test('short kerb queues follow Valmet openings',()=>{
  const walkers=createWalkers({version:1,loops:[]},ground,{[d.track]:route},paths)
  const people=walkers.update({clock:8*3600,focus:route.pose(10)})
  for(const p of boardingPoints(valmetSections(route,d.s))){
    assert.ok(people.some(a=>Math.abs(p.x-a.x)<1&&a.y===5.27))
  }
  walkers.dispose()
})

test('waiting passengers cross a 12 cm sill gap at low and high frame rates',()=>{
  const shifted:Platform={...d,points:d.points.map(([x,y,,tx,tz])=>[x,y,.12,tx,tz])}
  const paths={bridges:[],platforms:[shifted]}
  const ground=new Ground({cells:[]},paths)
  const trams=[{key:d.track,stock:'valmet',s:d.s,doors:1,doorSide:1,speed:0}]
  for(const fps of [20,80]){
    const walkers=createWalkers({version:1,loops:[]},ground,{[d.track]:route},paths)
    const riders=new Set()
    for(let i=0;i<5*fps;i++){
      const people=walkers.update({clock:28800+i/fps,focus:route.pose(10),trams})
      for(const p of people)if(p.aboard)riders.add(p.id)
    }
    for(let j=0;j<5;j++)assert.ok(riders.has(510000+j))
    walkers.dispose()
  }
})
