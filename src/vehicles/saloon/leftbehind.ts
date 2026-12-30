import {BufferAttribute,DynamicDrawUsage,Group,Mesh,type Vector3Tuple} from 'three'
import type {Load,Suspension} from '../../core/suspension.js'
import {batch,type Batch} from '../artic/geometry.js'

/* What riders leave on the floor of a saloon: a ticket, leaves in autumn, and in a few cars a bottle that rolls once in a long while. */

const lot=(n:number)=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1
/** A level piece of floor to lie on: its ends along the body, how far to both sides of the middle, and its height. */
export interface Spot {from:number;to:number;aside:number;floor:number}

/** Metres from the middle of the bottle to its side. */
const ROUND=.031
/** Metres per second squared that wake it, those that rolling takes from it, and how many seconds it lies wherever it has come to rest. */
const WAKES=1,ROLLS=.16,LIES=140
/** An empty bottle that lies across the aisle. */
export class Bottle extends Group implements Load{
  body=0
  along=0
  high=0
  /** Metres from where it was made, along the body. */
  at=0
  private speed=0
  private rested=LIES*.7
  private shown=0
  private way=1
  private parts:{to:BufferAttribute;rest:Float32Array;turns:boolean}[]=[]
  private car?:Suspension
  constructor(private readonly spot:Spot,private readonly middle:number){
    super()
    this.name='Bottle'
  }
  /** Take over the meshes once they are made. */
  settle(){
    this.parts=this.children.flatMap(o=>o instanceof Mesh?(['position','normal'] as const).flatMap(name=>{
      const to:unknown=o.geometry.getAttribute(name)
      if(!(to instanceof BufferAttribute))return []
      to.setUsage(DynamicDrawUsage)
      o.frustumCulled=false
      return [{to,rest:Float32Array.from(to.array),turns:name==='normal'}]
    }):[])
  }
  show(shown:boolean,car:Suspension,body:number){
    if(shown===this.visible&&shown===!!this.car)return
    this.visible=shown
    this.car=shown?car:undefined
    this.way=Math.cos(this.parent?.rotation.y??0)
    this.body=body
    this.high=this.spot.floor
    this.along=-this.way*(this.middle+this.at)
    if(shown)car.loads.add(this)
    else car.loads.delete(this)
  }
  push(dt:number,forward:number){
    // The floor goes from under it, and forward is along -z.
    const pull=forward*this.way
    if(!this.speed){
      this.rested+=dt
      if(this.rested<LIES||Math.abs(pull)<WAKES)return
      this.speed=Math.sign(pull)*1e-3
    }
    const before=this.speed,next=before+(pull-Math.sign(before)*ROLLS)*dt
    this.speed=next*before<=0&&Math.abs(pull)<ROLLS*2?0:next
    this.at+=this.speed*dt
    const {from,to}=this.spot,low=from-this.middle,high=to-this.middle
    if(this.at<low||this.at>high){
      this.at=Math.min(high,Math.max(low,this.at))
      this.speed*=-.28
      if(Math.abs(this.speed)<.09)this.speed=0
    }
    if(!this.speed)this.rested=0
  }
  /** Draw it where it has rolled to. */
  roll(){
    if(this.at===this.shown)return
    this.shown=this.at
    const a=this.at/ROUND,c=Math.cos(a),s=Math.sin(a),{floor}=this.spot,y0=floor+ROUND
    for(const {to,rest,turns} of this.parts){
      const out=to.array,y1=turns?0:y0,z1=turns?0:this.middle,by=turns?0:this.at
      for(let i=0;i<rest.length;i+=3){
        const y=rest[i+1]-y1,z=rest[i+2]-z1
        out[i+1]=y1+y*c-z*s
        out[i+2]=z1+by+y*s+z*c
      }
      to.needsUpdate=true
    }
  }
}
/** Along the bottle from its foot, and how thick it is there. */
const BOTTLE=[[-.106,.008],[-.106,.024],[-.099,.0295],[-.06,.031],[.018,.031],[.045,.028],[.066,.019],[.079,.0135],[.09,.0128]] as const
const CAP=[[.088,.0145],[.105,.0145],[.1065,.0125],[.1065,.001]] as const
function draw(b:Batch,x:number,z:number,floor:number){
  const turned=(colour:number,shape:readonly (readonly [number,number])[])=>b.grid(colour,18,shape.length,(i,j)=>{
    const [u,r]=shape[j],a=i/18*2*Math.PI
    return [x+u,floor+ROUND+r*Math.cos(a),z+r*Math.sin(a)]
  },true)
  b.surface(3)
  turned(0x86a596,BOTTLE)
  turned(0xd3d8d2,[[-.034,.0316],[.012,.0316]])
  turned(0x2f5f94,CAP)
}
/** A slip of paper that has curled up a little. */
function ticket(b:Batch,x:number,z:number,floor:number,turn:number){
  const c=Math.cos(turn),s=Math.sin(turn),at=(u:number,v:number,up=0):Vector3Tuple=>[x+u*c-v*s,floor+.0018+up+5.5*Math.max(0,Math.abs(v)-.012)**2,z+u*s+v*c]
  b.surface(3)
  b.grid(0xdcdcd5,2,11,(i,j)=>at((i-.5)*.054,(j/10-.5)*.094))
  for(let k=0;k<6;k++){
    const v=-.032+k*.0115,wide=k?.019-.006*lot(k*3.1):.022
    b.grid(k?0x8b9092:0x2b6c74,2,2,(i,j)=>at((i*2-1)*wide,v+(j-.5)*(k?.0028:.006),.0004))
  }
}
/** The outline of a maple leaf, from its middle. */
const leafEdge=(a:number)=>.021+.017*Math.max(0,Math.cos(a*5/2))**1.5*(1-.32*Math.abs(Math.sin(a/2)))+.004*Math.cos(a*15)
function leaf(b:Batch,x:number,z:number,floor:number,turn:number,colour:number){
  b.surface(3)
  const n=45
  b.grid(colour,n,4,(i,j)=>{
    const a=(i/n-.5)*2*Math.PI,r=leafEdge(a)*j/3
    return [x+r*Math.cos(a+turn),floor+.002+3.2*r*r*(1+.8*Math.sin(a*2+turn)),z+r*Math.sin(a+turn),j===1?.86:1]
  },true)
  b.rod(colour,[x,floor+.003,z],[x-.036*Math.cos(turn),floor+.004,z-.036*Math.sin(turn)],.0011,'paint',5)
}

