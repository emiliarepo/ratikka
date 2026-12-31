import * as T from 'three'
import {NodeMaterial,type Node,type TextureNode} from 'three/webgpu'
import {Fn,attribute,diffuseColor,dot,float,floor,fract,int,ivec2,length,materialEmissive,mix,modelViewMatrix,normalGeometry,normalLocal,normalWorldGeometry,normalize,output,select,smoothstep,step,texture,uniform,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {dress,ink} from '../../render/dress.js'
import {moving} from '../../render/gpu/nodes.js'
import {sendRows} from '../../render/gpu/uploads.js'
import type {Dry} from '../../render/gpu/lamplight.js'
import type {Shape} from '../../render/gpu/lit.js'
import {portraitPage} from '../../render/people-sun.js'
import {frustumOf} from '../../render/depth.js'
import {limbsMove} from '../../render/optics/limbs.js'
import {speckle} from '../../render/optics/space.js'
import {initialLevel,shadowGrain} from '../../render/levels.js'
import {smallCrowd} from './budget.js'
import {ceilingLight,FleshLight,strands} from './flesh.js'
import {fine,kind,rest,surface} from './surface.js'
import {shadeOf} from './body/shade.js'
import {boneCount,streetBones,drape,portraitRoom,stuffs,UNIT,type Fit,type Form} from './body/clay.js'

/** Everybody in a few draws. Bodies of one level of detail share a mesh, and a texture holds where each person is and how they stand.
 * This file places them, and `surface.ts` says what they are made of. */

/** Texels of one person: place, turn with lamps and fade, and three rows for each bone. */
const PLACE=2
/** Three gives only three values of a place or a normal. So the numbers of the two bones, which are less than `BONE`,
 * share their sixteen bits with what `across`, in steps of `FINE`, and `thin` say about the point. */
export const BONE=64
const MOST=1023,FINE=.0003
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** The bones of a point in one picture of poses, and where they put it. Read inside a shader. */
function joints(poses:TextureNode){
  const skin=attribute<'vec4'>('skin','vec4').toVar(),row=int(skin.w).toVar()
  const texel=(i:Node<'int'>)=>poses.load(ivec2(i,row)) as unknown as V4
  const [first,second]=[skin.x,skin.y].map(v=>int(v).toVar()),bone=first.bitAnd(int(BONE-1)).toVar()
  const i=bone.mul(3).add(2).toVar(),j=second.bitAnd(int(BONE-1)).mul(3).add(2).toVar(),t=skin.z.div(65535).toVar()
  const own=[0,1,2].map(k=>[texel(i.add(k)).toVar(),texel(j.add(k)).toVar()] as const)
  const [a,b,c]=own.map(([from,to])=>mix(from,to,t).toVar())
  const at=texel(int(0)).toVar(),way=texel(int(1)).toVar()
  const turn=(p:V3)=>vec3(way.x.mul(p.x).add(way.y.mul(p.z)),p.y,way.x.mul(p.z).sub(way.y.mul(p.x)))
  const vertex=attribute<'vec4'>('position','vec4'),q=vec4(vertex.xyz.div(UNIT),1).toVar(),posed=vec3(dot(a,q),dot(b,q),dot(c,q)).toVar()
  return {first,second,bone,t,own,rows:[a,b,c] as const,at,way,turn,vertex,q,posed,place:()=>at.xyz.add(at.w.mul(turn(posed)))}
}
/** No limb goes further between two pictures. Beyond, somebody else has taken the row. */
const STRIDE=1
/** How far each point lies from where it was in the last picture, whose poses are `last`. `back` leads from the frame of that time to this one. */
function strode(poses:TextureNode,last:TextureNode,back:Node<'mat4'>){
  const way=varyingProperty('vec4','limbWay'),material=new NodeMaterial()
  material.positionNode=Fn(()=>{
    const now=joints(poses).place().toVar(),was=back.mul(vec4(joints(last).place(),1)).xyz.toVar()
    way.assign(vec4(modelViewMatrix.mul(vec4(was.sub(now),0)).xyz,modelViewMatrix.mul(vec4(now,1)).z.negate()))
    return now
  })()
  material.fragmentNode=vec4(way.xyz,select(length(way.xyz).lessThan(STRIDE),way.w,0))
  return Object.assign(material,{name:'Limbs',fog:false,lights:false})
}

/** Give a material the shape and colours of people, who stand as `poses` says. */
function posed(material:T.MeshStandardMaterial,poses:TextureNode,light?:Shape){
  const lamps=varyingProperty('float','personLamps'),fade=varyingProperty('float','personFade')
  const shade=varyingProperty('float','personContact'),detailed=fine()
  const positionNode=Fn(()=>{
    const {first,second,bone,t,own,rows:[a,b,c],at,way,turn,vertex,q,posed,place}=joints(poses),n=normalGeometry
    normalLocal.assign(turn(normalize(vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n))).toVar()))
    lamps.assign(way.z)
    fade.assign(way.w)
    const stuff=attribute<'vec4'>('color','vec4').w.mul(255).toVar(),gone=float(second.div(int(BONE))).div(MOST).toVar()
    // On a phone thin hair is made of dots, like somebody who fades in.
    if(!detailed)for(const name of ['hair','curls'] as const)fade.mulAssign(gone.mul(step(stuff.sub(stuffs[name]).abs(),.5)).oneMinus())
    // A raised foot loses the shade at the sole as it leaves the ground. Paws are not dark like shoes.
    shade.assign(mix(mix(.48,.8,step(stuffs.fur-.5,stuff)),1,smoothstep(0,.14,posed.y)))
    if(detailed){
      // Two bones that point apart draw a point between them inwards.
      const along=(k:0|1)=>length(vec3(own[0][k].y,own[1][k].y,own[2][k].y))
      // Skirts and long coats hang between two legs, and that is no bend.
      const bend=length(vec3(a.y,b.y,c.y)).div(mix(along(0),along(1),t)).oneMinus().mul(step(float(bone),drape.front-.5))
      // Skin needs no fabric folds. Bring its base pigment through the
      // same channel, independent of the colour of the lip or crease.
      // Decode the sign before interpolation. Mixing pigment down to
      // zero would draw a bright line around a beard.
      const close=initialLevel.deep&&!smallCrowd()
      const pigment=vertex.w.abs().div(16).toVar(),tone=floor(pigment)
      rest.assign(vec4(q.xyz,close?select(tone.greaterThan(0),tone.div(-512),bend):bend))
      // Their height tells people apart, and stays theirs when they come closer and get another place in the list.
      const material=close?select(vertex.w.lessThan(0),float(-.25),stuff.add(fract(pigment).mul(4/15))):stuff
      kind.assign(vec2(material,fract(at.w.mul(991)).mul(29)))
      strands.assign(vec2(float(first.div(int(BONE))).mul(FINE),gone))
    }
    return place()
  })()
  // Lamps around people light each colour as it is, like the seats and walls of a saloon.
  const cloth=detailed?surface():undefined,colour=ink.mul(ink).mul(shade)
  const ceiling=initialLevel.deep&&!smallCrowd()?materialEmissive.mul(ceilingLight(materialEmissive.g,normalWorldGeometry.y)):materialEmissive
  const made=Object.assign(dress(material,{...cloth&&{normalNode:cloth.normalNode,roughnessNode:cloth.roughnessNode},colorNode:cloth?colour.mul(cloth.tint):colour,emissiveNode:ceiling.add(lamps).mul(diffuseColor.rgb),maskNode:speckle().lessThan(fade)},light),{positionNode})
  // A strand that covers part of a pixel fills as many of its samples.
  return cloth?Object.assign(made,{setupLightingModel:()=>new FleshLight(cloth.flesh,light),alphaToCoverage:true,outputNode:vec4(output.rgb,cloth.cover)}):made
}

