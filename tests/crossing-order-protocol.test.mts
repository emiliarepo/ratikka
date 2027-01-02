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

// The second driver reserved the turn at an earlier crossing and then came up behind the first.
test('a driver who got in front of the one with the reservation goes first',()=>{
  for(const rail of [-14,-15,-16])for(const gap of [1,3])for(const type of ['car','bus'] as const){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{'1-0':track('1-0',rail)})
    streets.advance(0,[],focus,at)
    const front=flow['zones'][flow['lanes'].get(0)!][0].from-5
    assert.ok(flow.accept(0,3,'car',front,0)&&flow.accept(0,2,type,front-(type==='bus'?8.5:4.5)-gap,0))
    const i=flow['id'].indexOf(2),car=flow['id'].indexOf(3),lane=flow.cars.link[i]
    flow['pick'][car]=flow['pick'][i]
    const turn=flow['goalOf'](i),zones=new Set([99999])
    flow['plans'].set(i,{start:-1,zones,turns:[turn],behind:new Set(),holds:[],round:0,firm:new Set(zones)})
    flow['claims'].set(turn,i);flow['users'][turn]++
    for(let tick=1;tick<=600;tick++)streets.advance(.1,[],focus,at+tick/10)
    assert.ok(flow.cars.link[car]!==lane&&flow.cars.link[i]!==lane,JSON.stringify({rail,gap,type}))
    assert.equal(flow['users'][turn],0,'nobody keeps the turn')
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

// Two tracks cross the road beyond a turn, with room for one car between them, and a tram stands on the
// second. Another follows the first car through the turn. It must not stop on the first track, or the
// tram there waits for it, it waits for the first car, and that one waits for the tram.
test('a driver behind one who still turns in counts only the room before the next track',()=>{
  for(const first of [16,18,20])for(const apart of [12,14,16])for(const ahead of [5,8,12])for(const speed of [3,6]){
    const net=block(80),flow=new Flow(net,flat,undefined,0),case_=JSON.stringify({first,apart,ahead,speed})
    const rail=(key:string,x:number)=>({key,x:[x,x],z:[-100,100],y:[10,10],s:[0,200]})
    flow.tracks=new Tracks([rail('1-0',first),rail('2-0',first+apart)])
    flow.advance(at,0,0)
    const source=flow['lanes'].get(0)!,length=flow.links.length[source]
    assert.ok(flow.accept(0,2,'car',length-3,speed)&&flow.accept(0,7,'car',length-3-ahead,speed))
    const tram={key:'2-0',s:100,half:14,speed:0,top:12}
    for(let i=1;i<=400;i++){
      flow.advance(at+i/10,0,0,[],i<200?[tram]:[])
      const cars=flow.visible(at+i/10,0,0),[a,b]=[2,7].map(id=>cars.find(c=>c.id===id))
      if(i<200)for(const c of [a!,b!])assert.ok(c.speed>.05||Math.abs(c.x-first)>2.25+1.35,case_+' stands on the first track at '+i)
      if(i===200)assert.ok(a!.x>first&&b!.x<first,case_)
      if(!b||b.x>first+apart+5)break
      assert.ok(i<400,case_+' never leaves')
    }
  }
})

// A street can fill before its riders appear. One then stands right in front of a driver who has won
// the junction with the nose past the stop line, and waits for that driver. The others must not wait too.
test('a driver past the stop line hands the junction back to a rider right in front',()=>{
  for(const over of [.1,.4,.8])for(const way of [-1,1]){
    const flow=new Flow(net,flat,undefined,0)
    flow.advance(at,0,0)
    const lane=flow['lanes'].get(0)!,length=flow.links.length[lane]
    assert.ok(flow.accept(0,2,'car',length-2.25-.6+over,0))
    const i=flow['id'].indexOf(2),turn=flow['goalOf'](i)
    flow['held'][i]=turn;flow['users'][turn]++
    const car=flow.visible(at,0,0)[0],rider={id:89,x:car.x+2.25+1.2,z:car.z,y:10,h:1,w:.38,speed:0,tx:0,tz:way,cycle:true,waitingFor:2}
    flow.advance(at+.1,0,0,[rider]);flow.advance(at+.2,0,0,[rider])
    assert.equal(flow['held'][i],-1,JSON.stringify({over,way}))
    assert.ok(flow.accept(32,7,'car',860,4))
    for(let t=3;t<=200;t++)flow.advance(at+t/10,0,0,[rider])
    assert.ok(flow.visible(at+20,0,0).find(c=>c.id===7)!.z>5,'cross traffic passes meanwhile')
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
      // The stopped car has no say, so the side road does not even brake to a halt.
      assert.ok(cars.every(a=>a.id!==7||a.z>6||a.speed>.05),JSON.stringify({x,arrival,side,i}))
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

function rideAcrossTurn(junction:ReturnType<typeof build>,x:number,z:number,distance:number,speed:number,direction:'left'|'right'|'straight'){
  const along=direction==='right'
  const flow=new Flow(junction,flat,undefined,0),c=flow.cars
  flow.advance(at,0,0)
  const lane=flow['lanes'].get(0)!,turn=flow['turns'][lane][0]
  assert.ok(flow.accept(0,34,'car',flow.links.length[lane]-5,direction==='left'?6:4))
  const j=flow['id'].indexOf(34)
  let i=0
  while(i<100&&(c.link[j]!==turn||c.s[j]<distance))flow.advance(at+(++i)/10,0,0)
  assert.equal(c.link[j],turn)
  const p:[number,number,number][]=along?
    [[-190,10,z],[0,10,z],[7,10,z-6],[110,10,z-6]]:[[-190,10,z],[110,10,z]]
  const riders=createTraffic({version:1,modes:{cycle:[{w:1,p,v:speed,next:[[0,[p[p.length-1],[100,10,-175],p[0]]]]}]}},
    flat,{},[{kind:'cycle',id:10,edge:0,s:190+x,speed}])
  const streets=new Streets(flow,{},riders),scene=JSON.stringify({x,z,distance,speed})
  let stopped=0
  for(let t=1;t<=400;t++){
    const now=at+(++i)/10
    streets.advance(.1,[],focus,now)
    const [car]=flow.visible(now,0,0),[bike]=riders.inspect(focus,300)
    assert.ok(car&&bike,scene)
    assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}),scene)
    stopped=car.speed<.05&&bike.speed<.05?stopped+1:0
    assert.ok(stopped<200,scene)
    if(direction==='left'?car.x< -70&&bike.x>10:bike.x>20&&(along?car.x:car.z)>20)break
    assert.ok(t<400,scene)
  }
}

// The rider appears after the driver has entered a turn longer than the
// rider's ordinary lookahead. Both can still stop before their paths meet.
test('an approaching rider leaves room for the rest of an occupied turn',()=>{
  const junction=build([main([170,-900,0,0]),main([0,0,0,5]),{...main([0,5,-24,0]),rank:3},
    main([-24,0,-57,0]),main([-57,0,-900,90])],[-1000,-1000,1000,1000])
  for(const x of [-65,-55,-45,-40])for(const z of [-1,-.5,0,.5,1,1.5])for(const distance of [0,5,10,15])for(const speed of [3.5,4.7]){
    rideAcrossTurn(junction,x,z,distance,speed,'left')
  }
})

// The driver and rider start on different streets and leave in the
// same direction. Their headings can converge before their paths cross.
test('a rider crossing the inside of a turn leaves room for a driver turning alongside',()=>{
  const junction=build([main([0,-900,0,0]),main([0,0,900,0])],[-1000,-1000,1000,1000])
  for(const x of [-18,-14,-12,-10,-8])for(const z of [1,2,3,4,5,6,7,8]){
    for(const distance of [0,1.5,3])for(const speed of [2.4,4.7])rideAcrossTurn(junction,x,z,distance,speed,'right')
  }
})

test('a rider already crossing the lane clears it before the driver',()=>{
  const junction=build([main([0,-900,0,0]),main([0,0,0,900]),main([-900,0,0,0])],[-1000,-1000,1000,1000])
  for(const x of [-5.5,-5,-4.5,-4,-3.5])for(const z of [2.5,3,3.5,4,5,6]){
    for(const distance of [0,1,2])for(const speed of [2.4,4.7])rideAcrossTurn(junction,x,z,distance,speed,'straight')
  }
  // Half a metre earlier only the front wheel is in the lane. The rider cannot stop short of the car.
  for(const z of [3,4])for(const speed of [2.4,4.7])rideAcrossTurn(junction,-6,z,0,speed,'straight')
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

// On a right-angle bend the car's rear can swing through a stationary
// bicycle between the two samples either side of the apex.
test('a driver waits for a rider in the middle of a bend on the same level',()=>{
  const junction=build([main([-900,0,0,0]),main([0,0,0,-900])],[-1000,-1000,1000,1000])
  for(const x of [-1.05,-1,-.95,-.9,-.85,-.8])for(const z of [3.85,3.9,3.95,4,4.05,4.1]){
    for(const y of [10,15])for(const gap of [3.6,4]){
      const flow=new Flow(junction,flat,undefined,0),scene=JSON.stringify({x,y,z,gap})
      flow.advance(at,0,0)
      const k=flow['lanes'].get(0)!
      assert.ok(flow.accept(0,7,'car',flow.links.length[k]-gap,0))
      const rider={id:89,x,y,z,tx:0,tz:-1,h:1,w:.38,speed:0,cycle:true,waitingFor:40 as number|undefined}
      for(let i=1;i<=200;i++){
        if(i===70){rider.waitingFor=undefined;rider.speed=6}
        rider.z-=rider.speed/10
        flow.advance(at+i/10,0,0,[rider],[])
        const [car]=flow.visible(at+i/10,0,0)
        assert.ok(!overlaps(covers(car)[0],rider),scene)
        if(i===60)assert.equal(car.x< -8,y===10,scene)
        if(car.z< -20)break
        assert.ok(i<200,scene)
      }
    }
  }
})

// A rider waiting beyond the rails leaves room for one car. The second
// driver can see the first grant even before either reaches the turn.
test('a stopped rider counts against the room for the whole queue after a crossing',()=>{
  const junction=build([main([-900,0,0,0]),main([0,0,900,0]),main([0,-900,0,0])],[-1000,-1000,1000,1000])
  for(const x of [4,6])for(const offset of [14,15])for(const y of [10,15]){
    for(const gap of [9,12])for(const speed of [4,6])for(const reverse of [false,true]){
      const flow=new Flow(junction,flat,undefined,0),scene=JSON.stringify({x,offset,y,gap,speed,reverse})
      flow.tracks=new Tracks([{key:'1-0',x:[x,x],z:[-100,100],y:[10,10],s:[0,200]}])
      flow.advance(at,0,0)
      const k=flow['lanes'].get(0)!,b=flow['lanes'].get(8)!,l=flow.links
      const rider={id:89,x:x+offset,y,z:l.z[l.first[b]],tx:1,tz:0,h:1,w:.38,speed:0,cycle:true,waitingFor:40 as number|undefined}
      const starts=[[7,16],[8,16+gap]]
      for(const [id,d] of reverse?starts.reverse():starts)assert.ok(flow.accept(0,id,'car',l.length[k]-d,speed))
      for(let i=1;i<=360;i++){
        if(i===230){rider.waitingFor=undefined;rider.speed=6}
        rider.x+=rider.speed/10
        flow.advance(at+i/10,0,0,[rider],[])
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,2,scene)
        const lead=cars.find(c=>c.id===7)!,rear=cars.find(c=>c.id===8)!
        assert.ok(!overlaps(covers(lead)[0],covers(rear)[0]),scene)
        for(const car of cars){
          assert.ok(!overlaps(covers(car)[0],rider),scene)
          if(car.speed<.05)assert.ok(Math.abs(car.x-x)>3.7,scene)
        }
        if(i===210){
          assert.ok(lead.x>x+3.7,scene)
          assert.equal(rear.x<x-3.7,y===10,scene)
        }
        if(cars.every(c=>c.x>x+25))break
        assert.ok(i<360,scene)
      }
    }
  }
})

test('a rider beyond the tracks shortens the queue even without a turn',()=>{
  const junction=build([main([-900,0,0,0]),main([0,0,900,0]),main([0,-900,0,0])],[-1000,-1000,1000,1000])
  for(const x of [-20,-40])for(const offset of [5,6,7,8,9,10,11,12])for(const gap of [16,21]){
    for(const speed of [4,6,8])for(const y of [10,15]){
      const flow=new Flow(junction,flat,undefined,0),scene=JSON.stringify({x,offset,gap,speed,y})
      flow.tracks=new Tracks([{key:'1-0',x:[x,x],z:[-100,100],y:[10,10],s:[0,200]}])
      flow.advance(at,0,0)
      const k=flow['lanes'].get(0)!,l=flow.links,start=l.first[k]
      assert.ok(flow.accept(0,7,'car',x-l.x[start]-gap,speed))
      const rider={id:89,x:x+offset,y,z:l.z[start],tx:1,tz:0,h:1,w:.38,speed:0,cycle:true,waitingFor:40 as number|undefined}
      for(let i=1;i<=360;i++){
        if(i===230){rider.waitingFor=undefined;rider.speed=6}
        rider.x+=rider.speed/10
        flow.advance(at+i/10,0,0,[rider],[])
        const [car]=flow.visible(at+i/10,0,0)
        assert.ok(!overlaps(covers(car)[0],rider),scene)
        if(car.speed<.05)assert.ok(Math.abs(car.x-x)>3.7,scene)
        if(car.x>x+25)break
        assert.ok(i<360,scene)
      }
    }
  }
})

// A rider waiting for the car can have other bicycles behind them in
// the driver's chosen exit. The car can take another legal turn.
test('a driver clears the exit needed by the head of the bicycle queue',()=>{
  for(const x of [3,4,5])for(const count of [1,2,3])for(const reverse of [false,true]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{})
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',868,6))
    const rider={x,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true}
    const queue=Array.from({length:count},(_,j)=>({...rider,id:89+j,z:rider.z+5*j,waitingFor:j+1<count?90+j:2}))
    streets.others=reverse?queue.reverse():queue
    for(let i=1;i<=200;i++){
      streets.advance(.1,[],focus,at+i/10)
      const cars=flow.visible(at+i/10,0,0)
      assert.equal(cars.length,1)
      const car=cars[0]
      for(const bike of queue)assert.ok(!overlaps(covers(car)[0],bike),JSON.stringify({x,count,reverse,i,car}))
      if(Math.abs(car.z)>10)break
      assert.ok(i<200,JSON.stringify({x,count,reverse,car}))
    }
  }
})

test('a rider sees the exit of a reserved crossing but no turn beyond an ordinary block',()=>{
  for(const length of [16,20,23])for(const speed of [3,6,9])for(const rails of [false,true]){
    const flow=new Flow(block(length),flat,undefined,0)
    const streets=new Streets(flow,rails?{'1-0':track('1-0',length/2+3)}:{})
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',858,speed))
    for(let i=1;;i++){
      assert.ok(i<120)
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      if(car.x< -4)continue
      const path=flow.through(car.id)
      assert.equal(path.some(p=>p.x>length),rails,JSON.stringify({speed,length,rails}))
      break
    }
  }
})

test('a driver checks every exit before switching between two blocked turns',()=>{
  for(const z of [5,6,7])for(const speed of [3,6,9])for(const reverse of [false,true]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{})
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',868,speed))
    const rider={id:89,x:4,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:2}
    const queue=[rider,{...rider,id:90,x:-1.675,z}]
    streets.others=reverse?queue.reverse():queue
    for(let i=1;i<=200;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      for(const bike of queue)assert.ok(!overlaps(covers(car)[0],bike))
      if(car.z< -10)break
      assert.ok(i<200,JSON.stringify({speed,z,reverse,car}))
    }
  }
})

test('a rider arriving after a track permit can still clear the reserved exit',()=>{
  for(const rail of [-15,-16])for(const speed of [3,6,9])for(const x of [3,4,5]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{'1-0':track('1-0',rail)})
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',835,speed))
    const old=flow['goalOf'](0)
    const rider={id:89,x,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:2}
    let entered=false
    for(let i=1;i<=200;i++){
      if(flow['claims'].has(old)){streets.others=[rider];entered=true}
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      assert.ok(!overlaps(covers(car)[0],rider))
      if(Math.abs(car.z)>10)break
      assert.ok(i<200,JSON.stringify({speed,x,rail,car}))
    }
    assert.ok(entered)
    assert.ok(!flow['claims'].has(old))
  }
})

