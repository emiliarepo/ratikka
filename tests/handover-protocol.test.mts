import test from 'node:test'
import assert from 'node:assert/strict'
import {exchange,type Streets} from '../web/life/traffic/flow/region.js'
import type {Flow,Offer} from '../web/life/traffic/flow/index.js'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

// Cars that cross between a side road and a tram street, on the compiled handover and controller.
// Every answer of both layers in every order, then every scene of a grid of places and speeds.
const cars=[1,2,3]
type Place='side'|'end'|'street'|'out'
test('a car has one owner after every handover, whatever either layer answers',()=>{
  const states:Place[][]=[cars.map(()=>'side')],found=new Set([states[0].join()])
  for(const state of states)for(let answers=0;answers<1<<cars.length;answers++){
    const yes=(id:number)=>!!(answers>>cars.indexOf(id)&1),at=(place:Place)=>cars.filter((_,i)=>state[i]===place)
    const flow=new Set([...at('side'),...at('end')]),streets=new Set([...at('street'),...at('out')])
    const offer=(id:number):Offer=>({i:id,key:0,id,type:'car',half:2.25,s:0,v:0})
    const door:Streets={open:()=>0,close(){},leaving:()=>at('out').map(offer),release:id=>streets.delete(id),
      enter:(_,{id})=>{if(yes(id))streets.add(id);return yes(id)}}
    exchange({door,offers:()=>at('end').map(offer),take:({id}:Offer)=>flow.delete(id),
      accept:(_:number,id:number)=>{if(yes(id))flow.add(id);return yes(id)}} as unknown as Flow,door)
    for(const id of cars)assert.equal(+flow.has(id)+ +streets.has(id),1,'car '+id+' after '+state+' with '+answers.toString(2))
    // Then any one car drives on to where the next handover can happen.
    const next=cars.map((id,i):Place=>flow.has(id)?state[i]==='end'?'end':'side':state[i]==='out'?'out':'street')
    for(const to of [next,...next.map((p,i)=>next.map((q,j)=>i!==j?q:p==='side'?'end':p==='street'?'out':q))])
      if(!found.has(to.join())){found.add(to.join());states.push(to)}
  }
  assert.equal(states.length,4**cars.length)
})

type Point=[number,number,number]
const line=(x0:number,x1:number,z:number,n=70):Point[]=>Array.from({length:n+1},(_,i)=>[x0+(x1-x0)*i/n,10,z])
const bend=(x:number,z:number,s:number):Point[]=>[0,1,2,3,4].map(i=>[x+s*8*Math.sin(i*Math.PI/4),10,z*Math.cos(i*Math.PI/4)])
const data={version:1,modes:{car:[
  {p:line(-150,150,3.4,40),v:11,w:1,next:[[1,bend(150,3.4,1)]]},
  {p:line(150,-150,-3.4,40),v:11,w:1,next:[[0,bend(-150,-3.4,-1)]]}] as {p:Point[];v:number;w:number;next:[number,Point[]][]}[]}}
const lane=(x:number,z:number[])=>({x:z.map(()=>x),y:z.map(()=>10),z,length:Math.abs(z[0]-z[z.length-1])})
const ground={surface:()=>({y:10})},focus={x:0,z:30},into=2,out=5

