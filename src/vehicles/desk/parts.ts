import * as T from 'three'
import type {CabMaterial} from './light.js'
import type {CabKit,Control,Point} from './kit.js'

export interface DeskSection {length:number,group:T.Object3D}
export type DeskAction='power'|'brake'|'bell'|'reverse'|'doors'|'emergency'|'lever'|'wiper'
export interface Part extends Control {
  bounds:T.Box3
  level:number
  value:number
  /** What the vehicle itself lights, whoever pressed it, and how bright the control is drawn. */
  lamp:number
  shown:number
  /** How far the finger of the driver has pushed it. */
  pushed:number
  /** While the driver reaches for a knob, it stays where it is and this is where it will go. */
  due?:number
  rest:Record<'position'|'normal'|'color',Float32Array>
}
/** Seconds that a hand needs to push the lever most of the way. */
const PUSH=.11
const v=new T.Vector3(),pivot=new T.Vector3(),axis=new T.Vector3(),travel=new T.Vector3()

/** A cab whose lever and keys move. Both ends of a tram share the shape, and only the end in use is seen. */
export class Cab extends T.Mesh<T.BufferGeometry,CabMaterial> {
  readonly parts:Part[]
  private time?:number
  private seen?:readonly T.Mesh[]
  constructor(geometry:T.BufferGeometry,material:CabMaterial,private readonly controls:CabKit['controls'],
    /** How many there are of each kind of fitting. */
    readonly fitted:CabKit['fitted'],
    /** Where the driver's eye is, where the free hand lies, and what only an eye in the cab can see. */
    readonly seat:Point,readonly rest:CabKit['resting'],private readonly close:()=>readonly T.Mesh[]){
    super(geometry,material)
    this.name='Cab interior'
    this.renderOrder=-3
    this.parts=controls.map(control=>{
      const part={...control,level:0,value:0,lamp:0,shown:0,pushed:0,bounds:new T.Box3(),rest:{position:this.copyOf('position',control),normal:this.copyOf('normal',control),color:this.copyOf('color',control)}}
      this.measure(part)
      return part
    })
  }
  private attribute(name:string){
    const attribute=this.geometry.attributes[name]
    if(!(attribute instanceof T.BufferAttribute))throw Error('A cab lacks '+name)
    return attribute
  }
  private copyOf(name:string,{from,to}:Control){
    return Float32Array.from(this.attribute(name).array.subarray(from*3,to*3))
  }
  private measure({bounds,from,to}:Part){
    const position=this.attribute('position')
    bounds.makeEmpty()
    for(let i=from;i<to;i++)bounds.expandByPoint(v.fromBufferAttribute(position,i))
  }
  /** Whether the eye is in this cab. Only then does it need the glass and the arms of the driver. */
  look(inside:boolean){
    if(inside&&!this.seen)this.add(...this.seen=this.close())
    for(const thing of this.seen??[])thing.visible=inside
  }
  /** The other end of the tram. */
  twin(){
    return new Cab(this.geometry,this.material,this.controls,this.fitted,this.seat,this.rest,this.close)
  }
  /** The control under a ray in the world, unless something else on the desk covers it. */
  pick(worldRay:T.Ray):Part|null{
    const ray=worldRay.clone().applyMatrix4(this.matrixWorld.clone().invert())
    if(!this.parts.some(part=>ray.intersectsBox(part.bounds)))return null
    const {index}=this.geometry,position=this.attribute('position'),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
    let best=Infinity,at=-1
    for(let i=0;i<(index?.count??0);i+=3){
      const first=index!.getX(i)
      a.fromBufferAttribute(position,first)
      b.fromBufferAttribute(position,index!.getX(i+1))
      c.fromBufferAttribute(position,index!.getX(i+2))
      if(!ray.intersectTriangle(a,b,c,true,v))continue
      const far=v.distanceToSquared(ray.origin)
      if(far<best){
        best=far
        at=first
      }
    }
    return this.parts.find(({from,to})=>at>=from&&at<to)??null
  }
  /** Light a control by `level`, and press it or swing it by `value`. */
  set(part:Part,level:number,value:number){
    const moved=part.value!==value,shown=Math.max(level,part.lamp,part.pivot?0:part.pushed)
    part.level=level
    if(part.shown===shown&&!moved)return
    part.shown=shown
    part.value=value
    const {from,to,rest}=part
    const write=(name:string,change:(i:number)=>void)=>{
      const attribute=this.attribute(name)
      for(let i=0;i<to-from;i++){
        change(i)
        attribute.setXYZ(from+i,v.x,v.y,v.z)
      }
      attribute.addUpdateRange(from*3,(to-from)*3)
      attribute.needsUpdate=true
    }
    write('color',i=>v.fromArray(rest.color,i*3).multiplyScalar(1+shown*.9))
    if(!moved)return
    if(part.pivot){
      const angle=value*(part.swing??0)
      pivot.fromArray(part.pivot)
      axis.fromArray(part.axis??[1,0,0])
      write('position',i=>v.fromArray(rest.position,i*3).sub(pivot).applyAxisAngle(axis,angle).add(pivot))
      write('normal',i=>v.fromArray(rest.normal,i*3).applyAxisAngle(axis,angle))
    }else if(part.travel){
      travel.fromArray(part.travel).multiplyScalar(value)
      write('position',i=>v.fromArray(rest.position,i*3).add(travel))
    }
    this.measure(part)
  }
  /** A finger on a control. The vehicle moves the lever, for the player and for the timetable alike, and a key goes down under the hand of the driver. */
  touch(part:Part,level:number,value:number){
    this.set(part,level,part.pivot?part.value:this.seen?.[0].visible?part.pushed:value)
  }
  /** The driver pushes a key, or turns a knob to where it is due, by a part from 0 to 1. */
  push(part:Part,by:number,from=0){
    part.pushed=by
    if(!part.pivot)this.set(part,part.level,by)
    else if(part.due!==undefined)this.set(part,part.level,from+(part.due-from)*by)
  }
  /** Turn what the vehicle itself moves: its lever and its selectors. */
  turn(action:DeskAction,value:number){
    for(const part of this.parts)if(part.pivot&&part.action===action){
      if(part.due===undefined)this.set(part,part.level,value)
      else part.due=value
    }
  }
  /** The knob of the wipers points up while they follow the weather, else to on or off. */
  wipe(on?:boolean){
    this.turn('wiper',on===undefined?0:on?-.7:.7)
  }
  /** The lever follows the effort, from -1 for the brake to 1 for full power, and the door keys glow while a door is open. */
  follow(effort:number,doors:boolean,time?:number){
    const dt=time===undefined||this.time===undefined?Infinity:Math.abs(time-this.time)
    this.time=time
    for(const part of this.parts){
      if(part.action==='lever'){
        const next=part.value+(T.MathUtils.clamp(effort,-1,1)-part.value)*-Math.expm1(-dt/PUSH)
        if(Math.abs(next-part.value)>.002)this.set(part,part.level,Math.abs(next)<.002?0:next)
      }else if(part.action==='doors'&&part.lamp!==Number(doors)){
        part.lamp=Number(doors)
        this.set(part,part.level,part.value)
      }
    }
  }
}

export function instruments(section:DeskSection){
  const found:Cab[]=[]
  section.group.traverse(o=>{if(o instanceof Cab)found.push(o)})
  const [cab]=found
  return cab&&{
    parts:cab.parts,
    pick:(ray:T.Ray)=>cab.pick(ray),
    update:(part:Part,level:number,value:number)=>cab.touch(part,level,value)
  }
}
