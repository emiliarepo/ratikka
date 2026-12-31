import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,MeshBasicMaterial,type Mesh} from 'three'
import {complete} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createTram} from '../web/vehicles/artic/index.js'
import {handedOn} from './fixtures/shader-uniforms.mjs'
import {furniture,standing} from '../web/vehicles/artic/saloon.js'
import {ACROSS,FINE,UP,cellOf,distances,gather,type Hall} from '../web/vehicles/saloon/gather.js'
import {doorsOf} from '../web/vehicles/saloon/daylit.js'
import {Bottle,leftBehind} from '../web/vehicles/saloon/leftbehind.js'
import {Suspension} from '../web/core/suspension.js'

const from=-2.5,rows={'-1':[[0,1]],'1':[[0,1]]} as Record<number,[number,number][]>
const room=(hall:Partial<Hall>={}):Hall=>({from,to:2.5,open:[true,true],solids:furniture(rows),
  panes:[-1,1].flatMap(side=>[-2,-.6,.8].map(left=>({side,left,right:left+1.3,base:1.2,top:2.3}))),...hall})
const RIGHT=0,LEFT=1,ABOVE=2,BELOW=3
const look=(hall:Hall)=>{
  const light=complete(gather(hall)).day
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

test('the lamps light what looks up at them, less under a seat, and something of it reaches the ceiling',()=>{
  const hall=room(),{lamps}=complete(gather(hall)),at=(x:number,y:number,z:number,way:number)=>{
    const [i,j,k]=cellOf(x,y,z,hall.from).map(Math.floor)
    return lamps[((k*UP+j)*ACROSS+i)*6+way]
  }
  const aisle=at(0,.45,1.5,ABOVE),cushion=at(.7,.95,0,ABOVE),ceiling=at(0,2.6,1,BELOW)
  assert.ok(aisle>.3&&aisle<1,`${aisle}`)
  assert.ok(cushion>aisle*.9&&cushion<2,`${cushion}`)
  assert.ok(ceiling>.04&&ceiling<aisle/2,`${ceiling}`)
  assert.ok(at(.99,.45,.5,ABOVE)<aisle*.8)
})
test('distances are short beside a seat and long in the aisle',()=>{
  const hall=room({close:standing(rows)}),far=complete(distances(hall)),at=(x:number,y:number,z:number)=>{
    const [i,j,k]=cellOf(x,y,z,hall.from).map(v=>Math.floor(v*FINE))
    return far[(k*UP*FINE+j)*ACROSS*FINE+i]
  }
  assert.equal(at(0,1.2,1.5),255)
  assert.ok(at(.5,.9,0)<60)
  assert.equal(at(.5,.82,0),0)
  assert.ok(at(0,.4,1.5)<70)
})

test('doors are found by their low panes, and two leaves are one door',()=>{
  const {x,y,z,w}=doorsOf([{side:1,left:-3,right:-2.4,base:.6,top:2},{side:1,left:2,right:2.6,base:.6,top:2},{side:1,left:2.8,right:3.4,base:.6,top:2},{side:-1,left:0,right:1,base:1.2,top:2}])
  assert.deepEqual([x,y].map(v=>+v.toFixed(2)),[-2.7,2.7])
  assert.ok(z>50&&w>50)
})
test('a bottle lies still for minutes, rolls once when the driver brakes hard, and stays in its aisle',()=>{
  const bottle=new Bottle({from:-1.5,to:1.5,aside:.2,floor:.36},0),step=1/120
  bottle.show(true,new Suspension({bodies:[{length:9,at:0}],bogies:[2,-2],axle:.9,lean:.02,weight:2,felt:1,hard:.5,tremble:0,lumps:1,heave:1,sway:1,roll:1,cant:0,aloof:0}),0)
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

test('one tram in ten has a bottle today, tomorrow it is another one, and it lies somewhere else',()=>{
  const spot={from:-1.5,to:1.5,aside:.24,floor:.36},paint=new MeshBasicMaterial()
  const cars=(day:number)=>Array.from({length:400},(_,number)=>{
    const body=new Group()
    leftBehind(body,{paint},spot,number,day)
    return body.children.find(o=>o instanceof Bottle)
  })
  const [today,tomorrow]=[cars(20000),cars(20001)],have=today.flatMap((b,n)=>b?[n]:[])
  assert.ok(have.length>16&&have.length<=60,`${have.length}`)
  assert.ok(have.filter(n=>tomorrow[n]).length<have.length/2)
  assert.ok(new Set(today.flatMap(b=>b?[b.middle.toFixed(1)]:[])).size>8)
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
    // Two lamps stand in for those of the game, so this counts more than the sixteen of a card. With one more than now the saloon was missing.
    assert.ok(count>9&&count<=18,`${count}`)
  }finally{
    startGraphics(before)
    Object.assign(globalThis,{document:saved})
  }
})
