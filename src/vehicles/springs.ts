import {Matrix4,Quaternion,Euler,Vector3,type Object3D} from 'three'
import {clamp,type Pose} from '../core/route.js'
import {PIVOT,Suspension,type CarSpec,type Jolt,type Offset,type Path,type Travel} from '../core/suspension.js'
import {Aboard} from '../core/balance.js'
import type {Coffee} from '../core/coffee.js'
import type {LooseThings} from './desk/loose.js'
import {riding,Straps,type Stir} from './straps.js'
import {Shiver} from './shiver.js'
import {Bottle} from './saloon/leftbehind.js'
import type {Trackbed} from '../core/trackbed.js'
import {valmetSpec} from './valmet/spec.js'
import {x34Spec} from './x34/spec.js'
import {sparakoffSpec} from './sparakoff/spec.js'
import {trainTypes} from './commuter/index.js'
import {isTrain} from './train-type.js'
import {x54Bogies} from './saloon/layout.js'
import type {Stock} from './stock.js'
import type {StockGeometry} from './metro-stock.js'
import type {M300Rail} from './m300/geometry.js'

const descending=(places:readonly number[])=>[...places].sort((a,b)=>b-a)
/** The bodies of a car from its front, end to end, on their bogies. */
export function carSpec(lengths:readonly number[],bogies:readonly number[],rest:Partial<CarSpec>={}):CarSpec{
  let at=lengths.reduce((sum,length)=>sum+length,0)/2
  const bodies=lengths.map(length=>{
    at-=length
    return {length,at:at+length/2}
  })
  return {bodies,bogies:descending(bogies),axle:.9,lean:.019,weight:2,felt:1,hard:.55,tremble:.026,lumps:.85,heave:1.25,sway:1.15,roll:.8,cant:0,aloof:0,...rest}
}
/** A train is heavy on soft springs. It sways slowly and wide, never slower than half a swing a second, which makes people sick. The rails tilt in its
 * bends and lean it inwards. Each bogie knocks over points on its own. */
const train={axle:1.25,lean:.016,felt:.36,hard:.4,tremble:.012,lumps:1.3,weight:5,heave:1,sway:.62,roll:.68,cant:.035,aloof:.3}
/** The old trains ride on steel springs, which let more through. */
const steel={...train,hard:.5,tremble:.018,lumps:1,heave:1.1,sway:.68}
/** A Metro train is short in its springs, so it moves less and shakes finer. */
const metro={...train,hard:.42,tremble:.026,lumps:.5,heave:1.5,sway:1.05,roll:1,cant:.03}
/** The new trams have rubber in their wheels and tremble less, and finer. */
const smooth={tremble:.016,lumps:.6}
function springsOf(stock:Stock,lengths:readonly number[]):CarSpec{
  if(isTrain(stock)){
    const {motor,trailing,shared}=trainTypes[stock].bogies,half=[...motor,...trailing]
    return carSpec(lengths,[...half,...shared,...half.map(at=>-at)],stock==='sm2'||stock==='sm4'?steel:train)
  }
  if(stock==='valmet')return carSpec(lengths,valmetSpec.bogies)
  if(stock==='x34')return carSpec(lengths,x34Spec.bogies,smooth)
  if(stock==='sparakoff')return carSpec(lengths,sparakoffSpec.bogies)
  return carSpec(lengths,x54Bogies(lengths),{axle:.87,weight:1.2,...smooth})
}

const turn=new Quaternion(),before=new Quaternion(),none=new Quaternion(),euler=new Euler(),shift=new Vector3(),low=new Vector3(),place=new Matrix4()
/** How a body has moved in its own frame, as a turn and the way that its floor went. */
function displace({up,right,pitch,yaw,roll,hop,rock}:Offset){
  turn.setFromEuler(euler.set(pitch,yaw,roll+rock,'YXZ'))
  // It leans about a point under its floor.
  return shift.set(right,up+hop+PIVOT,0).sub(low.set(0,PIVOT,0).applyQuaternion(turn))
}

/** A blow of a door that is heard, and the seconds before the next one. */
const HARD=.25,PAUSE=.35

