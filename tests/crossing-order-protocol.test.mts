// Two rail crossings on the same approach, with room to stop between them.
// Every combination of spacing, speed and arrival below runs the street controller.
// The first crossing must not lock the junction or spare the driver a new tram check.
import assert from 'node:assert/strict'
import test from 'node:test'
import {Route} from '../web/core/route.js'
import {Flow} from '../web/life/traffic/flow/index.js'
import {Tracks} from '../web/life/traffic/flow/tracks.js'
import {build} from '../web/life/traffic/flow/net.js'
import {covers,Streets} from '../web/life/traffic/flow/streets.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'
import {trainBody} from '../web/life/traffic/clearance.js'

const flat={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
const way=(p:number[],rank:number)=>({p,rank,speed:40/3.6,daily:10000,oneway:false,forward:1,back:1,bridge:false,ring:false})
const main=(p:number[],forward=1)=>({...way(p,4),oneway:true,forward,back:0,daily:30000})
const net=build([way([-900,0,0,0,900,0],4),way([0,-900,0,0,0,900],3)],[-1000,-1000,1000,1000])
const focus={x:0,z:0},at=16.5*3600,second=-4.7
function track(key:string,x:number){
  return new Route(key,{length:600,first:0,last:600,points:[[x,10,-300],[x,10,300]],speed:[30,30],stops:[]})
}
function start(first:number){
  const flow=new Flow(net,flat,undefined,0),route=track('2-0',second)
  const streets=new Streets(flow,{'1-0':track('1-0',first),'2-0':route})
  return {flow,streets,route}
}
const positions=[-21,-24,-27],speeds=[8,11]
for(const hz of [15,60]){
  test('a driver waiting before the first crossing leaves the junction free at '+hz+' Hz',()=>{
    for(const first of positions)for(const speed of speeds)for(const delay of [3,5]){
      const {flow,streets}=start(first)
      const tram={uid:'one',key:'1-0',s:300,speed:0,stock:'x54' as const,doors:1}
      streets.advance(0,[tram],focus,at)
      assert.ok(flow.accept(0,2,'car',835,speed))
      for(let i=1;i<=42*hz;i++){
        const t=i/hz
        if(t===delay)assert.ok(flow.accept(32,7,'car',860,4))
        if(t>26){tram.doors=0;tram.speed=Math.min(8,tram.speed+1.2/hz);tram.s+=tram.speed/hz}
        streets.advance(1/hz,[tram],focus,at+t)
        const cars=flow.visible(at+t,0,0),car=cars.find(a=>a.id===2)!
        if(cars.length===2)assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]))
        if(t<26){
          assert.ok(car.x+2.25<first-1.35)
          assert.equal(flow['held'][0],-1,'the stopped tram excludes even a one-tick junction grant')
        }
        if(t===delay+19)assert.ok(cars.some(a=>a.id===7&&a.z>10),JSON.stringify({first,speed,delay}))
        if(t===42)assert.ok(car.x>10)
      }
    }
  })
  test('after a delay a driver still checks the moving tram at the second crossing at '+hz+' Hz',()=>{
    for(const first of positions)for(const speed of speeds)for(const arrival of [17,18,19,20,28]){
      const {flow,streets,route}=start(first)
      const tram={uid:'two',key:'2-0',s:300-8*arrival,speed:8,stock:'x54' as const}
      const {spec}=trainBody(route,tram.s,tram.stock),half=spec.lengths.reduce((sum,h)=>sum+h)/2
      const rider={id:89,x:first-5,z:1.675,y:10,h:1,w:.38,speed:0,tx:1,tz:0,cycle:true}
      streets.advance(0,[tram],focus,at)
      assert.ok(flow.accept(0,2,'car',835,speed))
      for(let i=1;i<=32*hz;i++){
        const t=i/hz
        tram.s+=8/hz
        streets.others=t>=1.2&&t<10.5?[rider]:[]
        streets.advance(1/hz,[tram],focus,at+t)
        const [car]=flow.visible(at+t,0,0)
        if(t===10)assert.ok(car.speed<.05&&car.x<first)
        if(Math.abs(car.x-second)<5){
          // The entire tram and the same 14 m ahead of the nose as on a single crossing.
          const swept={x:second,y:10,z:tram.s-300+7,tx:0,tz:1,h:half+7,w:spec.width/2}
          assert.ok(!overlaps(covers(car)[0],swept),JSON.stringify({first,speed,arrival,t}))
        }
        if(t===32||arrival===28&&t===21)assert.ok(car.x>10,'the driver uses a clear gap')
      }
    }
  })
}

