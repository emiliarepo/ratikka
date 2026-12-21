import {finishMeritie} from './meritie-view.js'
import {hallView} from '../west/registration.js'
import {Group,ShapeUtils,Vector2} from 'three'
import {footprint} from '../access/footprint.js'
import {cellKey,localSurface,type Ground,type StreetSurface,type Tile} from '../../core/spatial.js'
import {occupied} from '../../core/walls.js'
import {StreetPortals} from '../access/street-portal.js'
import {registerHallDoors} from '../west/registration.js'
import {orientedLift} from '../access/lift-car.js'
import type {StationContact,WalkPose} from '../access/walk-surface.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {hallContact} from '../west/contact.js'
import {createFinnoonsilta,finnooWestPortals,finnoonsiltaPath,shaftOpenings} from './finnoonsilta.js'
import {createMeritie,meritiePlan,meritieRise,finnooLevels,meritieOpening} from './meritie.js'
import {finishVestibule} from './west-view.js'

// HSL 1 Oct 2026 establishes M–V connectivity only. All dimensions beyond
// the packed west edge, including the through-car arrangement, are inferred.
// u runs west perpendicular to that edge, v runs north along it.
export function finnooWestPlan(station:Station,levels=finnooLevels){
  if(station.id!=='2000107')throw Error('Expected Finnoo')
  const frame=stationFrame(station),half=frame.half(0)
  const [x,low,z]=frame.world([0,0,0]),[a,,b]=frame.world([0,0,-1])
  const dx=b-z,dz=x-a
  const world=(u:number,y:number,v:number):Point=>[x+dx*u-dz*v,y,z+dz*u+dx*v]
  const local=(X:number,Z:number)=>[(X-x)*dx+(Z-z)*dz,(Z-z)*dx-(X-x)*dz] as const
  const foot=5,run=14.4,high=levels.B-meritieRise,rise=high-low,head=foot+run
  const pitch=1.8,centre=-2.95
  const lanes=[centre-pitch,centre,centre+pitch]
  return {levels,world,local,dx,dz,half,low,high,foot,head,run,rise,pitch,centre,lanes,
    cars:[1.45,3.95],depth:1.1,end:head+6,wall:5.95,roof:4.19}
}

export function createFinnooWest(station:Station,quality:'light'|'high'){
  return buildWest(station,quality,finnooLevels)
}

