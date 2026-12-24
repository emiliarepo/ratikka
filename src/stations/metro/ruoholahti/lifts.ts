import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {Batch,stationRoom,type Station,type Point} from '../../parts/platforms/frame.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {core} from './harbour-gallery.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {Group,Plane,Vector3} from 'three'

type Along=[s:number,d:number]
// OSM n1461895833 gives the pair's center (5.349,4.731); map/photo
// show two adjacent vertical cars, with opposite hall/deck approaches.
// Widths are passenger-clear game fits, not surveyed car specifications.
export const harbourLiftDoors=[4.26,6.44] as const
export const harbourLiftCentre=4.731
export const harbourLiftCarHalfWidth=.81
const halfDepth=1.025,leafHalf=.64
export const harbourLiftFront=harbourLiftCentre-halfDepth
export const harbourLiftBack=harbourLiftCentre+halfDepth
export const harbourLiftFlare:Along[]=[[7.94,harbourLiftBack],[12.23,11.27]]
const inside=(s:number,d:number,p:Along[])=>p.reduce((yes,[x,z],i)=>{
  const [a,b]=p[(i+1)%p.length];return yes!==((z>d)!==(b>d)&&s<(a-x)*(d-z)/(b-z)+x)
},false)
export const harbourLiftTravelSeconds=26.18 // 28s observed call/ride route reference, game timer includes both leaf phases.

function cabinTrim(){
  const cabin=new Group(),finish=new Batch(p=>p)
  const box=finish.box.bind(finish)
  const half=harbourLiftCarHalfWidth-.042
  for(const k of [-1,1]){
    for(let i=0;i<6;i++){
      const l=-.909+i*.303,r=l+.299
      const p=(z:number,y:number):Point=>[half*k,y,z]
      const tint=i===1||i===4?0x949e9f:0xb1b5b3
      for(const [a,b,u,v] of [[.095,.91,.36,.83],[.91,1.88,.83,1.1],[1.88,2.18,1.1,.46]])
        finish.quad(p(l,a),p(r,a),p(r,b),p(l,b),tint,[u*.83,u,v,v*.83])
    }
    const x=k*(half-.016)
    box(x,.87,0,.071,.009,1.57,0x353c3e)
    box(x,.921,0,.069,.009,1.57,0xf5ebd1)
    box(x,.006,0,.042,.087,1.809,0x49494c)
    for(const z of [-.88,.88])box(x,.09,z,.039,2.1,.013,0x55595f)
    for(let i=0;i<10;i++)box(.613*k,2.22,(i-4.5)*.09,.163,.018,.023,0x3e4242)
    const z=k*.538
    finish.quad([-.647,2.201,z-.055],[.647,2.201,z-.055],[.647,2.201,z+.055],[-.647,2.201,z+.055],0xfffae7)
  }
  box(-.728,1.238,.48,.042,.39,.166,0x505559)
  box(-.705,1.485,.48,.014,.141,.15,0x13181c)
  for(const y of [1.209,1.303])box(-.701,y,.48,.019,.058,.062,0x92c9e6)
  return {cabin,dispose:finish.finish(cabin)}
}

