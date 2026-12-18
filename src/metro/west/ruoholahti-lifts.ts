import {Batch,type Point} from '../stations/frame.js'
import {createLiftCar} from '../access/lift-car.js'
import {joinStationContact} from '../access/street-portal.js'
import {concourseSigns} from '../access/concourse-signs.js'
import type {StationContact} from '../access/walk-surface.js'
import {Group,ShapeUtils,Vector2,Plane,Vector3} from 'three'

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
export const harbourLiftLowerPath:Along[]=[[2.96,harbourLiftBack],[7.72,harbourLiftBack],[7.72,8.82],
  [8.46,10.04],[9.49,11.43],[12.23,11.43],[12.23,13.20],[7.62,13.20],[5.63,11.90],[2.96,11.90]]
const inside=(s:number,d:number,p:Along[])=>p.reduce((yes,[x,z],i)=>{
  const [a,b]=p[(i+1)%p.length];return yes!==((z>d)!==(b>d)&&s<(a-x)*(d-z)/(b-z)+x)
},false)
export const harbourLiftTravelSeconds=26.18 // 28s observed call/ride route reference, game timer includes both leaf phases.

type Origin={world:(p:Point)=>Point;local:(p:Point)=>Point;levels:readonly [number,number]}
export function createHarbourLifts({world,local,levels}:Origin){
  const group=new Group(),closers: (()=>void)[]=[]
  group.name='Ruoholahti: two real through-car lift shafts and the western platform lobby'
  const station=new Batch(world)
  const rt=harbourLiftLowerPath,low=levels[1]
  // The lift exits to the outer edge on the eastbound side, not into the
  // escalator core or across either rail. Continue past the rightmost edge
  // on the exact packed platform level.
  const polygon=(batch:Batch,p:Along[],height:number,tint:number)=>{
    for(const [a,b,c] of ShapeUtils.triangulateShape(p.map(([s,d])=>new Vector2(s,d)),[])){
      const f=(j:number):Point=>[p[j][0],height,p[j][1]]
      batch.quad(f(a),f(b),f(c),f(c),tint)
    }
  }
  polygon(station,rt,low-.005,0xbabbb0);polygon(station,rt,low+3.26,0x414d55)
  for(let i=1;i<rt.length;i++){
    if(i===5)continue // existing platform, not a newly playable door
    const [a,b]=rt[i],[c,d]=rt[(i+1)%rt.length]
    const f=(x:number,z:number,y:number):Point=>[x,low+y,z]
    for(const [lo,hi,tint] of [[0,.23,0x596368],[.23,2.43,0x9faeac],[2.43,2.59,0xc52d26],[2.59,3.26,0xb9c3c0]] as const)
      station.quad(f(a,b,lo),f(c,d,lo),f(c,d,hi),f(a,b,hi),tint,[.76,.86,1,.9])
  }
  for(const [a,b] of [[2.96,3.62],[4.90,5.80],[7.08,7.72]])station.box((a+b)/2,low,harbourLiftBack,b-a,3.24,.096,0x9faeac)
  for(const s of [3.61,5.38,7.0])station.box(s,low+3.19,7.82,1.30,.03,.11,0xf4f3e5)
  const origin=world([0,0,0]),east=world([1,0,0])
  const signs=concourseSigns(station,'Ruoholahti','Gräsviken')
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
      const k=f?1:-1,z=harbourLiftCentre+(halfDepth+.137)*k
      const [x,,v]=world([s,0,z])
      const inward:Along=[(east[2]-origin[2])*k,(origin[0]-east[0])*k]
      signs.face([x,v],inward,levels[f]+2.35,1.18,.238,'lift')
      const [a,,b]=world([s+k*.699,0,z])
      signs.face([a,b],inward,levels[f]+2.35,.2,.238,{letter:String(ix+1)})
    }
    closers.push(car.dispose)
    return car
  })
  for(const s of [8.44,10.36,11.67])station.box(s,low+3.18,s<9?11.58:12.32,.17,.052,1.34,0xfffcf6)
  closers.push(station.finish(group),signs.finish(group))
  const cars=joinStationContact(shafts[0].contact,shafts[1].contact)
  const lobby=([s,y,d]:Point)=>Math.abs(y-low)<.13&&inside(s,d,rt)
  const contact:StationContact={
    floor(from,x,z){
      const p=local(from),q=local([x,from[1],z])
      return cars.floor(p,q[0],q[2])??(lobby(q)?low:undefined)
    },
    obstructed(from,to){
      const p=local(from),q=local(to)
      if(cars.obstructed(p,q))return true
      return lobby(p)&&!lobby(q)&&q[0]<rt[5][0]-.05&&!shafts.some(car=>car.contains(q))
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
    ownsFloor:at=>lobby(local(at)),
  }
  function contains(at:Point){
    const p=local(at)
    return lobby(p)||shafts.some(car=>car.contains(p))||levels.some(y=>Math.abs(p[1]-y)<.13)&&
      harbourLiftDoors.some(s=>Math.abs(p[0]-s)<harbourLiftCarHalfWidth+.055&&Math.abs(p[2]-harbourLiftCentre)<halfDepth+.055)
  }
  function update(){for(const car of shafts)car.update()}
  function roomCut(){
    const at=new Vector3(...world([0,0,0])),u=new Vector3(...world([1,0,0])).sub(at),v=new Vector3(...world([0,0,1])).sub(at)
    return [new Plane(u.clone().negate(),u.dot(at)+8.63),new Plane(u,-u.dot(at)-11.94),
      new Plane(v.clone().negate(),v.dot(at)+10.25),new Plane(v,-v.dot(at)-13.30),
      new Plane(new Vector3(0,-1,0),low+.018),new Plane(new Vector3(0,1,0),-low-3.28)]
  }
  return {group,contact,contains,roomCut,update,snapshot:()=>shafts.map(s=>s.state()),
    dispose(){for(const release of closers)release();group.removeFromParent();group.clear()}}
}
