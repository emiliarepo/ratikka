import {Group,ShapeUtils,Vector2} from 'three'
import {localSurface,type Ground,type Tile} from '../../core/spatial.js'
import {occupied} from '../../core/walls.js'
import {footprint} from '../access/footprint.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {connectHall,hallView} from '../west/registration.js'
import type {StreetPortal} from '../access/street-portal.js'
import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import {stationFrame,type Point,type Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {piers,plaza,cars,centre,depth,endPlan,foot,hall,head,opening,platform,rise,roof,run,transfer,type StreetFit} from './plan.js'
import {endView} from './view.js'

export function espoonlahtiRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000110')
  if(!station)throw Error('Missing Espoonlahti platform')
  return localRoom(station,espoonlahtiAccess(station,quality))
}

function localRoom(station:Station,room:ReturnType<typeof espoonlahtiAccess>){
  const {group,walk,dispose}=room
  const [x,,z]=station.platform[1]
  return {station:station.id,group,walk,dispose,residency:room.residency,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)room.update(seconds)
    }}
}

export function espoonlahtiAccess(station:Station,quality:'light'|'high',fits:readonly StreetFit[]=[],defer=false){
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
    const view=hallView(station,defer,()=>endView(west,layout,quality))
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
        const [d,v]=door.local(u,w)
        if(Math.abs(y-door.height(d))>.2)continue
        if(Math.abs(d+3.5)<.24&&Math.abs(v)>door.halfWidth-.24&&Math.abs(v)<2.75)return
        if(d<-.24||d>3||Math.abs(v)>3)continue
        if(!door.open||Math.abs(v)>door.halfWidth-.24)return
        if(d>=0)return door.height(d)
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
    const opened=[west,east].flatMap(end=>[end.layout.low,end.layout.high].filter(d=>d.open).map(door=>({door,end})))
    const streetMove:StreetPortal['streetMove']=(from,x,z)=>{
      for(const {door,end} of opened){
        const [d,v]=door.local(...end.plan(x,z))
        if(door.label==='A'&&d>=0&&(d>.32||Math.abs(v)<=1.26)){
          if(from[1]<door.y-.42&&from[1]>door.y-12&&piers.some(([a,b])=>Math.abs(a-d)<.6&&Math.abs(b-v)<.6))return false
          for(const floor of plaza){
            const y=floor.height(v)
            if(Math.abs(from[1]-y)>.28)continue
            if(insideFloor(floor,d,v))return y
            // At the toe the ground is close enough to step through a rail.
            if(floor===plaza[1]&&v> -14&&v<4){
              const [a,b]=door.local(...end.plan(from[0],from[2]))
              if(insideFloor(floor,a,b))return false
            }
          }
        }
        const y=door.height(d)
        if(Math.abs(from[1]-y)>.2)continue
        if(Math.abs(d)<.3&&Math.abs(v)>door.halfWidth-.24&&Math.abs(v)<2.6)return false
        if(d>=-1e-6&&d<=3&&Math.abs(v)<=door.halfWidth-.24)return y
      }
    }
    const streetSurface:StreetPortal['streetSurface']=(x,z,h)=>{
      const y=streetMove([x,h,z],x,z)
      if(typeof y==='number')return {x,y,z,blocked:false,kind:'metro-access'}
    }
    return opened.map(({door,end})=>{
      const {point,outward,halfWidth,label,entrance,streetName}=door
      const [u,w]=door.at(2.8)
      return {station:station.id,label,entrance,streetName,surfaceKey,roomName:name,group,
        contact:walk.contact,contains,update,dispose,threshold:{point,outward,halfWidth},
        facadeHalfWidth:label==='A'?32:undefined,streetStart:end.world(u,door.height(2.8),w),streetStartBearing:outward+Math.PI,
        terrainCut:()=>'',streetSurface,streetMove}
    })
  }
  function update(seconds:number){west.view.update(seconds);east.view.update(seconds)}
  function dispose(){
    group.removeFromParent()
    west.view.dispose()
    east.view.dispose()
    for(const lift of lifts)lift.dispose()
  }
  function residency(eye:{x:number;z:number},seconds:number){
    west.view.residency?.(eye,seconds)
    east.view.residency?.(eye,seconds)
  }
  return {group,walk,opening,west,east,portals,residency,update,dispose}
}

const mall='-85_11',owner='bw972283013'

