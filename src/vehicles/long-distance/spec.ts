// What a long-distance train is made of. The timetable gives its vehicles from the front.
import type {Route,Section} from '../../core/route.js'
import {shiftAt,stockOf,unitsOf,type Coupled} from '../commuter/coupling.js'

export type Carriage='loco'|'deck'|'driving'|'sleeper'|'diner'|'low'
export interface Vehicle {
  kind:Carriage
  /** The class, as in the register. */
  type:string
  length:number
  /** The end with a cab, as seen from the front of the train: 1 looks ahead and -1 back. */
  cab:-1|0|1
  /** Entrances, in metres ahead of the middle. */
  doors:readonly number[]
}
export const HALF_WIDTH=1.6

// Lengths over the couplers are from the open data on train compositions.
const kinds:Readonly<Record<string,[kind:Carriage,length:number]>>={
  Sr1:['loco',18.95],Sr2:['loco',18.8],Sr3:['loco',19.4],
  Edo:['driving',27.4],Edg:['deck',26.5],ERd:['diner',26.4],Rx:['diner',26.4],
  Edm:['sleeper',26.4],CEmt:['sleeper',26.4],Sm3:['low',25.9],Sm6:['low',26.35],
}
const entrances:Readonly<Record<Carriage,readonly number[]>>={
  loco:[],diner:[],deck:[-7.55,7.55],driving:[-7.55,7.55],sleeper:[-11.4,11.4],low:[-10.2],
}
/** The end cars of a Pendolino are longer. */
const nose:Readonly<Record<string,number>>={Sm3:28.14,Sm6:27.65}
/** Cars in one Pendolino unit. */
const unit=(type:string)=>type==='Sm3'?6:7

const known=new Map<string,readonly Vehicle[]>()
export function vehiclesOf(cars='Sr3 Ed Ed Edfs ERd CEd Edo'):readonly Vehicle[]{
  let list=known.get(cars)
  if(!list){
    const types=cars.split(' ')
    const middle=types.length/2
    list=types.map((type,i)=>{
      const [kind,length]=kinds[type]??['deck',26.4]
      const per=unit(type),place=i%per
      const cab=kind==='low'?place===0?1:place===per-1?-1:0:
        kind==='driving'?i<middle?1:-1:0
      // The doors of a Pendolino are at the outer end of each half of the train.
      const doors=kind==='low'&&place>=per/2?entrances.low.map(z=>-z):entrances[kind]
      return {kind,type,length:kind==='low'&&cab?nose[type]??length:length,cab,doors}
    })
    known.set(cars,list)
  }
  return list
}

/** The run of a train, as far as its length goes. */
export type FarRun=Coupled & {start?:number,trip?:{cars?:string,length?:number}}

// A long-distance train of any length has its place this far from the end at the buffers in Helsinki.
// So it stops at the same point as all others, and stays where it is when it turns round.
const HEAD=54
const USUAL=178
/** The most that any train can be on one side of its place. */
export const LONGEST=306

type On=Pick<Route,'far'|'stops'|'line'>
const outbound=(route:On)=>!route.stops[0].edge
const shift=(route:On,run:FarRun|undefined,s:number)=>run?shiftAt(route,unitsOf({run}),stockOf(route,{run}),s):0
/** How far a train goes ahead of its place s on the route, and behind it. half is that of a whole commuter train. */
export function ahead(route:On,run?:FarRun,half=HEAD,s=route.stops[0].s){
  return !route.far?half+shift(route,run,s):outbound(route)?(run?.trip?.length??USUAL)-HEAD:HEAD
}
export function behind(route:On,run?:FarRun,half=HEAD,s=route.stops[0].s){
  return !route.far?half-shift(route,run,s):outbound(route)?HEAD:(run?.trip?.length??USUAL)-HEAD
}
/** Where each vehicle stands, from the front of the train. */
export function farSections(route:Route,s:number,run?:FarRun):Section[]{
  const lengths=vehiclesOf(run?.trip?.cars).map(v=>v.length),total=lengths.reduce((a,b)=>a+b,0)
  return route.sections(s+ahead(route,run)-total/2,lengths)
}

export interface Doorway {x:number;y:number;z:number;out:readonly [dx:number,dz:number];open:number}
export interface AtPlatform {
  uid:string
  /** The platform number, such as 11. */
  track:number
  /** People may get on. */
  leaves:boolean
  /** Everybody gets off. */
  ends:boolean
  doors:Doorway[]
}
interface Entry {s:number;uid:string;stop?:number;doors?:number;doorSide?:1|-1;run:FarRun}
const FLOOR=.55
/** The doors beside the platform of a train that stands at a stop, or null while it runs or keeps them shut. */
export function doorsOf(route:Route,{s,uid,stop=-1,doors:open=0,doorSide=1,run}:Entry):AtPlatform|null{
  const at=stop<0?undefined:route.stops[stop]
  if(!at||at.edge||at.closed)return null
  const list=vehiclesOf(run.trip?.cars),doors:Doorway[]=[]
  for(const [i,{x,y,z,yaw,pitch}] of farSections(route,s,run).entries()){
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw),dx=-fz*doorSide,dz=fx*doorSide
    for(const along of list[i].doors)doors.push({x:x+fx*along+dx*HALF_WIDTH,y:y+Math.tan(pitch)*along+FLOOR,z:z+fz*along+dz*HALF_WIDTH,out:[dx,dz],open})
  }
  const last=route.stops.length-1
  return {uid,track:Number(at.platform)||0,leaves:stop<last,ends:stop===last,doors}
}
/** Every long-distance train that stands at a platform now. A train that stands still keeps its places, which are slow to find. */
export function atPlatforms(routes:Readonly<Record<string,Route>>){
  let known=new Map<string,AtPlatform&{s:number;side?:number}>()
  return (traffic:readonly (Entry&{key:string})[]):readonly AtPlatform[]=>{
    const now:typeof known=new Map()
    for(const t of traffic){
      const route=routes[t.key]
      if(!route.far||(t.stop??-1)<0)continue
      const old=known.get(t.uid)
      if(old&&old.s===t.s&&old.side===t.doorSide&&old.ends===(t.stop===route.stops.length-1)){
        for(const d of old.doors)d.open=t.doors??0
        now.set(t.uid,old)
        continue
      }
      const at=doorsOf(route,t)
      if(at)now.set(t.uid,{...at,s:t.s,side:t.doorSide})
    }
    known=now
    return [...now.values()]
  }
}