test('a clear approach keeps moving across both tracks',()=>{
  for(const first of positions){
    const {flow,streets}=start(first)
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',835,11))
    const grants=new Set<number>()
    for(let i=1;i<=70;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      assert.ok(car.speed>=10,'no repeated braking for a clear crossing')
      if(flow['held'][0]>=0)grants.add(flow['won'][0])
    }
    assert.equal(grants.size,1,'an uninterrupted crossing keeps its place in the grant order')
  }
})

// The next turn is part of the permit because there is no place for the
// whole vehicle between the track and the fork. Change course on either
// side of that decision, while the driver can still stop before the track.
test('a change of turn returns the old exit and reserves only the new one',()=>{
  for(const [type,rail] of [['car',-15],['car',-16],['bus',-22]] as const){
    for(const speed of [3,6,9])for(const id of [2,3])for(const reserved of [false,true]){
      const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{'1-0':track('1-0',rail)})
      streets.advance(0,[],focus,at)
      assert.ok(flow.accept(0,id,type,835,speed))
      const i=flow['id'].indexOf(id),lane=flow.cars.link[i],old=flow['goalOf'](i)
      let turn=-1,claimed=false
      for(let tick=1;tick<=220;tick++){
        if(turn<0&&(!reserved||flow['claims'].get(old)===i)){
          turn=flow['detour'](i,lane,old)
          assert.notEqual(turn,old)
          assert.equal(flow['users'][old],0)
          assert.ok(!flow['claims'].has(old))
        }
        streets.advance(.1,[],focus,at+tick/10)
        if(flow.cars.link[i]!==lane)break
        const plan=flow['plans'].get(i)
        if(plan)for(const t of plan.turns)if(flow['source'][t]===lane){
          assert.equal(flow['owner'][flow['goal'][t]],flow['pick'][i],'the permit must lead to the chosen lane')
          if(t===turn)claimed=true
        }
      }
      assert.ok(claimed,'the driver secured the new exit before crossing')
      assert.equal(flow.cars.link[i],turn)
    }
  }
})

// Two lanes merge before a short block crossed by rails. The drivers need the
// same exit when the block has no stopping room. Try both processing orders.
function block(length:number){
  const platform={track:'1-0',side:1,width:3,start:0,end:20,points:[[0,10,2,1,0] as [number,number,number,number,number]]}
  const roads=[main([-900,0,0,0],2),main([0,0,length,0]),main([length,0,900,0]),{...main([length,-900,length,0]),rank:2}]
  return build(roads,[-1000,-1000,1000,1000],true,[platform])
}
test('the driver who reserved the exit gets through the merge',()=>{
  let reservedWaits=0
  for(const length of [23,30,36])for(const offset of [0,3]){
    const net=block(length)
    const x=length/2+offset
    for(const a of [865,875,880])for(const b of [869,877,881])for(const v of [3,7,10])for(const w of [3,7])for(const reverse of [false,true]){
      const flow=new Flow(net,flat,undefined,0)
      flow.delays=new Map()
      flow.tracks=new Tracks([{key:'1-0',x:[x,x],z:[-100,100],y:[10,10],s:[0,200]}])
      flow.advance(at,0,0)
      const starts=[[0,2,a,v],[2,7,b,w]]
      for(const [lane,id,s,speed] of reverse?starts.reverse():starts)assert.ok(flow.accept(lane,id,'car',s,speed))
      let stopped=0
      for(let i=1;i<=300;i++){
        flow.advance(at+i/10,0,0)
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2)
        assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]),'cars touched at the merge')
        for(const {id,by} of flow.waits()){
          if(by===(id===2?7:2)&&flow.delays.get(id)?.why.startsWith('reserved turn'))reservedWaits++
        }
        if(cars.every(car=>car.x>length+8))break
        stopped=cars.every(car=>car.speed<.05)?stopped+1:0
        assert.ok(stopped<200&&i<300,JSON.stringify({length,x,a,b,v,w,reverse,stopped}))
      }
    }
  }
  assert.ok(reservedWaits>0,'the ride check sees drivers stopped by an exit reservation')
})

