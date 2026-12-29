import type {Load} from './suspension.js'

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
  constructor(public posture:Posture){}
  rest(){this.forward=this.right=this.up=this.vForward=this.vRight=this.vUp=this.held=this.aside=0}
  push(dt:number,forward:number,right:number,up:number){
    const {fore,side,damping,brace,after}=this.posture,k=1-Math.exp(-dt/after)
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