function buildWest(station:Station,quality:'light'|'high',levels:typeof finnooLevels,defer=false){
  const plan=finnooWestPlan(station,levels)
  const {world,local,dx,dz,half,low,high,foot,head,run,rise,pitch,centre,lanes,cars,depth,end,wall}=plan
  const group=new Group(),room=new Group()
  room.position.set(...world(0,0,0))
  room.rotation.y=Math.atan2(-dz,dx)
  group.add(room)
  const meritie=createMeritie(group,plan,quality)
  const decor=hallView(station,defer,()=>{
    const host=new Group(),local=new Group()
    local.position.copy(room.position)
    local.rotation.copy(room.rotation)
    host.add(local)
    const vestibule=finishVestibule(local,plan),passage=finishMeritie(host,plan,meritie.plan)
    return {group:host,update(){},dispose(){vestibule();passage()}}
  })
  group.add(decor.group)
  const c=createFinnoonsilta(group,plan)
  const bank=createEscalator({run,rise,width:3*pitch,lanes:3,skirt:'metal',quality})
  bank.group.position.set(foot,low,centre-pitch/2)
  room.add(bank.group)
  const lifts=cars.map((v,i)=>{
    const [x,,z]=world(head-depth,low,v)
    const lift=orientedLift({cx:0,cz:0,width:1,depth,door:.69,levels:[high,low],upperSide:1,
      travel:6,glazed:true,atBottom:true,name:'Finnoo M–V '+(i+1),cab:'Finnoo '+(i+1),
      hint:'Finnoo · M / V',destinations:['V · Meritie A, B · Finnoonsilta C','M · Finnoo']},[x,z],[dx,dz])
    group.add(lift.group)
    return lift
  })
  lifts.push(...meritie.lifts,...c.lifts)
  const liftFace=head-2*depth
  const atDoor=(v:number)=>cars.some(c=>Math.abs(c-v)<.45)
  const lane=(v:number)=>lanes.findIndex(c=>Math.abs(v-c)<.39)
  const speed=escalatorSpeed(run,rise)
  function floor(from:Point,x:number,z:number){
    const [u,v]=local(x,z)
    const extension=meritie.floor(from,x,z)??c.floor(from,u,v)
    if(extension!==undefined)return extension
    if(u>=20.24&&u<=end-.25&&Math.abs(v)<=wall&&Math.abs(v)>wall-.25&&Math.abs(from[1]-high)<.24)return high
    if(u<-.7||u>end-.25||Math.abs(v)>wall-.25)return
    if(u<.36&&Math.abs(Math.abs(v)-half*.42)>half*.225-.25)return
    let y:number
    if(u>=head){
      if(u<head+.26&&v<0&&lane(v)<0)return
      if(u<head+.22&&v>=0&&!atDoor(v))return
      y=high
    }else if(u<foot){
      if(u>foot-.32&&v<.35&&lane(v)<0)return
      y=low
    }else if(v>.35){
      if(u>liftFace||u>liftFace-.22&&!atDoor(v))return
      y=low
    }else{
      if(lane(v)<0)return
      y=low+escalatorHeight(u-foot,run,rise)
    }
    if(Math.abs(y-from[1])<.24)return y
  }
  const base=hallContact(lifts,p=>{
    const [u]=local(p[0],p[2])
    return meritie.incline.contains(p)||u>=0&&(floor(p,p[0],p[2])!==undefined||lifts.some(l=>l.contains(p)))
  },'Finnoo · M / V · Meritie A, B · Finnoonsilta C',floor,([x,y,z])=>{
    const drift=meritie.carry([x,y,z])
    if(drift)return drift
    const [u,v]=local(x,z),i=lane(v)
    if(i<0||u<foot||u>head||Math.abs(y-low-escalatorHeight(u-foot,run,rise))>.24)return
    const signed=i===0?-speed:speed
    return {x:dx*signed,z:dz*signed}
  })
  const incline=meritie.incline.contact
  const contact:StationContact={...base,advanceCarrier:incline.advanceCarrier,
    obstructed:(p,q)=>incline.obstructed(p,q)||base.obstructed(p,q),
    interaction:(p,a)=>incline.interaction!(p,a)??base.interaction!(p,a)}
  return {group,residency:decor.residency,contact,plan,meritie:meritie.plan,finnoonsilta:c.plan,update(seconds:number){
    bank.update(seconds)
    meritie.update(seconds)
  },dispose(){
    c.dispose()
    meritie.dispose()
    group.removeFromParent()
    for(const lift of lifts)lift.dispose()
    bank.dispose()
    decor.dispose()
    group.clear()
  }}
}

// Only finished surfaces can establish a street join. A ground raster under
// the bridge, or one good door with an unresolved neighbour, cannot do so.
type StreetLayer='deck'|'plaza'
type StreetSample=(x:number,z:number,layer:StreetLayer,oldGrade?:number)=>number|undefined
// L4131E at each Meritie path vertex, starting at the threshold.
const subgrade={A:[2.296,2.117,2.193,1.92],B:[1.973,2.151,1.773]}

