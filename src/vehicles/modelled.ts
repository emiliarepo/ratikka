import {BufferAttribute,BufferGeometry,Color,Group,Matrix4,Mesh,Vector3,type Material} from 'three'
import {complete,type Work} from '../core/works.js'
import type {Model} from '../render/models.js'
import type {Finish} from './artic/geometry.js'

/** What a material of a model is in the game. `surface` is the code that the paint of a tram knows, and `worn` the colour where hands and brushes
 * have rubbed an edge. */
export interface Coat {finish:Exclude<Finish,'windscreen'|'chart'>;color:number;surface?:number;worn?:number;/** Hollows are dark although it is a lamp. */shaded?:boolean}
export type Coats=Readonly<Record<string,Coat>>
/** A part of a model and where it goes. */
export interface Placed {part:string;level?:number;at?:Matrix4}
type Finishes=Readonly<Record<Coat['finish'],Material>>
interface Lists {p:Float32Array;n:Float32Array;c:Float32Array;s:Uint8Array;i:Uint32Array;points:number;corners:number}

const spot=new Vector3(),still=new Matrix4()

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
  const lists=new Map<Coat['finish'],Lists>()
  for(const [finish,{points,corners}] of sizes)lists.set(finish,{p:new Float32Array(3*points),n:new Float32Array(3*points),c:new Float32Array(3*points),
    s:new Uint8Array(points),i:new Uint32Array(corners),points:0,corners:0})
  for(const {part,level=0,at=still} of placed){
    const {position,normal,open,wear,material,index}=parts.get(part)![level],now=new Uint32Array(open.length),mirrored=at.determinant()<0
    for(let i=0;i<open.length;i++){
      const kind=material[i],coat=own[kind]!,colour=bare[kind]!,rubbed=worn[kind],to=lists.get(coat.finish)!,k=to.points++,o=3*k
      now[i]=k
      spot.fromArray(position,3*i).applyMatrix4(at).toArray(to.p,o)
      spot.fromArray(normal,3*i).transformDirection(at).toArray(to.n,o)
      // Lamps light themselves.
      const shade=coat.finish==='paint'||coat.finish==='print'||coat.shaded?open[i]/255:1,rub=rubbed?wear[i]/255:0
      to.c[o]=(colour.r+(rubbed?rubbed.r-colour.r:0)*rub)*shade
      to.c[o+1]=(colour.g+(rubbed?rubbed.g-colour.g:0)*rub)*shade
      to.c[o+2]=(colour.b+(rubbed?rubbed.b-colour.b:0)*rub)*shade
      to.s[k]=coat.surface??0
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
