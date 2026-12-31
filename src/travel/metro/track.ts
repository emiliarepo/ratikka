import {clamp} from '../../core/route.js'
import {hash,heavy,Trackbed} from '../../core/trackbed.js'
import type {MetroDirection} from './data.js'
import type {Station} from '../../stations/parts/platforms/index.js'

/** The rails of one direction. The same welds rock the cars and knock below them. */
export const metroBed=(direction:0|1)=>new Trackbed('metro '+direction,[],heavy)

/** What the wheels run on. */
export interface Rail {
  /** Decibels that the rail is rougher than an ordinary one. */
  rough:number
  /** Decibels that the ground under it answers louder. */
  ground:number
  /** From 0 to 1: short waves that wheels wear into the rail where they slip, in curves and before a platform. */
  ribbed:number
}
/** What stands around a train or a person. */
export interface Room {
  /** From 0, open sky or a wide hall, to 1, the wall of a tunnel right outside the window. */
  walls:number
  /** From 0 to 1: how much of a station answers. */
  hall:number
  /** Seconds until that station is quiet again. */
  seconds:number
}
/** Metres between two doors from one tunnel to the other. */
const DOORS=170
/** Half a platform, and the metres on which a tunnel opens into its hall. */
const HALF=62,MOUTH=26
/** Metres before the middle of a platform where trains brake. */
const BRAKING=230
const part=(x:number)=>{const u=clamp(x,0,1);return u*u*(3-2*u)}

export type Line=Pick<MetroDirection,'id'|'bore'|'surface'|'underpass'|'bridge'|'corridorSections'|'stops'>

/** How a stretch of the Metro sounds under and around a train. Everything belongs to a place, so it is the same on every ride. */
export class MetroTrack{
  readonly bed:Trackbed
  private readonly seed:number
  private readonly halls:{s:number;seconds:number}[]
  constructor(private readonly line:Line,stations:readonly Pick<Station,'id'|'platform'>[]){
    this.bed=metroBed(line.id)
    this.seed=211+line.id
    this.halls=line.stops.map(({s,station})=>{
      const platform=stations.find(({id})=>id===station)?.platform
      // Wide halls ring for longer. Under a roof in the open little comes back.
      const [,b,c]=platform??[],wide=b&&c?Math.hypot(b[0]-c[0],b[2]-c[2]):20
      return {s,seconds:this.under(s)?1.2+.052*clamp(wide,8,42):.9}
    })
  }
  /** Whether there is rock or a roof over the track. */
  private under(s:number){
    const {bore,surface,underpass,corridorSections}=this.line,span=corridorSections?.find(p=>p.fromS<=s&&s<=p.toS)
    if(span)return span.kind==='covered'
    return !surface||!!bore&&s>=bore[0]&&s<=bore[1]||!!underpass&&s>=underpass[0]&&s<=underpass[1]
  }
  private bridge(s:number){
    const {bridge,corridorSections}=this.line
    return !!bridge&&s>bridge[0]&&s<bridge[1]||!!corridorSections?.some(p=>p.kind==='bridge'&&p.fromS<=s&&s<=p.toS)
  }
  rail(s:number,curvature=0):Rail{
    const {rough,ground}=this.bed.laid(s),bend=part(Math.abs(curvature)*280)
    const brake=this.halls.reduce((most,h)=>Math.max(most,part((s-h.s+BRAKING)/60)*part((h.s-20-s)/60)),0)
    return {
      rough:rough+2.5*bend+1.5*brake,
      ground:ground+(this.bridge(s)?5:this.under(s)?0:-2),
      ribbed:clamp(.75*bend+.6*brake,0,1)*hash(this.seed,Math.floor(s/90)),
    }
  }
  room(s:number):Room{
    const {seed,halls}=this,near=halls.reduce((a,b)=>Math.abs(b.s-s)<Math.abs(a.s-s)?b:a)
    const inside=part((HALF+MOUTH-Math.abs(near.s-s))/MOUTH)
    // The mouth of a tunnel is passed within a carriage or two.
    const under=(Number(this.under(s-9))+Number(this.under(s-3))+Number(this.under(s+3))+Number(this.under(s+9)))/4
    const door=(Math.floor(s/DOORS)+.3+.4*hash(seed^9,Math.floor(s/DOORS)))*DOORS
    const gap=part(1-Math.abs(s-door)/9)
    return {walls:under*(1-inside)*(1-.7*gap),hall:inside*(under>.5?1:.3),seconds:near.seconds}
  }
}
