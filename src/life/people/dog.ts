import {Matrix4,Vector3} from 'three'
import {ease,type Form} from './body/clay.js'
import {breedOf,breeds,buildDog,strikeDog,type Mood} from './body/dog.js'
import type {Detail} from './body/figure.js'
import type {Stance} from './body/pose.js'
import type {StreetPerson} from './index.js'
import {transform,type Part} from './kit.js'

export interface Dog {side:number;rise:number;sniff:boolean}
/** Metres that a dog walks ahead of whoever holds the lead. */
const AHEAD=.78
/** Metres from the owner to just before the nose of a dog that sniffs. */
export const noseOf=(id:number)=>AHEAD+.63*breeds[breedOf(id)].scale
/** A place that is faster than this many metres a second is a jump. */
const JUMP=7
const base=new Matrix4(),hand=new Vector3()
const turn=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))

/** A dog on a lead goes where its owner does, on its own four feet. It turns the way it moves,
 * so it goes round a corner and crosses to the other side instead of sliding there. */
export class Pet {
  x=0;y=0;z=0;yaw=0
  private readonly mood:Mood={sit:0,sniff:0,effort:0}
  private readonly collar=new Vector3()
  private side=0
  private walked=0
  private time=-Infinity
  readonly breed:number
  /** Shoulder height as a share of that of the dog in `body/dog.ts`. */
  readonly size:number
  readonly strap:number
  constructor(private readonly id:number){
    this.breed=breedOf(id)
    const {scale,strap}=breeds[this.breed]
    this.size=scale
    this.strap=strap
  }
  form(level:Detail):Form{return buildDog(this.breed,level)}
  follow({x,y,z,yaw,speed}:StreetPerson,{side,rise,sniff}:Dog,time:number){
    const {mood}=this,dt=time-this.time,fresh=!(dt>=0&&dt<1),soon=(rate:number)=>fresh?1:-Math.expm1(-rate*dt)
    this.side+=(side-this.side)*soon(2.5)
    const c=Math.cos(yaw),s=Math.sin(yaw),px=x+this.side*c-AHEAD*s,pz=z-this.side*s-AHEAD*c,dx=px-this.x,dz=pz-this.z,way=Math.hypot(dx,dz)
    const jump=fresh||way>JUMP*dt+.05,pace=jump?Math.abs(speed):dt?way/dt:mood.effort
    if(jump)this.yaw=yaw
    else{
      this.walked+=way
      if(way>.2*dt)this.yaw+=turn(this.yaw,Math.atan2(-dx,-dz))*soon(9)
    }
    this.x=px;this.z=pz
    this.y=jump?y+rise:this.y+(y+rise-this.y)*soon(14)
    this.time=time
    if(!dt)return
    const walks=ease(pace/.7),still=!speed&&walks<.2
    mood.effort+=(walks-mood.effort)*soon(9)
    mood.sniff+=(Number(sniff)-mood.sniff)*soon(5)
    mood.sit+=(Number(still&&!sniff)-mood.sit)*soon(still?2.6:7)
  }
  /** Stand as it does now, or `further` metres on. */
  strike(out:Float32Array,at:number,further=0){
    this.collar.copy(strikeDog(this.id,this.mood,this.walked+further,this.time,out,at))
  }
  /** Where the lead meets the collar. */
  held(out:Vector3){return out.copy(this.collar).applyMatrix4(transform(null,this.x,this.y,this.z,0,this.yaw,0,1,1,1,base))}
}

/** The lead from a hand, in the frame of the person who stands at `owner`, to the collar. */
export function leads(part:Part){
  const bar=part(40,({box})=>box(undefined,0,0,0,1,1,1)),level=new Matrix4(),end=new Vector3()
  return (owner:Matrix4,palm:Stance['palms'][number],pet:Pet,far:boolean)=>{
    const {x,y:from,z}=hand.set(...palm).applyMatrix4(owner),to=pet.held(end),steps=far?1:7
    // It hangs in a bow while the dog is near, and is straight when it is not.
    const dx=(to.x-x)/steps,dz=(to.z-z)/steps,dy=to.y-from,slack=Math.max(.1,1.45-1.25*Math.hypot(to.x-x,dy,to.z-z))
    let y=from
    for(let i=1;i<=steps;i++){
      const t=i/steps,next=from+dy*t-slack*t*(1-t),up=next-y
      bar(level,pet.strap,x+dx*(i-.5),(y+next)/2,z+dz*(i-.5),Math.atan2(-up,dz),Math.atan2(dx,Math.hypot(up,dz)),0,.0085,.0085,Math.hypot(dx,up,dz)+.003)
      y=next
    }
  }
}
