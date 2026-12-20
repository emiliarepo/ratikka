import {Group} from 'three'
import {cellKey,type Ground,type StreetSurface,type Tile} from '../../core/spatial.js'
import type {WalkPose} from '../access/walk-surface.js'
import {registerHallDoors} from '../west/registration.js'
import {StreetPortals,type StreetPortal} from '../access/street-portal.js'
import {inclinedLift,inclineCarEnd} from '../access/inclined-lift.js'
import {glazedLeaf,orientedLift} from '../access/lift-car.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import {servedLift} from '../access/vertical-lift.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {soukkaOpenings as openings,fitSoukkaShells,soukkaFit,soukkaPlan,soukkaShells,soukkaTileKeys,type SoukkaPlan,type SoukkaShell} from './plan.js'
import {soukkaView} from './view.js'

export function soukkaAccess(station:Station,quality:'light'|'high',tiles:readonly Tile[]=[]){
  const plan=soukkaPlan(station)
  return buildAccess(station,quality,plan,soukkaFit(plan,tiles))
}

export async function prepareSoukka(station:Station,quality:'light'|'high',tiles:readonly Tile[],shells:readonly SoukkaShell[]){
  const plan=soukkaPlan(station),fitted:Tile[]=[]
  const ready=new WeakSet<Tile>()
  async function prepare(tile:Tile){
    if(ready.has(tile)||!soukkaTileKeys.some(k=>k===tile.key))return tile
    const result=await fitSoukkaShells(plan,tile,shells)
    ready.add(result)
    return result
  }
  try{
    for(const tile of tiles)fitted.push(await prepare(tile))
  }catch{
    return buildAccess(station,quality,plan,undefined)
  }
  const fit=soukkaFit(plan,fitted)
  return buildAccess(station,quality,plan,fit&&{...fit,fitTile:async tile=>fit.fitTile(await prepare(tile))})
}

export function soukkaRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000109')
  if(!station)throw Error('Missing Soukka platform')
  return localRoom(station,soukkaAccess(station,quality))
}

function localRoom(station:Station,room:ReturnType<typeof soukkaAccess>){
  const {group,walk,dispose}=room
  const [x,,z]=station.platform[1]
  return {station:station.id,group,walk,dispose,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)room.update(seconds)
    }}
}

export async function soukkaTerrainRoom(stations:readonly Station[],quality:'light'|'high',
  city?:{ground:Ground;reader:{read(key:string):Promise<Tile>}}){
  const station=stations.find(s=>s.id==='2000109')
  if(!station)throw Error('Missing Soukka platform')
  if(!city||!soukkaTileKeys.every(k=>city.ground.keys.has(k)))return soukkaRoom(stations,quality)
  const tiles=await Promise.all(soukkaTileKeys.map(k=>city.reader.read(k))).catch(()=>undefined)
  if(!tiles)return soukkaRoom(stations,quality)
  const room=await prepareSoukka(station,quality,tiles,soukkaShells)
  const local=localRoom(station,room)
  if(!room.fit)return local
  const {walk,fit,plan:{east,west,M,C,pavement:apron}}=room
  const streets=new StreetPortals(room.portals('15-0'),new Set([station.id]),new Set(['15-0']))
  const entrances=streets.doors.map(({entrance:id,label,threshold:{point:[x,y,z]}})=>
    ({id,label,x,y,z,landing:label==='C'?west.world(-2,M,2.9):east.world(-2,M,3)}))
  const original=station.entrances
  registerHallDoors(stations,station.id,entrances)
  const registered=station.entrances
  const {ground}=city,previous=ground.passageSurface,pavement=ground.passageContact
  let active=true
  const surface:StreetSurface={
    surface:(x,z,y)=>previous?.surface(x,z,y)??(active?streets.surface(x,z,y):undefined),
    canSave:p=>(!active||!streets.surface(p.x,p.z,p.y))&&(previous?.canSave?.(p)??true),
    advanceStreetLifts:(p,dt)=>previous?.advanceStreetLifts?.(p,dt),
  }
  const move:NonNullable<Ground['passageContact']>=(from,x,z)=>
    pavement?.(from,x,z)??(active?streets.pavement(from,x,z):undefined)
  ground.passageSurface=surface
  ground.passageContact=move
  // A fast approach can reach the sill before the outdoor tile has streamed in.
  const obstructed=walk.contact.obstructed
  walk.contact.obstructed=(from,to)=>obstructed(from,to)||
    apron(to[0],to[2],to[1])!==undefined&&!ground.tiles.has(cellKey(to[0],to[2]))
  return {...local,fit,points:streets.mapPoints([]),
    crossing(from:Point,to:WalkPose,inward:boolean){
      const door=streets.crossing(from,to,inward,station.id)
      return door&&entrances.find(e=>e.id===door.entrance)
    },
    streetSight:([,y]:Point)=>y>C-2,
    dispose(){
      active=false
      if(station.entrances===registered)station.entrances=original
      if(ground.passageSurface===surface)ground.passageSurface=previous
      if(ground.passageContact===move)ground.passageContact=pavement
      room.dispose()
    }}
}

