import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Mesh} from 'three'
import {complete} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createTram} from '../web/vehicles/artic/index.js'
import {handedOn} from './fixtures/shader-uniforms.mjs'
import {furniture} from '../web/vehicles/artic/saloon.js'
import {ACROSS,UP,cellOf,gather,type Hall} from '../web/vehicles/saloon/gather.js'
import {doorsOf} from '../web/vehicles/saloon/daylit.js'
import {Bottle} from '../web/vehicles/saloon/leftbehind.js'
import {Suspension} from '../web/core/suspension.js'
import {hall as x34Hall} from '../web/vehicles/x34/room.js'
import {hall as valmetHall} from '../web/vehicles/valmet/room.js'

const from=-2.5,rows={'-1':[[0,1]],'1':[[0,1]]} as Record<number,[number,number][]>
const room=(hall:Partial<Hall>={}):Hall=>({from,to:2.5,open:[true,true],solids:furniture(rows),
  panes:[-1,1].flatMap(side=>[-2,-.6,.8].map(left=>({side,left,right:left+1.3,base:1.2,top:2.3}))),...hall})
const RIGHT=0,LEFT=1,ABOVE=2,BELOW=3
const look=(hall:Hall)=>{
  const light=complete(gather(hall))
  return (x:number,y:number,z:number,way:number)=>{
    const [i,j,k]=cellOf(x,y,z,hall.from).map(Math.floor),at=((k*UP+j)*ACROSS+i)*18+way*3
    return [...light.slice(at,at+3)]
  }
}
const lit=look(room())

test('no corner of the saloon is black by day, and none is as bright as the sky',()=>{
  for(const [name,...at] of [['ceiling',0,2.6,1,BELOW],['aisle',0,.45,1,ABOVE],['panel under a window',1,.9,1.2,LEFT],
    ['beside the seat box',.25,.5,0,LEFT],['cushion',.7,.95,0,ABOVE]] as const){
    const [r,g,b]=lit(...at as [number,number,number,number])
    assert.ok(Math.min(r,g,b)>.03&&Math.max(r,g,b)<.6,`${name}: ${[r,g,b]}`)
  }
})
test('the floor lies in the shade between two seats and is lit in the open',()=>{
  const near=lit(.55,.45,.36,ABOVE)[1],open=lit(.55,.45,1.6,ABOVE)[1]
  assert.ok(near<open*.9,`${near} ${open}`)
})
test('leather gives its colour to what stands beside it',()=>{
  const [r,,b]=lit(.7,.95,0,ABOVE),[R,,B]=lit(0,2.6,2,BELOW)
  assert.ok(r/b>R/B)
})
test('light comes from the side that has a window',()=>{
  const {panes}=room(),half=look(room({solids:[],panes:panes.filter(p=>p.side>0)}))
  assert.ok(half(0,1.5,0,RIGHT)[1]>2*half(0,1.5,0,LEFT)[1])
})
test('a saloon without windows stays dark',()=>{
  const dark=look(room({panes:[],open:[false,false]}))
  assert.ok(dark(0,1.5,0,ABOVE)[1]<.08)
})

/** Windows from end to end on both sides, and a door on the right. */
const panesOf=(from:number,to:number,base:number,top:number,door:number)=>[-1,1].flatMap(side=>{
  const all:Hall['panes'][number][]=[]
  for(let left=from+.1;left+1.4<to;left+=1.5)all.push({side,left,right:left+1.4,base:side>0&&Math.abs(left+.7-door)<.8?.6:base,top})
  return all
})
test('the other trams are lit on every floor that somebody can stand on',()=>{
  for(const [name,hall,floor] of [['X34 middle',x34Hall(1,panesOf(-4.2,4.2,1.34,2.488,0)),.36],['X34 tail',x34Hall(2,panesOf(-4.1,3.1,1.34,2.488,-2)),.36],
    ['Valmet front',valmetHall(0,-4.18,4.7,panesOf(-3.2,4.6,1.84,2.93,2.9)),.91],['Valmet middle',valmetHall(1,-2.9,2.9,panesOf(-2.8,2.8,1.4,2.93,0)),.39]] as const){
    const light=look(hall)
    for(const z of [0,(hall.from+hall.to)/2])for(const [what,...at] of [['aisle',0,floor+.09,z,ABOVE],['ceiling',0,hall.shape!.top-.09,z,BELOW]] as const){
      const [r,g,b]=light(...at as [number,number,number,number])
      assert.ok(Math.min(r,g,b)>.02&&Math.max(r,g,b)<.75,`${name}, ${what} at ${z}: ${[r,g,b]}`)
    }
  }
})
test('doors are found by their low panes, and two leaves are one door',()=>{
  const {x,y,z,w}=doorsOf([{side:1,left:-3,right:-2.4,base:.6,top:2},{side:1,left:2,right:2.6,base:.6,top:2},{side:1,left:2.8,right:3.4,base:.6,top:2},{side:-1,left:0,right:1,base:1.2,top:2}])
  assert.deepEqual([x,y].map(v=>+v.toFixed(2)),[-2.7,2.7])
  assert.ok(z>50&&w>50)
})
test('a bottle lies still for minutes, rolls once when the driver brakes hard, and stays in its aisle',()=>{
  const bottle=new Bottle({from:-1.5,to:1.5,aside:.2,floor:.36},0),step=1/120
  bottle.show(true,new Suspension({bodies:[{length:9,at:0}],bogies:[2,-2],axle:.9,lean:.02,weight:2,felt:1,hard:.5}),0)
  const push=(seconds:number,forward:number)=>{for(let t=0;t<seconds;t+=step)bottle.push(step,forward)}
  push(200,.4)
  assert.equal(bottle.at,0)
  push(3,-1.3)
  assert.ok(bottle.at<-.5&&bottle.at>=-1.5,`${bottle.at}`)
  push(20,0)
  const rest=bottle.at
  // The tram sets off, and it has found a groove to lie in.
  push(5,1.3)
  assert.equal(bottle.at,rest)
})

// A card refuses a shader with more, and then the whole saloon is missing from the picture. No other test sees it.
test('the paint of a tram on Ultra hands on no more than a graphics card takes',()=>{
  const before=levels.indexOf(initialLevel),saved=globalThis.document,pen:object=new Proxy(()=>pen,{get:()=>pen,set:()=>true})
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>pen,style:{}})}})
  startGraphics(5)
  try{
    let paint:Mesh|undefined
    createTram().group.traverse(part=>{if(part.name==='paint')paint??=part as Mesh})
    assert.ok(paint)
    const count=handedOn(paint)
    // Two lamps stand in for those of the game, so this counts one more than the sixteen of a card.
    assert.ok(count>9&&count<=17,`${count}`)
  }finally{
    startGraphics(before)
    Object.assign(globalThis,{document:saved})
  }
})
