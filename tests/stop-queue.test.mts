import test from 'node:test'
import assert from 'node:assert/strict'
import {Ground,type Platform} from '../web/town/ground/spatial.js'
import {createExchange,x54} from '../web/life/walkers/exchange.js'
import {bodySections} from '../web/travel/duties.js'
import {startGraphics} from '../web/render/levels.js'
import {occupied,seats} from '../web/vehicles/saloon/layout.js'
import {Route} from '../web/core/route.js'

function stop(width:number,code:string,random:(n:number)=>number,two=false,centre=70){
  const platform:Platform={track:'4-0',code,side:1,width,start:45,end:95,s:centre,
    points:Array.from({length:17},(_,i)=>[45+i*50/16,10,0,1,0])}
  const platforms=[platform]
  if(two)platforms.push({...platform,code:'next',start:150,end:200,s:175,points:platform.points.map(([,y,z,u,v],i)=>[150+i*50/16,y,z,u,v])})
  const ground=new Ground({cells:[]},{bridges:[],platforms})
  const stops=[{s:70,side:1 as const,code}]
  if(two)stops.push({s:175,side:1,code:'next'})
  const route=new Route('4-0',{length:240,first:0,last:240,line:'4',stops,
    points:Array.from({length:241},(_,x)=>[x,10,0]),speed:Array(241).fill(25)})
  const exchange=createExchange({'4-0':route},platforms,ground,random)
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

test('one continuous trip from the platform to a free aisle seat and back out at the next stop',()=>{
  startGraphics(5)
  for(const hz of [15,60]){
    const {exchange,route}=stop(3.6,'first',()=>.5,true)
    const reserved=new Set<number>(),dt=1/hz
    const room={reserved,selected:1,season:'summer'}
    const last=new Map<number,{x:number;z:number;down:number}>()
    const sat=new Set<number>(),out=new Set<number>(),rose=new Set<number>()
    for(let i=0;i<38*hz;i++){
      const time=i*dt,s=70+Math.min(105,Math.max(0,time-12)*7)
      const moving=s>70&&s<175,doors=moving?0:1,until=(s===70?12:38)-time
      const t={key:'4-0',s,doors,speed:moving?7:0,doorSide:1,number:638,saloon:room,until}
      const parts=bodySections(route,s,x54.lengths)
      exchange.begin(route.pose(s),1,x54)
      reserved.clear()
      exchange.vehicle('a',t,parts,x54,dt,(id,p,yaw,speed,aboard,_hand,_grip,_sill,_wheels,_watch,_covered,settle)=>{
        const down=settle?.down??0
        if(id>=600000)return
        const x=p.x-s,z=p.z,was=last.get(id)
        if(aboard&&was){
          assert.ok(Math.hypot(was.x-x,was.z-z)<2.1*dt)
          assert.ok(Math.abs(was.down-down)<1.8*dt)
        }
        last.set(id,{x,z,down})
        if(down===1){
          const index=seats.findIndex(seat=>Math.hypot(seat.z+x,seat.x-z)<.08)
          assert.ok(index>=0&&!occupied(638,index)&&index!==room.selected)
          assert.ok(Math.cos(yaw-parts[seats[index].section].yaw)*seats[index].facing>.999)
          sat.add(id)
        }
        if(sat.has(id)&&down===0&&moving)rose.add(id)
        if(!aboard&&rose.has(id)&&s===175)out.add(id)
      })
      for(const index of reserved)assert.ok(index!==room.selected&&!occupied(638,index))
      exchange.platform(()=>{},dt)
    }
    assert.ok(sat.size>0)
    assert.deepEqual(rose,sat)
    assert.deepEqual(out,sat)
  }
})

test('a short stop, the player in the aisle or the player in the seat leaves the rider standing',()=>{
  startGraphics(5)
  for(const [until,selected,walker] of [[4,1,null],[12,13,null],[12,1,{x:0,z:-10}]] as const){
    const {exchange,route}=stop(3.6,'first',()=>.5,true)
    const reserved=new Set<number>(),saloon={selected,walker,season:'summer',reserved}
    const parts=bodySections(route,70,x54.lengths)
    for(let i=0;i<15*until;i++){
      exchange.begin(route.pose(70),1,x54)
      exchange.vehicle('a',{key:'4-0',s:70,doors:1,speed:0,doorSide:1,number:638,saloon,until:until-i/15},parts,x54,1/15,()=>{})
      exchange.platform(()=>{},1/15)
      assert.ok(!reserved.has(13))
    }
  }
})

test('a late passenger runs along the platform and walks over the sill only if there is time',()=>{
  for(const hz of [15,60])for(const [dwell,blocked] of [[4,false],[10,true],[10,false]] as const){
    const {exchange,route}=stop(3.6,'first',n=>n===510003+79?.1:.5)
    const parts=bodySections(route,70,x54.lengths),dt=1/hz
    let peak=0,crossed=false,aboard=false,distance=0
    let last:{x:number;z:number}|undefined
    const put=(id:number,p:{x:number;z:number},_yaw:number,speed:number,inside:boolean)=>{
      if(id!==510003)return
      if(last){
        const moved=Math.hypot(p.x-last.x,p.z-last.z)
        assert.ok(moved<3.1*dt)
        distance+=moved
      }
      last=p
      if(speed>2)assert.ok(p.z>1.86)
      peak=Math.max(peak,speed)
      if(inside)crossed=true
      aboard=inside
    }
    for(let i=0;i<12*hz;i++){
      const until=dwell-i*dt
      // A new obstruction half way to the door leaves the waiting place free.
      const roads=blocked&&i>0?{revision:2,waitingRoom:()=>({x}:{x:number})=>Math.abs(x-53)>.4}:undefined
      exchange.begin(route.pose(70),1,x54,roads,false,true)
      exchange.vehicle('a',{s:70,key:'4-0',speed:0,doors:until>0?1:0,doorSide:1,until},parts,x54,dt,put)
      exchange.platform(put,dt)
    }
    assert.ok(last)
    if(dwell===4||blocked)assert.ok(!crossed&&distance<.01)
    else assert.ok(peak>2.45&&aboard&&distance>5.8,JSON.stringify({peak,aboard,distance}))
  }
})

test('only the flat part of the end pane can take a shoulder, including the poster case',()=>{
  for(const [centre,id,offset] of [[58.6,510003,.408],[73.4,510001,-.376]]){
    const {exchange,route}=stop(3.6,'stop',()=>.5,false,centre)
    exchange.begin(route.pose(70),1,x54)
    const supported:number[]=[]
    exchange.platform((who,p)=>{
      if(!p.shelter)return
      supported.push(who)
      assert.ok(Math.abs(p.shelter.gap-offset)<.001)
      assert.ok(Math.abs(p.shelter.yaw)<.001)
    },0)
    assert.deepEqual(supported,[id])
  }
})