function buildAccess(station:Station,quality:'light'|'high',plan:SoukkaPlan,fit:ReturnType<typeof soukkaFit>){
  const closed=!fit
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
  for(const u of [9.3,11.5,13.7,15.9]){
    const car=deepLift(plan,u)
    lifts.push(car)
    group.add(car.group)
  }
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
    return closed&&doors.some(({point,approach,halfWidth,lanes})=>{
      const [d,v]=approach.local(x,z)
      return Math.abs(y-point[1])<.15&&lanes.some(l=>Math.abs(v-l)<halfWidth)&&d>=-reach&&d<.5
    })
  }
  function blocked([x,y,z]:Point){
    return doors.some(({point,approach,halfWidth,lanes,depth,apron,leftEdge})=>{
      if(Math.abs(y-point[1])>.35)return false
      const [d,v]=approach.local(x,z)
      if(d< -depth-.26||d>.26||v<leftEdge||v>apron)return false
      const lateral=Math.min(...lanes.map(l=>Math.abs(v-l)))
      return Math.abs(lateral-halfWidth)<.26||Math.abs(d)<.26&&(closed||lateral>halfWidth)
    })
  }
  function crossesGlass(from:Point,to:Point){
    if(blocked(to))return true
    const steps=Math.ceil(Math.hypot(to[0]-from[0],to[2]-from[2])/.2)
    if(steps>11)return true
    for(let i=1;i<steps;i++){
      const t=i/steps
      if(blocked([from[0]+(to[0]-from[0])*t,from[1],from[2]+(to[2]-from[2])*t]))return true
    }
    return false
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
      if(u>=-1e-8&&u<=run+1e-8&&Math.abs(v)<.95&&Math.abs(h-y)<.2)return h
    }
    if(blocked([x,y,z]))return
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
    obstructed:(p,q)=>crossesGlass(p,q)||base.obstructed(p,q)||inclines.some(l=>l.contact.obstructed(p,q)),
    interaction:(p,a)=>atDoor(...p,2)?{hint:'Street closed · Return to the platform via lift'}:
      left.interaction!(p,a)??right.interaction!(p,a)??base.interaction!(p,a),
    advanceCarrier(p,dt){
      const a=left.advanceCarrier!(p,dt),b=right.advanceCarrier!(p,dt)
      return a??b
    },
  }}
  const room={group,walk,openings,plan,fit,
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
    const floor=pavement(x,z,from[1])
    if(floor===undefined)return blocked([x,from[1],z])?false:undefined
    return crossesGlass(from,[x,floor,z])?false:floor
  }
  function portals(surfaceKey:string):StreetPortal[]{
    if(!fit)return []
    return doors.map(({label,entrance,streetName,point,approach,halfWidth,secondOffset,at,length})=>{
      const outward=Math.atan2(approach.dx,-approach.dz)
      return {station:station.id,label,entrance,streetName,surfaceKey,roomName:'Soukka',group,
        contact:walk.contact,contains,update:room.update,dispose:room.dispose,streetSurface,streetMove,
        threshold:{point,outward,halfWidth,secondOffset},streetStart:at(length),streetStartBearing:outward+Math.PI,
        terrainCut:fit.terrainCut,fitTile:fit.fitTile,streetSight:([,y])=>y>C-2}
    })
  }
  return {...room,portals}
}

