import {clamp,mix,type Route} from './route.js'

export type Flaw='weld'|'joint'|'points'|'crossing'
/** One hard place in the rails. */
export interface Knock {
  s:number
  kind:Flaw
  /** How much the running surface bends there, in radians. A wheel is thrown up by this times its speed. */
  bend:number
  /** The rail it is in: -1 for the left one, 1 for the right one, 0 for both. */
  rail:-1|0|1
}
/** Where a car would stand on the bed against the smooth line of the route: metres up and to the right, radians to the left. */
export interface Unevenness {up:number;right:number;tilt:number}
/** What another track does to this one. */
export interface Meeting {s:number;kind:'points'|'crossing'}

/** How the rails sound against ordinary ones, in decibels. */
export interface Laid {rough:number;ground:number}
/** What years of wheels and weather have left in the rails, each from 0 to 1: short waves on the head that roar, and a groove full of what the street
 * loses. `keen` is how readily a wheel sings there in a bend, 1 for an ordinary one. */
export interface Wear {wavy:number;filled:number;keen:number}
/** Rails from weld to weld that make a stretch of the same age. */
const STRING=5.4

/** How a kind of railway is kept. */
export interface Upkeep {
  /** Metres between two welds. */
  weld:number
  /** Every so many of them is a worn or insulated joint. */
  joint:number
  /** Height of the long waves in the track, in metres. */
  wave:number
  /** Metres that the wheels wander from side to side between the rails. The grooves of a street leave more room, and a tram sways by it. */
  play:number
  /** Metres to the side that long bends of the track wander, which only fast trains answer, and that points throw a bogie. */
  drift:number
  throws:number
  /** How hard its points are against those of a street, where the grooves are deep and worn. */
  frogs:number
}
export const street:Upkeep={weld:18,joint:9,wave:.0038,play:.0095,drift:0,throws:.0035,frogs:1},heavy:Upkeep={weld:25,joint:14,wave:.0016,play:.0013,drift:.0095,throws:.0015,frogs:.6}
const bends:Record<Flaw,number>={weld:.0045,joint:.013,points:.026,crossing:.03}
/** Track settles around its hard places. How deep and how far, in metres. */
const dips:Record<Flaw,number>={weld:0,joint:.0015,points:.0045,crossing:.004},DIP=2.6

/** A number from 0 to 1 that belongs to a place. */
export function hash(seed:number,i:number){
  let h=Math.imul(seed^Math.imul(i,0x9e3779b1),0x85ebca6b)
  h=Math.imul(h^h>>>13,0xc2b2ae35)
  return ((h^h>>>16)>>>0)/4294967296
}
/** Smooth hills and hollows from -1 to 1. */
export function waves(seed:number,at:number){
  const i=Math.floor(at),t=at-i
  return 2*mix(hash(seed,i),hash(seed,i+1),t*t*t*(t*(t*6-15)+10))-1
}

/** The rails under a route as a wheel feels them. Everything belongs to a place, so it is the same on every ride. */
export class Trackbed {
  private readonly seed:number
  private readonly hard:readonly Knock[]
  constructor(key:string,meetings:readonly Meeting[]=[],private readonly upkeep=street){
    this.seed=[...key].reduce((sum,c)=>Math.imul(sum,31)+c.charCodeAt(0)|0,7)
    this.hard=[...meetings].sort((a,b)=>a.s-b.s).filter(({s},i,all)=>!i||s-all[i-1].s>1.2)
      .map(({s,kind},i)=>({s,kind,bend:bends[kind]*upkeep.frogs*mix(.75,1.25,hash(this.seed^5,i)),rail:hash(this.seed^6,i)<.5?-1:1}))
  }
  /** Every hard place that a wheel passes between two others, a smaller one first. */
  visit(from:number,to:number,meet:(knock:Knock)=>void){
    const {weld,joint}=this.upkeep
    for(let i=Math.floor(from/weld);i<=Math.floor(to/weld);i++){
      const s=(i+mix(.3,.7,hash(this.seed,i)))*weld
      if(s<=from||s>to)continue
      const kind=hash(this.seed^1,i)*joint<1?'joint':'weld',worn=hash(this.seed^2,i)
      meet({s,kind,bend:bends[kind]*mix(.35,1.5,worn*worn),rail:([-1,0,1] as const)[Math.floor(hash(this.seed^3,i)*3)]})
    }
    for(let i=this.after(from);i<this.hard.length&&this.hard[i].s<=to;i++)meet(this.hard[i])
  }
  /** Decibels that the rail is rougher here than an ordinary one, and that the ground under it answers louder. Rails that
   * were laid and ground at the same time run on for a few streets, and then older ones follow. */
  laid(s:number):Laid{
    const {seed}=this,long=this.upkeep.weld*STRING,at=s/long,i=Math.floor(at),t=Math.min(1,(at-i)*long/7),u=t*t*(3-2*t)
    const string=(seed:number)=>2*mix(hash(seed,i-1),hash(seed,i),u)-1
    return {rough:6*string(seed^21)+1.4*waves(seed^22,s/21),ground:4*string(seed^23)+1.6*waves(seed^24,s/37)}
  }
  /** Waves run on for a few car lengths. A groove fills in shorter places, and each bend has rails of its own. */
  wear(s:number):Wear{
    const {seed}=this
    return {wavy:clamp((waves(seed^31,s/34)-.28)/.35,0,1),filled:clamp((waves(seed^32,s/21)-.05)/.55,0,1),keen:mix(.15,1.5,hash(seed^33,Math.floor(s/75)))}
  }
  private after(s:number){
    let lo=0,hi=this.hard.length
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(this.hard[mid].s>s)hi=mid
      else lo=mid+1
    }
    return lo
  }
  /** The grain of the running surface from about -1 to 1, in lumps `long` metres apart. `way` 0 lifts both wheels, and 1 one more than the other. */
  grain(s:number,long:number,way:0|1){
    const seed=this.seed^(21+2*way)
    return .7*waves(seed,s/long)+.5*waves(seed^1,s/long/.56)
  }
  shape(s:number,out:Unevenness){
    const {seed,upkeep:{wave,play,drift,throws}}=this
    out.up=wave*(waves(seed^11,s/9)+.4*waves(seed^12,s/3.7))
    out.right=play*(waves(seed^13,s/11)+.3*waves(seed^14,s/4.3))
    out.tilt=wave*.75*(waves(seed^15,s/8)+.35*waves(seed^16,s/3.1))
    if(drift){
      const long=waves(seed^17,s/17)
      out.right+=drift*long
      out.tilt+=drift*.5*long
    }
    for(let i=this.after(s-DIP);i<this.hard.length&&this.hard[i].s<s+DIP;i++){
      const {s:at,kind,rail}=this.hard[i],u=1-((s-at)/DIP)**2,deep=dips[kind]*u*u
      out.up-=deep
      out.tilt-=rail*deep*.7
      if(throws&&(kind==='points'||kind==='crossing'))out.right+=rail*throws*u*u
    }
    return out
  }
}

/** Where two tracks part, a car runs over the blades and then over the crossing of the inner rails, a gauge apart. */
export function parting(route:Route,s:number,way:1|-1,other:Route,at:number):Meeting[]{
  if(s<4||s>route.length-4||at<4||at>other.length-4)return []
  const found:Meeting[]=[{s,kind:'points'}]
  for(let d=4;d<30;d+=.5){
    const p=route.pose(s+way*d),q=other.nearest(p.x,p.z,at-34,at+34)
    if(q.distance<1)continue
    found.push({s:clamp(s+way*d,0,route.length),kind:'points'})
    break
  }
  return found
}