/** The bodies of one vehicle, moved on their springs after the track has placed them. */
export class Springs{
  readonly car:Suspension
  readonly aboard:Aboard
  private readonly frames:readonly {rest:Vector3;object:Object3D}[][]
  private readonly straps:readonly (Straps|undefined)[]
  private readonly bottles:readonly (Bottle|undefined)[]
  /** Doors, wipers and curtains, looked for once somebody sits inside. */
  private shivers?:readonly Shiver[]
  private inside=false
  /** Seconds until the next rattle may be heard. */
  private quiet=0
  private moved=false
  private coffee?:Coffee
  /** Whoever hears what swings and spills in here. */
  stir?:Stir
  constructor(private readonly sections:readonly {group:Object3D;length?:number}[],spec:CarSpec|Stock){
    this.car=new Suspension(typeof spec==='string'?springsOf(spec,sections.map(s=>s.length??0)):spec)
    this.aboard=new Aboard(this.car)
    // Bogies that are made on their own stay on the rails. The others are part of a body, and out of sight below it.
    this.frames=sections.map(({group})=>group.children.filter(o=>o.name==='Bogie').map(object=>({object,rest:object.position.clone()})))
    this.straps=sections.map(({group})=>{
      const hanging=group.getObjectByName('Straps')
      return hanging instanceof Straps?hanging:undefined
    })
    this.bottles=sections.map(({group})=>{
      const lying=group.getObjectByName('Bottle')
      return lying instanceof Bottle?lying:undefined
    })
  }
  /** What the wheels ran over in the last step, for whoever makes the sound of it. */
  get jolts():readonly Jolt[]{return this.car.jolts}
  /** Put the bodies back where the track has them, as their next placing expects. */
  clear(){
    if(!this.moved)return
    this.moved=false
    for(const frames of this.frames)for(const {object,rest} of frames)object.position.copy(rest)
  }
  /** Show the hand straps to whoever can see them, and let doors, wipers and curtains tremble for whoever is `inside`. */
  hang(shown:boolean,inside=false){
    if(inside!==this.inside){
      this.inside=inside
      this.shivers??=Shiver.in(this.sections)
      for(const one of this.shivers)one.join(this.car,inside)
    }
    for(const [i,hanging] of this.straps.entries())hanging?.show(shown,this.car,i)
    for(const [i,lying] of this.bottles.entries())lying?.show(shown,this.car,i)
  }
  /** What moves inside of the bodies, for a shadow map that knows only those. */
  get loose():readonly Object3D[]{return [...this.straps,...this.bottles].filter(o=>o?.visible) as Object3D[]}
  /** Let what is loose in a cab feel the body that the cab is a part of. */
  shake(loose:LooseThings,cab:Object3D){
    loose.body=this.sections.findIndex(({group})=>{
      let o:Object3D|null=cab
      while(o&&o!==group)o=o.parent
      return o
    })
    const group=this.sections[loose.body]?.group
    if(!group)return
    const {elements}=place.copy(group.matrixWorld).invert().multiply(cab.matrixWorld)
    loose.way=Math.sign(elements[10])
    loose.along=-elements[14]
    loose.stir=(type,at,strong,how)=>this.stir?.(type,riding(cab,at.x,at.y,at.z),strong,how)
    this.car.loads.add(loose)
  }
  /** Stand the cup of whoever drives at the end of the car that they look out of. */
  serve(coffee:Coffee|undefined,last=false){
    if(coffee!==this.coffee){
      if(this.coffee)this.car.loads.delete(this.coffee)
      if(coffee)this.car.loads.add(coffee)
      this.coffee=coffee
    }
    if(!coffee)return
    coffee.body=last?this.car.bodies.length-1:0
    coffee.along=(last?-1:1)*(this.car.bodies[coffee.body].length/2-.8)
  }
  rest(){
    this.clear()
    this.car.rest()
  }
  /** The bodies have just been placed on the track. They stay there if they are `still`, and the wheels meet the same places. */
  ride(path:Path,bed:Trackbed,travel:Travel,dt:number,still=false){
    for(const one of this.shivers??[])one.struck=0
    this.car.advance(path,bed,travel,dt)
    this.quiet-=dt
    if(still)return this.calm()
    this.moved=true
    if(this.inside)for(const one of this.shivers??[])one.show()
    for(const [i,{group}] of this.sections.entries()){
      const by=displace(this.car.bodies[i])
      group.position.add(low.copy(by).applyQuaternion(group.quaternion))
      group.quaternion.multiply(turn)
      turn.invert()
      for(const {object,rest} of this.frames[i]){
        object.position.copy(rest).sub(by).applyQuaternion(turn)
        object.quaternion.premultiply(turn)
      }
      const hanging=this.straps[i]
      if(hanging?.visible)hanging.sway(dt,this.stir)
      const lying=this.bottles[i]
      if(lying?.visible)lying.roll()
    }
  }
  /** How hard a door has struck its track in this picture, from 0 to 1. What the eye sees and the ear hears is one blow. */
  rattled(){
    if(!this.inside||this.quiet>0)return 0
    const hard=Math.max(0,...(this.shivers??[]).map(one=>one.struck))
    if(hard<HARD)return 0
    this.quiet=PAUSE
    return hard
  }
  /** Nothing in here moves for somebody who asked for less motion. */
  private calm(){
    if(this.inside)for(const one of this.shivers??[])one.hide()
    for(const hanging of this.straps)if(hanging?.visible)hanging.calm()
  }
  /** Move something that is fixed to a body, but was placed as if the body stood still. Only a share of the turn reaches its view. */
  carry(body:number,thing:Object3D,share:number){
    const {group}=this.sections[body],by=displace(this.car.bodies[body])
    before.copy(group.quaternion).multiply(turn.clone().invert())
    thing.position.sub(group.position).add(low.copy(by).applyQuaternion(before)).applyQuaternion(before.invert())
    thing.position.applyQuaternion(group.quaternion).add(group.position)
    thing.quaternion.premultiply(before.premultiply(group.quaternion).slerp(none,1-share))
  }
}

/** A Metro train. Its cars have two bogies each, and are named from the leading cab. */
export const metroSpec=({centres,bogie}:StockGeometry):CarSpec=>({...metro,
  bodies:[...centres].reverse().map(at=>({length:22.1,at})),bogies:descending(centres.flatMap(at=>[at-bogie,at+bogie]))})

/** A track that only knows its places, as the springs ask for it. */
export function pathOfRail(rail:M300Rail):Path{
  return {run(s){
    const {tx,tz,y}=rail.pose(s-3),b=rail.pose(s+3)
    return {curvature:Math.asin(clamp(tx*b.tz-tz*b.tx,-1,1))/6,grade:(b.y-y)/6}
  }}
}
/** A route as the springs ask for it. */
export function pathOf(route:{run(s:number,out:Pose):Pose}):Path{
  const out={} as Pose
  return {run:s=>route.run(s,out)}
}