interface Room {vertices:number;faces:number;pages:readonly number[];few:readonly number[]}
/** Room for one person at each level of detail, and how many people share each mesh in turn, on computers and on phones.
 * No mesh has more points than sixteen bits can name. */
export const rooms:readonly Room[]=[{vertices:950,faces:1300,pages:[24,68],few:[16,32]},{vertices:2530,faces:3470,pages:[12,25],few:[6,6]},{...portraitRoom,pages:[4,7],few:[2,1]}]

/** A body throws its shadow with at most one in this many of its triangles where the points of the map are coarse. */
const SHARE=5
const shades=new WeakMap<Form,Uint16Array>()

/** Metres around the middle of a person that hold all of them, however they stand. */
const SIZE=1.6
const view=new T.Frustum(),clip=new T.Matrix4(),around=new T.Sphere(),eye=new T.Vector3()
/** What a limb may be off, as a share of half the height of the picture. That is less than a point of a phone's. */
const SLACK=.0002

/** One mesh with a slot for each of a fixed number of people. */
class Page {
  readonly mesh:T.Mesh<T.BufferGeometry,T.Material>
  readonly rows:number[]
  readonly forget?:()=>void
  /** Triangles for the shadow of one person. Their list follows that of all bodies. */
  private readonly shade:number
  /** `ball` puts a person in a ball and says whether they are shown at all. `tell` hears how much each person in view may be off. */
  constructor(private readonly room:Room,size:number,material:T.Material,poses:TextureNode,ball:(row:number,ball:T.Sphere)=>boolean,slack:(row:number,metres:number)=>void,tell:(display:object)=>void,stride?:{material:T.Material;turn:(frame:T.Matrix4)=>void;passed:()=>void}){
    const {vertices,faces}=room,geometry=new T.BufferGeometry()
    const add=(name:string,array:T.TypedArray,normalized=false)=>
      geometry.setAttribute(name,new T.BufferAttribute(array,4,normalized).setUsage(T.DynamicDrawUsage))
    add('position',new Int16Array(size*vertices*4))
    add('normal',new Int8Array(size*vertices*4),true)
    add('color',new Uint8Array(size*vertices*4),true)
    add('skin',new Uint16Array(size*vertices*4))
    this.shade=shadowGrain?Math.ceil(faces/SHARE):0
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(size*(faces+this.shade)*3),1).setUsage(T.DynamicDrawUsage))
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.frustumCulled=this.mesh.matrixAutoUpdate=this.mesh.visible=false
    this.mesh.receiveShadow=true
    this.mesh.userData.pose=poses
    this.rows=Array.from({length:size},()=>-1)
    if(initialLevel.deep&&!smallCrowd()&&room===rooms[2]){
      this.forget=portraitPage(this.mesh,centre=>this.rows.some(row=>row>=0&&ball(row,around)&&
        around.applyMatrix4(this.mesh.matrixWorld).center.distanceToSquared(centre)<4**2))
    }
    const whole=geometry.drawRange,part={start:0,count:0}
    let casting=false
    if(this.shade){
      this.mesh.onBeforeShadow=()=>{casting=true;geometry.drawRange={start:size*faces*3,count:whole.count/faces*this.shade}}
      this.mesh.onAfterShadow=()=>{casting=false;geometry.drawRange=whole}
    }
    // Each camera draws from the first to the last person whom it can see. In a cab most of them sit behind it.
    this.mesh.onBeforeRender=(display,_scene,camera)=>{
      const {elements}=camera.projectionMatrix,deep=elements[11]!==0,blur=SLACK/Math.abs(elements[5])
      eye.setFromMatrixPosition(camera.matrixWorld)
      frustumOf(view,clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera)
      let first=0,end=0
      for(let i=0;i<whole.count/faces/3;i++){
        if(this.rows[i]<0||!ball(this.rows[i],around)||!view.intersectsSphere(around.applyMatrix4(this.mesh.matrixWorld)))continue
        slack(this.rows[i],deep?blur*around.center.distanceTo(eye):blur)
        if(!end)first=i
        end=i+1
      }
      tell(display)
      if(casting)return
      part.start=first*faces*3
      part.count=(end-first)*faces*3
      geometry.drawRange=part
    }
    this.mesh.onAfterRender=()=>{if(!casting)geometry.drawRange=whole}
    // Whoever is far away is drawn with few points, and moves by hardly more than a point of the picture.
    if(stride&&room!==rooms[0]){
      const twin=new T.Mesh(geometry,stride.material)
      twin.onBeforeRender=(...of)=>{stride.turn(this.mesh.matrixWorld);this.mesh.onBeforeRender(...of)}
      twin.onAfterRender=this.mesh.onAfterRender
      limbsMove(this.mesh,twin,stride.passed)
    }
  }
  /** Name the corners of one person's triangles, and the same one for the rest of their room. */
  private list(slot:number,body:ArrayLike<number>,shade:ArrayLike<number>){
    const {vertices,faces}=this.room,index=this.mesh.geometry.index!,order=index.array as Uint16Array,first=slot*vertices
    for(const [from,room,list] of [[slot*faces,faces,body],[this.rows.length*faces+slot*this.shade,this.shade,shade]] as const){
      if(!room)continue
      order.fill(first,from*3,(from+room)*3)
      for(let i=0;i<list.length;i++)order[from*3+i]=first+list[i]
      index.addUpdateRange(from*3,room*3)
    }
    index.needsUpdate=true
  }
  /** Take a body away. Its person may still be drawn from another mesh. */
  clear(slot:number){
    this.rows[slot]=-1
    this.list(slot,[],[])
  }
  write(slot:number,row:number,form:Form){
    const {vertices,faces}=this.room,{attributes}=this.mesh.geometry,from=slot*vertices
    if(form.vertices>vertices||form.index.length>faces*3)throw Error(`No room for ${form.vertices} points and ${form.index.length/3} faces`)
    this.rows[slot]=row
    const {position,normal,color,skin}=attributes as Record<string,T.BufferAttribute>
    for(const [a,values] of [[position,form.position],[normal,form.normal],[color,form.color],[skin,form.skin]] as const){
      (a.array as Int16Array).set(values,from*4)
      a.addUpdateRange(from*4,values.length)
      a.needsUpdate=true
    }
    const held=skin.array,spare=(share:number)=>Math.round(Math.min(1,Math.max(0,share))*MOST)*BONE
    for(let i=0,o=from*4;i<form.vertices;i++,o+=4){
      held[o]+=spare(form.grain[i*2]/FINE/MOST)
      held[o+1]+=spare(form.grain[i*2+1])
      held[o+3]=row
    }
    let shade=shades.get(form)
    if(this.shade&&!shade)shades.set(form,shade=shadeOf(form,shadowGrain,this.shade))
    this.list(slot,form.index,shade??[])
  }
  /** Draw up to the last person who is here. */
  finish(here:ReadonlySet<number>){
    let last=this.rows.length-1
    while(last>=0&&!here.has(this.rows[last]))last--
    this.mesh.visible=last>=0
    this.mesh.geometry.setDrawRange(0,(last+1)*this.room.faces*3)
  }
}
export interface Slot {page:Page;at:number;fit?:Fit}
/** All bodies at one level of detail. */
class Shelf {
  readonly pages:Page[]=[]
  constructor(private readonly room:Room,private readonly create:(room:Room,size:number)=>Page){}
  /** Whether one more person fits in the usual meshes. */
  get open(){return this.pages.length<this.room.pages.length||this.pages.some(p=>p.rows.includes(-1))}
  /** An empty slot, or nothing when that takes another mesh and `more` is not set. */
  take(more:boolean):Slot|undefined{
    for(const page of this.pages){
      const at=page.rows.indexOf(-1)
      if(at>=0)return {page,at}
    }
    if(!more&&this.pages.length)return
    const pages=smallCrowd()?this.room.few:this.room.pages,page=this.create(this.room,pages[Math.min(this.pages.length,pages.length-1)])
    this.pages.push(page)
    return {page,at:0}
  }
}

