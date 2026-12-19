import {Batch,stationFrame,stationShell,type Station,type Point} from '../stations/frame.js'
import {createLiftCar} from '../access/lift-car.js'
import {core} from './harbour-gallery.js'
import {joinStationContact} from '../access/street-portal.js'
import {concourseSigns} from '../access/concourse-signs.js'
import type {StationContact} from '../access/walk-surface.js'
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

type Origin={world:(p:Point)=>Point;local:(p:Point)=>Point;levels:readonly [number,number]}
export function createHarbourLifts({world,local,levels}:Origin,stationData:Station){
  const island=stationFrame(stationShell(stationData))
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
  station.box(5.35,low+2.335,facade,4.76,.205,.048,0xe6e6db)
  station.box(5.35,low+2.54,facade,4.76,.23,.048,0xd91f20)
  station.box(5.35,low+2.77,facade,4.76,1.35,.048,0x444543)
  for(let i=0;i<42;i++)station.box(3.018+.114*i,low+2.77,facade+.039,.057,1.35,.042,0x292c30)
  const [x,,z]=world([5.35,0,facade+.026])
  const into:Along=[east[2]-origin[2],origin[0]-east[0]]
  signs.face([x,z],into,low+2.54,4.67,.23,'name')
  const shafts=harbourLiftDoors.map((s,ix)=>{
    const hint='Lift '+(ix+1)
    const car=createLiftCar({cx:s,cz:harbourLiftCentre,width:harbourLiftCarHalfWidth,depth:halfDepth,
      door:leafHalf,levels,upperSide:-1,travel:harbourLiftTravelSeconds,atBottom:ix===1,
      name:'Ruoholahti '+hint,cab:'Ruoholahti actual shaft '+(ix+1)+' cabin',hint,
      destinations:[hint+' to ticket hall',hint+' to platform']})
    car.group.position.set(...origin)
    car.group.rotation.y=Math.atan2(origin[2]-east[2],east[0]-origin[0])
    group.add(car.group)
    for(const f of [0,1] as const){
      const k=f?1:-1,z=harbourLiftCentre+(halfDepth+.176)*k
      const [x,,v]=world([s,0,z])
      const inward:Along=[(east[2]-origin[2])*k,(origin[0]-east[0])*k]
      signs.face([x,v],inward,levels[f]+2.35,1.18,.238,'lift')
      const [a,,b]=world([s+k*.699,0,z])
      signs.face([a,b],inward,levels[f]+2.35,.2,.238,{letter:String(ix+1)})
    }
    closers.push(car.dispose)
    return car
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
      for(const [i,car] of shafts.entries()){
        const cue=car.contact.interaction?.(p,apply)
        if(cue)return cue.label==='Call lift'?{...cue,label:'Call lift '+(i+1)}:cue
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
