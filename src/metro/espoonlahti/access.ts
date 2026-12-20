import {Group} from 'three'
import type {StreetPortal} from '../access/street-portal.js'
import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import {stationFrame,type Point,type Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {cars,centre,depth,endPlan,foot,hall,head,opening,platform,rise,run,transfer,type StreetFit} from './plan.js'
import {endView} from './view.js'

export function espoonlahtiRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000110')
  if(!station)throw Error('Missing Espoonlahti platform')
  const room=espoonlahtiAccess(station,quality)
  const {group,walk,dispose}=room
  const [x,,z]=station.platform[1]
  return {station:station.id,group,walk,dispose,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)room.update(seconds)
    }}
}

export function espoonlahtiAccess(station:Station,quality:'light'|'high',fits:readonly StreetFit[]=[]){
  if(station.id!=='2000110'||station.platform.some(p=>Math.abs(p[1]-platform)>.01))
    throw Error('Expected Espoonlahti design island')
  const group=new Group()
  const lifts:ReturnType<typeof orientedLift>[]=[]
  const frame=stationFrame(station)
  function end(west:boolean){
    const [a,b,c,d]=station.platform
    const [l,r]=west?[a,d]:[c,b]
    const x0=(l[0]+r[0])/2,z0=(l[2]+r[2])/2,span=Math.hypot(r[0]-l[0],r[2]-l[2])
    const dx=(r[2]-l[2])/span,dz=(l[0]-r[0])/span,s=west?1:-1
    function world(u:number,y:number,w:number):Point{return [x0+dx*u-dz*w*s,y,z0+dz*u+dx*w*s]}
    function plan(x:number,z:number):[number,number]{
      return [(x-x0)*dx+(z-z0)*dz,((z-z0)*dx-(x-x0)*dz)*s]
    }
    // Both halves of the mall meet on the same cross-section despite the skewed island.
    function seam(offset:number){
      const [x,,z]=frame.world([frame.length/2,0,offset])
      return plan(x,z)
    }
    const layout=endPlan(west,seam(8),seam(13),plan,world,fits)
    const {lift,floors,low,high,bank}=layout
    const view=endView(west,layout,quality)
    view.group.rotation.y=Math.atan2(-dz,dx)
    view.group.position.set(x0,0,z0)
    group.add(view.group)
    function car(u:number,w:number,local=false){
      const [x,,z]=world(u,0,w)
      const cabin=orientedLift({cx:0,cz:0,width:1.04,depth,door:.75,upperSide:1,
        levels:local?[high.y,hall]:[hall,platform],travel:local?5:13,atBottom:true,glazed:true,
        name:'Espoonlahti · Hissi',cab:'Hissikori',hint:local?high.label+' · Lippulaiva 1 ↔ '+high.streetName+' 2':'Metro M ↔ Lippulaiva 1',
        destinations:local?['2 · '+high.label+' '+high.streetName,'1 · Change for Metro M']:['1 · Lippulaiva','M · Metro']},
        [x,z],local&&west?[dz,-dx]:[dx,dz])
      lifts.push(cabin)
      group.add(cabin.group)
    }
    for(const w of cars)car(lift,w)
    if(west)car(transfer.u,transfer.w,true)
    else car(84,10,true)
    function belt(u:number,w:number,y:number){
      const d=(u-bank.u)*bank.du+(w-bank.w)*bank.dw+bank.run
      const v=((w-bank.w)*bank.du-(u-bank.u)*bank.dw)*s
      const first=west?-1.8:-.9
      const index=Math.round((v-first)/1.8)
      if(d>=0&&d<=bank.run&&index>=0&&index<bank.lanes&&Math.abs(v-first-index*1.8)<.4){
        const height=hall+escalatorHeight(d,bank.run,high.y-hall)
        if(Math.abs(y-height)<.18){
          const speed=(index===0?-1:1)*escalatorSpeed(bank.run,high.y-hall)
          return {height,x:(dx*bank.du-dz*s*bank.dw)*speed,z:(dz*bank.du+dx*s*bank.dw)*speed}
        }
      }
      if(u<foot||u>head)return
      const lane=s*(w-centre)
      const height=platform+escalatorHeight(u-foot,run,rise)
      if(Math.abs(y-height)>.18||![-1.8,0,1.8].some(v=>Math.abs(lane-v)<.4))return
      const speed=(lane<-.9?-1:1)*escalatorSpeed(run,rise)
      return {height,x:dx*speed,z:dz*speed}
    }
    function floor(u:number,w:number,y:number){
      if(u<0&&u>=-1&&Math.abs(y-platform)<.15&&w> -4.56&&w<4.96)return platform
      const moving=belt(u,w,y)
      if(moving)return moving.height
      for(const door of [low,high]){
        if(Math.abs(y-door.y)>.2)continue
        const [d,v]=door.local(u,w)
        if(Math.abs(d+3.5)<.24&&Math.abs(v)>door.halfWidth-.24&&Math.abs(v)<2.75)return
        if(d<-.24||d>3||Math.abs(v)>3)continue
        if(!door.open||Math.abs(v)>door.halfWidth-.24)return
        if(d>=0)return door.y
      }
      for(const f of floors){
        const h=f.height?.(w)??f.y
        if(Math.abs(y-h)<.15&&insideFloor(f,u,w))return h
      }
    }
    function contains([x,y,z]:Point){
      const [u,w]=plan(x,z)
      return floor(u,w,y)!==undefined
    }
    return {world,plan,belt,floor,contains,view,lift,layout}
  }
  const west=end(true),east=end(false)
  const contains=(p:Point)=>west.contains(p)||east.contains(p)||lifts.some(l=>l.contains(p))
  const name='Espoonlahti · Esboviken'
  const contact=hallContact(lifts,contains,name,
    (from,x,z)=>west.floor(...west.plan(x,z),from[1])??east.floor(...east.plan(x,z),from[1]),
    ([x,y,z])=>west.belt(...west.plan(x,z),y)??east.belt(...east.plan(x,z),y))
  const walk:MappedStationWalk={contains,contact:{...contact,interaction(p,apply){
    const cue=contact.interaction!(p,apply)
    if(cue?.hint!==name)return cue
    for(const end of [west,east]){
      const {low,high}=end.layout
      const [u,w]=end.plan(p[0],p[2])
      for(const door of [low,high]){
        const [d,v]=door.local(u,w)
        if(Math.abs(p[1]-door.y)<.2&&Math.abs(d)<4&&Math.abs(v)<3)
          return {hint:door.label+' · '+door.streetName+(door.open?'':' · Street closed')+
            (door===high?' · Return by lift to 1 and change for Metro M':' · Follow the blue line to Metro M')}
      }
      if(p[1]===high.y)return {hint:high.label+' · '+high.streetName+' · Take the lift to 1 and change for Metro M'}
      if(w>12&&u>0&&p[1]>12)return {hint:low.label+' · '+low.streetName+' · Return to the hall for Metro M'}
    }
    const [eu,ew]=east.plan(p[0],p[2])
    if(eu>58&&ew>3&&p[1]===hall)return {hint:'A · Lift beside the escalators to Solmutori 2 · Return to 1 for Metro M'}
    if(p[1]!==hall)return cue
    const [u,w]=west.plan(p[0],p[2])
    if(u>56&&w< -8)
      return {hint:'C · Lift to 2 at the end of the blue line · Follow it back for Metro M'}
    if(u>30&&w>= -8)
      return {hint:'C · Follow blue past the escalators for 2 · D toward Espoonlahdenkatu'}
    return {hint:'A · Solmutori 2 · B · Espoonlahdenkatu · Follow the mall to the west hall for C'}
  }}}
  function portals(surfaceKey:string):StreetPortal[]{
    return [west,east].flatMap(end=>[end.layout.low,end.layout.high].filter(d=>d.open).map(door=>{
      const {point,outward,halfWidth,label,entrance,streetName,y}=door
      const [u,w]=door.at(2.8)
      function pavement(x:number,z:number,h:number){
        const [d,v]=door.local(...end.plan(x,z))
        if(Math.abs(h-y)<.15&&d>=-1e-6&&d<=3&&Math.abs(v)<=halfWidth-.24)return y
      }
      return {station:station.id,label,entrance,streetName,surfaceKey,roomName:name,group,
        contact:walk.contact,contains,update,dispose,threshold:{point,outward,halfWidth},
        streetStart:end.world(u,y,w),streetStartBearing:outward+Math.PI,terrainCut:()=>'',
        streetSurface(x:number,z:number,h:number){
          if(pavement(x,z,h)!==undefined)return {x,y,z,blocked:false,kind:'metro-access' as const}
        },
        streetMove(from:Point,x:number,z:number){
          const [d,v]=door.local(...end.plan(x,z))
          if(Math.abs(from[1]-y)<.2&&Math.abs(d)<.3&&Math.abs(v)>halfWidth-.24&&Math.abs(v)<2.6)return false
          return pavement(x,z,from[1])
        }}
    }))
  }
  function update(seconds:number){west.view.update(seconds);east.view.update(seconds)}
  function dispose(){
    group.removeFromParent()
    west.view.dispose()
    east.view.dispose()
    for(const lift of lifts)lift.dispose()
  }
  return {group,walk,opening,west,east,portals,update,dispose}
}
