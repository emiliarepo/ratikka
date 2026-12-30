import {BufferAttribute,InstancedMesh,InterleavedBuffer,InterleavedBufferAttribute,Mesh,PerspectiveCamera,SkinnedMesh,Vector3,Matrix4,type BufferGeometry,type Camera,type Material,type Object3D,type Texture} from 'three'
import {lend} from '../cold.js'
import {drawnSize,paintAhead,shrink,shrunk} from '../drawn.js'
import type {Steps} from '../../core/works.js'

/** The smallest sheet has a quarter of the width and height, and so a sixteenth of the bytes. One in between has half. */
const HALVINGS=2
/** Pixels of a sheet that is worth it. */
const LEAST=768*192
/** The shapes on a sheet are looked at in cubes of so many metres. */
const CUBE=6
/** A sheet is asked for this much earlier than it is needed: as a share, and by as many seconds of the way, in no fewer and no
 * more metres than these. */
const SOONER=1.3,AHEAD=.7,LEAST_WAY=3,MOST_WAY=10
/** Metres farther away, and seconds, before it may become smaller again. */
const LATER=15,REST=10
/** Frames between two looks, and milliseconds of a frame for painting. */
const EVERY=6,SHARE=3
/** From a vehicle in the street, what lies more than DEEP metres below the street is out of sight when the way there goes
 * through the street this near to the vehicle. No stairs open there. */
const DEEP=1,ASIDE=6

type Drawn=Mesh<BufferGeometry>
type Attribute=BufferGeometry['attributes'][string]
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

/** The numbers of a list as a plain copy. A list that rests packed stays packed. */
const numbers=(list:Attribute,parts:number)=>lend(()=>{
  const {count,itemSize,normalized}=list,own=list instanceof InterleavedBufferAttribute
    ?new InterleavedBufferAttribute(new InterleavedBuffer(list.data.array,list.data.stride),itemSize,list.offset,normalized)
    :new BufferAttribute(list.array,itemSize,normalized)
  const out=new Float32Array(count*parts)
  for(let i=0;i<count;i++)for(let k=0;k<parts;k++)out[i*parts+k]=own.getComponent(i,k)
  return out
})()

// Goes through every triangle of a station's signs, so nothing may be made for each of them.
export function measure({attributes,index}:BufferGeometry,wide:number,high:number):Cube[]{
  if(!attributes.position||!attributes.uv)return []
  const p=numbers(attributes.position,3),uv=numbers(attributes.uv,2),order=index&&lend(()=>index.array.slice())()
  const cubes=new Map<number,Cube>(),count=order?.length??p.length/3
  const side=(a:number,b:number)=>{
    const far=Math.hypot(p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2])
    return far>1e-3?Math.hypot((uv[a*2]-uv[b*2])*wide,(uv[a*2+1]-uv[b*2+1])*high)/far:0
  }
  const cell=(a:number,b:number,c:number,k:number)=>Math.floor((p[a*3+k]+p[b*3+k]+p[c*3+k])/(3*CUBE))+32768
  for(let i=0;i+2<count;i+=3){
    const a=order?order[i]:i,b=order?order[i+1]:i+1,c=order?order[i+2]:i+2
    const sharp=Math.max(side(a,b),side(b,c),side(c,a))
    if(!sharp)continue
    const key=(cell(a,b,c,0)*65536+cell(a,b,c,1))*65536+cell(a,b,c,2)
    let cube=cubes.get(key)
    if(!cube)cubes.set(key,cube={min:new Vector3(Infinity,Infinity,Infinity),max:new Vector3(-Infinity,-Infinity,-Infinity),sharp:0})
    const {min,max}=cube
    for(let k=0;k<3;k++){
      const at=(k===0?a:k===1?b:c)*3
      min.set(Math.min(min.x,p[at]),Math.min(min.y,p[at+1]),Math.min(min.z,p[at+2]))
      max.set(Math.max(max.x,p[at]),Math.max(max.y,p[at+1]),Math.max(max.z,p[at+2]))
    }
    cube.sharp=Math.max(cube.sharp,sharp)
  }
  return [...cubes.values()]
}

/** Three's part of it: whether a picture is on the card, and how it is sent there anew. */
export interface Card {/** As it is now. */holds(map:Texture):boolean;/** In any form. */has(map:Texture):boolean;renew(map:Texture):void;height():number;/** Must it wait before it is painted? */waits?(map:Texture,halvings:number):boolean}

/**
 * Keeps large painted sheets, such as all the signs of a station, small on the graphics card of a phone while nobody is
 * near enough to tell. The card would then read a smaller copy of the sheet in any case. They are painted again in full on
 * the way there, a part at a time, and the small one stays in view meanwhile.
 */
