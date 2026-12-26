import {clamp,smooth} from '../../core/route.js'
import type {Route} from '../../core/route.js'

interface Point {x:number;y:number;z:number}
interface Surface {y:number;id?:unknown;blocked?:boolean}
export interface Street {
  surface(x:number,z:number,y:number):Surface
  /** Metres to the nearest crossing. */
  crossing(x:number,z:number):number
}
export interface Site {
  s:number
  /** The way from the owner's front door to the driver's door, as route metres and metres to the right. */
  way:readonly (readonly [number,number])[]
}
type Line=Pick<Route,'pose'|'stops'|'last'>

/** Metres from the middle of the track to the middle of the car. A tram needs 1.2 and half a car. */
export const LATERAL=1.95
const HALF=2.25,GAP=2.2
const DRIVE=new Set([7,22,25])
export const WALK=new Set([6,10,11,19,23,24])

const ease=(x:number,a:number,b:number)=>smooth((x-a)/(b-a))

/** A straight piece of street, away from stops and crossings, with a house beside it. */
export function findSite(route:Line,street:Street,from:number,to:number):Site|null{
  const look=(s:number,lateral:number)=>{
    const p=route.pose(s,lateral)
    return {...street.surface(p.x,p.z,p.y),base:p.y}
  }
  const level=(s:number,lateral:number)=>{const p=look(s,lateral);return !p.blocked&&Math.abs(p.y-p.base)<.24?Number(p.id):undefined}
  search:for(let s=from;s<=Math.min(to,route.last-60);s+=7){
    if(route.stops.some(stop=>Math.abs(stop.s-s)<44))continue
    for(let d=-14;d<=35;d+=7){
      const p=route.pose(s+d)
      if(Math.abs(p.curvature)>.006||d>-10&&d<20&&street.crossing(p.x,p.z)<8)continue search
    }
    for(const d of [-2.3,0,2.3]){
      if(!DRIVE.has(level(s+d,LATERAL)??-1)||level(s+d,LATERAL+.95)===undefined)continue search
    }
    for(let d=3;d<=24;d+=3)if(level(s+d,LATERAL*(1-ease(d,2,17)))===undefined)continue search
    // Walk out from the car until a wall. That is where the owner lives.
    for(const d of [5,2,8]){
      let wall=0,walk=false
      for(let l=3;l<19;l+=.4){
        const p=look(s+d,l)
        if(p.blocked){wall=l;break}
        if(Math.abs(p.y-p.base)>.8)break
        walk||=WALK.has(Number(p.id))
      }
      if(wall>5&&walk)return {s,way:[[s+d,wall-.3],[s+d,3.2],[s+3.1,2.2],[s+3,.62],[s+.4,.62]]}
    }
  }
  return null
}

/** Every obstruction gives up after the same wait, including when a tram never comes. */
export class TrackWait{
  private age=0
  private waited=0
  near=false
  halted=false
  update(dt:number,gap:number,speed:number){
    this.age+=dt
    if(gap<125)this.near=true
    if(gap<75&&Math.abs(speed)<.15){
      this.waited+=dt
      this.halted=true
    }
    return this.waited>40||this.age>260
  }
  room(gap:number,half:number){return gap<0?Infinity:Math.max(0,gap-HALF-GAP-half)}
}

export type Cue='seen'|'stopped'|'window'|'report'|'sauna'|'engine'|'away'
type Phase='parked'|'called'|'running'|'inside'|'leaving'|'gone'

/**
 * One car left too close to the rails. The driver stops, rings and reports it.
 * Whatever the driver does, its owner turns up in the end and drives away.
 */
export class ParkedCar{
  phase:Phase='parked'
  /** Centre of the car on the route, and its place across it. */
  s:number
  lateral=LATERAL
  speed=0
  skew=.07
  rings=0
  private wait=new TrackWait()
  private time=0
  private walked=0
  constructor(readonly route:Line,readonly site:Site,private readonly cue:(cue:Cue)=>void=()=>{}){this.s=site.s}

  /** What still blocks the way for a tram, seen from its middle. */
  room(s:number,half:number){return this.phase==='gone'?Infinity:this.wait.room(this.s-s,half)}
  get waiting(){return this.phase==='parked'&&this.wait.halted}
  ring(){
    if(this.phase!=='parked'||!this.wait.near)return
    if(++this.rings===1)this.cue('window')
    // Three rings wake up the whole street, so nobody has to report anything.
    else if(this.rings===3)this.call()
  }
  report(){
    if(this.phase!=='parked')return false
    this.cue('report')
    this.call()
    return true
  }
  private call(){this.phase='called';this.time=0}
  /** Leave without the owner, for when somebody else needs the track. */
  hurry(){if(this.phase!=='gone'&&this.phase!=='leaving'){this.phase='leaving';this.time=0;this.cue('engine')}}

  update(dt:number,tram:{s:number;speed:number},ahead=Infinity){
    const gap=this.s-tram.s
    this.time+=dt
    if(this.phase==='parked'){
      const {near,halted}=this.wait
      const late=this.wait.update(dt,gap,tram.speed)
      if(!near&&this.wait.near)this.cue('seen')
      if(!halted&&this.wait.halted)this.cue('stopped')
      if(late)this.call()
    }else if(this.phase==='called'&&this.time>2.6){this.phase='running';this.time=0;this.cue('sauna')}
    else if(this.phase==='running'){
      this.walked+=dt*3.5
      if(this.walked>=this.length){this.phase='inside';this.time=0}
    }else if(this.phase==='inside'&&this.time>1.5){this.phase='leaving';this.time=0;this.cue('engine')}
    else if(this.phase==='leaving'){
      const gone=this.s-this.site.s
      this.speed=clamp(Math.min(this.speed+1.9*dt,Math.sqrt(4*Math.max(0,ahead-6))),0,9.5)
      this.s+=this.speed*dt
      this.lateral=LATERAL*(1-ease(gone,2,17))
      this.skew=.07*(1-ease(gone,0,3))+(gone>2&&gone<17?.13*Math.sin((gone-2)/15*Math.PI):0)
      if(gap>95||this.time>30||this.s>this.route.last-8){this.phase='gone';this.cue('away')}
    }
  }
  private get length(){
    let sum=0
    const {way}=this.site
    for(let i=1;i<way.length;i++)sum+=Math.hypot(way[i][0]-way[i-1][0],way[i][1]-way[i-1][1])
    return sum
  }
  /** The car's place and heading in the world. */
  get pose(){
    const p=this.route.pose(this.s,this.lateral)
    const c=Math.cos(this.skew),k=Math.sin(this.skew)
    return {x:p.x,y:p.y,z:p.z,tx:p.tx*c+p.tz*k,tz:p.tz*c-p.tx*k}
  }
  /** The owner on the way to the car. */
  owner():Point&{yaw:number}|null{
    if(this.phase!=='running')return null
    const {way}=this.site
    let left=this.walked
    for(let i=1;i<way.length;i++){
      const [a,b]=way[i-1],[c,d]=way[i],l=Math.hypot(c-a,d-b)
      if(left>l&&i<way.length-1){left-=l;continue}
      const f=Math.min(1,left/l),p=this.route.pose(a+(c-a)*f,b+(d-b)*f)
      const u=(c-a)/l,v=(d-b)/l
      // Right of the track is its heading turned a quarter clockwise.
      return {x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-(p.tx*u-p.tz*v),-(p.tz*u+p.tx*v))}
    }
    return null
  }
}
