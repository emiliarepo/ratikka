import * as T from 'three'
import {initialLevel} from '../../render/levels.js'
import {model,modelNow,rideShown} from '../../render/models.js'
import {fineShape} from './fine.js'
import type {CabMaterial} from './light.js'
import type {CabKit,Control,Point,Rest} from './kit.js'
import type {Nose} from './console.js'
import {LooseThings} from './loose.js'
import {Steam} from './steam.js'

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
/** A file of web/models, which parts of it a cab takes, and the front whose windscreen has a dark edge. */
export interface ShellModel {name:string;parts:readonly string[];glass:Pick<Nose,'at'|'panes'|'foot'|'top'>}
/** What a cab has of its kit once it is drawn: what moves, what there is of each fitting, where the free hand lies, and the model that replaces the shell once somebody sits here. */
export type Made=Pick<CabKit,'controls'|'fitted'|'resting'|'loosened'|'shifted'>&{shell?:ShellModel&{split:()=>T.BufferGeometry[]}}
/** Seconds that a hand needs to push the lever most of the way. */
const PUSH=.11
/** How far the lever of an old desk goes for its quick brake. */
export const BEYOND=1.2
const v=new T.Vector3(),facing=new T.Vector3(),ink=new T.Vector3(),pivot=new T.Vector3(),axis=new T.Vector3(),travel=new T.Vector3()

