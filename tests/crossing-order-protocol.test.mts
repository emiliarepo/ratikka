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

function fork(length:number,side:number){
  const platform={track:'1-0',side:1,width:3,start:0,end:20,points:[[0,10,2,1,0] as [number,number,number,number,number]]}
  const roads=[main([-900,0,0,0]),main([0,0,length,0],2),main([length,0,900,0]),main([length,0,length,side*900])]
  const flow=new Flow(build(roads,[-1000,-1000,1000,1000],true,[platform]),flat,undefined,0),x=length/2
  flow.tracks=new Tracks([{key:'1-0',x:[x,x],z:[-100,100],y:[10,10],s:[0,200]}])
  flow.advance(at,0,0)
  return flow
}

test('the wait report names the driver leaving the fork on the other turn',()=>{
  for(const length of [16,20,24,28])for(const side of [-1,1])for(const lane of [0,1])for(const reverse of [false,true]){
    const flow=fork(length,side),k=flow['lanes'].get(0)!
    const starts=[[1,5,lane],[2,11.5,1-lane]]
    for(const [id,gap,next] of reverse?starts.reverse():starts){
      assert.ok(flow.accept(0,id,'car',flow.links.length[k]-gap,0))
      const turn=flow['turns'][k][next]
      flow['pick'][flow['id'].indexOf(id)]=flow['owner'][flow['goal'][turn]]
    }
    const delays:NonNullable<Flow['delays']>=new Map()
    flow.delays=delays
    let reported=false
    for(let i=1;i<=80;i++){
      flow.advance(at+i/10,0,0)
      const wait=delays.get(2)
      if(!wait?.why.startsWith('departing driver'))continue
      assert.equal(wait.by,1)
      assert.equal(wait.why,'departing driver at link '+k)
      reported=true
    }
    assert.ok(reported,JSON.stringify({length,side,lane,reverse}))
  }
})

// One approach fans out across the track. Both drivers have permission
// when the road beyond the first driver's chosen exit unloads.
test('a follower returns a turn when the driver ahead loses the way out',()=>{
  for(const length of [16,20,24,28])for(const side of [-1,1]){
    for(const lane of [0,1])for(const gap of [5,6])for(const reverse of [false,true])for(let id=1;id<=6;id++){
      const scene=JSON.stringify({length,side,lane,gap,reverse,id})
      const flow=fork(length,side)
      const k=flow['lanes'].get(0)!,end=flow.links.length[k]
      const lanes:number[]=flow['turns'][k].map((turn:number)=>flow['owner'][flow['goal'][turn]])
      const starts=[[id,gap,lanes[lane]],[id+6,gap+6.5,lanes[1-lane]]]
      for(const [driver,back,next] of reverse?starts.reverse():starts){
        assert.ok(flow.accept(0,driver,'car',end-back,0))
        flow['pick'][flow['id'].indexOf(driver)]=next
      }
      const lead=flow['id'].indexOf(id),rear=flow['id'].indexOf(id+6)
      let lost=false,stopped=0
      for(let tick=1;tick<=360;tick++){
        flow.advance(at+tick/10,0,0)
        const cars=flow.visible(at+tick/10,0,0)
        assert.equal(cars.length,2,scene)
        assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]),scene)
        if(!lost&&flow['held'][lead]>=0&&flow['held'][rear]>=0){
          assert.equal(flow.cars.link[lead],k,scene)
          const turn=flow['plans'].get(lead)?.turns[0]
          assert.ok(turn!==undefined&&flow['plans'].get(rear)?.turns.length,scene)
          flow['dropLink'](turn)
          lost=true
        }
        stopped=cars.every(c=>c.speed<.05)?stopped+1:0
        assert.ok(stopped<200,scene)
        if(cars.every(c=>c.x>length+14||side*c.z>14))break
        assert.ok(tick<360,scene)
      }
      assert.ok(lost,scene)
    }
  }
})

