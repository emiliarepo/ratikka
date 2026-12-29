// Check which driver can cross first and when the driver has to ask again.
// Run every combination of spacing, speed and arrival below on the street controller.
import assert from 'node:assert/strict'
import test from 'node:test'
import {Route} from '../web/core/route.js'
import {Flow} from '../web/life/traffic/flow/index.js'
import {Tracks} from '../web/life/traffic/flow/tracks.js'
import {build} from '../web/life/traffic/flow/net.js'
import {covers,Streets} from '../web/life/traffic/flow/streets.js'
import {overlaps} from '../web/life/traffic/index.js'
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

// The next turn is free of cars, but a cyclist is waiting there for the other
// fork. A car that reserves both turns must see the rider before the first one.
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

// The main road has the turn before the cyclist arrives. The rider's
// exit depends on the side road, which now needs that very grant.
test('a stopped driver returns a turn that the cyclist needs another car to clear',()=>{
  for(const x of [3,4,5])for(const side of [844,849,854])for(const reverse of [false,true])for(const rails of [false,true]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,rails?{'1-0':track('1-0',0)}:{})
    const rider={id:89,x,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:7 as number|undefined}
    streets.advance(0,[],focus,at)
    const starts=[[0,2,868,6],[32,7,side,4]]
    for(const [lane,id,s,v] of reverse?starts.reverse():starts)assert.ok(flow.accept(lane,id,'car',s,v))
    const driver=flow['id'].indexOf(2)
    let turn=-1,stopped=0,passed=false
    for(let i=1;i<=360;i++){
      if(turn>=0){
        rider.z+=rider.speed/10
        streets.others=[rider]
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
        rider.waitingFor=undefined
        rider.speed=4
      }
      if(passed&&main.x>12)break
      stopped=cars.every(a=>a.speed<.05)?stopped+1:0
      assert.ok(stopped<200&&i<360,JSON.stringify({x,side,reverse,rails,stopped}))
    }
    assert.ok(passed,'the side road crossed first')
  }
})

// The fronts of two stopped cars can be different distances from the stop
// lines. They must agree on who is first, however the slots were assigned.
test('a driver takes an exit before the crossing leads back into the queue behind',()=>{
  for(const size of [20,22,24])for(const ring of [false,true]){
    const corners=[[0,0],[size,0],[size,size],[0,size]]
    const roads=corners.map((p,j)=>({...main([...p,...corners[(j+1)%4]]),ring,speed:7}))
    roads.push(main([-900,0,0,0]),main([size,-900,size,0]),
      {...main([size,size,size,900]),rank:1,daily:100},{...main([0,size,-900,size]),rank:1,daily:100})
    // Keep the four corners separate around the platform. On ordinary
    // streets the lanes run four metres inside the square.
    const block=build(roads,[-1000,-1000,1000,1000],true,[{track:'1-0',side:1,width:3,start:0,end:size,
      points:corners.map(([x,z])=>[x,10,z,1,0])}])
    const a=ring?0:4,b=size-a,side=b-a
    for(const end of [13,14])for(const reverse of [false,true])for(const approaching of [false,true]){
      const flow=new Flow(block,flat,undefined,0)
      flow.tracks=new Tracks([{key:'1-0',x:[a,a,b,b],z:[a+4,b,b,end],y:[10,10,10,10],s:[0,side-4,2*side-4,2*side-4+b-end]}])
      flow.advance(at,0,0)
      const lane=ring?0:32,length=flow.links.length[flow['lanes'].get(lane)!]
      const starts=[[lane+8,7,.5],[lane,1007,length-4.85]]
      for(const [k,id,s] of reverse?starts.reverse():starts)assert.ok(flow.accept(2*k,id,'car',s,0))
      const scene=JSON.stringify({size,ring,end,reverse,approaching})
      let stopped=0
      for(let i=1;i<=360;i++){
        const tram={key:'1-0',s:i*.6,speed:6,top:6,half:6}
        flow.advance(at+i/10,0,0,[],approaching?[tram]:[])
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2)
        assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]),scene)
        if(approaching&&tram.s-tram.half<2*side-4)assert.ok(cars.find(c=>c.id===7)!.z<b,scene)
        if(cars.some(c=>c.id===7&&(c.z>size+5||c.x< -5))&&cars.find(c=>c.id===1007)!.z>a+5)break
        stopped=cars.every(c=>c.speed<.05)?stopped+1:0
        assert.ok(stopped<200&&i<360,scene)
      }
    }
  }
})

