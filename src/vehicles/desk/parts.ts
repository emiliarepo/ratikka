import * as T from 'three'
import {Arm} from './arm.js'
import type {CabMaterial} from './light.js'
import {heldUpright} from './sight.js'
import type {CabKit,Control} from './kit.js'

export interface DeskSection {length:number,group:T.Object3D}
export type DeskAction='power'|'brake'|'bell'|'reverse'|'doors'|'emergency'|'lever'|'wiper'
export interface Part extends Control {
  bounds:T.Box3
  level:number
  value:number
  /** What the vehicle itself lights, whoever pressed it, and how bright the control is drawn. */
  lamp:number
  shown:number
  rest:Record<'position'|'normal'|'color',Float32Array>
}
/** Seconds that a hand needs to push the lever most of the way. */
const PUSH=.11
const v=new T.Vector3(),pivot=new T.Vector3(),axis=new T.Vector3(),travel=new T.Vector3()

/** A cab whose lever and keys move. Both ends of a tram share the shape, and only the end in use is seen. */
export class Cab extends T.Mesh<T.BufferGeometry,CabMaterial> {
  readonly parts:Part[]
  private time?:number
  private arm?:Arm
  private glass?:T.Mesh
  private tall=false
  constructor(geometry:T.BufferGeometry,material:CabMaterial,private readonly controls:CabKit['controls'],
    /** How many there are of each kind of fitting. */
    readonly fitted:CabKit['fitted']={},private readonly pane?:()=>T.Mesh){
    super(geometry,material)
    this.name='Cab interior'
    this.renderOrder=-3
    this.parts=controls.map(control=>{
      const part={...control,level:0,value:0,lamp:0,shown:0,bounds:new T.Box3(),rest:{position:this.copyOf('position',control),normal:this.copyOf('normal',control),color:this.copyOf('color',control)}}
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
  private measure({bounds,from,to,fixed}:Part){
    const position=this.attribute('position')
    bounds.makeEmpty()
    for(let i=from+fixed;i<to;i++)bounds.expandByPoint(v.fromBufferAttribute(position,i))
  }
  /** In a picture taller than wide the lever stands beside the knees. */
  private stand(tall:boolean){
    if(tall===this.tall)return
    this.tall=tall
    for(const part of this.parts){
      if(!part.tall)continue
      const way=tall?part.tall:part.tall.clone().invert(),{rest:{position,normal},pivot,axis,grip}=part
      for(let i=0;i<position.length;i+=3){
        v.fromArray(position,i).applyMatrix4(way).toArray(position,i)
        v.fromArray(normal,i).transformDirection(way).toArray(normal,i)
      }
      part.pivot=pivot&&v.fromArray(pivot).applyMatrix4(way).toArray()
      part.axis=v.fromArray(axis??[1,0,0]).transformDirection(way).toArray()
      part.grip=grip&&v.fromArray(grip).applyMatrix4(way).toArray()
      this.place(part)
    }
    this.arm?.removeFromParent()
    this.arm?.geometry.dispose()
    this.arm=undefined
  }
  /** Whether the eye is in this cab, for only then does it need the glass and the arm of the driver, and whether the picture is taller than wide. */
  look(inside:boolean,tall=this.tall){
    this.stand(tall)
    const lever=this.parts.find(part=>part.grip)
    if(inside&&lever?.grip&&!this.arm)this.add(this.arm=new Arm(this.material,lever,lever.grip))
    if(inside&&lever)this.arm?.follow(lever.value)
    if(inside&&this.pane&&!this.glass)this.add(this.glass=this.pane())
    for(const thing of [this.glass,this.arm])if(thing)thing.visible=inside
  }
  /** The other end of the tram. */
  twin(){
    return new Cab(this.geometry,this.material,this.controls,this.fitted,this.pane)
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
    return this.parts.find(({from,to,fixed})=>at>=from+fixed&&at<to)??null
  }
  /** Light a control by `level`, and press it or swing it by `value`. */
  set(part:Part,level:number,value:number){
    const moved=part.value!==value,shown=Math.max(level,part.lamp)
    part.level=level
    if(part.shown===shown&&!moved)return
    part.shown=shown
    part.value=value
    this.write(part,'color',()=>v.multiplyScalar(1+shown*.9))
    if(moved)this.place(part)
  }
  /** Change the points of a control from how they are at rest. */
  private write({from,to,fixed,rest}:Part,name:'position'|'normal'|'color',change:()=>void){
    const attribute=this.attribute(name)
    for(let i=0;i<to-from;i++){
      v.fromArray(rest[name],i*3)
      if(i>=fixed)change()
      attribute.setXYZ(from+i,v.x,v.y,v.z)
    }
    attribute.addUpdateRange(from*3,(to-from)*3)
    attribute.needsUpdate=true
  }
  /** Draw a control where its value has it. */
  private place(part:Part){
    const {value}=part
    if(part.pivot){
      const angle=value*(part.swing??0)
      pivot.fromArray(part.pivot)
      axis.fromArray(part.axis??[1,0,0])
      this.write(part,'position',()=>v.sub(pivot).applyAxisAngle(axis,angle).add(pivot))
      this.write(part,'normal',()=>v.applyAxisAngle(axis,angle))
      if(part.grip&&this.arm?.visible)this.arm.follow(value)
    }else if(part.travel){
      travel.fromArray(part.travel).multiplyScalar(value)
      this.write(part,'position',()=>v.add(travel))
    }
    this.measure(part)
  }
  /** A finger on a control. The vehicle moves the lever, for the player and for the timetable alike. */
  touch(part:Part,level:number,value:number){
    this.set(part,level,part.pivot?part.value:value)
  }
  /** Turn what the vehicle itself moves: its lever and its selectors. */
  turn(action:DeskAction,value:number){
    for(const part of this.parts)if(part.pivot&&part.action===action)this.set(part,part.level,value)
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

let inside:T.Object3D|null=null,upright=false
/** Say which vehicle has the eye in its cab, and how many times as wide as tall the picture is. */
export function lookThrough(car:T.Object3D|null,aspect=1){
  const tall=heldUpright(aspect)
  if(car===inside&&tall===upright)return
  for(const [from,on] of [[inside,false],[car,true]] as const)from?.traverse(o=>{if(o instanceof Cab)o.look(on,tall)})
  inside=car
  upright=tall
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