export function fitFinnooWest(station:Station,quality:'light'|'high',sample:StreetSample,defer=false){
  const west=finnooWestPlan(station)
  const {paths}=meritiePlan(west)
  function level(label:keyof typeof finnooLevels,points:Point[]){
    const layer=label==='A'?'deck':'plaza'
    const base=label==='C'?undefined:subgrade[label]
    const [x,,z]=points[0],y=sample(x,z,layer,base?.[0])
    if(y===undefined||!Number.isFinite(y)||Math.abs(y-finnooLevels[label])>.3)return
    for(let i=1;i<points.length;i++){
      const [a,,b]=points[i-1],[c,,d]=points[i]
      const length=Math.hypot(c-a,d-b),n=Math.ceil(length/.25)
      for(let j=0;j<=n;j++)for(const w of [-.35,0,.35]){
        const grade=base&&base[i-1]+(base[i]-base[i-1])*j/n
        const h=sample(a+(c-a)*j/n+w*(d-b)/length,b+(d-b)*j/n-w*(c-a)/length,layer,grade)
        // The setts outside C fall away from the level doorway. Keep the
        // threshold fixed and check the grade across the whole approach.
        const tolerance=label==='C'?Math.max(.15,.08*length*j/n):.15
        if(h===undefined||!Number.isFinite(h)||Math.abs(h-y)>tolerance)return
      }
    }
    return y
  }
  const A=level('A',paths.A),B=level('B',paths.B),C=level('C',finnoonsiltaPath(west).path)
  if(A===undefined||B===undefined||C===undefined)return
  return buildWest(station,quality,{A,B,C},defer)
}

const shells=['bw737312588','bw988405304']
const tileKeys=['-69_9','-69_10']

// Keep unrelated walls and wet or blocked paving out of the doorway overlap.
// The old MML ground under Meritie is about 1.7–2.3 m. Only the surveyed
// approach on that footprint gets the separate Espoo 7480/002A finishes.
function streetSample(tiles:ReadonlyMap<string,Tile>):StreetSample{
  const walls=new Map(tileKeys.map(key=>[key,{
    walls:tiles.get(key)?.walls?.filter(([id])=>!shells.includes(id)),
  }]))
  return (x,z,layer,oldGrade)=>{
    const key=cellKey(x,z),tile=tiles.get(key),barriers=walls.get(key)
    if(!tile||tile.key!==key||!barriers||occupied(barriers,x,z))return
    const {id,blocked,y}=localSurface(tile,x,z)
    if(!Number.isFinite(y)||id===255||blocked&&!occupied(tile,x,z))return
    if(oldGrade===undefined)return y
    if(Math.abs(y-oldGrade)>.35)return
    return layer==='deck'?finnooLevels.A:finnooLevels.B
  }
}

export const finnooSeaCut=meritieOpening.water()+shaftOpenings.water()

function stationCut({plan,finnoonsilta}:ReturnType<typeof createFinnooWest>){
  const {street,door:[u,v],plazaHalf:w,plazaDepth:d}=finnoonsilta
  function rim(points:number[][]){
    return points.map(([a,b]):[number,number]=>{
      const [x,,z]=plan.world(a,0,b)
      return [x,z]
    })
  }
  const lobby=rim(street.plan)
  const faces=ShapeUtils.triangulateShape(lobby.map(([x,z])=>new Vector2(x,z)),[])
  const north=footprint([...faces.map(face=>face.map(i=>lobby[i])),
    rim([[u-w,v],[u+w,v],[u+w,v-d],[u-w,v-d]])],0,6,.004)
  return (x?:number,z?:number,size?:number)=>north.terrain(x,z,size)+meritieOpening.terrain(x,z,size)+shaftOpenings.terrain(x,z,size)
}