test('equally patient drivers compare their noses from the same stop lines',()=>{
  const junction=build([way([-900,0,0,0,900,0],4),way([0,-900,0,0,0,900],4)],[-1000,-1000,1000,1000])
  const gaps=[0,.05,.25,.5,.75,1,1.25,1.5,2]
  for(const a of gaps)for(const b of gaps)for(const reverse of [false,true]){
    const flow=new Flow(junction,flat,undefined,0)
    flow.advance(at,0,0)
    const starts=[[0,2,a],[32,7,b]]
    if(reverse)starts.reverse()
    for(const [lane,id,gap] of starts){
      const k=flow['lanes'].get(lane/2)
      assert.ok(k!==undefined)
      const stop=flow['links'].length[k]-flow['ends'](k,2.25)-.6
      assert.ok(flow.accept(lane,id,'car',stop-2.25-gap,0))
    }
    for(let i=1;i<=200;i++){
      flow.advance(at+i/10,0,0)
      if(i===1){
        const winner=starts[0][2]<=starts[1][2]?0:1
        assert.ok(flow['held'][winner]>=0,JSON.stringify({a,b,reverse}))
      }
      const cars=flow.visible(at+i/10,0,0)
      assert.equal(cars.length,2)
      assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]))
      if(cars.every(car=>car.x>12||car.z>12))break
      assert.ok(i<200,JSON.stringify({a,b,reverse}))
    }
  }
})

test('a late side road keeps a departing driver whose approach comes into view',()=>{
  const approach=main([-900,0,0,0]),exit={...main([0,0,900,0]),rank:2}
  const side={...main([0,-900,0,0]),rank:2}
  const flow=new Flow(build([approach,exit,side],[-1000,-1000,1000,1000]),flat,{fast:300,street:60},0)
  flow.advance(at,-320,0)
  const k=flow['lanes'].get(0)
  assert.ok(k!==undefined)
  assert.equal(flow['turns'][k].length,0)
  assert.ok(flow.accept(0,7,'car',flow['links'].length[k]-9.2,8))
  let passed=false
  for(let i=1;i<=60&&!passed;i++){
    // At the refresh the approach is in view but the side road is still distant.
    const x=i<9?-320:i===9?-215:i===10?-110:0
    flow.advance(at+i/10,x,0)
    if(i<9)continue
    if(i===10)assert.ok(flow['turns'][k].length)
    const [car]=flow.visible(at+i/10,x,0)
    assert.equal(car?.id,7)
    passed=car.x>10
  }
  assert.ok(passed)
})

// The next block arrives while a car is leaving the simulated roads. A
// moving tram across the new turn refuses every request to enter it.
test('a late road cannot redirect a departing car beyond its braking point',()=>{
  const platform={track:'1-0',side:1,width:3,start:0,end:20,points:[[0,10,2,1,0] as [number,number,number,number,number]]}
  const roads=[main([-900,0,0,0],2),main([0,0,30,0]),{...main([30,0,900,0]),rank:2},{...main([30,-900,30,0]),rank:2}]
  const junction=build(roads,[-1000,-1000,1000,1000],true,[platform])
  for(const lane of [0,1])for(const speed of [5,8,11])for(const gap of [1,3,5,17,45]){
    const flow=new Flow(junction,flat,{fast:100,street:60},0)
    flow.tracks=new Tracks([{key:'1-0',x:[0,0],z:[-100,100],y:[10,10],s:[0,200]}])
    flow.advance(at,-320,0)
    const k=flow['lanes'].get(lane)
    assert.ok(k!==undefined)
    const length=flow['links'].length[k]
    assert.ok(flow.accept(2*lane,7,'car',length-gap-speed,speed))
    const tram={key:'1-0',s:95,speed:8,half:13,top:14}
    for(let i=1;i<=120;i++){
      const before=length-flow['cars'].s[0]
      flow.advance(at+i/10,i<10?-320:-280,0,[],[tram])
      if(i===10)assert.ok(flow['turns'][k].length,'the turn has loaded')
      if(!flow.holds(7)){
        assert.ok(i>=10&&before<=flow['cars'].v[0]/10,'a departure lasts to the end of the lane')
        break
      }
      assert.equal(flow['held'][0],-1)
    }
    if(gap>=17){
      assert.ok(flow.holds(7),'a driver still able to stop waits for a new grant')
      assert.ok(flow['cars'].s[0]+2.25<length)
    }else assert.ok(!flow.holds(7),JSON.stringify({lane,speed,gap}))
  }
})
