import {Matrix4,Vector3} from 'three'
import {Balance} from '../../core/balance.js'
import {Coffee} from '../../core/coffee.js'
import {clamp} from '../../core/route.js'
import type {Load} from '../../core/suspension.js'
import type {Stir} from '../straps.js'

/** What is not fixed in a cab, by how it gives way. */
export type Slack='cord'|'keys'|'coat'|'blind'|'paper'|'coffee'|'stain'
/** Where coffee lies when more than `after` of a cup has gone over to one side: 0 ahead, 1 right, 2 behind, 3 left, or anywhere. */
export interface Drop {side?:number;after:number;/** Its points, as large as it gets. */shape:Float32Array}
/** Points of a cab that hang from the middle of their frame, with the wall behind them along z, or stand there. Paper and stains lie on the ground of their frame. */
export type Loose={from:number;to:number;frame:Matrix4}&({slack:'stain';drop:Drop}|{slack:Exclude<Slack,'stain'>})
/** How the points of a thing are drawn at rest. */
type Rest=Record<'position'|'normal'|'color',Float32Array>
/** How fast a piece swings, in rad/s, how soon it comes to rest, and how many metres of it there are before the next one. */
type Piece=readonly [rate:number,damping:number,long?:number]
const pieces:Record<'cord'|'keys'|'coat',readonly Piece[]>={cord:[[7.6,.05]],keys:[[6.6,.05,.2],[16,.07]],coat:[[4.4,.2]]}
const GRAVITY=9.81
/** Keys that turn back this far out of line with their band strike each other, as loud as they get at `FULL`, and not again for so many seconds. */
const STRIKES=.12,FULL=.45,APART=1.6
/** On a fast straight track they swing to and fro in one rhythm and hang together. They strike only when they go this many times farther than they
 * did in the last seconds. */
const MORE=1.4,LAST=5
/** The most that anything leans, how near it comes to the wall behind it in metres, and what is too small to see. */
const MOST=.45,NEAR=.014,STILL=2e-4
/** Rings in a cup of this radius: how high for each metre that the car hops, and the most of it. */
const CUP=.033,RINGS=.7,HIGH=.0022
/** Metres that the coffee is lower in an empty cup, and how much narrower the cup is there. */
export const DEEP=.055
const TAPER=.12
/** Seconds until coffee no longer steams. */
const HOT=240
/** Metres that the free edge of a sheet of paper lifts in the draught of the heater, and in the hand that takes it. */
const LIFT=.011,TAKEN=.03
/** Seconds in which the first page of a pile goes under the others, and how much lower each page lies than the one on it. */
const LEAF=1.8
export const UNDER=.0007
/** How fast either end of a blind rattles in rad/s, how soon that dies down, how much of the hops of the car it takes, and how far it is from the window. */
const RATTLE=[34,41],DULL=.07,SHARE=.3,GAP=.004
/** Coffee dries in so many seconds, seen in steps, and is this much darker then. A drop is as large as it gets when so much more of a cup lies there. */
const DRIES=150,STEPS=12,DARKER=.42,GROWS=.02
const at=new Vector3(),by=new Vector3(),wall=new Vector3()

