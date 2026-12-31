import {BufferAttribute,BufferGeometry,Color,Group,Matrix4,Mesh,type Material} from 'three'
import {complete,type Work} from '../core/works.js'
import type {Model} from '../render/models.js'
import type {Finish} from './artic/geometry.js'
import {PANEL,PANELS} from './artic/polish.js'

/** What a material of a model is in the game. `surface` is the code that the paint of a tram knows, and `worn` the colour where hands and brushes
 * have rubbed an edge. */
export interface Coat {finish:Exclude<Finish,'windscreen'|'chart'>;color:number;surface?:number;worn?:number;/** Hollows are dark although it is a lamp. */shaded?:boolean;/** Above 1 its hollows are darker than the light of the sky alone makes them, as dirt lies in them. */deep?:number}
export type Coats=Readonly<Record<string,Coat>>
/** A part of a model and where it goes. */
export interface Placed {part:string;level?:number;at?:Matrix4}
type Finishes=Readonly<Record<Coat['finish'],Material>>
interface Lists {p:Float32Array;n:Float32Array;c:Float32Array;s:Uint8Array;i:Uint32Array;points:number;corners:number}

/** Points of a shape that hang together, by a number for each such sheet. Colours meet within a sheet, so what lies at one place is one point. */
function sheets(position:Float32Array,index:ArrayLike<number>){
  const count=position.length/3,up=new Uint32Array(count),there=new Map<number,number>()
  const root=(i:number)=>{while(up[i]!==i)i=up[i]=up[up[i]];return i}
  for(let i=0;i<count;i++){
    // Tenths of a millimetre, for up to 3 m to each side, 1 m below the rails and 20 m along. That many still fit in a whole number.
    const at=(k:number,least:number)=>Math.round((position[3*i+k]+least)*1e4),key=(at(0,3)*1e5+at(1,1))*4e5+at(2,20),first=there.get(key)
    up[i]=first??i
    if(first===undefined)there.set(key,i)
  }
  for(let i=0;i<index.length;i+=3)for(const k of [1,2]){
    const a=root(index[i]),b=root(index[i+k])
    if(a!==b)up[Math.max(a,b)]=Math.min(a,b)
  }
  const names=new Map<number,number>()
  return up.map((_,i)=>{
    const own=root(i),name=names.get(own)??names.size
    names.set(own,name)
    return name
  })
}

const still=new Matrix4()

/** Parts of a model with the finishes of a tram. All that has one finish is one mesh, and has the lists that the shapes in the code have,
 * so the graphics card draws both with one program. Gives nothing if the model has no such part or a material without a coat. */
export const coated=(...of:Parameters<typeof coatedSteps>)=>complete(coatedSteps(...of))
/** The same, part by part. */
export function* coatedSteps({materials,parts}:Model,placed:readonly Placed[],coats:Coats,finishes:Finishes):Work<Group|undefined>{
  const own=materials.map(name=>coats[name] as Coat|undefined),bare=own.map(coat=>coat&&new Color(coat.color)),worn=own.map(coat=>coat?.worn===undefined?undefined:new Color(coat.worn))
  const sizes=new Map<Coat['finish'],{points:number;corners:number}>()
  const size=(finish:Coat['finish'])=>{
    let sum=sizes.get(finish)
    if(!sum)sizes.set(finish,sum={points:0,corners:0})
    return sum
  }
  for(const {part,level=0} of placed){
    const shape=parts.get(part)?.[level]
    if(!shape)return
    for(const kind of shape.material){
      const coat=own[kind]
      if(!coat)return
      size(coat.finish).points++
    }
    for(let i=0;i<shape.index.length;i+=3)size(own[shape.material[shape.index[i]]]!.finish).corners+=3
  }
  const lists=new Map<Coat['finish'],Lists>(),known=new Map<unknown,Uint32Array>()
  let turn=0
  for(const [finish,{points,corners}] of sizes)lists.set(finish,{p:new Float32Array(3*points),n:new Float32Array(3*points),c:new Float32Array(3*points),
    s:new Uint8Array(points),i:new Uint32Array(corners),points:0,corners:0})
  for(const {part,level=0,at=still} of placed){
    const {position,normal,open,wear,material,index}=parts.get(part)![level],now=new Uint32Array(open.length),mirrored=at.determinant()<0,sheet=known.get(position)??sheets(position,index)
    known.set(position,sheet)
    turn+=11
    // A tram has a hundred thousand points, so nothing here looks up a name or makes a vector for each.
    const e=at.elements,of=own.map(coat=>coat&&lists.get(coat.finish)),shaded=own.map(coat=>!!coat&&(coat.finish==='paint'||coat.finish==='print'||!!coat.shaded)),surface=own.map(coat=>coat?.surface??0),deep=own.map(coat=>coat?.deep??1)
    for(let i=0;i<open.length;i++){
      const kind=material[i],colour=bare[kind]!,rubbed=worn[kind],to=of[kind]!,k=to.points++,o=3*k,x=position[3*i],y=position[3*i+1],z=position[3*i+2],u=normal[3*i],v=normal[3*i+1],w=normal[3*i+2]
      now[i]=k
      to.p[o]=e[0]*x+e[4]*y+e[8]*z+e[12]
      to.p[o+1]=e[1]*x+e[5]*y+e[9]*z+e[13]
      to.p[o+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
      const nx=e[0]*u+e[4]*v+e[8]*w,ny=e[1]*u+e[5]*v+e[9]*w,nz=e[2]*u+e[6]*v+e[10]*w,long=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
      to.n[o]=nx*long;to.n[o+1]=ny*long;to.n[o+2]=nz*long
      // Lamps light themselves.
      const shade=shaded[kind]?(open[i]/255)**deep[kind]:1,rub=rubbed?wear[i]/255:0
      to.c[o]=(colour.r+(rubbed?rubbed.r-colour.r:0)*rub)*shade
      to.c[o+1]=(colour.g+(rubbed?rubbed.g-colour.g:0)*rub)*shade
      to.c[o+2]=(colour.b+(rubbed?rubbed.b-colour.b:0)*rub)*shade
      to.s[k]=surface[kind]+PANEL*(1+(sheet[i]*7+turn)%PANELS)
    }
    for(let i=0;i<index.length;i+=3){
      const to=lists.get(own[material[index[i]]]!.finish)!
      to.i[to.corners++]=now[index[i]]
      to.i[to.corners++]=now[index[i+(mirrored?2:1)]]
      to.i[to.corners++]=now[index[i+(mirrored?1:2)]]
    }
    yield
  }
  const group=new Group()
  for(const [finish,{p,n,c,s,i}] of lists){
    const shape=new BufferGeometry().setAttribute('position',new BufferAttribute(p,3)).setAttribute('color',new BufferAttribute(c,3))
    if(finish==='paint')shape.setAttribute('surfaceId',new BufferAttribute(s,1))
    shape.setAttribute('normal',new BufferAttribute(n,3)).setIndex(new BufferAttribute(i,1))
    const mesh=new Mesh(shape,finishes[finish])
    mesh.name=finish
    if(finish==='paint')mesh.renderOrder=-2
    // The simple shape in the code goes on throwing the shadow.
    mesh.receiveShadow=finish==='paint'
    group.add(mesh)
  }
  return group
}