type Origin={world:(p:Point)=>Point;local:(p:Point)=>Point;levels:readonly [number,number]}
export function createHarbourLifts({world,local,levels}:Origin,stationData:Station){
  const island=stationRoom(stationData).frame
  const edge=(x:number,z:number):Along=>{
    const [s,,d]=local(island.world([x,0,z]))
    return [s,d]
  }
  const ends=harbourLiftFlare[1][0],west=.28
  const [join]=island.local(world([ends,levels[1],harbourLiftFlare[1][1]]))
  const rim=(x:number,k:number)=>edge(x,k*(island.half(x)-.27))
  const side:Along[]=[[edge(west,0)[0],harbourLiftBack],...harbourLiftFlare,rim(join,1),rim(west,1)]
  const opposite=[rim(west,-1),rim(join,-1),edge(join,-core-.28),edge(west,-core-.28)]
  const group=new Group(),closers: (()=>void)[]=[]
  group.name='Ruoholahti: through lifts at the west end of the island'
  const station=new Batch(world)
  const low=levels[1],origin=world([0,0,0]),east=world([1,0,0])
  const signs=concourseSigns(station,'Ruoholahti','Gräsviken')
  station.box(5.35,low,harbourLiftBack-.037,.89,2.33,.092,0x899694)
  for(const s of [3.577,4.939,5.761,7.119]){
    station.box(s,low,harbourLiftBack+.062,.074,2.33,.062,0x434d5b)
    station.box(s,low,harbourLiftBack+.094,.04,2.33,.012,0xbdcbd0)
  }
  for(const s of harbourLiftDoors)station.box(s,low+2.151,harbourLiftBack+.062,1.31,.184,.083,0x6a7479)
  const facade=harbourLiftBack+.145
  station.box(5.35,low+2.335,facade,4.76,.205,.048,bandWhite,true)
  station.box(5.35,low+2.54,facade,4.76,.23,.048,bandRed,true)
  station.box(5.35,low+2.77,facade,4.76,1.35,.048,0x444543)
  for(let i=0;i<42;i++)station.box(3.018+.114*i,low+2.77,facade+.039,.057,1.35,.042,0x292c30)
  const [x,,z]=world([5.35,0,facade+.026])
  const into:Along=[east[2]-origin[2],origin[0]-east[0]]
  signs.face([x,z],into,low+2.54,4.67,.23,'name')
  const shafts=harbourLiftDoors.map((s,ix)=>{
    const title='Lift '+(ix+1)
    const car=createLiftCar({cx:s,cz:harbourLiftCentre,width:harbourLiftCarHalfWidth,depth:halfDepth,
      door:leafHalf,levels,upperSide:-1,travel:harbourLiftTravelSeconds,atBottom:ix===1,
      name:'Ruoholahti '+title,cab:'Ruoholahti actual shaft '+(ix+1)+' cabin',
      destinations:[title+' to ticket hall',title+' to platform']})
    car.group.position.set(...origin)
    car.group.rotation.y=Math.atan2(origin[2]-east[2],east[0]-origin[0])
    const trim=cabinTrim()
    trim.cabin.position.set(s,car.state().y,harbourLiftCentre)
    car.group.add(trim.cabin)
    group.add(car.group)
    const lamps:Group[]=[]
    for(const f of [0,1] as const){
      const k=f?1:-1,z=harbourLiftCentre+(halfDepth+.176)*k
      const [x,,v]=world([s,0,z])
      const inward:Along=[(east[2]-origin[2])*k,(origin[0]-east[0])*k]
      signs.face([x,v],inward,levels[f]+2.35,1.18,.238,'lift')
      const [a,,b]=world([s+k*.699,0,z])
      signs.face([a,b],inward,levels[f]+2.35,.2,.238,{letter:String(ix+1)})
      const header=levels[f]+2.158,face=z-k*.057
      station.box(s,header,face,1.24,.146,.039,0x404347)
      station.box(s,header+.028,z-k*.028,1.12,.071,.018,0xa3a59f)
      const glow=new Group(),bulb=new Batch(world)
      bulb.quad([s-.54,header+.034,z],[s+.54,header+.034,z],[s+.54,header+.09,z],[s-.54,header+.09,z],0xeaffec)
      group.add(glow)
      lamps.push(glow)
      closers.push(bulb.finish(glow))
      for(const j of [-1,1]){
        const edge=s+.684*j
        station.box(edge,levels[f]+.004,face,.071,2.151,.06,0x85898a)
        station.box(edge-.021*j,levels[f]+.004,z-k*.018,.011,2.151,.011,0xd4d8d8)
        station.box(edge,levels[f]+.006,z-k*.016,.078,.164,.015,0x434b54)
      }
      const call=s-.786*k
      station.box(call,levels[f]+.884,face,.142,.333,.077,0x434947)
      station.box(call,levels[f]+.897,z-k*.01,.12,.307,.019,0xb6b8b2)
      station.box(call,levels[f]+.973,z+k*.005,.071,.066,.019,0x006baf)
      station.box(call,levels[f]+1.118,z+k*.005,.058,.024,.019,0x44484e)
      for(const offset of [.036,.076,.116])station.box(s,levels[f]+.001,z-k*offset,1.29,.003,.012,0x424649)
    }
    const update=()=>{
      const state=car.state()
      trim.cabin.position.y=state.y
      lamps.forEach((lamp,index)=>{lamp.visible=state.doors[index]>.02})
      car.update()
    }
    update()
    closers.push(trim.dispose,car.dispose)
    return {...car,update}
  })
  closers.push(station.finish(group),signs.finish(group))
  const cars=joinStationContact(shafts[0].contact,shafts[1].contact)
  const deck=([s,y,d]:Point)=>Math.abs(y-low)<.13&&(inside(s,d,side)||inside(s,d,opposite))
  const contact:StationContact={
    floor(from,x,z){
      const p=local(from),q=local([x,from[1],z])
      return cars.floor(p,q[0],q[2])??(deck(q)?low:undefined)
    },
    obstructed(from,to){
      const p=local(from),q=local(to)
      if(cars.obstructed(p,q))return true
      return deck(p)&&!deck(q)&&q[0]<(p[2]<0?opposite[1][0]:ends)-.05&&!shafts.some(car=>car.contains(q))
    },
    advanceSupport:(at,dt)=>cars.advanceSupport?.(local(at),dt),
    interaction(at,apply){
      const p=local(at)
      for(const car of shafts){
        const cue=car.contact.interaction?.(p,apply)
        if(cue)return cue
      }
    },
    canSave:at=>cars.canSave?.(local(at))??true,
    ownsFloor:at=>deck(local(at)),
  }
  function contains(at:Point){
    const p=local(at)
    return deck(p)||shafts.some(car=>car.contains(p))||levels.some(y=>Math.abs(p[1]-y)<.13)&&
      harbourLiftDoors.some(s=>Math.abs(p[0]-s)<harbourLiftCarHalfWidth+.055&&Math.abs(p[2]-harbourLiftCentre)<halfDepth+.055)
  }
  function update(){for(const car of shafts)car.update()}
  function roomCut(){
    const at=new Vector3(...world([0,0,0])),u=new Vector3(...world([1,0,0])).sub(at),v=new Vector3(...world([0,0,1])).sub(at)
    return [new Plane(u.clone().negate(),u.dot(at)+3.58),new Plane(u,-u.dot(at)-7.12),
      new Plane(v.clone().negate(),v.dot(at)+harbourLiftFront-.1),new Plane(v,-v.dot(at)-harbourLiftBack-.1),
      new Plane(new Vector3(0,-1,0),low-.012),new Plane(new Vector3(0,1,0),-low-2.33)]
  }
  return {group,contact,contains,roomCut,update,snapshot:()=>shafts.map(s=>s.state()),
    dispose(){for(const release of closers)release();group.removeFromParent();group.clear()}}
}