// A side street crosses both paths. Neither needs a permit over rails.
test('a follower gives back an ordinary turn if the road ahead unloads',()=>{
  for(const side of [-1,1])for(const lane of [0,1])for(const gap of [5,6]){
    const roads=[main([-900,0,0,0]),main([0,0,900,0]),main([0,0,0,side*900]),main([0,-side*900,0,0])]
    const junction=build(roads,[-1000,-1000,1000,1000])
    for(const reverse of [false,true])for(const speed of [0,1,2,3]){
      const scene=JSON.stringify({side,lane,gap,reverse,speed})
      const flow=new Flow(junction,flat,undefined,0)
      flow.advance(at,0,0)
      const k=flow['lanes'].get(0)!,end=flow.links.length[k]
      const lanes:number[]=flow['turns'][k].map((t:number)=>flow['owner'][flow['goal'][t]])
      const starts=[[1,gap,lanes[lane]],[2,gap+6.5,lanes[1-lane]]]
      for(const [id,d,next] of reverse?starts.reverse():starts){
        assert.ok(flow.accept(0,id,'car',end-d,speed))
        flow['pick'][flow['id'].indexOf(id)]=next
      }
      const lead=flow['id'].indexOf(1),rear=flow['id'].indexOf(2)
      let lost=0
      for(let tick=1;tick<=210;tick++){
        flow.advance(at+tick/10,0,0)
        if(!lost&&flow['held'][lead]>=0&&flow['held'][rear]>=0){
          assert.equal(flow.cars.link[lead],k,scene)
          assert.ok(!flow['plans'].has(rear),scene)
          const road=lanes[lane]>>3
          flow['unload'](road,flow['active'].get(road)!.links)
          lost=tick
        }
        if(lost&&tick>=lost+2){
          if(flow.cars.link[lead]===k&&flow['held'][lead]<0)assert.equal(flow['held'][rear],-1,scene)
          break
        }
      }
      assert.ok(lost&&lost<=208,scene)
    }
  }
})

// Two lanes merge before a short block crossed by rails. The drivers need the
// same exit when the block has no stopping room. Try both processing orders.
function block(length:number,lanes=2,shift=0){
  const platform={track:'1-0',side:1,width:3,start:0,end:20,points:[[0,10,2,1,0] as [number,number,number,number,number]]}
  const roads=[main([-900,0,0,0],lanes),main([0,0,length,shift]),main([length,shift,900,0]),{...main([length,-900,length,shift]),rank:2}]
  return build(roads,[-1000,-1000,1000,1000],true,[platform])
}
// The first two cars can come to rest level with each other at the
// very end of their lanes, inside the usual margin for braking.
test('a stopped car at the merge leaves the holder of its only exit a way through',()=>{
  let checked=0
  for(const length of [23,26,29,32])for(const lanes of [2,3])for(const shift of [0,2,-2,5,-5]){
    const net=block(length,lanes,shift)
    for(const offset of [0,3])for(const a of [0,1,2])for(const b of [0,1,2])for(const reverse of [false,true]){
      const x=length/2+offset,flow=new Flow(net,flat,undefined,0)
      flow.tracks=new Tracks([{key:'1-0',x:[x,x],z:[-100,100],y:[10,10],s:[0,200]}])
      flow.advance(at,0,0)
      const starts=[[lanes-2,2,a],[lanes-1,7,b]]
      for(const [lane,id,gap] of reverse?starts.reverse():starts){
        const k=flow['lanes'].get(lane)!
        assert.ok(flow.accept(2*lane,id,'car',flow.links.length[k]-gap,0))
      }
      const scene=JSON.stringify({length,lanes,shift,offset,a,b,reverse})
      let stopped=0
      for(let i=1;i<=300;i++){
        flow.advance(at+i/10,0,0)
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2,scene)
        assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]),scene)
        if(cars.every(car=>car.x>length+9))break
        stopped=cars.every(car=>car.speed<.05)?stopped+1:0
        assert.ok(stopped<200&&i<300,scene)
      }
      checked++
    }
  }
  assert.equal(checked,1440)
})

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