// The baked street predates Meritienaukio. Descend alongside Ridarinreitti
// to the gravel path, away from the drainage ditch south of B.
function streetLink(group:Group,sample:StreetSample,start:Point,end:Point){
  const [x,y,z]=start,length=Math.hypot(end[0]-x,end[2]-z)
  const dx=(end[0]-x)/length,dz=(end[2]-z)/length
  const world=(u:number,v:number)=>[x+dx*u-dz*v,z+dz*u+dx*v] as const
  const edges=[-1,-.5,0,.5,1]
  const heights=edges.map(v=>sample(...world(length,v),'plaza'))
  const bottom=Math.max(...heights.map(h=>h??NaN))+.005
  const slope=(bottom-y)/length
  if(!Number.isFinite(slope)||Math.abs(slope)>.05)return
  for(let i=0;i<=length*4;i++)for(const v of edges){
    const u=i/4,h=sample(...world(u,v),'plaza')
    if(h===undefined||h>y+slope*u+.01||u>=length-.25&&bottom-h>.07)return
  }
  const mesh=new Batch(([u,h,v])=>{
    const [a,b]=world(u,v)
    return [a,y+slope*u+h,b]
  })
  mesh.box(length/2,-.18,0,length,.18,2.4,0xb7b2aa)
  for(const s of [-1,1]){
    mesh.quad([0,-.17,s*1.2],[length,-.17,s*1.2],[length,-.25,s*1.2],[0,-2,s*1.2],0x767880)
    mesh.box(length/2,0,s*1.14,length,.09,.12,0x64666a)
    mesh.box(length/2,.94,s*1.14,length,.06,.06,0x383c41)
    const n=Math.ceil(length/1.6)
    for(let i=0;i<=n;i++)mesh.box(i*length/n,0,s*1.14,.055,.94,.055,0x535960)
  }
  mesh.box(length/2,.002,0,length,.003,.075,0x49474a)
  function local(a:number,b:number){
    return [(a-x)*dx+(b-z)*dz,(b-z)*dx-(a-x)*dz] as const
  }
  function floor(a:number,b:number,h:number){
    const [u,v]=local(a,b)
    if(u<-.26||u>length||Math.abs(v)>.84)return
    const level=y+slope*Math.max(0,u)
    if(Math.abs(level-h)<.21)return level
  }
  function move(from:Point,a:number,b:number){
    const [u,v]=local(a,b),[old,w]=local(from[0],from[2])
    const target=floor(a,b,from[1])
    if(target!==undefined)return Math.abs(w)<=.84||old<0||old>length?target:false
    if(u>=0&&u<=length&&Math.abs(v)<1.5)return false
  }
  return {floor,move,dispose:mesh.finish(group)}
}

export async function finnooTerrainRoom(stations:readonly Station[],quality:'light'|'high',
  city?:{ground:Ground;reader:{read(key:string):Promise<Tile>};suppressed:Set<string>},defer=false){
  if(!city||!tileKeys.every(k=>city.ground.keys.has(k)))return finnooWestRoom(stations,quality)
  const tiles=await Promise.all(tileKeys.map(k=>city.reader.read(k))).catch(()=>undefined)
  if(!tiles)return finnooWestRoom(stations,quality)
  const room=finnooWestRoom(stations,quality,city.ground,new Map(tiles.map(tile=>[tile.key,tile])),defer)
  if(!room.points.length)return room
  const replaced=shells.filter(id=>!city.suppressed.has(id))
  for(const id of replaced)city.suppressed.add(id)
  return {...room,dispose(){
    for(const id of replaced)city.suppressed.delete(id)
    room.dispose()
  }}
}