// The follower asks to cross while still on the turn. The only place
// beyond the rails is already taken by a car waiting at the next turn.
test('a driver still turning counts the queue in the lane beyond the tracks',()=>{
  for(const length of [34,36,38])for(const offset of [15,16]){
    const net=block(length),rail=length-offset
    for(const lane of [0,1])for(const speed of [3,6,9])for(const reverse of [false,true])for(const blocked of [true,false]){
      const flow=new Flow(net,flat,undefined,0)
      flow.tracks=new Tracks([{key:'1-0',x:[rail,rail],z:[-100,100],y:[10,10],s:[0,200]}])
      flow.advance(at,0,0)
      const source=flow['lanes'].get(lane)!,exit=flow['goal'][flow['turns'][source][0]]
      const starts=[[2*lane,2,flow.links.length[source]-25,speed],[2*flow['owner'][exit],7,flow.links.length[exit]-4.85,0]]
      for(const [key,id,s,v] of reverse?starts.reverse():starts)assert.ok(flow.accept(key,id,'car',s,v))
      const rider={id:89,x:length+1,z:2.55,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:91}
      for(let i=1;i<=340;i++){
        const waiting=blocked&&i<180
        flow.advance(at+i/10,0,0,waiting?[rider]:[])
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2)
        const back=covers(cars.find(c=>c.id===2)!)[0],front=covers(cars.find(c=>c.id===7)!)[0]
        assert.ok(!overlaps(back,front))
        if(waiting){
          assert.ok(!overlaps(front,rider)&&front.x-front.h>rail+1.35)
          assert.ok(back.x+back.h<rail-1.35,JSON.stringify({length,offset,lane,speed,reverse,i}))
        }
        if(back.x>length+8)break
        assert.ok(i<(blocked?340:180),'the follower crosses when the queue clears')
      }
    }
  }
})

// A bus starts with its nose inside a merge. The other lane has a grant,
// but must let the bus clear. Cross traffic cannot use the junction yet.
test('a stopped car without a clear crossing cannot take priority at a merge',()=>{
  const roads=[main([-900,0,0,0],2),main([0,0,900,0]),main([0,-900,0,0]),main([0,0,0,900])]
  const net=build(roads,[-1000,-1000,1000,1000],true)
  for(const first of [870,871,872])for(const bus of [883,884,885])for(const side of [879,880,881])for(const arrival of [3,6,9]){
    const flow=new Flow(net,flat,undefined,0)
    flow.advance(at,0,0)
    assert.ok(flow.accept(0,2,'car',first,5))
    let stopped=0
    for(let i=1;i<=300;i++){
      if(i===2)assert.ok(flow.accept(32,34,'car',side,0))
      if(i===arrival)assert.ok(flow.accept(2,7,'bus',bus,0))
      flow.advance(at+i/10,0,0)
      const cars=flow.visible(at+i/10,0,0)
      assert.equal(cars.length,i>=arrival?3:i>=2?2:1)
      for(const [j,a] of cars.entries())for(const b of cars.slice(j+1))assert.ok(!overlaps(covers(a)[0],covers(b)[0]))
      if(cars.every(a=>a.x>12||a.z>12))break
      stopped=cars.every(a=>a.speed<.05)?stopped+1:0
      assert.ok(stopped<200&&i<300,JSON.stringify({first,bus,side,arrival,stopped}))
    }
  }
})

