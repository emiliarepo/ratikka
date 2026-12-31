import {Object3D} from 'three'
import {initialLevel} from '../render/levels.js'
import {clamp} from '../core/route.js'
import type {Load,Suspension} from '../core/suspension.js'

/* Doors in their tracks, the arms of wipers and curtains have some play, and answer the same floor as the head of whoever looks at them. */

/** How a kind of thing gives way: its own speed in rad/s and how soon it is calm, what a push to the side, a push along the car and a knock do to it, and the most of it. */
interface Play {rate:number;damping:number;aside:number;ahead:number;knock:number;most:number}
const TAU=2*Math.PI
const plays={
  /** Metres that a leaf goes in and out with its rubber. It stops hard in its track. */
  door:{rate:TAU*8,damping:.16,aside:.5,ahead:0,knock:4,most:.003},
  /** Radians that an arm turns about its foot. */
  wiper:{rate:TAU*9,damping:.14,aside:1.5,ahead:0,knock:8,most:.006},
  /** Metres aside for each metre down. A band holds it in the middle, so it swings quicker than a free one. */
  curtain:{rate:TAU*1.2,damping:.16,aside:.8,ahead:.8,knock:.5,most:.09},
} satisfies Record<string,Play>
export type Kind=keyof typeof plays
/** Smaller than anybody sees. A door that is this calm counts as shut. */
const STILL=4e-5
/** How a thing in a track comes back from its stop. */
const BACK=-.4

/** Say that this has play. Whoever places it adds `quiver` to where it belongs. */
export function loosen<T extends Object3D>(thing:T,kind:Kind){
  thing.userData.play=kind
  return thing
}
const now=(value:unknown)=>typeof value==='number'?value:0
/** How far a thing is from its place, to the side or about its foot. */
export const quiver=(thing:Object3D)=>now(thing.userData.quiver)
/** How far it has swung along its body. */
export const sway=(thing:Object3D)=>now(thing.userData.sway)

export class Shiver implements Load{
  along=0
  high=1.6
  private x=0;private vx=0;private z=0;private vz=0
  private readonly play:Play
  /** No two rattle alike. */
  private readonly rate:number
  constructor(private readonly thing:Object3D,readonly body:number,n:number){
    this.play=plays[thing.userData.play as Kind]
    this.rate=this.play.rate*(.9+.2*(n*.618%1))
  }
  /** All of them in these bodies. */
  static in(sections:readonly {group:Object3D}[]){
    const found:Shiver[]=[]
    for(const [i,{group}] of sections.entries())group.traverse(o=>{
      if(typeof o.userData.play==='string')found.push(new Shiver(o,i,found.length))
    })
    // A phone shows none of them, and hears a door all the same.
    if(initialLevel.compact)return [new Shiver(loosen(new Object3D,'door'),0,0)]
    return found
  }
  /** How hard it struck its stop in this step, from 0 to 1. */
  struck=0
  join(car:Suspension,shown:boolean){
    if(shown===car.loads.has(this))return
    if(shown)car.loads.add(this)
    else{
      car.loads.delete(this)
      this.calm()
    }
  }
  /** It moves on, and is heard, but nobody sees it. */
  hide(){this.thing.userData.quiver=this.thing.userData.sway=0}
  calm(){
    this.x=this.vx=this.z=this.vz=this.struck=0
    this.hide()
  }
  push(dt:number,forward:number,right:number,up:number,tilt:number){
    const {rate,play:{damping,aside,ahead,knock,most}}=this
    this.vx-=(aside*right+knock*(up+.5*tilt)+rate*(rate*this.x+2*damping*this.vx))*dt
    this.x+=this.vx*dt
    if(Math.abs(this.x)>most){
      this.struck=Math.max(this.struck,Math.min(1,Math.abs(this.vx)/(rate*most)-1))
      this.x=clamp(this.x,-most,most)
      this.vx*=BACK
    }
    if(!ahead)return
    this.vz-=(ahead*forward+rate*(rate*this.z+2*damping*this.vz))*dt
    this.z=clamp(this.z+this.vz*dt,-most,most)
  }
  show(){
    const {userData}=this.thing,still=(x:number)=>Math.abs(x)<STILL?0:x
    // A leaf that turns back stands at its place for a moment, and is not at rest there.
    const moves=Math.abs(this.x)+Math.abs(this.vx)/this.rate>STILL
    userData.quiver=moves?this.x||STILL:0
    userData.sway=still(this.z)
  }
}