// Without a verified approach the loopback stops at the indoor doors.
export function finnooWestRoom(stations:readonly Station[],quality:'light'|'high',ground?:Ground,tiles=ground?.tiles,defer=false){
  const station=stations.find(s=>s.id==='2000107')
  if(!station)throw Error('Missing Finnoo platform')
  const sample=ground&&tiles&&streetSample(tiles)
  const fitted=sample&&fitFinnooWest(station,quality,sample,defer)
  const scene=fitted??createFinnooWest(station,quality)
  const {group,contact,plan:{local},dispose}=scene
  const portals=finnooWestPortals(scene,'15-0')
  const links:NonNullable<ReturnType<typeof streetLink>>[]=[]
  if(fitted&&sample){
    const {meritie:{hall,B},finnoonsilta:{door:[u,v],C,plazaDepth},plan:{world}}=fitted
    const lower=streetLink(group,sample,hall.world(-6,B,-8),hall.world(-40.5,B,-8))
    const north=streetLink(group,sample,world(u,C,v-plazaDepth),world(u,C,v-17))
    if(lower&&north)links.push(lower,north)
    else{lower?.dispose();north?.dispose()}
  }
  const streets=links.length
    ?new StreetPortals(portals,new Set([station.id]),new Set(['15-0'])):undefined
  const landing=scene.plan.world(-2,scene.plan.low,2.95)
  const entrances=portals.map(({entrance:id,label,threshold:{point:[x,y,z]}})=>({id,label,x,y,z,landing}))
  let restore:(()=>void)|undefined
  if(ground&&streets){
    function paving(x:number,z:number,y:number){
      for(const link of links){
        const h=link.floor(x,z,y)
        if(h!==undefined)return {x,y:h,z,blocked:false,kind:'metro-access'}
      }
      return streets?.surface(x,z,y)
    }
    const original=station.entrances
    registerHallDoors(stations,station.id,entrances)
    const registered=station.entrances
    const previous=ground.passageSurface,pavement=ground.passageContact
    let active=true
    const surface:StreetSurface={
      surface:(x,z,y)=>previous?.surface(x,z,y)??(active?paving(x,z,y):undefined),
      canSave:p=>(!active||!paving(p.x,p.z,p.y))&&(previous?.canSave?.(p)??true),
      advanceStreetLifts:(p,dt)=>previous?.advanceStreetLifts?.(p,dt),
    }
    const move:NonNullable<Ground['passageContact']>=(from,x,z)=>{
      const prior=pavement?.(from,x,z)
      if(!active||prior!==undefined)return prior
      for(const link of links){
        const floor=link.move(from,x,z)
        if(floor!==undefined)return floor
      }
      return streets.pavement(from,x,z)
    }
    ground.passageSurface=surface
    ground.passageContact=move
    restore=()=>{
      active=false
      for(const link of links)link.dispose()
      if(station.entrances===registered)station.entrances=original
      if(ground.passageSurface===surface)ground.passageSurface=previous
      if(ground.passageContact===move)ground.passageContact=pavement
    }
  }
  const doors=streets?[]:portals.map(({threshold:{point:[x,y,z],outward},label})=>{
    const c=Math.cos(outward),s=Math.sin(outward)
    const width=label==='C'?1.98:1.36,height=label==='C'?2.52:2.61
    const leaves=new Batch(([u,h,v])=>[x+c*u-s*v,y+h,z+s*u+c*v])
    leaves.box(0,0,0,width*2,height,.04,0x80969e)
    leaves.box(0,0,0,.065,height,.07,0x292a30)
    for(const h of [.94,1.03,1.51])leaves.box(0,h,0,width*2,.029,.056,0xfffdf3)
    const near=([a,b,d]:Point,reach:number)=>Math.abs(b-y)<.2&&
      Math.abs((a-x)*c+(d-z)*s)<width+.22&&Math.abs((a-x)*s-(d-z)*c)<reach
    return {near,release:leaves.finish(group)}
  })
  const contains=(p:Point)=>local(p[0],p[2])[0]>=-.7||!!contact.ownsFloor?.(p)
  const indoor:StationContact={...contact,
    obstructed:(p,q)=>contact.obstructed(p,q)||doors.some(d=>d.near(q,.24)),
    interaction:(p,a)=>doors.some(d=>d.near(p,2))?
      {hint:'Street closed · Return to the platform via V'}:contact.interaction?.(p,a)}
  const walk={contains,contact:indoor}
  const [x,,z]=station.platform[0]
  return {station:station.id,group,walk,residency:scene.residency,points:streets?.mapPoints([])??[],
    dispose(){restore?.();for(const door of doors)door.release();dispose()},
    crossing(from:Point,to:WalkPose,inward:boolean){
      const door=streets?.crossing(from,to,inward,station.id)
      if(door)return entrances.find(e=>e.id===door.entrance)
    },
    terrainCut:streets?stationCut(scene):undefined,
    streetSight:([,y]:Point)=>!!streets&&y>0,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)scene.update(seconds)
    }}
}