// A rider waiting for the side road blocks a turn from the main road.
// The driver on the side road must be free to cross before the rider.
test('a stopped driver waiting for a blocked cyclist leaves the crossing free',()=>{
  for(const x of [3,4,5])for(const arrival of [20,30,40])for(const side of [856,861,866]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{})
    const rider={id:89,x,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:7 as number|undefined}
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',868,6))
    let stopped=0
    for(let i=1;i<=360;i++){
      if(i===arrival)assert.ok(flow.accept(32,7,'car',side,5))
      rider.z+=rider.speed/10
      streets.others=[rider]
      streets.advance(.1,[],focus,at+i/10)
      const cars=flow.visible(at+i/10,0,0)
      assert.equal(cars.length,i>=arrival?2:1)
      for(const car of cars)assert.ok(!overlaps(covers(car)[0],rider))
      if(i<arrival)continue
      assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]))
      if(cars.some(a=>a.id===7&&a.z>6)){rider.waitingFor=undefined;rider.speed=4}
      if(rider.speed&&cars.some(a=>a.id===2&&a.x>12))break
      stopped=cars.every(a=>a.speed<.05)?stopped+1:0
      assert.ok(stopped<200&&i<360,JSON.stringify({x,arrival,side,stopped}))
    }
  }
})

test('a driver and a rider can both clear the second bend of a long turn',()=>{
  const junction=build([main([-170,900,0,0]),main([0,0,0,-40]),{...main([0,-40,-30,-60]),rank:3},
    main([-30,-60,-65,-60]),main([-65,-60,-900,30])],[-1000,-1000,1000,1000])
  const path=[[-120,-35],[-13,-25],[-7,-23],[-1,-17],[-3,-13],[-3.4,-9],[-3.2,-2],[-3,0],[-1.4,1.3],[6,2.4],[100,15]]
  let checked=0
  for(const x of [-5,-3,-1,1])for(const z of [-19,-21,-23,-25])for(const distance of [6,8,10,12,14])for(const speed of [4,4.7]){
    const flow=new Flow(junction,flat,undefined,0),c=flow.cars
    flow.advance(at,0,0)
    const lane=flow['lanes'].get(0)!,turn=flow['turns'][lane][0]
    assert.ok(flow.accept(0,34,'car',flow.links.length[lane]-5,6))
    const j=flow['id'].indexOf(34)
    let i=0
    while(i<100&&(c.link[j]!==turn||c.s[j]<distance))flow.advance(at+(++i)/10,0,0)
    assert.equal(c.link[j],turn)
    const p=path.map(([u,v]):[number,number,number]=>[x+u,10,z+v])
    const riders=createTraffic({version:1,modes:{cycle:[{w:1,p,v:speed,next:[[0,[p.at(-1)!,[100,10,-175],p[0]]]]}]}},
      flat,{},[{kind:'cycle',id:10,edge:0,s:Math.hypot(107,10),speed}])
    const streets=new Streets(flow,{},riders)
    let clear=false
    for(let t=0;t<400&&!clear;t++){
      const now=at+(++i)/10
      streets.advance(.1,[],focus,now)
      const [car]=flow.visible(now,0,0),[bike]=riders.inspect(focus,300)
      assert.ok(car&&bike)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}),JSON.stringify({x,z,distance,speed,t}))
      clear=car.x<x-13&&bike.x>x+10
    }
    assert.ok(clear,JSON.stringify({x,z,distance,speed}))
    checked++
  }
  assert.equal(checked,160)
})

// The rider crosses the same car lane twice in a bend. If the driver
// must stop on the second crossing, wait before the first.
test('a rider leaves a way through a lane that crosses the cycle path twice',()=>{
  const street=build([main([18,-900,18,-57,10,-18,8,-9,6,-5,3.5,-2,0,0,-4,.4,-13,-1,-900,-240])],
    [-1000,-1000,1000,1000])
  const path=[[-31,2],[-7,8],[-3.6,9.3],[-2,8.7],[-1.4,6.9],[.6,-3],[1,-3.6],[2.2,-3.9],[5.9,-2.9],[8,-1],[95,26]]
  let checked=0
  for(const x of [4,5,6,7,8])for(const z of [3,4,5,6,7])for(const first of [28,32,36])for(const s of [16,20,24])for(const speed of [4.2,4.8]){
    const flow=new Flow(street,flat,undefined,0)
    flow.advance(at,0,0)
    assert.ok(flow.accept(0,34,'car',900-57+first,7))
    const p=path.map(([u,v]):[number,number,number]=>[u-x,10,v-z])
    const riders=createTraffic({version:1,modes:{cycle:[{w:1,p,v:speed,next:[[0,[p.at(-1)!,[100,10,-175],p[0]]]]}]}},
      flat,{},[{kind:'cycle',id:10,edge:0,s,speed}])
    const streets=new Streets(flow,{},riders)
    let stopped=0,clear=false
    const scene=JSON.stringify({x,z,first,s,speed})
    for(let i=1;i<=240&&!clear;i++){
      const now=at+i/10
      streets.advance(.1,[],focus,now)
      const [car]=flow.visible(now,0,0),[bike]=riders.inspect(focus,300)
      assert.ok(car&&bike,scene)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}),scene)
      stopped=car.speed<.05&&bike.speed<.05?stopped+1:0
      assert.ok(stopped<200,scene)
      clear=car.x< -14&&bike.x>16
    }
    assert.ok(clear,scene)
    checked++
  }
  assert.equal(checked,450)
})

