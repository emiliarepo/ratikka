import {InstancedMesh,Mesh,PerspectiveCamera,SkinnedMesh,Vector3,Matrix4,type BufferGeometry,type Camera,type Material,type Object3D,type Texture} from 'three'
import {glance} from '../cold.js'
import {drawnSize,paintAhead,shrink,shrunk} from '../drawn.js'
import type {Steps} from '../../core/works.js'

/** A small sheet has a quarter of the width and height, and so a sixteenth of the bytes. */
const HALVINGS=2,SMALLER=2**HALVINGS
/** Pixels of a sheet that is worth it. */
const LEAST=768*192
/** The shapes on a sheet are looked at in cubes of so many metres. */
const CUBE=6
/** A sheet is asked for this much earlier than it is needed, as a share and in metres. */
const SOONER=1.3,LEAD=10
/** Metres farther away, and seconds, before it may become small again. */
const LATER=15,REST=10
/** Frames between two looks, and milliseconds of a frame for painting. */
const EVERY=6,SHARE=3
/** From a vehicle in the street, what lies more than DEEP metres below the street is out of sight when the way there goes
 * through the street this near to the vehicle. No stairs open there. */
const DEEP=1,ASIDE=6

type Drawn=Mesh<BufferGeometry>
/** The shapes in one cube, and how many pixels of the sheet the sharpest of them shows in a metre. */
interface Cube {min:Vector3;max:Vector3;sharp:number}
interface Sheet {readonly users:Set<Drawn>;full:number}

/** The one picture that a material shows on its shape in the plain way. Shops call theirs a sheet. */
function sheetOf(material:Material):Texture|undefined{
  const {map:plain,sheet}=material as Material&{map?:Texture|null;sheet?:Texture},map=plain??sheet
  // Whoever hears about an upload may count on its size, or have given the source away.
  return map&&!map.onUpdate&&map.channel===0&&(drawnSize(map)??0)>=LEAST?map:undefined
}
const own=(o:Object3D):o is Drawn=>o instanceof Mesh&&!(o instanceof InstancedMesh)&&!(o instanceof SkinnedMesh)

function measure({attributes,index}:BufferGeometry,wide:number,high:number):Cube[]{
  const {position,uv}=attributes,cubes=new Map<string,Cube>()
  if(!position||!uv)return []
  const corner=[0,1,2].map(()=>new Vector3()),middle=new Vector3(),count=index?.count??position.count
  for(let i=0;i+2<count;i+=3){
    const at=[0,1,2].map(k=>index?index.getX(i+k):i+k)
    for(const [k,p] of corner.entries())p.fromBufferAttribute(position,at[k])
    let sharp=0
    for(let k=0;k<3;k++){
      const a=at[k],b=at[(k+1)%3],far=corner[k].distanceTo(corner[(k+1)%3])
      if(far>1e-3)sharp=Math.max(sharp,Math.hypot((uv.getX(a)-uv.getX(b))*wide,(uv.getY(a)-uv.getY(b))*high)/far)
    }
    if(!sharp)continue
    middle.copy(corner[0]).add(corner[1]).add(corner[2]).divideScalar(3*CUBE).floor()
    const key=middle.toArray().join()
    let cube=cubes.get(key)
    if(!cube)cubes.set(key,cube={min:new Vector3(Infinity,Infinity,Infinity),max:new Vector3(-Infinity,-Infinity,-Infinity),sharp:0})
    for(const p of corner){cube.min.min(p);cube.max.max(p)}
    cube.sharp=Math.max(cube.sharp,sharp)
  }
  return [...cubes.values()]
}

/** Three's part of it: whether a picture is on the card, and how it is sent there anew. */
export interface Card {/** As it is now. */holds(map:Texture):boolean;/** In any form. */has(map:Texture):boolean;renew(map:Texture):void;height():number}

/**
 * Keeps large painted sheets, such as all the signs of a station, small on the graphics card of a phone while nobody is
 * near enough to tell. The card would then read a smaller copy of the sheet in any case. They are painted again in full on
 * the way there, a part at a time, and the small one stays in view meanwhile.
 */