export class Skins {
  private readonly width=PLACE+3*(initialLevel.deep&&!smallCrowd()?boneCount:streetBones)
  readonly material:T.MeshStandardMaterial
  /** Rows of twelve numbers for each bone, after eight for the place. */
  data=new Float32Array(0)
  /** What the card has of them. */
  private sent=new Float32Array(0)
  private places=new Float32Array(0)
  /** Metres by which the limbs of those in view may be off, or -1. */
  private slack=new Float32Array(0)
  private readonly poses=texture(new T.DataTexture(new Float32Array(4),1,1,T.RGBAFormat,T.FloatType)) as TextureNode
  /** Ultra: the poses of the last picture, and the way back to the frame they were in. */
  private readonly last?:{poses:TextureNode;back:T.Matrix4;frame:T.Matrix4;material:T.Material}
  readonly shelves:readonly Shelf[]
  private rows=0
  private shadows=false
  constructor(group:T.Group,light?:Shape){
    // Everybody walks in one picture, which Three does not see change. It is also made anew when more people come.
    this.material=moving(posed(new T.MeshStandardMaterial({vertexColors:true,roughness:.89}),this.poses,light))
    Object.assign(this.material,{name:'People',dry:true} satisfies {name:string}&Dry)
    if(initialLevel.passes===3){
      const poses=texture(new T.DataTexture(new Float32Array(4),1,1,T.RGBAFormat,T.FloatType)) as TextureNode,back=new T.Matrix4()
      this.last={poses,back,frame:group.matrixWorld.clone(),material:moving(strode(this.poses,poses,uniform(back)))}
    }
    const {last}=this,stride=last&&{material:last.material,turn:(frame:T.Matrix4)=>{last.back.copy(frame).invert().multiply(last.frame)},passed:()=>this.passed(group)}
    this.shelves=rooms.map(room=>new Shelf(room,(room,size)=>{
      const page=new Page(room,size,this.material,this.poses,(row,ball)=>this.ball(row,ball),(row,metres)=>{this.slack[row]=metres},display=>this.tell(display),stride)
      page.mesh.castShadow=this.shadows
      group.add(page.mesh)
      return page
    }))
  }
  /** Where the bones of a row begin. */
  bones(row:number){return row*this.width*4+8}
  reserve(rows:number){
    if(rows<=this.rows)return
    this.rows=Math.max(8,this.rows*2,rows)
    const next=new Float32Array(this.rows*this.width*4)
    next.set(this.data)
    this.data=next
    this.sent=new Float32Array(next.length).fill(NaN)
    this.places=new Float32Array(this.rows*PLACE*4)
    this.slack=new Float32Array(this.rows).fill(-1)
    const old=this.poses.value
    this.poses.value=new T.DataTexture(next,this.width,this.rows,T.RGBAFormat,T.FloatType)
    this.poses.value.needsUpdate=true
    old.dispose()
  }
  /** The picture is drawn, and what it showed is the past of the next one. */
  private passed(group:T.Group){
    const {last,sent}=this
    if(!last)return
    let map=last.poses.value as T.DataTexture
    if(map.image.height!==this.rows||map.image.width!==this.width){
      map.dispose()
      map=last.poses.value=new T.DataTexture(new Float32Array(sent.length),this.width,this.rows,T.RGBAFormat,T.FloatType)
    }
    const held=map.image.data as Float32Array
    let changed=0
    while(changed<held.length&&(held[changed]===sent[changed]))changed++
    if(changed<held.length){
      held.set(sent.subarray(changed),changed)
      map.needsUpdate=true
    }
    last.frame.copy(group.matrixWorld)
  }
  /** `fade` is the share of the body that is drawn, in fine dots. */
  place(row:number,x:number,y:number,z:number,yaw:number,lamps:number,fade=1){
    const o=row*this.width*4,{data}=this
    data[o]=x;data[o+1]=y;data[o+2]=z;data[o+3]=1
    data[o+4]=Math.cos(yaw);data[o+5]=Math.sin(yaw);data[o+6]=lamps
    // Well over every dot, so that rounding leaves no holes in a whole body.
    data[o+7]=fade<1?fade:2
  }
  shift(row:number,[x,y,z,c,s]:readonly number[]){
    const o=row*this.width*4,{data}=this,cos=data[o+4],sin=data[o+5]
    data[o]+=x;data[o+1]+=y;data[o+2]+=z
    data[o+4]=cos*c-sin*s;data[o+5]=sin*c+cos*s
  }
  private ball(row:number,ball:T.Sphere){
    const o=row*this.width*4,{data}=this,size=data[o+3]
    ball.center.set(data[o],data[o+1]+.9*size,data[o+2])
    ball.radius=SIZE*size
    return size>0
  }
  hide(row:number){this.data[row*this.width*4+3]=0}
  /** Upload the pose texture only when at least one float changed since the last send (or after resize). On a phone each camera
   * sends what it needs instead. */
  send(){
    const {data,sent}=this
    if(smallCrowd())return false
    let changed=0
    while(changed<data.length&&data[changed]===sent[changed])changed++
    if(changed===data.length)return false
    sent.set(data.subarray(changed),changed)
    this.poses.value.needsUpdate=true
    return true
  }
  /** Whether some of these numbers are further than `by` from what the card has, which is not a number at first. */
  private differs(from:number,count:number,by:number){
    const {data,sent}=this
    for(let i=from;i<from+count;i++)if(!(Math.abs(data[i]-sent[i])<=by))return true
    return false
  }
  /** Send where everybody is, as a mesh is drawn from the first to the last in view, and the limbs of those in view who moved. */
  private tell(display:object){
    if(!smallCrowd())return
    const {data,sent,places,slack,rows,poses:{value}}=this,map=value as T.DataTexture,long=this.width*4,short=PLACE*4
    let moved=false
    for(let row=0;row<rows&&!moved;row++)moved=this.differs(row*long,short,0)
    if(moved){
      for(let row=0;row<rows;row++)places.set(data.subarray(row*long,row*long+short),row*short)
      if(sendRows(display,map,places,0,PLACE))for(let row=0;row<rows;row++)sent.set(places.subarray(row*short,(row+1)*short),row*long)
    }
    for(let row=0,first=-1;row<=rows;row++){
      const due=row<rows&&slack[row]>=0&&this.differs(row*long+short,long-short,slack[row])
      if(due&&first<0)first=row
      if(due||first<0)continue
      const part=data.subarray(first*long,row*long)
      if(sendRows(display,map,part,first,this.width))sent.set(part,first*long)
      first=-1
    }
    slack.fill(-1)
  }
  finish(here:ReadonlySet<number>){
    for(const shelf of this.shelves)for(const page of shelf.pages)page.finish(here)
  }
  setShadows(on:boolean){
    this.shadows=on
    for(const shelf of this.shelves)for(const {mesh} of shelf.pages)mesh.castShadow=on
  }
  dispose(){
    for(const shelf of this.shelves)for(const {mesh,forget} of shelf.pages){forget?.();mesh.geometry.dispose();mesh.removeFromParent()}
    this.material.dispose()
    this.poses.value.dispose()
    this.last?.material.dispose()
    this.last?.poses.value.dispose()
  }
}
