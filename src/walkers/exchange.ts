import {x34Sections,floorHeight as shortFloor} from '../x34/spec.js'
import {x34 as short} from '../x34/interior.js'
import {standX,shoulder,ramp,type Sill} from './pose.js'
import {angle,clamp,mix,smooth,type Routes,type Section} from '../core/route.js'
import {centres,doors,lengths,type Door} from '../interior/layout.js'
import type {Ground,Platform} from '../core/spatial.js'
import {valmetSpec,valmetSections,floorHeight} from '../valmet/spec.js'
import {centres as offsets} from '../valmet/interior.js'

export interface Layout {
  lengths:readonly number[]
  centres:readonly number[]
  doors:readonly Door[]
}
export const x34:Layout=short
export const x54:Layout={lengths,centres,doors}
export const valmet:Layout={
  lengths:valmetSpec.lengths,centres:offsets,
  doors:valmetSpec.doors.map(d=>({...d,z:offsets[d.section]+d.z+d.entryOffset}))
}
type Point={x:number,y:number,z:number}
type Foot={x:number,z:number}
type Person={id:number,yaw:number,speed:number,hand:number,grip:number}
type Waiting=Person & {home:Point,claimed:boolean,idle:Point,aside:Point,progress:number}
type Bay={queue:Waiting[],left:PersonAt[],platform:Platform,center:Point,active:boolean,loaded:boolean,visit:number}
type PersonAt=Person & {point:Point,look:number}
type Rider=Person & {door:Door,from?:Bay}
type Motion={
  actor:Person
  path:Foot[]
  leg:number
  exit:boolean
  bay:Bay
  waiting?:Waiting
  previous?:Rider
  frame:Section
  door:Door
  pos:Foot
  committed:boolean
  back:boolean
}
type Lane={rider?:Rider,motion?:Motion,delay:number,served?:Bay}
type Car={lanes:Lane[],layout:Layout,last:number}
type Train={s:number,key:string,doors:number,doorSide:number,speed:number,flip?:boolean,until?:number,open?:boolean}
type Submit=(id:number,p:Point,yaw:number,speed:number,aboard:boolean,hand:number,grip:number,sill?:Sill)=>void
const gap=(p:Foot,q:Foot)=>Math.hypot(p.x-q.x,p.z-q.z)
const face=(a:Foot,b:Foot)=>Math.atan2(a.x-b.x,a.z-b.z)
const person=(id:number,yaw:number):Person=>({id,yaw,speed:0,hand:0,grip:0})

// Same YXZ chord transform as Fleet. Keep feet at the actual saloon deck,
// including the vertical change between opposite ends of a sloping section.
function world(part:Section,p:Foot,height=.36):Point {
  const c=Math.cos(part.yaw),s=Math.sin(part.yaw)
  const h=Math.cos(part.pitch),v=Math.sin(part.pitch),z=p.z*h+height*v
  return {x:part.x+c*p.x+s*z,z:part.z-s*p.x+c*z,y:part.y+height*h-p.z*v}
}
function local(part:Section,p:Point):Foot {
  const c=Math.cos(part.yaw),s=Math.sin(part.yaw),x=p.x-part.x,z=p.z-part.z
  return {x:c*x-s*z,z:(s*x+c*z-.36*Math.sin(part.pitch))/Math.cos(part.pitch)}
}
function deckHeight(layout:Layout,d:Door,p:Foot){
  if(layout===x34)return shortFloor(d.section,p.x,p.z)
  return layout===valmet?floorHeight(d.section,p.x,p.z):.36
}
function opening(layout:Layout,d:Door){
  return d.z-layout.centres[d.section]
}
function berth(layout:Layout,d:Door){
  if(layout===x34)return {x:short.aisle(d.z,0,0,.32).x,z:opening(layout,d),hand:0}
  if(layout===valmet)return {x:.17,z:opening(layout,d),hand:0}
  // Face the window with one shoulder in line with a stanchion. On end
  // sections favour the articulation over the adjacent bank of seats.
  const sign=d.section===0?1:d.section===layout.lengths.length-1?-1:d.side
  return {x:standX*d.side,z:opening(layout,d)+sign*(d.width/2+.065-shoulder),hand:sign*d.side}
}
function turn(a:Person,yaw:number,dt:number){
  a.yaw+=clamp(angle(a.yaw,yaw),-4.1*dt,4.1*dt)
}
function boardPath(layout:Layout,d:Door,end:Foot):Foot[]{
  const z=opening(layout,d)
  return [berth(layout,d),{x:d.side*.51,z},{x:d.side*1.86,z},end]
}
function departPath(layout:Layout,from:Door,to:Door,end:Foot){
  const path=boardPath(layout,to,end)
  if(from.side!==to.side){
    path.shift()
    path.unshift(berth(layout,from),{x:0,z:opening(layout,from)},{x:0,z:opening(layout,to)})
  }
  return path
}