// A has a through lobby. M has only the south landing and B has no stop.
function deepLift({east,A,M}:SoukkaPlan,u:number):ReturnType<typeof orientedLift>{
  const group=new Group(),cab=new Group(),release:(()=>void)[]=[]
  group.name='Soukka · A · Soukantori'
  cab.name='Hissikori'
  group.position.set(...east.world(u,0,0))
  group.rotation.y=Math.atan2(-east.dz,east.dx)
  group.add(cab)
  const clock=servedLift([A,M],1,(A-M)/2)
  const shell=new Batch(p=>p),car=new Batch(p=>p)
  car.box(0,-.045,0,2.18,.045,2.2,0xb7b4ab)
  car.box(0,2.26,0,2.18,.06,2.2,0xffefd3)
  shell.box(0,M,-1.1,2.2,A-M,.05,0x444349)
  const leaves:{g:Group;side:number;level?:number;face:number}[]=[]
  for(const side of [-1,1]){
    shell.box(side*1.09,M,0,.02,A-M+2.55,2.2,0x444349)
    car.box(side*1.06,0,0,.035,2.26,2.18,0xb4bdc2)
    car.box(side*.99,.88,0,.055,.06,1.65,0x616268)
    car.box(side*1.02,1.08,.56,.05,.35,.15,0x263e58)
    for(const face of [-1,1]){
      for(const level of face<0?[A,undefined]:[A,M,undefined]){
        const g=new Group()
        ;(level===undefined?cab:group).add(g)
        g.position.set(0,level??0,face*(level===undefined?1.035:1.1))
        release.push(glazedLeaf(g,p=>p,side,.72))
        leaves.push({g,side,level,face})
        if(level===undefined)continue
        shell.box(side*.91,level,face*1.1,.38,2.46,.08,0x9ca5ab)
        shell.box(side*.55,level+2.19,face*1.1,1.1,.27,.12,0x474348)
        shell.box(side*.81,level+.95,face*1.16,.09,.19,.04,0x346591)
      }
    }
  }
  shell.box(0,M+2.46,1.1,2.2,A-M-2.46,.05,0x444349)
  release.push(shell.finish(group),car.finish(cab))
  function state(){
    const r=clock.state()
    const doors:[number,number]=[r.doors[0],r.doors[0]+r.doors[1]]
    return {...r,doors}
  }
  function update(){
    const {y,doors}=state()
    cab.position.y=y
    for(const {g,side,level,face} of leaves){
      const open=level===undefined||level===y?doors[face<0?0:1]:0
      g.position.x=side*open*.72
      g.visible=open<.995
    }
    group.updateMatrixWorld(true)
  }
  update()
  function local([x,,z]:Point){
    const [a,v]=east.local(x,z)
    return {d:Math.abs(a-u),v}
  }
  function contains(p:Point){
    const {d,v}=local(p)
    return d<1.1&&Math.abs(v)<1.1&&Math.abs(p[1]-clock.state().y)<.14
  }
  const contact:ReturnType<typeof orientedLift>['contact']={
    floor(from,x,z){
      const next:Point=[x,from[1],z]
      if(contains(next))return clock.state().y
      const {d,v}=local(next)
      if(d<.47&&Math.abs(Math.abs(v)-1.1)<.01){
        if(Math.abs(from[1]-A)<.14)return A
        if(v>0&&Math.abs(from[1]-M)<.14)return M
      }
    },
    obstructed(from,to){
      const {d,v}=local(to),r=state()
      if(d>1.1||Math.abs(v)>1.36)return contains(from)
      if(Math.abs(v)>=1.1&&Math.abs(from[1]-A)>.14&&Math.abs(from[1]-M)>.14)return false
      if(!contains(to)&&Math.abs(v)<1.1)return true
      if(Math.abs(v)<.84)return d>.77||!contains(from)
      return d>.47||r.doors[v<0?0:1]<.96||Math.abs(r.y-from[1])>.14
    },
    interaction(p,apply){
      const {v,d}=local(p),r=clock.state()
      if(contains(p)&&r.phase==='ready'&&Math.abs(v)>.76)return {hint:'Step inside the lift'}
      if(contains(p))return clock.cabin(['A · Soukantori','M · Metro'],r.level===0?1:0,apply)
      const stop=Math.abs(p[1]-A)<.14?0:Math.abs(p[1]-M)<.14&&v>0?1:undefined
      if(stop===undefined||d>.77||Math.abs(v)<1.1||Math.abs(v)>2.28)return
      if(r.phase!=='ready')return {hint:'Wait for the lift doors to open'}
      if(r.level===stop)return {hint:'Lift · enter the cabin'}
      return {label:'Call lift',hint:'Soukka · Hissi',handled:apply?clock.request(stop):undefined}
    },
    advanceSupport(p,dt){
      const riding=contains(p)
      if(clock.state().phase!=='ready'){clock.step(dt);update()}
      if(riding)return clock.state().y
    },
    ownsFloor:contains,canSave:()=>false,
  }
  return {group,state,update,contact,contains,dispose(){group.removeFromParent();for(const f of release)f();group.clear()}}
}