// The main road waits for a rider who needs the last driver to move.
// The two side roads share an exit, but only one crosses the main road.
test('a driver waiting for a cyclist cannot hold priority over a chain of turns',()=>{
  const starts=[[0,8],[28,4],[16,4]]
  for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
    for(const x of [3,4,5])for(const pair of [false,true]){
      const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{})
      streets.advance(0,[],focus,at)
      for(const i of order){
        const [lane,goal]=starts[i],k=flow['lanes'].get(lane)!
        assert.ok(flow.accept(2*lane,2+i,'car',flow.links.length[k]-4.85,0))
        flow['pick'][flow['id'].indexOf(2+i)]=goal
      }
      const rider={id:89,x,z:1.675,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,waitingFor:pair?90:4}
      streets.others=pair?[rider,{...rider,id:90,z:8,waitingFor:4}]:[rider]
      for(let i=1;i<=200;i++){
        streets.advance(.1,[],focus,at+i/10)
        const cars=flow.visible(at+i/10,0,0)
        assert.equal(cars.length,3)
        for(const [j,car] of cars.entries()){
          const body=covers(car)[0]
          for(const bike of streets.others)assert.ok(!overlaps(body,bike))
          for(const other of cars.slice(j+1))assert.ok(!overlaps(body,covers(other)[0]))
        }
        if(cars.some(car=>car.id===4&&car.x< -10))break
        assert.ok(i<200,JSON.stringify({order,x,pair}))
      }
    }
  }
})