/** Something loose, which can be drawn anew whenever it has moved. */
abstract class Thing{
  /** How far it is from rest, all in one number, now and in the last picture. */
  private shown=0
  readonly frame:Matrix4
  protected readonly back=new Matrix4()
  constructor(readonly loose:Loose,readonly rest:Rest){
    this.frame=loose.frame.clone()
    this.back.copy(this.frame).invert()
  }
  /** How hard its parts struck each other in this moment, from 0 to 1. */
  struck=0
  push(_dt:number,_forward:number,_right:number,_up:number){}
  calm(){}
  protected abstract stir(all:LooseThings):number
  /** Move a point from where it is at rest, with the way it faces and its colour. */
  abstract bend(place:Vector3,facing:Vector3,ink:Vector3):void
  /** Take over how it leans by now. Returns whether anybody would see a change. */
  settle(all:LooseThings){
    const now=this.stir(all),moved=now!==this.shown
    this.shown=now
    return moved
  }
  /** It stands in another place from now on. */
  carry(way:Matrix4){
    const {frame,rest:{position,normal}}=this
    for(let i=0;i<position.length;i+=3){
      at.fromArray(position,i).applyMatrix4(way).toArray(position,i)
      at.fromArray(normal,i).transformDirection(way).toArray(normal,i)
    }
    this.back.copy(frame.premultiply(way)).invert()
    this.shown=NaN
  }
}
class Hanging extends Thing{
  private readonly swings
  constructor(loose:Loose,rest:Rest,parts:readonly Piece[]){
    super(loose,rest)
    this.swings=parts.map(([rate,damping,long=Infinity])=>({rate,long,lean:{x:0,z:0},balance:new Balance({fore:rate,side:rate*1.03,damping,brace:0,after:1})}))
  }
  private bent=0
  private opens=false
  private usual=0
  private quiet=0
  override push(dt:number,forward:number,right:number,up:number){
    for(const {balance} of this.swings)balance.push(dt,forward,right,up)
    this.struck=0
    const [band,keys]=this.swings
    if(!keys)return
    const lean=(way:'forward'|'right')=>(keys.balance[way]*keys.rate**2-band.balance[way]*band.rate**2)/GRAVITY,bent=Math.hypot(lean('forward'),lean('right'))
    this.quiet-=dt
    this.usual*=Math.exp(-dt/LAST)
    if(this.opens&&bent<this.bent){
      if(this.bent>Math.max(STRIKES,MORE*this.usual)&&this.quiet<=0){
        this.struck=Math.min(1,this.bent/FULL)
        this.quiet=APART
      }
      this.usual=Math.max(this.usual,this.bent)
    }
    this.opens=bent>this.bent
    this.bent=bent
  }
  override calm(){for(const {balance} of this.swings)balance.rest()}
  protected stir({way}:LooseThings){
    let sum=0
    for(const {balance,rate,lean} of this.swings){
      const k=way*rate*rate/GRAVITY
      lean.x=clamp(balance.right*k,-MOST,MOST)
      lean.z=clamp(-balance.forward*k,-MOST,MOST)
      sum+=Math.abs(lean.x)+Math.abs(lean.z)
    }
    if(sum>STILL)return sum
    for(const {lean} of this.swings)lean.x=lean.z=0
    return 0
  }
  bend(place:Vector3){
    const {frame,swings}=this
    at.setFromMatrixPosition(frame)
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
/** A blind that hangs into the picture from its roll. Its bar knocks against the frame of the window, one end and then the other. */
class Blind extends Thing{
  private readonly wide:number
  private readonly long:number
  private readonly ends=RATTLE.map(rate=>({rate,off:0,speed:0,seen:0}))
  constructor(loose:Loose,rest:Rest){
    super(loose,rest)
    this.wide=Math.abs(at.fromArray(rest.position).applyMatrix4(this.back).x)
    this.long=reachOf(rest,this.back)
  }
  override push(dt:number,forward:number,_right:number,up:number){
    for(const end of this.ends){
      end.speed-=(forward*.1+up*SHARE+end.rate*(end.rate*end.off+2*DULL*end.speed))*dt
      end.off+=end.speed*dt
      if(end.off>-GAP)continue
      end.off=-GAP
      end.speed*=-.4
    }
  }
  override calm(){for(const end of this.ends)end.off=end.speed=0}
  protected stir(){
    const [a,b]=this.ends,moves=Math.abs(a.off)+Math.abs(b.off)>STILL
    for(const end of this.ends)end.seen=moves?end.off:0
    return a.seen+2*b.seen
  }
  bend(place:Vector3){
    const [a,b]=this.ends,side=clamp(.5+(place.x-at.setFromMatrixPosition(this.frame).x)/this.wide/2,0,1)
    place.z+=(a.seen+(b.seen-a.seen)*side)*(at.y-place.y)/this.long
  }
}
/** How far a thing reaches down from where it is held. */
function reachOf({position}:Rest,back:Matrix4){
  let tall=0
  for(let i=0;i<position.length;i+=3)tall=Math.max(tall,-at.fromArray(position,i).applyMatrix4(back).y)
  return tall
}
/** One page of a pile that a clip holds at the top. */
class Paper extends Thing{
  private readonly tall:number
  private readonly wide:number
  private lift=0
  /** How far it is on its way below the others, from 0 to 1, and how much higher it lies than it was drawn. */
  private gone=0
  private higher=0
  /** Its place in the pile, from the top. */
  first=0
  constructor(loose:Loose,rest:Rest){
    super(loose,rest)
    this.tall=reachOf(rest,this.back)
    this.wide=Math.abs(at.fromArray(rest.position).applyMatrix4(this.back).x)
  }
  protected stir({draught,pages,leafed}:LooseThings){
    const place=pages.indexOf(this),under=clamp((leafed-.5)*9,0,1)
    this.gone=place?0:leafed
    this.lift=place||leafed?0:draught*LIFT
    this.higher=(this.first-(place?place-under:under*(pages.length-1)))*UNDER
    return this.lift+this.gone+this.higher
  }
  bend(place:Vector3,facing:Vector3){
    const {gone,tall}=this
    // It is held at the top, and lifts more towards its lower corners.
    place.applyMatrix4(this.back)
    const free=Math.max(0,-place.y)/tall,corner=1+5*place.x
    // Whoever takes a page pulls its lower edge up and out, and pushes it back in below the pile.
    const taken=gone<.5?TAKEN*Math.sin(2*Math.PI*gone):0,out=Math.sin(Math.PI*gone)**2
    place.y-=out*tall*1.04
    place.z+=this.lift*free*free*corner+taken*(.2+.8*free)+this.higher
    facing.transformDirection(this.back)
    facing.y+=(2*this.lift*free*corner+.8*taken)/tall
    place.applyMatrix4(this.frame)
    facing.transformDirection(this.frame)
  }
  /** Where a hand takes it, near a lower corner, and the way down to the pile there. */
  edge(right:boolean,place:Vector3,down:Vector3){
    place.set((right?.62:-.62)*this.wide,.01-this.tall,0).applyMatrix4(this.frame)
    this.bend(place,wall.set(0,0,1))
    down.setFromMatrixColumn(this.frame,2).negate()
  }
}
/** The surface of the coffee in the cup. */
class Surface extends Thing{
  private x=0;private z=0;private rings=0;private low=0
  protected stir({coffee,way}:LooseThings){
    this.x=clamp(coffee.aside*way/GRAVITY,-MOST,MOST)
    this.z=clamp(-coffee.ahead*way/GRAVITY,-MOST,MOST)
    this.rings=clamp(coffee.hop*RINGS,-HIGH,HIGH)
    this.low=(1-coffee.left)*DEEP
    let sum=Math.abs(this.x)+Math.abs(this.z)+Math.abs(this.rings)*20
    if(sum<STILL)this.x=this.z=this.rings=sum=0
    return sum+this.low*100
  }
  bend(place:Vector3,facing:Vector3){
    const {x,z,rings,low}=this,narrow=1-TAPER*low/DEEP
    at.setFromMatrixPosition(this.frame)
    const right=(place.x-at.x)*narrow,back=(place.z-at.z)*narrow,far=Math.hypot(right,back),turn=2*Math.PI/CUP
    const slope=far>1e-5?-rings*turn*Math.sin(turn*far)/far:0
    place.set(at.x+right,place.y-low+x*right+z*back+rings*Math.cos(turn*far),at.z+back)
    facing.set(-x-slope*right,1,-z-slope*back).normalize()
  }
}
/** A drop or a ring of coffee on the desk. It has no size until something is spilt there. */
class Stain extends Thing{
  private size=0;private ink=1
  constructor(loose:Loose,rest:Rest,private readonly drop:Drop){
    super(loose,rest)
    rest.position.set(drop.shape)
  }
  protected stir({coffee:{stains,dry}}:LooseThings){
    const {side,after}=this.drop,lies=side===undefined?stains.reduce((sum,part)=>sum+part,0):stains[side]
    this.size=clamp((lies-after)/GROWS,0,1)**.5
    if(!this.size)return 0
    const drier=Math.floor(clamp(dry/DRIES,0,1)*STEPS)/STEPS
    this.ink=1-DARKER*drier
    return this.size+2*drier
  }
  bend(place:Vector3,_facing:Vector3,ink:Vector3){
    const {size,ink:shade,frame}=this
    place.sub(at.setFromMatrixPosition(frame)).multiplyScalar(size).add(at)
    ink.multiplyScalar(shade)
  }
}
function thingOf(loose:Loose,rest:Rest):Thing{
  const {slack}=loose
  if(slack==='stain')return new Stain(loose,rest,loose.drop)
  if(slack==='coffee')return new Surface(loose,rest)
  if(slack==='paper')return new Paper(loose,rest)
  return slack==='blind'?new Blind(loose,rest):new Hanging(loose,rest,pieces[slack])
}

/** Everything loose in one cab. It feels the car through its springs, as the driver does. */
export class LooseThings implements Load{
  body=0
  along=0
  high=1.6
  /** 1 in a cab that looks the way the car does, and -1 in the one at its other end. */
  way=1
  /** The cup of somebody who drives this trip. Without one the cup belongs to whoever sits here now, and is a fresh one each time. */
  poured?:Coffee
  /** Whether it is cold outside. */
  cold=false
  private own=new Coffee()
  /** Whoever hears the keys and the coffee. */
  stir?:Stir
  private cupful?:Coffee
  private spilt=0
  private time=0
  readonly things:readonly Thing[]
  /** The pages of the running sheet, from the top of the pile, and how far the first one is on its way below the others. */
  readonly pages:Paper[]
  leafed=0
  leafing=false
  constructor(loose:readonly Loose[],copy:(name:keyof Rest,of:Loose)=>Float32Array){
    this.things=loose.map(one=>thingOf(one,{position:copy('position',one),normal:copy('normal',one),color:copy('color',one)}))
    this.pages=this.things.filter(thing=>thing instanceof Paper)
    for(const [i,page] of this.pages.entries())page.first=i
  }
  get coffee(){return this.poured??this.own}
  rest(){
    this.time=0
    this.poured=undefined
    this.own=new Coffee()
    this.leafed=0
    this.leafing=false
    this.pages.sort((a,b)=>a.first-b.first)
    for(const thing of this.things)thing.calm()
  }
  /** The first page goes below the others. */
  leaf(){this.leafing=true}
  push(dt:number,forward:number,right:number,up:number){
    this.time+=dt
    if(!this.poured)this.own.push(dt,forward,right,up)
    if(this.leafing&&(this.leafed+=dt/LEAF)>=1){
      this.leafing=false
      this.leafed=0
      this.pages.push(...this.pages.splice(0,1))
    }
    for(const thing of this.things){
      thing.push(dt,forward,right,up)
      if(thing.struck)this.tell('keys',thing.frame,thing.struck,.24)
    }
    const {coffee,cup}=this
    if(coffee!==this.cupful)this.spilt=coffee.spills
    this.cupful=coffee
    if(coffee.spills>this.spilt&&cup)this.tell('spill',cup,.8)
    this.spilt=coffee.spills
  }
  /** `down` metres below the middle of its frame. */
  private tell(type:'keys'|'spill',{elements:e}:Matrix4,strong:number,down=0){this.stir?.(type,{x:e[12],y:e[13]-down,z:e[14]},strong,{aboard:true})}
  /** How much the coffee steams, from 0 to 1. */
  get steam(){return this.cold?clamp(1.6*(1-this.coffee.age/HOT),0,1):0}
  /** Where the cup stands. */
  get cup(){return this.things.find(({loose})=>loose.slack==='coffee')?.frame}
  /** The heater blows for a while and then not, and never at first. */
  get draught(){
    const t=this.time,gust=Math.max(0,Math.sin(t*.61)+Math.sin(t*.37)-.7)/1.3
    return gust*(.62+.24*Math.sin(t*8.3)+.14*Math.sin(t*21))
  }
}
