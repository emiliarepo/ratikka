import {BufferAttribute,DynamicDrawUsage,Group,Mesh,Vector3,type Object3D,type Vector3Tuple} from 'three'
import {clamp} from '../core/route.js'
import {Balance,type Posture} from '../core/balance.js'
import type {Suspension} from '../core/suspension.js'

/** A strap in the frame of its body: where its rail is, how long it hangs, and how far its handle is turned. */
export interface Strap {x:number;z:number;length:number;turn:number}
/** Metres from the rail to the bottom of the handle, and the pendulum that a strap of this length makes. */
const LENGTH=.305,PENDULUM=.225
/** How far one strap differs from another, as a share, and the most that one swings. */
const SPREAD=.2,MOST=.5
/** A strap that turns back so far out creaks on its rail, and the next one waits so many seconds. As far out as `FULL` it is as loud as it gets. */
const CREAKS=.22,FULL=.5,APART=3
/** The handle also trembles on its band: how fast in rad/s, how soon it is calm, the radians for each m/s that the floor jumps, and the most. */
const TREMBLES=2*Math.PI*4.6,CALM=.13,JUMPS=40,FAR=.09
/** Tells the ears what somebody aboard sees move, and how strongly. */
export type Stir=(type:'strap'|'keys'|'spill',at:Readonly<{x:number;y:number;z:number}>,strong:number,how:{aboard:true})=>void
const point=new Vector3()
/** A place that rides along on something. */
export function riding(on:Object3D,x:number,y:number,z:number){
  const now=()=>point.set(x,y,z).applyMatrix4(on.matrixWorld)
  return {get x(){return now().x},get y(){return now().y},get z(){return now().z}}
}
const lot=(n:number)=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1

/** A strap of its own, between a shorter and a longer one. No two next to each other hang alike. */
export function strap(x:number,z:number,n:number):Strap{
  return {x,z,length:LENGTH*(1+SPREAD*(lot(n)-.5+(n%2-.5)*.5)),turn:(lot(n+.5)-.5)*1.1}
}
const swingOf=({length}:Strap,n:number):Posture=>{
  const rate=Math.sqrt(9.81/(PENDULUM*length/LENGTH))
  return {fore:rate,side:rate*(1.02+.06*lot(n+.2)),damping:.05+.05*lot(n+.7),brace:0,after:1}
}

/** A strap that swings as the car leans on it, and trembles with what the floor does to the head of whoever looks. */
class Swing extends Balance{
  shiver=0
  private quick=0
  private readonly rate:number
  constructor(posture:Posture,n:number){
    super(posture)
    this.rate=TREMBLES*(.85+.3*lot(n+.9))
  }
  override rest(){
    super.rest()
    this.shiver=this.quick=0
  }
  override push(dt:number,forward:number,right:number,up:number,tilt=0){
    super.push(dt,forward,right,up)
    this.quick-=(JUMPS*(up+tilt)+this.rate*(this.rate*this.shiver+2*CALM*this.quick))*dt
    this.shiver=clamp(this.shiver+this.quick*dt,-FAR,FAR)
  }
}

/** The hand straps of one body. Each swings on its own, as the floor over the springs pushes it, and one mesh draws them all. */
export class Straps extends Group{
  private readonly swings:readonly Swing[]
  private parts:{at:BufferAttribute;rest:Float32Array;each:number}[]=[]
  private car?:Suspension
  /** How far out each one was, and whether it was on its way out. */
  private readonly out:{far:number;rises:boolean}[]
  private quiet=0
  constructor(readonly straps:readonly Strap[],private readonly height:number){
    super()
    this.name='Straps'
    this.swings=straps.map((s,n)=>new Swing(swingOf(s,n),n))
    this.out=straps.map(()=>({far:0,rises:false}))
  }
  /** Draws every strap with `rod`, from the rail down. */
  draw(rod:(from:Vector3Tuple,to:Vector3Tuple,part:'band'|'handle')=>void){
    for(const {x,z,length,turn} of this.straps){
      const y=this.height,low=y-length,top=low+.105,u=.067*Math.sin(turn),v=.067*Math.cos(turn)
      rod([x,y,z],[x,top,z],'band')
      rod([x,top,z],[x-u,low,z-v],'handle')
      rod([x,top,z],[x+u,low,z+v],'handle')
      rod([x-u,low,z-v],[x+u,low,z+v],'handle')
    }
  }
  /** Take over the meshes once they are made. All straps have the same number of points, one strap after the other. */
  settle(){
    this.parts=this.children.flatMap(o=>{
      if(!(o instanceof Mesh))return []
      const at:unknown=o.geometry.getAttribute('position')
      if(!(at instanceof BufferAttribute))return []
      at.setUsage(DynamicDrawUsage)
      // It never leaves its place by more than a hand.
      o.geometry.computeBoundingSphere()
      if(o.geometry.boundingSphere)o.geometry.boundingSphere.radius+=.15
      return [{at,rest:Float32Array.from(at.array),each:at.count/this.straps.length}]
    })
  }
  /** Show them to whoever can see them. Nobody swings a strap that is out of sight. */
  show(shown:boolean,car:Suspension,body:number){
    if(shown===this.visible&&shown===!!this.car)return
    this.visible=shown
    this.car=shown?car:undefined
    const way=this.way
    for(const [n,s] of this.swings.entries()){
      if(!shown){car.loads.delete(s);continue}
      s.rest()
      Object.assign(s,{body,high:this.height,along:-way*this.straps[n].z})
      car.loads.add(s)
    }
  }
  /** The rear end is built the other way round. */
  private get way(){return Math.cos(this.parent?.rotation.y??0)}
  /** The strap that turned back farthest out since the last time gives a creak. */
  private creak(dt:number,stir:Stir){
    this.quiet-=dt
    let most=CREAKS,found=-1
    for(const [n,{forward,right}] of this.swings.entries()){
      const row=this.out[n],far=Math.hypot(forward,right)/(PENDULUM*this.straps[n].length/LENGTH)
      if(row.rises&&far<row.far&&row.far>most){most=row.far;found=n}
      row.rises=far>row.far
      row.far=far
    }
    if(found<0||this.quiet>0)return
    this.quiet=APART
    const {x,z,length}=this.straps[found]
    stir('strap',riding(this,x,this.height-length/2,z),Math.min(1,most/FULL),{aboard:true})
  }
  /** Hang still, whatever the car does. */
  calm(){
    if(this.swings.every(s=>!s.forward&&!s.right&&!s.shiver))return
    for(const s of this.swings)s.rest()
    this.sway()
  }
  /** Hang each where it has swung to. */
  sway(dt=0,stir?:Stir){
    if(stir&&dt>0)this.creak(dt,stir)
    const {way,height,swings,straps}=this
    for(const {at,rest,each} of this.parts){
      const out=at.array
      for(let n=0;n<swings.length;n++){
        const {forward,right,shiver}=swings[n],long=PENDULUM*straps[n].length/LENGTH
        const x=way*clamp(right/long+shiver,-MOST,MOST),z=way*clamp(forward/long,-MOST,MOST)
        for(let i=n*each*3,end=i+each*3;i<end;i+=3){
          const down=height-rest[i+1]
          out[i]=rest[i]+x*down
          out[i+2]=rest[i+2]-z*down
        }
      }
      at.needsUpdate=true
    }
  }
}