test('riders see a single turn once its driver can no longer give it back',()=>{
  const flow=new Flow(net,flat,undefined,0)
  for(const id of [2,5])for(const speed of [4,7])for(const distance of [25,32,40]){
    flow.begin()
    flow.advance(at,0,0)
    assert.ok(flow.accept(0,id,'car',900-distance,speed))
    let announced=false,early=false
    for(let i=1;i<=80;i++){
      const clock=at+i/10
      flow.advance(clock,0,0)
      const [car]=flow.visible(clock,0,0)
      const held=flow['held'][0]
      if(held<0||flow['source'][held]!==flow.cars.link[0])continue
      assert.equal(flow['plans'].has(0),false)
      const lane=flow.cars.link[0],left=flow.links.length[lane]-flow.cars.s[0]
      const rest=left-flow.cars.half[0]-.6-flow['ends'](lane,flow.cars.half[0])
      if(rest>car.speed**2/3.4){
        assert.equal(car.turn,0)
        early=true
        continue
      }
      assert.ok(car.turn&&car.turn>0,JSON.stringify({id,speed,distance}))
      announced=true
      break
    }
    assert.ok(announced)
    if(distance===40&&speed===4)assert.ok(early)
  }
})

test('a stopped driver leaves the planned route open to the bicycle queue ahead',()=>{
  for(const count of [1,2,3])for(const reverse of [false,true])for(const speed of [3,6]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{})
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',835,speed))
    const queue=Array.from({length:count},(_,j)=>({
      id:89+j,x:-27+j*5,z:1.675,y:10,h:1,w:.38,speed:0,tx:1,tz:0,cycle:true,
      waitingFor:j+1<count?90+j:undefined
    }))
    streets.others=reverse?queue.reverse():queue
    for(let i=1;i<=180&&flow.riderAhead(2)===undefined;i++)streets.advance(.1,[],focus,at+i/10)
    assert.equal(flow.riderAhead(2),89)
    assert.ok(flow.through(2,100).length)
    assert.equal(flow.through(2,88+count).length,0)
  }
})