export class Sheets {
  private readonly sheets=new Map<Texture,Sheet>()
  /** A shape can show several pictures, one for each of its materials. */
  private readonly measured=new WeakMap<BufferGeometry,WeakMap<Texture,Cube[]>>()
  private readonly eye=new Vector3()
  private readonly at=new Vector3()
  private readonly back=new Matrix4()
  /** Pixels of the picture for a metre at a distance of one metre. */
  private pixels=0
  private above=0
  private frame=0
  private lead=MOST_WAY
  private readonly before=new Vector3()
  private looked=NaN
  private work?:{map:Texture;halvings:number;steps:Steps;painted:boolean}
  constructor(private readonly card:Card,private readonly now=()=>performance.now()){}

  private look(camera:Camera){
    if(!(camera instanceof PerspectiveCamera))return false
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.pixels=camera.projectionMatrix.elements[5]*this.card.height()/2
    return this.pixels>0
  }
  private cubes({geometry}:Drawn,map:Texture){
    let own=this.measured.get(geometry)
    if(!own)this.measured.set(geometry,own=new WeakMap())
    let cubes=own.get(map)
    if(!cubes){
      const {width,height}=shrunk(map)
      own.set(map,cubes=measure(geometry,width*Math.abs(map.repeat.x),height*Math.abs(map.repeat.y)))
    }
    return cubes
  }
  /** How often the sheet may be halved for all of these without a trace, when it changes so many metres before that shows. */
  private fits(users:Iterable<Drawn>,map:Texture,metres:number){
    let halvings=HALVINGS
    for(const o of users)if(!(halvings=Math.min(halvings,this.fit(o,map,metres))))break
    return halvings
  }
  private fit(o:Drawn,map:Texture,metres:number){
    const {eye,at,pixels}=this,scale=o.matrixWorld.getMaxScaleOnAxis()
    let halvings=HALVINGS
    at.copy(eye).applyMatrix4(this.back.copy(o.matrixWorld).invert())
    for(const {min,max,sharp} of this.cubes(o,map)){
      const x=Math.max(min.x-at.x,at.x-max.x,0),y=Math.max(min.y-at.y,at.y-max.y,0),z=Math.max(min.z-at.z,at.z-max.z,0)
      const down=(at.y-max.y)*scale
      if(this.above&&down>this.above+DEEP&&Math.hypot(x,z)*scale*this.above/down<ASIDE)continue
      const far=(Math.hypot(x,y,z)*scale-metres)/(pixels*scale/sharp*SOONER)
      while(halvings&&far<2**halvings)halvings--
      if(!halvings)break
    }
    return halvings
  }
  /** What moves fast needs its sheets from farther away. */
  private pace(now:number){
    const metres=this.eye.distanceTo(this.before),seconds=(now-this.looked)/1000
    this.before.copy(this.eye)
    this.looked=now
    this.lead=seconds>0?Math.min(MOST_WAY,Math.max(LEAST_WAY,metres/seconds*AHEAD)):MOST_WAY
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
      shrink(map,this.fits(users,map,this.lead))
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
    this.pace(now)
    let next:{map:Texture;halvings:number}|undefined,most=0
    for(const [map,sheet] of this.sheets){
      if(!this.card.holds(map)){
        this.sheets.delete(map)
        continue
      }
      const {halvings}=shrunk(map),{users}=sheet,larger=this.fits(users,map,this.lead)
      if(larger<halvings){
        sheet.full=now
        // The one that lacks most is nearest, or largest in the picture.
        if(halvings-larger>most){
          most=halvings-larger
          next={map,halvings:larger}
        }
        continue
      }
      const smaller=halvings<HALVINGS?this.fits(users,map,this.lead+LATER):halvings
      if(smaller<=halvings)sheet.full=now
      else if(now-sheet.full>REST*1000)next??={map,halvings:smaller}
    }
    // The one on the card stays in view until then.
    if(next&&!this.card.waits?.(next.map,next.halvings))this.work={...next,steps:paintAhead(next.map),painted:false}
  }
  /** Paint in one frame, and send in another. */
  private paint(){
    const work=this.work!,{map,halvings,steps}=work,end=this.now()+SHARE
    if(!this.card.holds(map)){
      this.work=undefined
      return
    }
    if(!work.painted){
      while(!(work.painted=!!steps.next().done))if(this.now()>=end)return
      return
    }
    this.work=undefined
    shrink(map,halvings)
    this.card.renew(map)
  }
}