export function createExchange(routes:Routes,platforms:Platform[],ground:Ground,random:(id:number)=>number){
  const bays:Bay[]=[],cars=new Map<string,Car>()
  for(const platform of platforms){
    const route=routes[platform.track],stop=route?.stops.find(s=>s.code===platform.code)
    if(!stop||!platform.code)continue
    bays.push({platform,center:route.pose(stop.s),active:false,loaded:false,visit:0,queue:[],left:[]})
  }
  let frame=0,serial=0
  function reset(){
    for(const bay of bays){bay.queue.length=0;bay.left.length=0;bay.loaded=false;bay.visit=0}
    cars.clear();serial=0
  }
  function begin(focus:Point,density:number,preferred:Layout=x54){
    frame++
    for(const [key,car] of cars)if(frame-car.last>1)cars.delete(key)
    for(const [i,bay] of bays.entries()){
      const {platform:p,queue,left}=bay
      bay.active=false
      if(gap(bay.center,focus)>155){
        if(bay.loaded){
          queue.length=left.length=0
          bay.loaded=false
          bay.visit++
        }
        continue
      }
      if(bay.loaded)continue
      bay.loaded=true
      const route=routes[p.track],stop=route.stops.find(s=>s.code===p.code)
      if(!stop)continue
      const singleEnded=p.side===1&&route.line!=='12'
      const queueLayout=singleEnded&&preferred===x34?x34:
        p.end-p.start<34||singleEnded&&preferred===valmet?valmet:x54
      const parts=queueLayout===x34?x34Sections(route,stop.s):queueLayout===valmet?valmetSections(route,stop.s):route.sections(stop.s,queueLayout.lengths)
      for(const [j,d] of queueLayout.doors.filter(d=>d.side===p.side).entries()){
        const id=510000+i*100+j+bay.visit%20*5
        if(random(id+983)>density&&!(density>.5&&(j===1||j===3)))continue
        const part=parts[d.section]
        const z=opening(queueLayout,d),side=d.side
        if(queueLayout===valmet||queueLayout===x34){
          // Keep the end queues off the tapered ends of short platforms.
          // Double-door alighters need the negative-Z side of the opening.
          const offset=queueLayout===x34?(j===4?-1.06:1.06):(j<2?.78:-.78)
          const idle=platformPoint(part,{x:2.11,z:z+offset},bay)
          if(idle)queue.push({...person(id,part.yaw+1.12),home:idle,idle,aside:idle,progress:0,claimed:false})
          continue
        }
        const home=world(part,{x:side*(2.14+.38*random(id)),z:z+side*(1.12+.26*random(id+1))})
        const deck=ground.surface(home.x,home.z,home.y)
        if(deck.object!==p||deck.blocked)continue
        const idle=platformPoint(part,{x:side*(2.08+.31*random(id)),z:z+side*.78},bay)??deck
        queue.push({...person(id,part.yaw+side*1.12),home:idle,idle,aside:deck,progress:0,claimed:false})
      }
    }
  }
  function platformPoint(part:Section,p:Foot,bay:Bay){
    const point=world(part,p),deck=ground.surface(point.x,point.z,point.y)
    return deck.object===bay.platform&&!deck.blocked?deck:undefined
  }
  function step(m:Motion,part:Section,layout:Layout,dt:number,open:boolean,submit:Submit){
    const {actor:a,door:d,pos,path,bay}=m
    // A closing request can arrive mid-step. Only finish a committed step
    // over the sill. Anyone still on the approach returns to their own side.
    if(!open&&!m.committed&&!m.back){
      m.back=true
      m.leg--
    }
    if(m.exit?m.committed:m.back)part=m.frame
    const final=m.back?0:path.length-1
    const pace=1.2+.22*random(a.id+41)
    const stopping=m.leg===final?Math.max(.24,Math.sqrt(5*gap(pos,path[final]))):pace
    let remaining=dt*Math.min(pace,stopping,a.speed+4.8*dt),travel=0
    while(remaining>0&&path[m.leg]){
      const target=path[m.leg],distance=gap(pos,target),move=Math.min(distance,remaining)
      if(distance>.001)turn(a,part.yaw+face(pos,target),move/1.3)
      const t=distance?move/distance:1
      pos.x=mix(pos.x,target.x,t);pos.z=mix(pos.z,target.z,t)
      remaining-=move;travel+=move
      if(distance<=move)m.leg+=m.back?-1:1
      if(!m.back&&(m.exit?pos.x*d.side>=1.26:pos.x*d.side<=1.26))m.committed=true
    }
    const height=deckHeight(layout,d,pos)
    const p=world(part,pos,height),out=pos.x*d.side,deck=out>1.17?platformPoint(part,pos,bay):undefined
    let sill:Sill|undefined
    if(out>.74&&out<1.86){
      const edge=deck??platformPoint(part,{x:d.side*1.72,z:pos.z},bay)
      if(edge){
        const delta=a.yaw-part.yaw
        sill={out,drop:edge.y-p.y,dx:d.side*Math.cos(delta),dz:d.side*Math.sin(delta)}
        p.y+=sill.drop*ramp(out)
      }
    }else if(deck)p.y=deck.y
    if(layout===valmet&&d.section!==1&&out<1.32){
      const delta=a.yaw-part.yaw
      sill??={out,drop:0,dx:Math.cos(delta),dz:Math.sin(delta)}
      sill.steps={section:d.section,z:pos.z}
    }
    if(dt)a.speed=travel/dt
    if(dt)a.grip=Math.max(0,a.grip-dt*6)
    if(path[m.leg]){
      submit(a.id,p,a.yaw,a.speed,!deck||out<1.405,a.hand,a.grip,sill)
      return
    }
    if(m.exit&&!m.back){
      const look=a.yaw+d.side*(.54+.7*random(a.id+33))
      bay.left.push({...a,speed:0,point:p,look})
    }
    else if(m.waiting&&m.back){m.waiting.claimed=false;m.waiting.speed=0}
    else {
      submit(a.id,p,a.yaw,a.speed,true,a.hand,a.grip)
      const {id,yaw}=a
      return {...person(id,yaw),door:m.back&&m.previous?m.previous.door:d,
        from:m.back?m.previous?.from:bay}
    }
  }
  function vehicle(uid:string,t:Train,parts:Section[],layout:Layout,dt:number,submit:Submit){
    const station=Math.abs(t.speed)<.01&&routes[t.key].stops.find(s=>Math.abs(t.s-s.s)<4.5)
    const doorSide=station&&t.doors===0?station.side:t.doorSide
    if(doorSide!==1&&doorSide!==-1)return
    const side=t.flip?-doorSide:doorSide
    const entries=layout.doors.filter(d=>d.side===side)
    if(!entries.length)return
    let car=cars.get(uid)
    if(!car||car.layout!==layout){
      const lanes=entries.map((door,i):Lane=>{
        const id=600000+serial++,part=parts[door.section]
        const rider=layout!==valmet&&door.width>1&&door.section!==Math.floor(layout.lengths.length/2)?{...person(id,part.yaw-side*Math.PI/2),door,grip:layout===x34?0:1,hand:berth(layout,door).hand}:undefined
        return {rider,delay:0}
      })
      car={lanes,last:frame,layout}
      cars.set(uid,car)
    }
    car.last=frame
    const bay=station&&station.side===t.doorSide?bays.find(b=>b.platform.code===station.code):undefined
    if(bay&&t.doors>.08)bay.active=true
    const open=!!bay&&t.doors>=.93&&t.open!==false
    // Do not invite a queue forward until all the alighters clear the sill.
    const yielding=car.lanes.some(l=>l.motion?.exit&&!l.motion.committed||
      l.rider&&l.rider.from!==bay&&l.delay<1.25)
    for(const [i,d] of entries.entries()){
      const lane=car.lanes[i],part=parts[d.section]
      if(!lane)continue
      if(!bay)lane.served=undefined
      if(open&&!lane.motion)lane.delay+=dt
      else lane.delay=0
      const rider=lane.rider,z=opening(layout,d)
      if(open&&bay&&!lane.motion&&lane.served!==bay&&rider?.from!==bay&&lane.delay>.19+random(i+92)*.55&&
        (t.until===undefined||t.until>4.95)){
        const end={x:side*2.35,z:z-side*1.67}
        const landing=platformPoint(part,end,bay)
        const edge=platformPoint(part,{x:side*1.77,z},bay)
        if(rider&&landing&&edge&&
           !bay.left.some(a=>gap(a.point,landing)<.82)&&
           !bay.queue.some(a=>!a.claimed&&(gap(a.home,landing)<.85||gap(a.home,edge)<.88))){
          const path=departPath(layout,rider.door,d,end)
          lane.motion={frame:part,actor:rider,previous:rider,exit:true,path,bay,door:d,pos:{...path[0]},leg:1,committed:false,back:false}
          lane.rider=undefined
        }else if(!rider&&edge&&!yielding){
          const waiting=bay.queue.find(a=>!a.claimed&&gap(a.home,edge)<2.45)
          if(!waiting)lane.served=bay
          if(waiting){
            waiting.claimed=true
            const path=boardPath(layout,d,local(part,waiting.home)).reverse()
            lane.motion={frame:part,actor:waiting,waiting,exit:false,path,bay,door:d,pos:{...path[0]},leg:1,committed:false,back:false}
          }
        }
      }
      const m=lane.motion
      if(m){
        const result=step(m,part,layout,dt,open&&m.bay===bay,submit)
        if(!m.path[m.leg]){
          lane.motion=undefined
          lane.rider=result
          if(result&&!m.exit)lane.served=bay
        }
      }else if(rider){
        const spot=berth(layout,rider.door),yaw=part.yaw-rider.door.side*Math.PI/2
        rider.speed=0
        rider.hand=spot.hand
        turn(rider,yaw,dt)
        rider.grip=layout===valmet||layout===x34?0:clamp(rider.grip+(Math.abs(angle(rider.yaw,yaw))<.32?3:-4)*dt,0,1)
        const height=deckHeight(layout,d,spot)
        submit(rider.id,world(part,spot,height),rider.yaw,0,true,spot.hand,rider.grip)
      }
    }
  }
  function platform(submit:Submit,dt:number){
    for(const bay of bays){
      for(const a of bay.queue)if(!a.claimed){
        const prev=a.progress
        a.progress=clamp(prev+(bay.active?1.7:-.8)*dt,0,1)
        if(prev!==a.progress){
          const t=smooth(a.progress),{idle,aside}=a
          const x=mix(idle.x,aside.x,t),z=mix(idle.z,aside.z,t)
          const next=ground.surface(x,z,idle.y)
          if(next.object===bay.platform&&!next.blocked){
            a.speed=gap(next,a.home)/dt
            a.home=next
          }
        }else if(dt)a.speed=0
        submit(a.id,a.home,a.yaw,a.speed,false,0,0)
      }
      for(const a of bay.left){
        turn(a,a.look,dt*.35)
        submit(a.id,a.point,a.yaw,0,false,0,0)
      }
    }
  }
  return {reset,begin,vehicle,platform}
}
