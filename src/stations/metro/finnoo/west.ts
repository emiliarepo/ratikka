import {stationRoom,type Site} from '../../room.js'
import {finishMeritie} from './meritie-view.js'
import {Group} from 'three'
import {footprint} from '../../parts/access/footprint.js'
import {cellKey,localSurface,type Ground,type Tile} from '../../../town/ground/spatial.js'
import {occupied} from '../../../town/buildings/walls.js'
import {wallStreet} from '../../parts/access/street-walls.js'
import {connectHall,hallView} from '../west/registration.js'
import type {StationContact,WalkPose} from '../../parts/access/walk-surface.js'
import {hallAxis} from '../../parts/hall/axis.js'
import {planTriangles} from '../../parts/hall/deck.js'
import {flightModel,movingStairs,threeLanes,type Flight} from '../../parts/hall/flights.js'
import {hallLift,requireStation} from '../../parts/hall/room.js'
import {Batch,stationFrame,type Point,type Station} from '../../parts/platforms/frame.js'
import {hallContact} from '../west/contact.js'
import {createFinnoonsilta,finnooWestPortals,finnoonsiltaPath,shaftOpenings} from './finnoonsilta.js'
import {gradeGround,type Pad} from './ground.js'
import {createMeritie,meritiePlan,meritieRise,finnooLevels,meritieOpening} from './meritie.js'
import {finishVestibule} from './west-view.js'

// HSL 1 Oct 2026 establishes M–V connectivity only. All dimensions beyond
// the packed west edge, including the through-car arrangement, are inferred.
// u runs west perpendicular to that edge, v runs north along it.
export function finnooWestPlan(station:Station,levels=finnooLevels){
  if(station.id!=='2000107')throw Error('Expected Finnoo')
  const frame=stationFrame(station),half=frame.half(0)
  const [x,low,z]=frame.world([0,0,0]),[a,,b]=frame.world([0,0,-1])
  const axis=hallAxis([x,0,z],b-z,x-a)
  const foot=5,run=14.4,high=levels.B-meritieRise,rise=high-low,head=foot+run
  const centre=-2.95
  const bank:Flight={u:foot,v:centre,low,run,rise,up:[1,0],lanes:threeLanes,tread:.39,reach:.24}
  return {...axis,axis,bank,levels,half,low,high,foot,head,run,rise,centre,
    cars:[1.45,3.95],depth:1.1,end:head+6,wall:5.95,roof:4.19}
}

export function createFinnooWest(station:Station,quality:'light'|'high'){
  return buildWest(station,quality,finnooLevels)
}

function buildWest(station:Station,quality:'light'|'high',levels:typeof finnooLevels,defer=false){
  const plan=finnooWestPlan(station,levels)
  const {axis,local,half,low,high,foot,head,cars,depth,end,wall}=plan
  const group=new Group(),room=new Group()
  axis.place(room)
  group.add(room)
  const meritie=createMeritie(group,plan,quality)
  const c=createFinnoonsilta(group,plan)
  const decor=hallView(station,defer,function*(){
    const host=new Group(),local=new Group()
    axis.place(local)
    host.add(local)
    const vestibule=yield* finishVestibule(local,plan),passage=yield* finishMeritie(host,plan,meritie.plan),hall=yield* c.finishing(host)
    return {group:host,update(){},dispose(){vestibule();passage();hall()}}
  })
  group.add(decor.group)
  const bank=flightModel(plan.bank,quality,'metal'),belt=movingStairs([{...plan.bank,axis}])
  room.add(bank.group)
  const lifts=cars.map((v,i)=>{
    const lift=hallLift(axis,head-depth,v,{width:1,depth,door:.69,levels:[high,low],
      travel:6,glazed:true,name:'Finnoo M–V '+(i+1),cab:'Finnoo '+(i+1),
      destinations:['V · Meritie A, B · Finnoonsilta C','M · Finnoo']})
    group.add(lift.group)
    return lift
  })
  lifts.push(...meritie.lifts,...c.lifts)
  const liftFace=head-2*depth
  const atDoor=(v:number)=>cars.some(c=>Math.abs(c-v)<.45)
  const onLane=(v:number)=>plan.bank.lanes.some(c=>Math.abs(v-plan.centre-c)<plan.bank.tread)
  function floor(from:Point,x:number,z:number){
    const [u,v]=local(x,z)
    const extension=meritie.floor(from,x,z)??c.floor(from,x,z)
    if(extension!==undefined)return extension
    if(u>=20.24&&u<=end-.25&&Math.abs(v)<=wall&&Math.abs(v)>wall-.25&&Math.abs(from[1]-high)<.24)return high
    if(u<-.7||u>end-.25||Math.abs(v)>wall-.25)return
    if(u<.36&&Math.abs(Math.abs(v)-half*.42)>half*.225-.25)return
    let y:number
    if(u>=head){
      if(u<head+.26&&v<0&&!onLane(v))return
      if(u<head+.22&&v>=0&&!atDoor(v))return
      y=high
    }else if(u<foot){
      if(u>foot-.32&&v<.35&&!onLane(v))return
      y=low
    }else if(v>.35){
      if(u>liftFace||u>liftFace-.22&&!atDoor(v))return
      y=low
    }else return belt([x,from[1],z])?.height
    if(Math.abs(y-from[1])<.24)return y
  }
  const base=hallContact(lifts,p=>{
    const [u]=local(p[0],p[2])
    return meritie.incline.contains(p)||u>=0&&(floor(p,p[0],p[2])!==undefined||lifts.some(l=>l.contains(p)))
  },floor,p=>meritie.carry(p)??belt(p))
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
const subgrade={A:[2.296,2.117,2.193,1.92],B:[1.973,2.151,2.05]}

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
    // Newer cities bank Meritienaukio and the street to their planned levels.
    // The street bank climbs from the plaza until it reaches the deck.
    const planned=y>finnooLevels.B-.1&&y<(layer==='deck'?finnooLevels.A:finnooLevels.B)+.05
    if(!planned&&Math.abs(y-oldGrade)>.35)return
    return layer==='deck'?finnooLevels.A:finnooLevels.B
  }
}

