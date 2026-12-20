import {Group} from 'three'
import {cellKey,localSurface,type Ground,type StreetSurface,type Tile} from '../../core/spatial.js'
import {occupied} from '../../core/walls.js'
import {StreetPortals} from '../access/street-portal.js'
import {registerHallDoors} from '../west/registration.js'
import {orientedLift} from '../access/lift-car.js'
import type {StationContact,WalkPose} from '../access/walk-surface.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {hallContact} from '../west/contact.js'
import {createFinnoonsilta,finnooWestPortals,finnoonsiltaPath} from './finnoonsilta.js'
import {createMeritie,meritiePlan,meritieRise,finnooLevels} from './meritie.js'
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

function buildWest(station:Station,quality:'light'|'high',levels:typeof finnooLevels){
  const plan=finnooWestPlan(station,levels)
  const {world,local,dx,dz,half,low,high,foot,head,run,rise,pitch,centre,lanes,cars,depth,end,wall}=plan
  const group=new Group(),room=new Group()
  room.position.set(...world(0,0,0))
  room.rotation.y=Math.atan2(-dz,dx)
  group.add(room)
  const finish=finishVestibule(room,plan)
  const meritie=createMeritie(group,plan,quality)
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
  return {group,contact,plan,meritie:meritie.plan,finnoonsilta:c.plan,update(seconds:number){
    bank.update(seconds)
    meritie.update(seconds)
  },dispose(){
    c.dispose()
    meritie.dispose()
    group.removeFromParent()
    for(const lift of lifts)lift.dispose()
    bank.dispose()
    finish()
    group.clear()
  }}
}

// Only finished surfaces can establish a street join. A ground raster under
// the bridge, or one good door with an unresolved neighbour, cannot do so.
type StreetLayer='deck'|'plaza'
type StreetSample=(x:number,z:number,layer:StreetLayer,oldGrade?:number)=>number|undefined
// L4131E at each Meritie path vertex, starting at the threshold.
const subgrade={A:[2.296,2.117,2.193,1.92],B:[1.973,2.151,1.773]}

export function fitFinnooWest(station:Station,quality:'light'|'high',sample:StreetSample){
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
        if(h===undefined||!Number.isFinite(h)||Math.abs(h-y)>.15)return
      }
    }
    return y
  }
  const A=level('A',paths.A),B=level('B',paths.B),C=level('C',finnoonsiltaPath(west).path)
  if(A===undefined||B===undefined||C===undefined)return
  return buildWest(station,quality,{A,B,C})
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

export async function finnooTerrainRoom(stations:readonly Station[],quality:'light'|'high',
  city?:{ground:Ground;reader:{read(key:string):Promise<Tile>};suppressed:Set<string>}){
  if(!city||!tileKeys.every(k=>city.ground.keys.has(k)))return finnooWestRoom(stations,quality)
  const tiles=await Promise.all(tileKeys.map(k=>city.reader.read(k))).catch(()=>undefined)
  if(!tiles)return finnooWestRoom(stations,quality)
  const room=finnooWestRoom(stations,quality,city.ground,new Map(tiles.map(tile=>[tile.key,tile])))
  if(!room.points.length)return room
  const replaced=shells.filter(id=>!city.suppressed.has(id))
  for(const id of replaced)city.suppressed.add(id)
  return {...room,dispose(){
    for(const id of replaced)city.suppressed.delete(id)
    room.dispose()
  }}
}

// Without a verified approach the loopback stops at the indoor doors.
export function finnooWestRoom(stations:readonly Station[],quality:'light'|'high',ground?:Ground,tiles=ground?.tiles){
  const station=stations.find(s=>s.id==='2000107')
  if(!station)throw Error('Missing Finnoo platform')
  const fitted=ground&&tiles&&fitFinnooWest(station,quality,streetSample(tiles))
  const scene=fitted??createFinnooWest(station,quality)
  const {group,contact,plan:{local},dispose}=scene
  const portals=finnooWestPortals(scene,'15-0')
  const streets=fitted
    ?new StreetPortals(portals,new Set([station.id]),new Set(['15-0'])):undefined
  const landing=scene.plan.world(-2,scene.plan.low,2.95)
  const entrances=portals.map(({entrance:id,label,threshold:{point:[x,y,z]}})=>({id,label,x,y,z,landing}))
  let restore:(()=>void)|undefined
  if(ground&&streets){
    const original=station.entrances
    registerHallDoors(stations,station.id,entrances)
    const registered=station.entrances
    const previous=ground.passageSurface,pavement=ground.passageContact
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
    restore=()=>{
      active=false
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
  return {station:station.id,group,walk,points:streets?.mapPoints([])??[],
    dispose(){restore?.();for(const door of doors)door.release();dispose()},
    crossing(from:Point,to:WalkPose,inward:boolean){
      const door=streets?.crossing(from,to,inward,station.id)
      if(door)return entrances.find(e=>e.id===door.entrance)
    },
    streetSight:([,y]:Point)=>!!streets&&y>0,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)scene.update(seconds)
    }}
}
