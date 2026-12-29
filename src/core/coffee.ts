import {Balance} from './balance.js'
import {finite,numbers,record} from './rc.js'
import {clamp} from './route.js'
import type {Load} from './suspension.js'

/** How fast coffee goes from side to side in a cup of its width, in rad/s, and how fast that dies down. It is calm after two seconds. */
const RATE=23,CALM=1.4
/** The push in m/s² that takes a full cup over its rim, and how much more a nearly empty one stands. A gentle stop comes to 1.15 with
 * what sloshes, a lively bend to 1.3, the full service brake to 1.5 and an emergency stop, which costs half a cup, to 2.9. */
const BRIM=1.4,DEEPER=3
/** What goes over within so many seconds is one spill. */
const ONCE=2
/** Seconds after which coffee on a desk is long dry. */
const LONG=3600

export interface CoffeeLeft {
  /** The share of a full cup. */
  left:number
  /** Seconds since it was poured and since it last went over. */
  age:number;dry:number
  /** What lies on the desk ahead of the cup, to its right, behind it and to its left, as shares of a cup. */
  stains:number[]
}

export const isCoffeeLeft=(value:unknown):value is CoffeeLeft=>record(value)&&finite(value.left)&&value.left>=0&&value.left<=1&&
  finite(value.age)&&finite(value.dry)&&numbers(value.stains)&&value.stains.length===4&&value.stains.every(part=>part>=0&&part<=1)

/** The coffee of whoever drives, for one trip. It feels the car through its springs. */
export class Coffee implements Load{
  body=0
  along=0
  high=1.4
  left=1
  age=0
  dry=LONG
  spills=0
  readonly stains=[0,0,0,0]
  private readonly surface=new Balance({fore:RATE,side:RATE*1.03,damping:CALM/RATE,brace:0,after:1})
  constructor(saved?:CoffeeLeft){
    if(!saved)return
    const {left,age,dry,stains}=saved
    Object.assign(this,{left,age,dry})
    for(const [i,stain] of stains.entries())this.stains[i]=stain
  }
  /** How far the surface leans ahead and to the right, as the push in m/s² that would hold it there. */
  get ahead(){return this.surface.forward*RATE*RATE}
  get aside(){return this.surface.right*(RATE*1.03)**2}
  /** Metres that the cup itself hops. */
  get hop(){return this.surface.up}
  push(dt:number,forward:number,right:number,up:number){
    this.age+=dt
    this.dry+=dt
    this.surface.push(dt,forward,right,up)
    const {ahead,aside,stains}=this,left=clamp(1-(Math.hypot(ahead,aside)-BRIM)/DEEPER,.1,this.left),lost=this.left-left
    if(!lost)return
    if(this.dry>ONCE)this.spills++
    this.dry=0
    this.left=left
    const sum=Math.abs(ahead)+Math.abs(aside)
    stains[ahead>0?0:2]+=lost*Math.abs(ahead)/sum
    stains[aside>0?1:3]+=lost*Math.abs(aside)/sum
  }
  save():CoffeeLeft{
    const {left,age,dry,stains}=this
    return {left,age,dry,stains:[...stains]}
  }
}