/** One car waits at the end of the side road. How long until the street takes it, in seconds. */
function wait(starts:RoadStart[],type:'car'|'bus',side:boolean,id=900,limit=90){
  const traffic=createTraffic(data,ground,{},starts),half=type==='bus'?6:2.25
  traffic.advance(0,[],focus)
  const back=traffic.open(into,lane(1.7,[60,45,30,14]),true)
  assert.ok(back!==undefined)
  if(side)traffic.open(out,lane(-1.7,[14,30,45,60]),false)
  const s=46-back-half-.6,stood=new Map<number,number>()
  let taken=-1
  for(let i=0;i<limit*10;i++){
    if(taken<0&&traffic.enter(into,{key:into,id,type,half,s,v:0,wait:i/10}))taken=i/10
    traffic.around(taken<0?[{x:1.7,y:10,z:60-s,tx:0,tz:-1,h:half,w:1,speed:0}]:[])
    for(const a of traffic.leaving())traffic.release(a.id)
    const seen=traffic.update({dt:.1,focus,limit:Infinity})
    const boxes=seen.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:a.type==='bus'?6:2.25,w:.95,id:a.id,speed:a.speed}))
    boxes.forEach((a,j)=>{for(let k=0;k<j;k++)assert.ok(!overlaps(a,boxes[k]),a.id+' drove into '+boxes[k].id+' at '+i/10+' s')})
    for(const a of seen){
      stood.set(a.id,a.speed<.3?(stood.get(a.id)??0)+.1:0)
      assert.ok(stood.get(a.id)!<60,a.id+' stands for good at '+a.x.toFixed()+','+a.z.toFixed())
    }
    // It may think again at the end of the side road, but never stops across the street.
    const own=boxes.find(a=>a.id===id),nose=own&&own.z-Math.abs(own.tz)*own.h
    if(own&&nose!<4.7&&Math.abs(own.tz)>.3)assert.ok(own.speed>.3,id+' stopped across the street at '+i/10+' s')
    if(taken>=0&&i/10>taken+8)break
  }
  return taken<0?limit:taken
}
test('a waiting car gets out from between any two cars on the street, and nobody waits for it for good',()=>{
  const places=[undefined,-45,-24,-12,-5,4,14]
  let worst=0
  for(const type of ['car','bus'] as const)for(const side of [false,true])for(const a of places)for(const b of places)for(const speed of [0,8])
    for(const id of [900,901]){
      const starts:RoadStart[]=[]
      if(a!==undefined)starts.push({id:1,kind:'car',edge:0,s:150+a,speed})
      if(b!==undefined)starts.push({id:2,kind:'car',edge:1,s:150+b,speed})
      worst=Math.max(worst,wait(starts,type,side,id,60))
    }
  assert.ok(worst<30,'waited '+worst+' s')
})
// The bus looks further ahead than its route is usually planned, and the street has only short pieces.
test('whoever has waited gets out over a long junction, however short the roads behind it are',()=>{
  const short={version:1,modes:{car:[0,1,2,3,4,5,6,7].map(i=>({p:line(-20+15*i,-6+15*i,3.4,14),v:11,w:1,
    next:[[(i+1)%8,i<7?line(-6+15*i,-5+15*i,3.4,1):bend(99,3.4,1)]] as [number,Point[]][]}))}}
  let taken=0
  for(const z of [18,24,28])for(const type of ['car','bus'] as const)for(const time of [0,25])for(const id of [900,901]){
    const traffic=createTraffic(short,ground,{},[{id:1,kind:'car',edge:7,s:5,speed:0}])
    traffic.advance(0,[],focus)
    if(traffic.open(into,lane(-17,[z+57,z+42,z+27,z+12,z]),true)===undefined)continue
    if(traffic.enter(into,{key:into,id,type,half:type==='bus'?6:2.25,s:42,v:0,wait:time}))taken++
  }
  assert.ok(taken>3,taken+' got out')
})
// The side road's lane has pieces of 2, 8 and 36 m, and that layer counts each as a third of it.
test('a car changes hands exactly where it was, and only on ground that is there',()=>{
  const z=[60,58,50,14],place=(s:number)=>{const f=s/46*3,i=Math.min(2,Math.floor(f));return z[i]+(z[i+1]-z[i])*(f-i)}
  for(const s of [20,30,38])for(const there of [true,false]){
    const traffic=createTraffic(data,{surface:(_,at)=>there||at<13||at>59?{y:10}:null},{},[])
    traffic.advance(0,[],focus)
    assert.notEqual(traffic.open(into,lane(1.7,z),true),undefined)
    assert.equal(traffic.enter(into,{key:into,id:900,type:'car',half:2.25,s,v:0}),there)
    const [a]=traffic.update({dt:0,focus,limit:Infinity})
    if(there)assert.ok(Math.abs(a.z-place(s))<.05,'drawn at '+a.z+' instead of '+place(s))
  }
  const traffic=createTraffic(data,ground,{},[0,1].flatMap(edge=>[5,45,85,125,165,205].map((s):RoadStart=>({id:s+edge,kind:'car',edge,s,speed:8})))),away=[...z].reverse()
  traffic.advance(0,[],focus)
  assert.notEqual(traffic.open(out,lane(-1.7,away),false),undefined)
  let compared=0
  for(let i=0;i<900;i++){
    const seen=traffic.update({dt:.1,focus,limit:Infinity}),[car]=traffic.leaving(),a=seen.find(a=>a.id===car?.id)
    if(!car||!a)continue
    const f=car.s/46*3,k=Math.max(0,Math.min(2,Math.floor(f))),at=away[k]+(away[k+1]-away[k])*(f-k)
    assert.ok(Math.abs(a.z-at)<.05,'handed over at '+at+' instead of '+a.z)
    compared++
    if(car.s>30)traffic.release(car.id)
  }
  assert.ok(compared>5)
})
test('a car keeps its speed when it changes layer',()=>{
  for(const id of [900,901])for(const v of [3,7]){
    const traffic=createTraffic(data,ground,{},[]),car={key:into,id,type:'car' as const,half:2.25,s:42,v}
    traffic.advance(0,[],focus)
    assert.notEqual(traffic.open(into,lane(1.7,[60,45,30,14]),true),undefined)
    // The other layer drew it just now, so the street still knows that place.
    traffic.around([{id,x:1.7,y:10,z:18,tx:0,tz:-1,h:2.25,w:1,speed:v}],()=>assert.ok(traffic.enter(into,car)))
    const [a]=traffic.update({dt:.1,focus,limit:Infinity})
    assert.ok(a.speed>v-1,id+' slowed from '+v+' to '+a.speed+' m/s')
  }
})
test('a car stays in view where the ground lies lower than the map of the junction says',()=>{
  const low={surface:(_:number,z:number)=>({y:10-2.3*Math.exp(-(((z-11)/4)**2))})}
  for(const id of [900,901]){
    const traffic=createTraffic(data,low,{},[])
    traffic.advance(0,[],focus)
    assert.notEqual(traffic.open(into,lane(1.7,[60,45,30,14]),true),undefined)
    assert.ok(traffic.enter(into,{key:into,id,type:'car',half:2.25,s:42,v:0}))
    for(let i=0;i<60;i++)assert.ok(traffic.update({dt:.1,focus,limit:Infinity}).some(a=>a.id===id),id+' is gone after '+i/10+' s')
  }
})
for(const side of [false,true])test('an endless stream lets a waiting car out'+(side?', also around those who turn in':''),()=>{
  for(const [gap,id] of [[9,900],[15,901]]){
    const starts=[0,1].flatMap(edge=>Array.from({length:Math.floor(290/gap)},(_,i):RoadStart=>({id:1+edge*200+i,kind:'car',edge,s:3+i*gap,speed:5})))
    const time=wait(starts,'car',side,id)
    assert.ok(time<60,'waited '+time+' s with a car every '+gap+' m')
  }
})