export const sea=()=>meritieOpening.water()+shaftOpenings.water()

function stationCut({finnoonsilta}:ReturnType<typeof createFinnooWest>){
  const {street,silta,plazaHalf:w,plazaDepth:d}=finnoonsilta
  function rim(points:number[][]){
    return points.map(([a,b]):[number,number]=>{
      const [x,,z]=silta.world(a,0,b)
      return [x,z]
    })
  }
  const lobby=rim(street.plan)
  const north=footprint([...planTriangles(lobby).map(face=>face.map(i=>lobby[i])),
    rim([[-w,0],[w,0],[w,-d],[-w,-d]])],0,6,.004)
  return (x?:number,z?:number,size?:number)=>north.terrain(x,z,size)+meritieOpening.terrain(x,z,size)+shaftOpenings.terrain(x,z,size)
}

// The packed ground predates Meritienaukio and stands about 1.5 m below the
// surveyed plaza at B. Bank it up to the paving until the city bake does.
function plazaPads({meritie:{hall,B},finnoonsilta:{silta,C,plazaHalf:w,plazaDepth:d}}:ReturnType<typeof createFinnooWest>):Pad[]{
  const rim=({world}:typeof hall,points:[number,number][])=>points.map(([u,v]):[number,number]=>{
    const [x,,z]=world(u,0,v)
    return [x,z]
  })
  return [
    {outline:rim(hall,[[-6.4,.2],[-6.4,-5.6],[51.6,-5.6],[51.6,17.6],[29,17.6],[29,.2]]),height:B-.03,slope:.25},
    {outline:rim(silta,[[-w,.2],[w,.2],[w,-d],[-w,-d]]),height:C-.02,slope:.08},
  ]
}

export async function open({stations,quality,ground,reader,suppressed,onApproach}:Site){
  const closed=()=>stationRoom(finnooWestRoom(stations,quality))
  if(!tileKeys.every(k=>ground.keys.has(k)))return closed()
  const tiles=await Promise.all(tileKeys.map(k=>reader.read(k))).catch(()=>undefined)
  if(!tiles)return closed()
  const room=finnooWestRoom(stations,quality,ground,new Map(tiles.map(tile=>[tile.key,tile])),onApproach)
  if(!room.points.length)return stationRoom(room)
  const replaced=shells.filter(id=>!suppressed.has(id))
  for(const id of replaced)suppressed.add(id)
  // The door frame of C stands out from the glass on both sides. Its map point is 3 m from the door.
  const release=wallStreet(ground,room.points.filter(p=>p.label==='C').map(({x,y,z,bearing})=>
    ({door:[x,y,z],outward:bearing,walls:[-2.35,2.35].map(side=>[[-3,side],[-1,side]] as const)})))
  return stationRoom({...room,dispose(){
    release()
    for(const id of replaced)suppressed.delete(id)
    room.dispose()
  }})
}

// Without a verified approach the loopback stops at the indoor doors.
export function finnooWestRoom(stations:readonly Station[],quality:'light'|'high',ground?:Ground,tiles=ground?.tiles,defer=false){
  const station=requireStation(stations,'2000107','Finnoo')
  const sample=ground&&tiles&&streetSample(tiles)
  const fitted=sample&&fitFinnooWest(station,quality,sample,defer)
  const scene=fitted??createFinnooWest(station,quality)
  const {group,contact,plan:{local},dispose}=scene
  const portals=finnooWestPortals(scene,'15-0')
  const streets=ground&&fitted&&connectHall(station,ground,portals,()=>{},()=>scene.plan.world(-2,scene.plan.low,2.95))
  const pads=streets?plazaPads(scene):[]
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
    obstructed:(p,q)=>contact.obstructed(p,q)||doors.some(d=>d.near(q,.24))}
  const walk={contains,contact:indoor}
  const [x,,z]=station.platform[0]
  return {station:station.id,group,walk,residency:scene.residency,points:streets?.points??[],
    dispose(){streets?.dispose();for(const door of doors)door.release();dispose()},
    crossing:(from:Point,to:WalkPose,inward:boolean)=>streets?.crossing(from,to,inward),
    street:streets?{cut:stationCut(scene),fitTile:async(tile:Tile)=>gradeGround(tile,pads)}:{},
    streetSight:([,y]:Point)=>!!streets&&y>0,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)scene.update(seconds)
    }}
}
