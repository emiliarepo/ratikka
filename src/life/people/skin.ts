import * as T from 'three'
import {smallCrowd} from './budget.js'
import {boneCount,UNIT,type Form} from './body/clay.js'

/** Everybody in a few draws. Bodies of one level of detail share a mesh, and a texture holds where each person is and how they stand.
 * This file has all the shader code of people. */

/** Texels of one person: place, turn and lamps, and three rows for each bone. */
const ROW=2+3*boneCount
const pose=`varying float personLamps;
uniform highp sampler2D peoplePose;
attribute vec4 skin;
vec4 personTexel(int i){return texelFetch(peoplePose,ivec2(i,int(skin.w)),0);}
void personBones(out vec4 a,out vec4 b,out vec4 c){
  int i=2+3*int(skin.x),j=2+3*int(skin.y);
  float t=skin.z/65535.;
  a=mix(personTexel(i),personTexel(j),t);
  b=mix(personTexel(i+1),personTexel(j+1),t);
  c=mix(personTexel(i+2),personTexel(j+2),t);
}
vec3 personTurn(vec3 p,vec4 t){return vec3(t.x*p.x+t.y*p.z,p.y,t.x*p.z-t.y*p.x);}
vec3 personPlace(vec3 p){
  vec4 a,b,c,at=personTexel(0);
  personBones(a,b,c);
  vec4 q=vec4(p/${UNIT}.,1.);
  return at.xyz+at.w*personTurn(vec3(dot(a,q),dot(b,q),dot(c,q)),personTexel(1));
}
vec3 personNormal(vec3 n){
  vec4 a,b,c;
  personBones(a,b,c);
  return personTurn(normalize(vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n))),personTexel(1));
}
`
type Shader=Parameters<T.Material['onBeforeCompile']>[0]
function posed(shader:Shader,texture:{value:T.Texture}){
  shader.uniforms.peoplePose=texture
  shader.vertexShader=pose+shader.vertexShader
    .replace('#include <beginnormal_vertex>','vec3 objectNormal=personNormal(normal);')
    .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=personPlace(position);')
    .replace('#include <color_vertex>','vColor=color*color;\npersonLamps=personTexel(1).z;')
}

interface Room {vertices:number;faces:number;pages:readonly number[];few:readonly number[]}
/** Room for one person at each level of detail, and how many people share each mesh in turn, on computers and on phones.
 * No mesh has more points than sixteen bits can name. */
export const rooms:readonly Room[]=[{vertices:950,faces:1300,pages:[24,68],few:[16,32]},{vertices:2400,faces:3200,pages:[12,27],few:[6,6]},{vertices:6100,faces:8400,pages:[4,8],few:[2,2]}]

