import {Group} from 'three'
import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {cars,centre,depth,endPlan,foot,hall,head,opening,platform,rise,run,square,transfer} from './plan.js'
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

export function espoonlahtiAccess(station:Station,quality:'light'|'high'){
  if(station.id!=='2000110'||station.platform.some(p=>Math.abs(p[1]-platform)>.01))
    throw Error('Expected Espoonlahti design island')
  const group=new Group()
  const lifts:ReturnType<typeof orientedLift>[]=[]
  function end(west:boolean){
    const [a,b,c,d]=station.platform
    const [l,r]=west?[a,d]:[c,b]
    const x0=(l[0]+r[0])/2,z0=(l[2]+r[2])/2,span=Math.hypot(r[0]-l[0],r[2]-l[2])
    const dx=(r[2]-l[2])/span,dz=(l[0]-r[0])/span,s=west?1:-1
    function world(u:number,y:number,w:number):Point{return [x0+dx*u-dz*w*s,y,z0+dz*u+dx*w*s]}
    function plan(x:number,z:number):[number,number]{
      return [(x-x0)*dx+(z-z0)*dz,((z-z0)*dx-(x-x0)*dz)*s]
    }
    const {lift,floors}=endPlan(west)
    const view=endView(west,floors,lift,quality)
    view.group.rotation.y=Math.atan2(-dz,dx)
    view.group.position.set(x0,0,z0)
    group.add(view.group)
    function car(u:number,w:number,local=false){
      const [x,,z]=world(u,0,w)
      const cabin=orientedLift({cx:0,cz:0,width:1.04,depth,door:.75,upperSide:1,
        levels:local?[square,hall]:[hall,platform],travel:local?5:13,atBottom:true,glazed:true,
        name:'Espoonlahti · Hissi',cab:'Hissikori',hint:local?'Espoonlahdentori':west?'C–F':'A–B',
        destinations:local?['2 · Espoonlahdentori','1 · Lippulaiva']:['1 · Lippulaiva','M · Metro']},
        [x,z],local?[dz,-dx]:[dx,dz])
      lifts.push(cabin)
      group.add(cabin.group)
    }
    for(const w of cars)car(lift,w)
    if(west)car(transfer.u,transfer.w,true)
    function belt(u:number,w:number,y:number){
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
      for(const f of floors)if(Math.abs(y-f.y)<.15&&insideFloor(f,u,w))return f.y
    }
    function contains([x,,z]:Point){
      const [u,w]=plan(x,z)
      return u>=-.75&&u<(west?73:60)&&w>(west?-35:-5)&&w<5.4
    }
    return {world,plan,belt,floor,contains,view,lift}
  }
  const west=end(true),east=end(false)
  const contains=(p:Point)=>west.contains(p)||east.contains(p)
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,'Espoonlahti · Esboviken',
    (from,x,z)=>west.floor(...west.plan(x,z),from[1])??east.floor(...east.plan(x,z),from[1]),
    ([x,y,z])=>west.belt(...west.plan(x,z),y)??east.belt(...east.plan(x,z),y))}
  return {group,walk,opening,west,east,
    update(seconds:number){west.view.update(seconds);east.view.update(seconds)},
    dispose(){
      group.removeFromParent()
      west.view.dispose()
      east.view.dispose()
      for(const lift of lifts)lift.dispose()
    }}
}