test('a driver takes an exit before the crossing leads back into the queue behind',()=>{
  const speeds=[0,.5,1.5,2.5]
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
    for(const end of [13,14])for(const reverse of [false,true])for(const v of speeds)for(const w of speeds)for(const approaching of v||w?[false]:[false,true]){
      const flow=new Flow(block,flat,undefined,0)
      flow.tracks=new Tracks([{key:'1-0',x:[a,a,b,b],z:[a+4,b,b,end],y:[10,10,10,10],s:[0,side-4,2*side-4,2*side-4+b-end]}])
      flow.advance(at,0,0)
      const lane=ring?0:32,length=flow.links.length[flow['lanes'].get(lane)!]
      const starts=[[lane+8,7,.5],[lane,1007,length-4.85]]
      for(const [k,id,s] of reverse?starts.reverse():starts)assert.ok(flow.accept(2*k,id,'car',s,id===7?v:w))
      const scene=JSON.stringify({size,ring,end,reverse,approaching,v,w})
      let stopped=0
      for(let i=1;i<=360;i++){
        const tram={key:'1-0',s:i*.6,speed:6,top:6,half:6}
        flow.advance(at+i/10,0,0,[],approaching?[tram]:[])
        // A queue still in motion can drain without giving up the route.
        if(i===1&&(v||w))assert.equal(flow['held'][flow['id'].indexOf(7)],-1,scene)
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2)
        assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]),scene)
        if(approaching&&tram.s-tram.half<2*side-4)assert.ok(cars.find(c=>c.id===7)!.z<b,scene)
        if(cars.some(c=>c.id===7&&(c.z>size+5||c.x< -5))&&cars.find(c=>c.id===1007)!.z>a+5)break
        stopped=cars.every(c=>c.speed<.05)?stopped+1:0
        // Once a stopped pair has found an exit, both must keep moving.
        assert.ok(stopped<200&&i<(approaching?360:200),scene)
      }
    }
  }
})

test('equally patient drivers compare their noses from the same stop lines',()=>{
  const junction=build([way([-900,0,0,0,900,0],4),way([0,-900,0,0,0,900],4)],[-1000,-1000,1000,1000])
  // Two stopped cars can settle a fraction of a millimetre apart.
  const gaps=[0,.05,.25,.5,.75,1,1.25,1.5,1.99651,1.99653,2,2.017]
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
        const winner=Math.round(100*starts[0][2])<=Math.round(100*starts[1][2])?0:1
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

// A lorry or bus needs several short arcs before it can stand off the
// tracks. The car behind it cannot take the lane under the long vehicle.
test('a crossing request cannot circle back to the lane the driver occupies',()=>{
  for(const width of [27,29,31])for(const height of [12,14]){
    const corners=[[0,0],[width,0],[width,height],[0,height]]
    const arcs=corners.map((p,j)=>({...main([...p,...corners[(j+1)%4]]),ring:true,speed:7}))
    const roads=[...arcs,main([-900,0,0,0]),main([width,-900,width,0]),
      {...main([width,height,width,900]),rank:1,daily:100},{...main([0,height,-900,height]),rank:1,daily:100}]
    const junction=build(roads,[-1000,-1000,1000,1000],true,[{track:'1-0',side:1,width:3,start:0,end:width,
      points:corners.map(([x,z])=>[x,10,z,1,0])}])
    for(const make of ['lorry','bus'] as const)for(const x of [2,4,6])for(const z of [9,12])for(const reverse of [false,true]){
      const flow=new Flow(junction,flat,undefined,0),scene=JSON.stringify({width,height,make,x,z,reverse})
      flow.tracks=new Tracks([{key:'1-0',x:[x,x,width+20],z:[-100,z,z],y:[10,10,10],s:[0,100+z,100+z+width+20-x]}])
      flow.advance(at,0,0)
      const length=(lane:number)=>flow.links.length[flow['lanes'].get(lane)!]
      const starts=[[0,7,make,length(0)-(make==='bus'?7.5:6.2),8] as const,[48,8,'car',length(24)-4,0] as const]
      for(const [lane,id,type,s,next] of reverse?starts.reverse():starts){
        assert.ok(flow.accept(lane,id,type,s,0))
        flow['pick'][flow['id'].indexOf(id)]=next
      }
      let stopped=0
      for(let i=1;i<=400;i++){
        flow.advance(at+i/10,0,0)
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2,scene)
        assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]),scene)
        if(cars.every(a=>a.x>width+5||a.z>height+5||a.x< -5))break
        stopped=cars.every(a=>a.speed<.05)?stopped+1:0
        assert.ok(stopped<200&&i<400,scene)
      }
    }
  }
})