/** One mesh with a slot for each of a fixed number of people. */
class Page {
  readonly mesh:T.Mesh<T.BufferGeometry,T.Material>
  readonly rows:number[]
  constructor(private readonly room:Room,size:number,material:T.Material,depth:T.Material,pose:{value:T.DataTexture}){
    const {vertices,faces}=room,geometry=new T.BufferGeometry()
    const add=(name:string,array:T.TypedArray,normalized=false)=>
      geometry.setAttribute(name,new T.BufferAttribute(array,4,normalized).setUsage(T.DynamicDrawUsage))
    add('position',new Int16Array(size*vertices*4))
    add('normal',new Int8Array(size*vertices*4),true)
    add('color',new Uint8Array(size*vertices*4),true)
    add('skin',new Uint16Array(size*vertices*4))
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(size*faces*3),1).setUsage(T.DynamicDrawUsage))
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.customDepthMaterial=depth
    this.mesh.frustumCulled=this.mesh.matrixAutoUpdate=this.mesh.visible=false
    this.mesh.receiveShadow=true
    this.mesh.userData.pose=pose
    this.rows=Array.from({length:size},()=>-1)
  }
  /** Take a body away. Its person may still be drawn from another mesh. */
  clear(slot:number){
    const {faces,vertices}=this.room,index=this.mesh.geometry.index!,at=slot*faces*3
    this.rows[slot]=-1
    ;(index.array as Uint16Array).fill(slot*vertices,at,at+faces*3)
    index.addUpdateRange(at,faces*3)
    index.needsUpdate=true
  }
  write(slot:number,row:number,form:Form){
    const {vertices,faces}=this.room,{attributes,index}=this.mesh.geometry,from=slot*vertices,at=slot*faces*3
    if(form.vertices>vertices||form.index.length>faces*3)throw Error(`No room for ${form.vertices} points and ${form.index.length/3} faces`)
    this.rows[slot]=row
    const {position,normal,color,skin}=attributes as Record<string,T.BufferAttribute>
    for(const [a,values] of [[position,form.position],[normal,form.normal],[color,form.color],[skin,form.skin]] as const){
      (a.array as Int16Array).set(values,from*4)
      a.addUpdateRange(from*4,values.length)
      a.needsUpdate=true
    }
    for(let i=0;i<form.vertices;i++)skin.array[(from+i)*4+3]=row
    const order=index!.array as Uint16Array
    order.fill(from,at,at+faces*3)
    for(let i=0;i<form.index.length;i++)order[at+i]=from+form.index[i]
    index!.addUpdateRange(at,faces*3)
    index!.needsUpdate=true
  }
  /** Draw up to the last person who is here. */
  finish(here:ReadonlySet<number>){
    let last=this.rows.length-1
    while(last>=0&&!here.has(this.rows[last]))last--
    this.mesh.visible=last>=0
    this.mesh.geometry.setDrawRange(0,(last+1)*this.room.faces*3)
  }
}
export interface Slot {page:Page;at:number}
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
  readonly material:T.MeshLambertMaterial
  /** Rows of twelve numbers for each bone, after eight for the place. */
  data=new Float32Array(0)
  private readonly texture={value:new T.DataTexture(new Float32Array(4),1,1,T.RGBAFormat,T.FloatType)}
  private readonly depth=new T.MeshDepthMaterial()
  readonly shelves:readonly Shelf[]
  private rows=0
  private shadows=false
  constructor(group:T.Group){
    this.material=new T.MeshLambertMaterial({vertexColors:true})
    this.material.name='People'
    this.material.onBeforeCompile=shader=>{
      posed(shader,this.texture)
      // Lamps around people light each colour as it is, like the seats and walls of a saloon.
      shader.fragmentShader='varying float personLamps;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance = (totalEmissiveRadiance+personLamps)*diffuseColor.rgb;')
    }
    this.material.customProgramCacheKey=()=>'people-2'
    this.depth.onBeforeCompile=shader=>posed(shader,this.texture)
    this.depth.customProgramCacheKey=()=>'people-depth-2'
    this.shelves=rooms.map(room=>new Shelf(room,(room,size)=>{
      const page=new Page(room,size,this.material,this.depth,this.texture)
      page.mesh.castShadow=this.shadows
      group.add(page.mesh)
      return page
    }))
  }
  /** Where the bones of a row begin. */
  bones(row:number){return row*ROW*4+8}
  reserve(rows:number){
    if(rows<=this.rows)return
    this.rows=Math.max(8,this.rows*2,rows)
    const next=new Float32Array(this.rows*ROW*4)
    next.set(this.data)
    this.data=next
    const old=this.texture.value
    this.texture.value=new T.DataTexture(next,ROW,this.rows,T.RGBAFormat,T.FloatType)
    old.dispose()
  }
  place(row:number,x:number,y:number,z:number,yaw:number,lamps:number){
    const o=row*ROW*4,{data}=this
    data[o]=x;data[o+1]=y;data[o+2]=z;data[o+3]=1
    data[o+4]=Math.cos(yaw);data[o+5]=Math.sin(yaw);data[o+6]=lamps
  }
  shift(row:number,[x,y,z,c,s]:readonly number[]){
    const o=row*ROW*4,{data}=this,cos=data[o+4],sin=data[o+5]
    data[o]+=x;data[o+1]+=y;data[o+2]+=z
    data[o+4]=cos*c-sin*s;data[o+5]=sin*c+cos*s
  }
  hide(row:number){this.data[row*ROW*4+3]=0}
  send(){this.texture.value.needsUpdate=true}
  private get pages(){return this.shelves.flatMap(s=>s.pages)}
  finish(here:ReadonlySet<number>){for(const page of this.pages)page.finish(here)}
  setShadows(on:boolean){
    this.shadows=on
    for(const {mesh} of this.pages)mesh.castShadow=on
  }
  dispose(){
    for(const {mesh} of this.pages){mesh.geometry.dispose();mesh.removeFromParent()}
    this.material.dispose()
    this.depth.dispose()
    this.texture.value.dispose()
  }
}