/** One tram in ten has a bottle on its floor today, and one in ten a ticket. */
const RARE=.1
/** Leave things on a floor. Which ones there are, and where, depends on the number of the car and on the day. Returns how to follow the season. */
export function leftBehind(body:Group,finishes:Parameters<typeof batch>[1],spot:Spot,number:number,day=Math.floor(Date.now()/864e5)){
  const {from,to,aside,floor}=spot,some=(n:number)=>lot(number*1.37+day%997*.713+n),place=(n:number)=>[(some(n)*2-1)*aside,from+(to-from)*some(n+.5)] as const
  if(some(1)<RARE){
    const own=new Group(),b=batch(own,finishes)
    own.name='Ticket'
    ticket(b,...place(2),floor,some(3)*6.3)
    b.finish()
    body.add(own)
  }
  const leaves=new Group(),b=batch(leaves,finishes)
  leaves.name='Leaves'
  for(let k=0;k<Math.round(some(4)*3);k++)leaf(b,...place(5+k),floor,some(9+k)*6.3,[0xb4741d,0x8c4a1c,0xc09a2c][k])
  b.finish()
  body.add(leaves)
  if(some(20)<RARE){
    const [,middle]=place(21),bottle=new Bottle(spot,middle),own=batch(bottle,finishes)
    draw(own,(some(12)*2-1)*Math.max(0,aside-.11),middle,floor)
    own.finish()
    bottle.settle()
    body.add(bottle)
  }
  return (season?:string)=>{leaves.visible=season==='autumn'}
}