/** A cab whose lever and keys move. Both ends of a tram share the shape, and only the end in use is seen. */
export class Cab extends T.Mesh<T.BufferGeometry,CabMaterial> {
  readonly parts:Part[]
  private time?:number
  private seen?:readonly T.Mesh[]
  private tall=false
  /** The shell from the code while no model has taken its place, and whether the eye was in here at the last look. */
  private plain?:T.Mesh
  private modelled=false
  private inside=false
  /** Where the free hand lies now. Without a place on the desk it lies in the lap. */
  rest?:Rest
  readonly loose:LooseThings
  /** How many there are of each kind of fitting. */
  readonly fitted:CabKit['fitted']
  constructor(geometry:T.BufferGeometry,material:CabMaterial,private readonly made:Made,
    /** Where the driver's eye is, and what only an eye in the cab can see. */
    readonly seat:Point,private readonly close:()=>readonly T.Mesh[]){
    super(geometry,material)
    const {controls,fitted,resting,loosened}=made
    this.fitted=fitted
    this.name='Cab interior'
    this.renderOrder=-3
    // A phone leaves it out until somebody comes in.
    this.visible=!initialLevel.compact
    this.rest=resting
    this.loose=new LooseThings(loosened,(name,of)=>this.copyOf(name,of))
    this.parts=controls.map(control=>{
      const part={...control,level:0,value:0,lamp:0,shown:0,pushed:0,bounds:new T.Box3(),rest:{position:this.copyOf('position',control),normal:this.copyOf('normal',control),color:this.copyOf('color',control)}}
      this.measure(part)
      return part
    })
  }
  private dressed(geometry:T.BufferGeometry){
    const mesh=new T.Mesh(geometry,this.material)
    mesh.name='Cab shell'
    mesh.renderOrder=-3
    return mesh
  }
  private attribute(name:string){
    const attribute=this.geometry.attributes[name]
    if(!(attribute instanceof T.BufferAttribute))throw Error('A cab lacks '+name)
    return attribute
  }
  private copyOf(name:string,{from,to}:Pick<Control,'from'|'to'>){
    return Float32Array.from(this.attribute(name).array.subarray(from*3,to*3))
  }
  private measure({bounds,from,to,fixed}:Part){
    const position=this.attribute('position')
    bounds.makeEmpty()
    for(let i=from+fixed;i<to;i++)bounds.expandByPoint(v.fromBufferAttribute(position,i))
  }
  /** In a picture taller than wide the lever stands beside the knees. The free hand then lies in the lap, off the keys and out of the way. */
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
      this.rest=tall?undefined:this.made.resting
    }
    for(const {from,to,way} of this.made.shifted)this.shift(from,to,tall?way:way.clone().invert())
  }
  /** Put points somewhere else, with everything loose among them. */
  private shift(from:number,to:number,way:T.Matrix4){
    const position=this.attribute('position'),normal=this.attribute('normal')
    for(let i=from;i<to;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(way)
      position.setXYZ(i,v.x,v.y,v.z)
      v.fromBufferAttribute(normal,i).transformDirection(way)
      normal.setXYZ(i,v.x,v.y,v.z)
    }
    this.send(from,to,position,normal)
    for(const thing of this.loose.things)if(thing.loose.from>=from&&thing.loose.to<=to)thing.carry(way)
  }
  private send(from:number,to:number,...changed:T.BufferAttribute[]){
    for(const attribute of changed){
      attribute.addUpdateRange(from*3,(to-from)*3)
      attribute.needsUpdate=true
    }
  }
  /** Whether the eye is in this cab, for only then does it need the glass and the arms of the driver, and whether the picture is taller than wide. */
  look(inside:boolean,tall=this.tall){
    this.stand(tall)
    if(inside&&!this.seen)this.add(...this.seen=this.close())
    const {shell}=this.made
    if(inside&&shell&&!this.modelled){
      this.modelled=true
      const whole=this.geometry,[rest,plain]=shell.split()
      this.geometry=rest
      this.add(this.plain=this.dressed(plain))
      this.material.addEventListener('dispose',()=>whole.dispose())
      // Behind the cover it may still come after the first picture.
      void model(shell.name).then(()=>{if(this.plain&&this.inside&&!rideShown())this.refine(shell,this.plain)})
    }
    // A model that comes late waits until the player looks into the cab again, or the desk would change its shape before their eyes.
    if(inside&&!this.inside&&shell&&this.plain)this.refine(shell,this.plain)
    this.inside=inside
    for(const thing of this.seen??[])thing.visible=inside
  }
  /** Put the model in the place of the shell from the code, if it is here. */
  private refine({name,parts}:ShellModel,plain:T.Mesh){
    const found=modelNow(name)
    if(!found)return
    this.plain=undefined
    const shape=fineShape(found,parts)
    if(!shape)return
    this.add(this.dressed(shape))
    plain.visible=false
  }
  /** The other end of the tram. */
  twin(){
    return new Cab(this.geometry,this.material,this.made,this.seat,this.close)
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
    const moved=part.value!==value,shown=Math.max(level,part.lamp,part.pivot?0:part.pushed)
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
  /** Draw what hangs and lies loose where the car has swung it, and what rises from the cup. */
  sway(){
    const {cup,steam,coffee}=this.loose
    for(const thing of this.seen??[])if(cup&&thing instanceof Steam)thing.rise(cup,steam,coffee.age)
    const position=this.attribute('position'),normal=this.attribute('normal'),color=this.attribute('color')
    for(const thing of this.loose.things){
      if(!thing.settle(this.loose))continue
      const {loose:{from,to,slack},rest}=thing
      for(let i=from,k=0;i<to;i++,k+=3){
        v.fromArray(rest.position,k)
        facing.fromArray(rest.normal,k)
        ink.fromArray(rest.color,k)
        thing.bend(v,facing,ink)
        position.setXYZ(i,v.x,v.y,v.z)
        normal.setXYZ(i,facing.x,facing.y,facing.z)
        color.setXYZ(i,ink.x,ink.y,ink.z)
      }
      this.send(from,to,position,normal,...slack==='stain'?[color]:[])
    }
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
    }else if(part.travel){
      travel.fromArray(part.travel).multiplyScalar(value)
      this.write(part,'position',()=>v.add(travel))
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
  /** The lever follows the effort, from -1 for the brake to 1 for full power, and to -1.2 for the quick brake of an old desk. The door keys glow while a door is open. */
  follow(effort:number,doors:boolean,time?:number){
    this.reach(effort,time)
    for(const part of this.parts)if(part.action==='doors'&&part.lamp!==Number(doors)){
      part.lamp=Number(doors)
      this.set(part,part.level,part.value)
    }
  }
  /** The lever alone. */
  reach(effort:number,time?:number){
    const dt=time===undefined||this.time===undefined?Infinity:Math.abs(time-this.time)
    this.time=time
    for(const part of this.parts)if(part.action==='lever'){
      // The hand feels the middle, and the detent at the end of the service brake if there is something beyond it.
      const held=part.value*effort<0&&Math.abs(part.value)<.1||effort<-1&&Math.abs(part.value+1)<.06
      const next=part.value+(T.MathUtils.clamp(effort,-BEYOND,1)-part.value)*-Math.expm1(-dt/(held?3*PUSH:PUSH))
      if(Math.abs(next-part.value)>.002)this.set(part,part.level,Math.abs(next)<.002?0:next)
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
