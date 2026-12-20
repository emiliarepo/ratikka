import {Group} from 'three'
import type {StreetPortal} from '../access/street-portal.js'
import {inclinedLift,inclineCarEnd} from '../access/inclined-lift.js'
import {orientedLift} from '../access/lift-car.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {soukkaOpenings as openings,soukkaPlan} from './plan.js'
import {soukkaView} from './view.js'

export function soukkaAccess(station:Station,quality:'light'|'high'){
  return buildAccess(station,quality,false)
}

export function soukkaRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000109')
  if(!station)throw Error('Missing Soukka platform')
  const room=buildAccess(station,quality,true)
  const {group,walk,dispose}=room
  const [x,,z]=station.platform[1]
  return {station:station.id,group,walk,dispose,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)room.update(seconds)
    }}
}

function buildAccess(station:Station,quality:'light'|'high',closed:boolean){
  const plan=soukkaPlan(station)
  const {west,east,long,M,V,A,B,C,run,flights,stairs,floors,doors,pavement}=plan
  const group=new Group(),finish=soukkaView(group,plan,closed)
  const lifts:ReturnType<typeof orientedLift>[]=[]
  function addLift(axis:typeof west,u:number,v:number,levels:[number,number],destinations:[string,string],
    direction:[number,number],sameSide:boolean){
    const [x,,z]=axis.world(u,0,v)
    const car=orientedLift({cx:0,cz:0,width:1.1,depth:1.1,door:.72,upperSide:1,levels,
      travel:Math.max(6,(levels[0]-levels[1])/2),sameSide,glazed:true,atBottom:true,
      name:'Soukka · '+destinations[0],cab:'Hissikori',hint:'Soukka · Hissi',destinations},[x,z],direction)
    lifts.push(car)
    group.add(car.group)
  }
  for(const v of [1.8,4])addLift(west,11.4,v,[V,M],['V · C','M · Metro'],[west.dx,west.dz],false)
  for(const u of [9.3,11.5,13.7,15.9])addLift(east,u,0,[A,M],['A · Soukantori','M · Metro'],[east.dz,-east.dx],false)
  for(const u of [3.1,5.3])addLift(east,u,-10.7,[A,B],['A · Soukantori','B · Soukantie'],[-east.dz,east.dx],true)
  const inclines=[3.9,6.05].map(v=>{
    const car=inclinedLift({toe:long.world(inclineCarEnd,V,v),head:long.world(run-inclineCarEnd,C,v),
      first:1,glazedDoors:true,name:'Soukka · C',hint:'Soukka · C',upper:'C · Yläkartanontie',lower:'V · Metro'}).create()
    group.add(car.group)
    return car
  })
  const banks=flights.map(({axis,start,run,rise,low,centre})=>{
    const bank=createEscalator({run,rise,width:5.4,lanes:3,quality,skirt:'metal'})
    bank.group.position.set(...axis.world(start,low,centre-.9))
    bank.group.rotation.y=Math.atan2(-axis.dz,axis.dx)
    group.add(bank.group)
    return bank
  })
  function belt(x:number,y:number,z:number){
    for(const {axis,start,run,rise,low,centre} of flights){
      const [u,v]=axis.local(x,z),d=u-start,lane=Math.round((v-centre)/1.8)
      if(d<0||d>run||Math.abs(lane)>1||Math.abs(v-centre-lane*1.8)>.42)continue
      const height=low+escalatorHeight(d,run,rise)
      if(Math.abs(height-y)>.18)continue
      const speed=(lane<0?-1:1)*escalatorSpeed(run,rise)
      return {height,x:axis.dx*speed,z:axis.dz*speed}
    }
  }
  function atDoor(x:number,y:number,z:number,reach:number){
    return closed&&doors.some(({point,approach,halfWidth})=>{
      const [d,v]=approach.local(x,z)
      return Math.abs(y-point[1])<.15&&Math.abs(v)<halfWidth&&d>=-reach
    })
  }
  function floor(p:Point,x:number,z:number){
    for(const car of inclines){
      const y=car.contact.floor(p,x,z)
      if(y!==undefined)return y
    }
    const y=p[1],step=belt(x,y,z)
    if(step)return step.height
    for(const {axis,low,rise,run} of stairs){
      const [u,v]=axis.local(x,z),h=low+rise*u/run
      if(u>=0&&u<=run&&Math.abs(v)<.95&&Math.abs(h-y)<.2)return h
    }
    if(atDoor(x,y,z,.24))return
    for(const {axis,floor} of floors){
      if(Math.abs(y-floor.y)<.15&&insideFloor(floor,...axis.local(x,z)))return floor.y
    }
    if(!closed)return pavement(x,z,y)
  }
  function contains(p:Point){
    if(Math.abs(p[1]-M)<.15){
      // Overlap the island beyond Journey's 55 cm end setback.
      for(const axis of [west,east]){
        const [u,v]=axis.local(p[0],p[2])
        const [a,b]=axis===west?openings.west:openings.east
        const z=axis===west?-v:v
        if(u>=-.8&&u<=0&&z>a+.24&&z<b-.24)return true
      }
    }
    return lifts.some(l=>l.contains(p))||inclines.some(l=>l.contains(p))||
      floor(p,p[0],p[2])!==undefined
  }
  const base=hallContact(lifts,contains,'Soukka · A, B, C',(p,x,z)=>{
    const y=floor(p,x,z)
    if(y!==undefined)return y
    for(const axis of [west,east]){
      const [u,v]=axis.local(x,z)
      if(u<=0&&u>=-6&&Math.abs(v)<6.8&&Math.abs(p[1]-M)<.15)return M
    }
  },([x,y,z])=>belt(x,y,z))
  const [left,right]=inclines.map(l=>l.contact)
  const walk:MappedStationWalk={contains,contact:{...base,
    obstructed:(p,q)=>base.obstructed(p,q)||inclines.some(l=>l.contact.obstructed(p,q)),
    interaction:(p,a)=>atDoor(...p,2)?{hint:'Street closed · Return to the platform via lift'}:
      left.interaction!(p,a)??right.interaction!(p,a)??base.interaction!(p,a),
    advanceCarrier(p,dt){
      const a=left.advanceCarrier!(p,dt),b=right.advanceCarrier!(p,dt)
      return a??b
    },
  }}
  const room={group,walk,openings,plan,
    update(seconds:number){for(const bank of banks)bank.update(seconds)},
    dispose(){
      group.removeFromParent()
      finish()
      for(const item of [...lifts,...inclines,...banks])item.dispose()
      group.clear()
    }}

  const streetSurface:StreetPortal['streetSurface']=(x,z,y)=>{
    const h=pavement(x,z,y)
    if(h!==undefined)return {x,y:h,z,blocked:false,kind:'metro-access'}
  }
  const streetMove:StreetPortal['streetMove']=(from,x,z)=>{
    for(const {approach,halfWidth,point} of doors){
      const [d,v]=approach.local(x,z)
      if(Math.abs(from[1]-point[1])<.35&&Math.abs(d)<.3&&Math.abs(v)>halfWidth-.24&&Math.abs(v)<3)return false
    }
    return pavement(x,z,from[1])
  }
  function portals(surfaceKey:string):StreetPortal[]{
    return doors.map(({label,entrance,streetName,point,approach,halfWidth,at,length})=>{
      const outward=Math.atan2(approach.dx,-approach.dz)
      return {station:station.id,label,entrance,streetName,surfaceKey,roomName:'Soukka',group,
        contact:walk.contact,contains,update:room.update,dispose:room.dispose,streetSurface,streetMove,
        threshold:{point,outward,halfWidth},streetStart:at(length),streetStartBearing:outward+Math.PI,
        terrainCut:()=>''}
    })
  }
  return {...room,portals}
}