export class Sheets {
  private readonly sheets=new Map<Texture,Sheet>()
  private readonly measured=new WeakMap<BufferGeometry,{map:Texture;cubes:Cube[]}>()
  private readonly eye=new Vector3()
  private readonly at=new Vector3()
  private readonly back=new Matrix4()
  /** Pixels of the picture for a metre at a distance of one metre. */
  private pixels=0
  private above=0
  private frame=0
  private work?:{map:Texture;small:boolean;steps:Steps;painted:boolean}
  constructor(private readonly card:Card,private readonly now=()=>performance.now()){}

  private look(camera:Camera){
    if(!(camera instanceof PerspectiveCamera))return false
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.pixels=camera.projectionMatrix.elements[5]*this.card.height()/2
    return this.pixels>0
  }
  private cubes({geometry}:Drawn,map:Texture){
    let it=this.measured.get(geometry)
    if(it?.map!==map){
      const {width,height}=shrunk(map)
      this.measured.set(geometry,it={map,cubes:glance(()=>measure(geometry,width*Math.abs(map.repeat.x),height*Math.abs(map.repeat.y)))()})
    }
    return it!.cubes
  }
  /** Whether the full sheet is needed for this, when it starts so many times and metres before it shows. */
  private needs(o:Drawn,map:Texture,times:number,metres:number){
    const {eye,at,pixels}=this,scale=o.matrixWorld.getMaxScaleOnAxis()
    at.copy(eye).applyMatrix4(this.back.copy(o.matrixWorld).invert())
    for(const {min,max,sharp} of this.cubes(o,map)){
      const x=Math.max(min.x-at.x,at.x-max.x,0),y=Math.max(min.y-at.y,at.y-max.y,0),z=Math.max(min.z-at.z,at.z-max.z,0)
      const down=(at.y-max.y)*scale
      if(this.above&&down>this.above+DEEP&&Math.hypot(x,z)*scale*this.above/down<ASIDE)continue
      if(Math.hypot(x,y,z)*scale<SMALLER*pixels*scale/sharp*times+metres)return true
    }
    return false
  }
  private join(o:Drawn,map:Texture){
    let sheet=this.sheets.get(map)
    if(!sheet)this.sheets.set(map,sheet={users:new Set(),full:this.now()})
    sheet.users.add(o)
    return sheet
  }
  /** Call before the picture of a shape is sent to the card for this camera. Decides on its size. */
  meet(o:Object3D,camera:Camera){
    if(!own(o)||!this.look(camera))return
    for(const material of [o.material].flat()){
      const map=sheetOf(material)
      if(!map||this.card.has(map))continue
      this.join(o,map)
      const {users}=this.sheets.get(map)!
      shrink(map,[...users].some(user=>this.needs(user,map,SOONER,LEAD))?0:HALVINGS)
    }
  }
  /** What is drawn. A sheet that nobody announced is there in full. */
  drawn(list:readonly {object:Object3D;material:Material}[]){
    if(this.frame%EVERY)return
    for(const {object,material} of list){
      const map=sheetOf(material)
      if(map&&own(object))this.join(object,map)
    }
  }
  /** Call once a frame, before it is drawn. `above` is how many metres over the street the eye rides in a
   * vehicle, and zero anywhere else. */
  step(camera:Camera,above=0){
    this.above=above
    this.frame++
    if(this.work)return this.paint()
    if(this.frame%EVERY||!this.look(camera))return
    const now=this.now()
    let next:{map:Texture;small:boolean}|undefined
    for(const [map,sheet] of this.sheets){
      if(!this.card.holds(map)){
        this.sheets.delete(map)
        continue
      }
      const {small}=shrunk(map),users=[...sheet.users]
      if(users.some(o=>this.needs(o,map,SOONER,small?LEAD:LEAD+LATER))){
        sheet.full=now
        if(small){next={map,small:false};break}
      }
      if(!small&&now-sheet.full>REST*1000)next??={map,small:true}
    }
    if(next)this.work={...next,steps:paintAhead(next.map),painted:false}
  }
  /** Paint in one frame, and send in another. */
  private paint(){
    const work=this.work!,{map,small,steps}=work,end=this.now()+SHARE
    if(!this.card.holds(map)){
      this.work=undefined
      return
    }
    if(!work.painted){
      while(!(work.painted=!!steps.next().done))if(this.now()>=end)return
      return
    }
    this.work=undefined
    shrink(map,small?HALVINGS:0)
    this.card.renew(map)
  }
}