test('a driver leaves a bicycle room to cross behind the rider ahead',()=>{
  for(const speed of [3,6,9])for(const reverse of [false,true])for(const count of [1,2,3]){
    const flow=new Flow(net,flat,undefined,0),streets=new Streets(flow,{})
    streets.advance(0,[],focus,at)
    assert.ok(flow.accept(0,2,'car',835,speed))
    const rider={x:-27,z:1.675,y:10,h:1,w:.38,speed:0,tx:1,tz:0,cycle:true}
    const queue=Array.from({length:count},(_,j)=>({...rider,id:89+j,x:rider.x+4*j,waitingFor:90+j as number|undefined}))
    const crossing={...rider,id:89+count,x:rider.x-4,z:6,tx:0,tz:-1,waitingFor:2 as number|undefined}
    queue.push(crossing)
    streets.others=reverse?queue.reverse():queue
    for(let i=1;i<=180;i++)streets.advance(.1,[],focus,at+i/10)
    const [car]=flow.visible(at+18,0,0)
    assert.ok(!overlaps(covers(car)[0],{...crossing,z:rider.z},.35))
    assert.equal(car.speed,0)
    // The front rider has a way out now. The last rider is still
    // waiting for them, so the car must not take that space back.
    crossing.waitingFor=undefined
    for(let i=181;i<=240;i++)streets.advance(.1,[],focus,at+i/10)
    const [waiting]=flow.visible(at+24,0,0)
    assert.ok(!overlaps(covers(waiting)[0],{...crossing,z:rider.z},.35))
    streets.others=[]
    for(let i=241;i<=290;i++)streets.advance(.1,[],focus,at+i/10)
    assert.ok(flow.visible(at+29,0,0)[0].x>rider.x)
  }
})

