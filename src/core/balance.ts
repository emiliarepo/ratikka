import {clamp} from './route.js'
import type {Load,Suspension} from './suspension.js'

/** How somebody holds the head over the seat or the floor. */
export interface Posture {
  /** Natural speed of the upper body on its hips or feet, forward and to the side, in rad/s. */
  fore:number
  side:number
  damping:number
  /** Share of a steady push that the muscles learn to hold, and how many seconds that takes. */
  brace:number
  after:number
}
const TAU=2*Math.PI
export const driver:Posture={fore:TAU*1.45,side:TAU*1.7,damping:.5,brace:.7,after:.8}
export const seated:Posture={fore:TAU*1.3,side:TAU*1.5,damping:.45,brace:.65,after:1}
export const standing:Posture={fore:TAU*.85,side:TAU*.95,damping:.45,brace:.6,after:1.1}
/** The spine passes slow heaves on and softens knocks. */
const SPINE=TAU*3.6,GIVE=.4

/** The head of somebody aboard. It stays behind when the floor goes, comes too far, and settles as the muscles catch it. */
export class Balance implements Load{
  body=0
  along=0
  high=2
  /** Metres from where the head rests, forward, to the right and up. */
  forward=0;right=0;up=0
  private vForward=0;private vRight=0;private vUp=0
  /** What the muscles hold by now. */
  private held=0;private aside=0
  /** Somebody else's muscles, if they are not those of the posture. */
  protected readonly brace?:number
  protected readonly after?:number
  constructor(public posture:Posture){}
  rest(){this.forward=this.right=this.up=this.vForward=this.vRight=this.vUp=this.held=this.aside=0}
  push(dt:number,forward:number,right:number,up:number){
    const {fore,side,damping}=this.posture,{brace=this.posture.brace,after=this.posture.after}=this,k=1-Math.exp(-dt/after)
    this.held+=(forward*brace-this.held)*k
    this.aside+=(right*brace-this.aside)*k
    this.vForward+=(this.held-forward-fore*(fore*this.forward+2*damping*this.vForward))*dt
    this.vRight+=(this.aside-right-side*(side*this.right+2*damping*this.vRight))*dt
    this.vUp+=(-up-SPINE*(SPINE*this.up+2*GIVE*this.vUp))*dt
    this.forward+=this.vForward*dt
    this.right+=this.vRight*dt
    this.up+=this.vUp*dt
  }
}

/** Radians that the head bows and tips for each m/s² that the body gives way to. */
const BOW=.017,TIP=.011
/** A neck gives less and less, and never more than this many radians. */
const GIVES=.014,eased=(x:number)=>GIVES*Math.tanh(x/GIVES)
/** How fast the head nods on its neck in rad/s and how soon it is calm, and the radians that it is thrown for each metre that the floor jumps. */
const NECK=TAU*4.6,CALM=.34,THROWN=4,ROCKED=2.4
/** Breaths in a second, and the metres that each lifts the eyes. The horizon stays, for so slow a swing would make people sick. */
const BREATHS=.24,CHEST=.0016

/** The head of the player on its neck. The body carries it, a knock throws it for a moment, and it breathes. */
export class Neck extends Balance{
  private down=0;private left=0
  private vDown=0;private vLeft=0
  /** Whoever sees the horizon finds it again within a second, also while the push goes on. */
  protected override readonly brace=1
  protected override readonly after=.5
  /** Seconds aboard. */
  time=0
  /** Radians that the face is down, and that the head leans left. */
  get nod(){return eased(BOW*this.posture.fore**2*this.forward)+this.down}
  get tip(){return this.left-eased(TIP*this.posture.side**2*this.right)}
  get lift(){return this.up+CHEST*Math.sin(TAU*BREATHS*this.time)}
  override rest(){
    super.rest()
    this.down=this.left=this.vDown=this.vLeft=0
  }
  override push(dt:number,forward:number,right:number,up:number,tilt=0){
    super.push(dt,forward,right,up)
    this.time+=dt
    // The chin drops as the floor comes up.
    this.vDown+=(THROWN*up-NECK*(NECK*this.down+2*CALM*this.vDown))*dt
    this.vLeft+=(ROCKED*tilt-NECK*(NECK*this.left+2*CALM*this.vLeft))*dt
    this.down+=this.vDown*dt
    this.left+=this.vLeft*dt
  }
}

/** How somebody's upper body has gone, as they see it: bent forward in radians and moved to the right in metres. */
export interface Sway {bow:number;lean:number}

/** Everybody aboard one car. Those who are near each other move alike, but one gives way more than the next. */
export class Aboard{
  private readonly people=new Map<number,Balance>()
  constructor(private readonly car:Suspension){}
  /** `turn` is how far they face to the left of the way that the car looks. */
  sway(body:number,id:number,turn:number,stands:boolean):Sway{
    const kind=id%3,key=body*6+kind*2+Number(stands)
    let person=this.people.get(key)
    if(!person){
      const posture=stands?standing:seated,quick=.88+.12*kind
      person=new Balance({...posture,fore:posture.fore*quick,side:posture.side*quick})
      person.body=body
      person.high=stands?1.7:1.5
      this.people.set(key,person)
      this.car.loads.add(person)
    }
    const c=Math.cos(turn),s=Math.sin(turn),{forward,right}=person
    // The shoulders of somebody who sits are nearer to what they turn about.
    return {bow:clamp((forward*c-right*s)*(stands?1.9:2.4),-.16,.2),lean:clamp((forward*s+right*c)*(stands?.55:.35),-.045,.045)}
  }
}
