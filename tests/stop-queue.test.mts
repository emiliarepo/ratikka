import test from 'node:test'
import assert from 'node:assert/strict'
import {Ground,type Platform} from '../web/town/ground/spatial.js'
import {createExchange,x54} from '../web/life/walkers/exchange.js'
import {bodySections} from '../web/travel/duties.js'
import {Route} from '../web/core/route.js'

function stop(width:number,code:string,random:(n:number)=>number){
  const platform:Platform={track:'4-0',code,side:1,width,start:45,end:95,s:70,
    points:Array.from({length:17},(_,i)=>[45+i*50/16,10,0,1,0])}
  const ground=new Ground({cells:[]},{bridges:[],platforms:[platform]})
  const route=new Route('4-0',{length:240,first:0,last:240,line:'4',stops:[{s:70,side:1,code}],
    points:Array.from({length:241},(_,x)=>[x,10,0]),speed:Array(241).fill(25)})
  const exchange=createExchange({'4-0':route},[platform],ground,random)
  return {exchange,route}
}

test('rain sends a waiting passenger under the roof, clear of the bench and the ends of the glass',()=>{
  for(const [width,code] of [[2.45,'stop'],[3.6,'stop'],[5,'H0872']] as const){
    const {exchange,route}=stop(width,code,()=>.5)
    for(const rain of [false,true]){
      exchange.reset()
      exchange.begin(route.pose(70),1,x54,undefined,rain)
      let total=0,under=0
      exchange.platform((_id,p,_yaw,_speed,_aboard,_hand,_grip,_sill,_wheels,_watch,covered)=>{
        total++
        const x=Math.abs(p.x-70),depth=p.z-1.35
        if(covered){
          under++
          assert.ok(x<3.6&&depth>(width===5?2:1.53)&&depth<width-1.1)
        }else if(width>3)assert.ok(x>4.5||depth<1.53)
      },0)
      assert.equal(total,5)
      assert.equal(under,rain&&width>3?1:0)
    }
  }
})

test('people who wait walk to the doors of a tram that has stopped, and nobody jumps',()=>{
  const {exchange,route}=stop(3.6,'stop',n=>{
    const lot=Math.imul(n^(n>>>15),0x846ca68b)
    return ((lot^(lot>>>16))>>>0)/2**32
  })
  const focus=route.pose(70),dt=1/30
  interface Seen {x:number;z:number;speed:number}
  function step(tram:boolean){
    exchange.begin(focus,1,x54)
    const people=new Map<number,Seen>()
    const put=(id:number,p:{x:number;z:number},_yaw:number,speed:number,aboard:boolean)=>{if(!aboard)people.set(id,{x:p.x,z:p.z,speed})}
    if(tram)exchange.vehicle('a',{s:70,key:'4-0',doors:1,doorSide:1,speed:0,until:60},bodySections(route,70,x54.lengths),x54,dt,put)
    exchange.platform(put,dt)
    return people
  }
  const doors=x54.doors.filter(d=>d.side===1).map(d=>{
    const p=bodySections(route,70,x54.lengths)[d.section],z=d.z-x54.centres[d.section]
    return {x:p.x-Math.sin(p.yaw)*-z+Math.cos(p.yaw)*d.side*1.77,z:p.z-Math.cos(p.yaw)*-z-Math.sin(p.yaw)*d.side*1.77}
  })
  const home=step(false)
  assert.ok(home.size>4)
  const away=(p:Seen)=>Math.min(...doors.map(d=>Math.hypot(d.x-p.x,d.z-p.z)))
  const mean=(people:Map<number,Seen>)=>[...people].reduce((sum,[,p])=>sum+away(p),0)/people.size
  let last=home,fastest=0
  // Before anybody gets off, those who wait have come closer.
  for(let i=0;i<1.4/dt;i++){
    const now=step(true)
    assert.deepEqual([...now.keys()].sort(),[...home.keys()].sort())
    for(const [id,p] of now){
      const was=last.get(id)!,moved=Math.hypot(p.x-was.x,p.z-was.z)/dt
      fastest=Math.max(fastest,moved)
      assert.ok(Math.abs(moved-p.speed)<.05,'the legs go as fast as the person')
    }
    last=now
  }
  assert.ok(mean(last)<mean(home)-.4,`${mean(home).toFixed(1)} to ${mean(last).toFixed(1)} m`)
  assert.ok(fastest<1.3,`nobody jumps, ${fastest.toFixed(1)} m/s`)
  // The tram leaves without them, and they go back to where they stood.
  for(let i=0;i<6/dt;i++)last=step(false)
  for(const [id,p] of last){
    const before=home.get(id)!
    assert.ok(Math.hypot(p.x-before.x,p.z-before.z)<.05)
  }
})