// A tram winds round a terminal loop at walking pace. A driver who takes it for a fast
// one waits a minute for it, with another tram behind them.
test('a driver crosses ahead of a tram that its track keeps slow, but not of a fast one',()=>{
  const cross=(limit:number,gap:number)=>{
    const flow=new Flow(net,flat,undefined,0),x=-21,pace=limit/3.6
    const route=new Route('1-0',{length:600,first:0,last:600,points:Array.from({length:301},(_,i):[number,number,number]=>[x,10,i*2-300]),speed:Array.from({length:301},()=>limit),stops:[]})
    const streets=new Streets(flow,{'1-0':route}),tram={uid:'one',key:'1-0',s:300-gap,speed:pace,stock:'x54' as const}
    const {spec}=trainBody(route,tram.s,tram.stock),half=spec.lengths.reduce((sum,h)=>sum+h)/2
    streets.advance(0,[tram],focus,at)
    assert.ok(flow.accept(0,2,'car',860,0))
    for(let i=1;i<=100;i++){
      tram.s+=pace/10
      streets.advance(.1,[tram],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      assert.ok(!overlaps(covers(car)[0],{x,y:10,z:tram.s-300,tx:0,tz:1,h:half,w:spec.width/2}),JSON.stringify({limit,gap,i}))
      if(car.x>x+5)return tram.s+half<300
    }
    return false
  }
  assert.ok(cross(12,55),'the slow tram is still far away')
  assert.ok(!cross(50,55),'a fast tram would be there')
  assert.ok(!cross(12,30),'a slow tram that is close comes first')
})

// The way out of a junction can cross another track far down the street. Only its bends are slow.
test('a driver who turns into a long street does not count on the speed of the bend all the way',()=>{
  const start=way([-900,0,0,0],3),straight=[start,way([0,0,0,900],3)]
  const winding=[start,way([0,0,0,96],3),way([0,96,900,96],3)]
  const cross=(roads:typeof straight,away:number)=>{
    const flow=new Flow(build(roads,[-1000,-1000,1000,1000]),flat,undefined,0)
    const track=(key:string,points:[number,number,number][])=>new Route(key,{length:800,first:0,last:800,points,speed:[50,50],stops:[]})
    const near=track('1-0',[[-1.675,10,-400],[-1.675,10,88],[-60,10,160],[-60,10,400]]),far=track('2-0',[[-400,10,90],[400,10,90]])
    const streets=new Streets(flow,{'1-0':near,'2-0':far}),pace=50/3.6
    const tram={uid:'one',key:'2-0',s:400-away*pace,speed:pace,stock:'x54' as const}
    const half=trainBody(far,tram.s,tram.stock).spec.lengths.reduce((sum,h)=>sum+h)/2
    streets.advance(0,[tram],focus,at)
    assert.ok(flow.accept(0,2,'car',870,0))
    let left=Infinity
    for(let i=1;i<=400;i++){
      tram.s+=pace/10
      streets.advance(.1,[tram],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      if(!car)break
      if(car.z>8)left=Math.min(left,i/10)
      if(Math.abs(car.z-90)<4)assert.ok(tram.s-half>404||tram.s+half<396,JSON.stringify({away,i}))
    }
    return left
  }
  for(const roads of [straight,winding]){
    for(const away of [26,30,34])assert.ok(cross(roads,away)<10,'the tram is still '+away+' s away')
    for(const away of [10,14,18])assert.ok(cross(roads,away)>away,'a tram '+away+' s away comes first')
  }
})

// The first driver in front of a tram holds it back while others cross further on. They used to
// stay until the last of those was off the tracks, and somebody else had taken their turn by then.
test('a driver in front of a tram leaves as soon as the tram can no longer reach those who cross ahead',()=>{
  const roads=[way([-900,0,0,0,60,0,900,0],4),way([0,-900,0,0,0,900],3),way([60,-900,60,0,60,900],3)]
  let early=0,last=10
  for(const from of [24,30,36])for(const speed of [5,8]){
    const flow=new Flow(build(roads,[-1000,-1000,1000,1000]),flat,undefined,0),z=1.675
    const route=new Route('1-0',{length:800,first:0,last:800,points:[[-400,10,z],[400,10,z]],speed:[50,50],stops:[]})
    const streets=new Streets(flow,{'1-0':route}),tram={uid:'one',key:'1-0',s:366,speed:0,stock:'x54' as const}
    const {spec}=trainBody(route,tram.s,tram.stock),half=spec.lengths.reduce((sum,h)=>sum+h)/2
    streets.advance(0,[tram],focus,at)
    const lane=flow['lanes'].get(0)!,end=flow.links.length[lane]-flow['ends'](lane,2.25)-3
    // The first number whose driver goes straight on, along the track.
    let id=0
    for(;!id;){
      const next=++last
      assert.ok(flow.accept(0,next,'car',end,0))
      const i=flow['id'].indexOf(next),turn=flow['goalOf'](i),l=flow.links,p=l.first[flow['goal'][turn]]
      if(l.x[p+1]>l.x[p]+.5)id=next
      else flow['remove'](i)
    }
    // Somebody on foot stands in the junction until the other car is on the tracks further on.
    const person={id:90,x:0,z,y:10,h:.3,w:.3,speed:0,tx:0,tz:1}
    let crossing=false,left=0,clear=0,other=1000
    for(let i=1;i<=400&&!clear;i++){
      if(i===30){
        const key=[...flow['lanes']].find(([key,k])=>{const l=flow.links,p=l.first[k],q=p+l.count[k];return key>=0&&Math.abs(l.x[p]-60)<4&&l.z[p]>100&&l.z[q]<30&&l.z[q]>0})!
        // The first number whose driver goes straight on, across the tracks.
        for(;;other++){
          assert.ok(flow.accept(key[0]*2,other,'car',flow.links.length[key[1]]-from,speed))
          const j=flow['id'].indexOf(other),l=flow.links,turn=flow['goalOf'](j),on=turn<0?-1:flow['goal'][turn]
          if(on>=0&&l.z[l.first[on]+l.count[on]]<l.z[l.first[on]]-20)break
          flow['remove'](j)
        }
      }
      const cars=flow.visible(at+(i-1)/10,0,0),crosser=cars.find(a=>a.id===other),first=cars.find(a=>a.id===id)
      crossing||=!!crosser&&crosser.z<z+14
      streets.others=crossing?[]:[person]
      // The other driver counts on the first one to stay in front of the tram.
      if(!crossing)flow['plans'].get(flow['id'].indexOf(other))?.behind.add(flow['id'].indexOf(id))
      // The tram follows as fast as it can.
      tram.speed=Math.min(14,tram.speed+.13,Math.sqrt(2*Math.max(0,streets.room(tram)-.5)))
      tram.s+=tram.speed/10
      streets.advance(.1,[tram],focus,at+i/10)
      for(const car of flow.visible(at+i/10,0,0))
        assert.ok(!overlaps(covers(car)[0],{x:tram.s-400,y:10,z,tx:1,tz:0,h:half,w:spec.width/2}),JSON.stringify({from,speed,i,id:car.id}))
      if(!left&&first&&first.speed>1)left=i
      if(crosser&&crosser.z<z-5)clear=i
    }
    assert.ok(clear,JSON.stringify({from,speed}))
    if(left)early++
  }
  assert.ok(early>=4,early+' of 6 left before the other car was off the tracks')
})

// The way ahead is full as far as the tracks, but the side street beyond them is empty.
test('a driver on tracks takes the side street when the way ahead is full, with and without a tram behind',()=>{
  const net=build([main([-900,0,0,0]),main([0,0,50,0]),main([50,0,900,0]),{...main([50,0,50,900]),rank:1,daily:100},{...main([0,-900,0,0]),rank:1,daily:100}],[-1000,-1000,1000,1000],true)
  // The track turns off along the short street, or crosses it twice so that a bus has no place between.
  const along={x:[-300,-8,4,49,49],z:[4,4,8,0,-100],s:[0,292,305,351,451]}
  const twice={x:[-300,-8,20,20,32,32],z:[4,4,14,-6,-6,100],s:[0,292,322,342,354,460]}
  for(const [type,rails] of [['car',along],['bus',twice]] as const)for(const place of ['before a tram','on tracks','on a street without tracks']){
    const flow=new Flow(net,flat,undefined,0)
    const rail=place!=='on a street without tracks'
    flow.tracks=new Tracks(!rail?[]:[{key:'1-0',y:rails.x.map(()=>10),x:[...rails.x],z:[...rails.z],s:[...rails.s]}])
    flow.advance(at,0,0)
    const lane=flow['lanes'].get(0)!,far=flow['lanes'].get(16)!,l=flow.links
    for(const [k,id,s] of [[far,7,20],[far,8,13],[far,9,6]])assert.ok(flow.accept(2*flow['owner'][k],id,'car',s,0))
    assert.ok(flow.accept(2*flow['owner'][lane],2,type,l.length[lane]-(type==='car'?8:11),0))
    const first=flow['id'].indexOf(7),c=flow.cars
    const trams=place==='before a tram'?[{key:'1-0',s:255,speed:0,top:8,half:13}]:[]
    let turned=false
    for(let i=1;i<=450;i++){
      // The queue does not move.
      c.s[first]=20;c.v[first]=0
      flow.advance(at+i/10,0,0,[],trams)
      const cars=flow.visible(at+i/10,0,0)
      for(const [j,a] of cars.entries())for(const b of cars.slice(j+1))assert.ok(!overlaps(covers(a)[0],covers(b)[0]))
      turned||=cars.some(c=>c.id===2&&c.z>10)
    }
    assert.equal(turned,rail,type+' '+place+JSON.stringify(flow.visible(at+45,0,0).map(c=>[c.id,+c.x.toFixed(),+c.z.toFixed()])))
  }
})