// A is on the Solmutori deck. The packed ground below it is on another level.
const approaches:StreetFit[]=[
  {entrance:'n9620280842',point:[-16087.213,20,2339.537],outward:-2.31536,halfWidth:1.5,clearApron:3},
  {entrance:'n9610710878',point:[-16078.275,12.87,2250.828],outward:.826,halfWidth:1.5,clearApron:3},
  {entrance:'n9620280839',point:[-16299.807,22.37,2172.881],outward:-1.827,halfWidth:1.5,clearApron:3},
  {entrance:'n9610710880',point:[-16195.54,12.27,2123.469],outward:.826,halfWidth:1.5,clearApron:3},
]

export async function espoonlahtiTerrainRoom(stations:readonly Station[],quality:'light'|'high',
  city:{ground:Ground;reader:{read(key:string):Promise<Tile>}},defer=false){
  const station=stations.find(s=>s.id==='2000110')
  if(!station)throw Error('Missing Espoonlahti platform')
  const tiles=await Promise.all([mall,'-84_11'].map(key=>city.reader.read(key))).catch(()=>undefined)
  if(!tiles)return {room:espoonlahtiRoom(stations,quality)}
  const upper=await city.reader.read('-84_12').catch(()=>undefined)
  if(upper)tiles.push(upper)
  const fits:StreetFit[]=[],cuts:ReturnType<typeof footprint>[]=[]
  const prisms:{vertices:[number,number][];y:[number,number]}[]=[]
  for(const approach of approaches){
    const {point:[x,y,z],outward}=approach
    const tile=tiles.find(t=>t.x<=x&&x<t.x+192&&t.z<=z&&z<t.z+192)
    if(!tile)continue
    const s=Math.sin(outward),c=Math.cos(outward)
    const at=(d:number,v:number):[number,number]=>[x+s*d+c*v,z-c*d+s*v]
    const strip=(a:number,b:number,w:number)=>[at(a,-w),at(a,w),at(b,w),at(b,-w)]
    if(approach.entrance==='n9620280842'){
      const join=at(25.5,14)
      if(!occupied(tile,x,z)||occupied(tile,...at(2,0))||occupied(tile,...join)||
        Math.abs(localSurface(tile,...join).y-plaza[1].height(-14))>.25)continue
      fits.push(approach)
      prisms.push({vertices:strip(-1,1,1.51),y:[y-.3,y+2.6]})
      continue
    }
    const pavementY=localSurface(tile,...at(3,0)).y
    if(!(Math.abs(pavementY-y)<1.5)||!occupied(tile,x,z))continue
    let clear=true
    for(let i=1;i<=6;i++)for(let j=-5;j<=5;j++){
      const p=at(i/2,j/4),ground=localSurface(tile,...p)
      if(occupied(tile,...p)||ground.id===255||Math.abs(ground.y-y-(pavementY-y)*i/6)>.38)clear=false
    }
    if(!clear)continue
    fits.push({...approach,pavementY})
    prisms.push({vertices:strip(-1,1,1.51),y:[y-.3,y+2.6]})
    cuts.push(footprint([strip(-.1,3,1.5)],y-1,y+2))
  }
  const fitTile=(tile:Tile)=>cutStreetShell(tile,{tile:mall,owner,sourceFaces:127,
    sourceSha256:'36f87909dd452ecd0284f49a695020ce388e04ce9f52f44b12575c149fd0501d',prisms})
  if(!fits.length||!await fitTile(tiles[0]).catch(()=>undefined))return {room:espoonlahtiRoom(stations,quality)}
  const room=espoonlahtiAccess(station,quality,fits,defer)
  for(const {layout,world} of [room.west,room.east]){
    for(const {plan,y} of layout.floors){
      if(y===platform)continue
      const rim=plan.map(([u,v]):[number,number]=>{
        const [x,,z]=world(u,y,v)
        return [x,z]
      })
      const faces=ShapeUtils.triangulateShape(rim.map(p=>new Vector2(...p)),[])
      cuts.push(footprint(faces.map(face=>face.map(i=>rim[i])),y-1,Math.max(hall,y)+roof))
    }
  }
  const terrainCut=(x?:number,z?:number,size?:number)=>cuts.map(c=>c.terrain(x,z,size)).join('')
  return {fit:{fitTile,terrainCut},room:{...localRoom(station,room),streetSight:([,y]:Point)=>y>10,
    ...connectHall(station,city.ground,room.portals('15-0'),room.dispose,
      label=>(label==='A'||label==='B'?room.east:room.west).world(-3,platform,3))}}
}