test('a cyclist in the exit turn keeps a driver off the tracks',()=>{
  for(const length of [20,23,26])for(const offset of [0,3]){
    const net=block(length),rail=length/2+offset
    for(const gap of [1,4])for(const speed of [3,6,9])for(const y of [10,15]){
      const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{'1-0':track('1-0',rail)})
      const rider={id:89,x:length-gap,z:2.55,y,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:7 as number|undefined}
      streets.advance(0,[],focus,at)
      assert.ok(flow.accept(0,2,'car',858,speed))
      for(let i=1;i<=360;i++){
        if(i===180){rider.waitingFor=undefined;rider.speed=4}
        rider.z+=rider.speed/10
        streets.others=[rider]
        streets.advance(.1,[],focus,at+i/10)
        const [car]=flow.visible(at+i/10,0,0),box=covers(car)[0]
        assert.ok(!overlaps(box,rider))
        if(y===10&&i<180)assert.ok(car.x+box.h<rail-1.35,JSON.stringify({length,offset,gap,speed,i}))
        if(car.x>length+12)break
        assert.ok(i<(y===10?360:180),'a clear exit stays open')
      }
    }
  }
})

test('a stopped driver returns a turn that the cyclist needs another car to clear',()=>{
  for(const x of [3,4,5])for(const side of [844,849,854])for(const reverse of [false,true])for(const rails of [false,true])for(const pair of [false,true]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,rails?{'1-0':track('1-0',0)}:{})
    const rider={id:89,x,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:(pair?90:7) as number|undefined}
    const leader={...rider,id:90,z:rider.z+5,waitingFor:7 as number|undefined}
    streets.advance(0,[],focus,at)
    const starts=[[0,2,868,6],[32,7,side,4]]
    for(const [lane,id,s,v] of reverse?starts.reverse():starts)assert.ok(flow.accept(lane,id,'car',s,v))
    const driver=flow['id'].indexOf(2)
    let turn=-1,stopped=0,passed=false
    for(let i=1;i<=360;i++){
      if(turn>=0){
        rider.z+=rider.speed/10
        leader.z+=leader.speed/10
        streets.others=pair?[rider,leader]:[rider]
      }
      streets.advance(.1,[],focus,at+i/10)
      const cars=flow.visible(at+i/10,0,0)
      assert.equal(cars.length,2)
      assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]))
      if(turn<0){turn=flow['held'][driver];continue}
      for(const car of cars)assert.ok(!overlaps(covers(car)[0],rider))
      const main=cars.find(a=>a.id===2)!,cross=cars.find(a=>a.id===7)!
      if(!passed&&cross.z>6){
        assert.ok(main.x<0)
        assert.equal(flow['users'][turn],0)
        assert.notEqual(flow['plans'].get(driver)?.start,turn)
        passed=true
        leader.waitingFor=rider.waitingFor=undefined
        leader.speed=rider.speed=4
      }
      if(passed&&main.x>12)break
      stopped=cars.every(a=>a.speed<.05)?stopped+1:0
      assert.ok(stopped<200&&i<360,JSON.stringify({x,side,reverse,rails,pair,stopped}))
    }
    assert.ok(passed,'the side road crossed first')
  }
})
