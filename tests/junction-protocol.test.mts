import test from 'node:test'
import assert from 'node:assert/strict'
import {Flow} from '../web/life/traffic/flow/index.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Site} from '../web/life/traffic/flow/lanes.js'
import {overlaps} from '../web/life/traffic/index.js'

// Who may enter a junction of the flow layer, on the compiled code. A grid of junction shapes
// and sizes of road carries more cars than it can take, for five minutes. Whatever order they
// arrive in, no two of them may touch, everyone has to get a turn, and the junction keeps moving.
const flat:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
const way=(p:number[],rank:number,daily:number,more:Partial<Way>={}):Way=>
  ({p,rank,speed:12,daily,oneway:false,forward:1,back:1,bridge:false,ring:false,...more})
const halves={car:2.25,van:2.66,lorry:4.7,artic:8.2,bus:6}
const far=900,start=17*3600
/** A road from the middle, or from a place on the way, to the edge of the map at some angle in degrees. */
function ray(angle:number,from=0,x=0){
  const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180),k=far/Math.max(Math.abs(c),Math.abs(s))
  return [x+from*c,from*s,x+k*c,k*s]
}
function drive(name:string,ways:Way[],x=0,wall=false){
  const flow=new Flow(build(ways,[-1000,-1000,1000,1000]),flat),waits=new Map<number,number>(),through=new Set<number>()
  let longest=0
  for(let i=0;i<=3000;i++){
    const clock=start+i/10
    // A road that ends in a standing queue for the first four minutes.
    flow.advance(clock,x,20,wall&&i<2400?[{x:45,y:10,z:1.7,tx:1,tz:0,h:2.4,w:1,speed:0}]:[])
    const cars=flow.visible(clock,x,20).filter(a=>Math.hypot(a.x-x,a.z)<120)
    for(const a of cars){
      const wait=a.speed<.5?(waits.get(a.id)??0)+.1:0
      if(wait>10&&(wall||x)&&Math.hypot(a.x,a.z)<3)assert.fail(name+': '+a.type+' '+a.id+' stands in the junction after '+i/10+' s')
      waits.set(a.id,wait);longest=Math.max(longest,wait)
      if(Math.hypot(a.x-x,a.z)<28)through.add(a.id)
    }
    if(i%5===0){
      const boxes=cars.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:halves[a.type],w:a.type==='car'?.95:1.02,id:a.id}))
      boxes.forEach((a,j)=>{for(let k=0;k<j;k++)
        // The tail of a long body swings out in a sharp turn, up to 0.9 m where roads meet at 60 degrees.
        if(overlaps(a,boxes[k],a.h>3||boxes[k].h>3?-1:-.25))assert.fail(name+': '+a.id+' touches '+boxes[k].id+' at '+a.x.toFixed()+','+a.z.toFixed()+' after '+i/10+' s')})
    }
  }
  return {longest,through:through.size}
}
const scenes:[string,Way[],number?,boolean?][]=[]
for(const angle of [60,90,120])for(const [main,side] of [[4,4],[4,1],[2,2]]){
  const busy=[0,0,3000,6000,14000][main]+3000,quiet=[0,2500,6000,0,14000][side]
  const both=[way([-far,0,0,0,far,0],main,busy)]
  scenes.push([`T at ${angle}, ${main} and ${side}`,[...both,way(ray(angle),side,quiet)]])
  scenes.push([`crossing at ${angle}, ${main} and ${side}`,[...both,way(ray(angle),side,quiet),way(ray(angle+180),side,quiet)]])
  scenes.push([`crossing at ${angle}, ${main} and ${side}, with a full road behind it`,[...both,way(ray(angle),side,quiet),way(ray(angle+180),side,quiet)],0,true])
  // Two junctions with too little road between them for a queue.
  for(const gap of [18,36])scenes.push([`${gap} m apart at ${angle}, ${main} and ${side}`,
    [way([-far,0,0,0,gap,0,far,0],main,busy),way(ray(angle),side,quiet),way(ray(angle+180,0,gap),side,quiet)],gap/2])
}
const rings=[{radius:7,arms:4,daily:24000}]
for(const radius of [10,16])for(const arms of [3,4])for(const daily of [6000,15000])rings.push({radius,arms,daily})
for(const {radius,arms,daily} of rings){
  const ring=Array.from({length:17},(_,i)=>[radius*Math.cos(i*Math.PI/8),-radius*Math.sin(i*Math.PI/8)])
  scenes.push([`roundabout of ${radius} m with ${arms} arms, ${daily} a day`,[way(ring.flat(),4,daily,{ring:true,oneway:true,back:0}),
    ...Array.from({length:arms},(_,i)=>i*(arms===3?6:4)).map(k=>way([...ring[k%16],...ray(-k*22.5).slice(2)],4,daily))]])
}
for(let part=0;part<4;part++)test('no junction jams or lets cars touch, part '+(part+1),()=>{
  scenes.forEach(([name,ways,x,wall],n)=>{
    if(n%4!==part)return
    const {longest,through}=drive(name,ways,x,wall)
    // Three times 14,000 cars or more a day is about all that two junctions 36 m apart can take.
    assert.ok(wall||longest<75,name+': somebody waited '+longest.toFixed()+' s')
    assert.ok(through>25,name+': only '+through+' cars got through')
  })
})
