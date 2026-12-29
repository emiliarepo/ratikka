import {Matrix4,Vector3} from 'three'
import {Balance} from '../../core/balance.js'
import {clamp} from '../../core/route.js'
import type {Load} from '../../core/suspension.js'

/** What is not fixed in a cab, by how it gives way. */
export type Slack='coffee'|'cord'|'keys'|'coat'|'paper'
/** Points of a cab that hang from the middle of their frame, with the wall behind them along z, or stand there. Paper lies on the ground of its frame. */
export interface Loose {slack:Slack;from:number;to:number;frame:Matrix4}
/** How fast a piece swings, in rad/s, how soon it comes to rest, and how many metres of it there are before the next one. */
type Piece=readonly [rate:number,damping:number,long?:number]
const pieces:Record<Slack,readonly Piece[]>={
  // Coffee goes from side to side as fast as the width of the cup has it.
  coffee:[[23,.06]],cord:[[7.6,.05]],keys:[[6.6,.05,.2],[16,.07]],coat:[[4.4,.2]],paper:[]
}
const GRAVITY=9.81
/** The most that anything leans, how near it comes to the wall behind it in metres, and what is too small to see. */
const MOST=.45,NEAR=.014,STILL=2e-4
/** Rings in a cup of this radius: how high for each metre that the car hops, and the most of it. */
const CUP=.033,RINGS=.7,HIGH=.0022
/** Metres that the free edge of a sheet of paper lifts in the draught of the heater. */
const LIFT=.011
const at=new Vector3(),by=new Vector3(),wall=new Vector3()

interface Lean {x:number;z:number}
class Thing{
  readonly swings:readonly {balance:Balance;rate:number;long:number;lean:Lean}[]
  /** What the last picture had, all in one number for each. */
  private shown=0
  private readonly back:Matrix4
  /** How far a sheet of paper reaches down from where it is held. */
  private readonly tall:number
  rings=0;lift=0
  constructor(readonly loose:Loose,readonly rest:Record<'position'|'normal',Float32Array>){
    this.back=loose.frame.clone().invert()
    this.tall=0
    for(let i=0;i<rest.position.length;i+=3)this.tall=Math.max(this.tall,-at.fromArray(rest.position,i).applyMatrix4(this.back).y)
    this.swings=pieces[loose.slack].map(([rate,damping,long=Infinity])=>({rate,long,lean:{x:0,z:0},balance:new Balance({fore:rate,side:rate*1.03,damping,brace:0,after:1})}))
  }
  /** Take over how it leans by now. Returns whether anybody would see it move. */
  settle(way:number,draught:number){
    let sum=0
    for(const {balance,rate,lean} of this.swings){
      const k=way*rate*rate/GRAVITY
      lean.x=clamp(balance.right*k,-MOST,MOST)
      lean.z=clamp(-balance.forward*k,-MOST,MOST)
      sum+=Math.abs(lean.x)+Math.abs(lean.z)
    }
    this.rings=this.loose.slack==='coffee'?clamp(this.swings[0].balance.up*RINGS,-HIGH,HIGH):0
    this.lift=this.loose.slack==='paper'?draught*LIFT:0
    sum+=(Math.abs(this.rings)+this.lift)*20
    if(sum<STILL){
      for(const {lean} of this.swings)lean.x=lean.z=0
      this.rings=this.lift=sum=0
    }
    const moves=sum+this.shown>0
    this.shown=sum
    return moves
  }
  /** Where point `i` is now, and which way it faces. */
  bend(i:number,place:Vector3,facing:Vector3){
    const {loose:{slack,frame},rest,swings,rings,lift}=this
    place.fromArray(rest.position,i*3)
    facing.fromArray(rest.normal,i*3)
    at.setFromMatrixPosition(frame)
    if(slack==='paper'){
      // It is held at the top, and lifts more towards its lower corners.
      place.applyMatrix4(this.back)
      const free=Math.max(0,-place.y)/this.tall,corner=1+5*place.x
      place.z+=lift*free*free*corner
      facing.transformDirection(this.back)
      facing.y+=2*lift*free*corner/this.tall
      place.applyMatrix4(frame)
      facing.transformDirection(frame)
    }else if(slack==='coffee'){
      const [{lean}]=swings,x=place.x-at.x,z=place.z-at.z,far=Math.hypot(x,z),turn=2*Math.PI/CUP
      const slope=far>1e-5?-rings*turn*Math.sin(turn*far)/far:0
      place.y+=lean.x*x+lean.z*z+rings*Math.cos(turn*far)
      facing.set(-lean.x-slope*x,1,-lean.z-slope*z).normalize()
    }else{
      let down=Math.max(0,at.y-place.y)
      by.set(0,0,0)
      for(const {long,lean} of swings){
        const part=Math.min(down,long)
        by.x+=lean.x*part
        by.z+=lean.z*part
        by.y+=(lean.x**2+lean.z**2)*part/2
        down-=part
      }
      const close=by.dot(wall.setFromMatrixColumn(frame,2))+NEAR
      if(close<0)by.addScaledVector(wall,-close)
      place.add(by)
    }
  }
}

/** Everything loose in one cab. It feels the car through its springs, as the driver does. */
export class LooseThings implements Load{
  body=0
  along=0
  high=1.6
  /** 1 in a cab that looks the way the car does, and -1 in the one at its other end. */
  way=1
  private time=0
  readonly things:readonly Thing[]
  constructor(loose:readonly Loose[],copy:(name:'position'|'normal',of:Loose)=>Float32Array){
    this.things=loose.map(one=>new Thing(one,{position:copy('position',one),normal:copy('normal',one)}))
  }
  rest(){
    this.time=0
    for(const {swings} of this.things)for(const {balance} of swings)balance.rest()
  }
  push(dt:number,forward:number,right:number,up:number){
    this.time+=dt
    for(const {swings} of this.things)for(const {balance} of swings)balance.push(dt,forward,right,up)
  }
  /** The heater blows for a while and then not, and never at first. */
  get draught(){
    const t=this.time,gust=Math.max(0,Math.sin(t*.61)+Math.sin(t*.37)-.7)/1.3
    return gust*(.62+.24*Math.sin(t*8.3)+.14*Math.sin(t*21))
  }
}
