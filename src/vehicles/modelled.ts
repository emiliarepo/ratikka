import {Color,Float32BufferAttribute,Group,Matrix4,Mesh,BufferGeometry,Uint8BufferAttribute,Vector3} from 'three'
import type {Model} from '../render/models.js'
import type {Finish} from './artic/geometry.js'
import type {Materials} from './artic/finishes.js'

/** What a material of a model is in the game. `surface` is the code that the paint of a tram knows, and `worn` the colour where hands and brushes
 * have rubbed an edge. */
export interface Coat {finish:Exclude<Finish,'windscreen'>;color:number;surface?:number;worn?:number}
/** A part of a model and where it goes. */
export interface Placed {part:string;level?:number;at?:Matrix4}

const spot=new Vector3(),base=new Color(),bare=new Color(),still=new Matrix4()

/** Parts of a model with the finishes of a tram. All that has one finish is one mesh, and has the lists that the shapes in the code have,
 * so the graphics card draws both with one program. Gives nothing if the model has no such part or a material without a coat. */
export function coated({materials,parts}:Model,placed:readonly Placed[],coats:Readonly<Record<string,Coat>>,finishes:Materials){
  const lists=new Map<Coat['finish'],{p:number[];n:number[];c:number[];s:number[];i:number[]}>()
  for(const {part,level=0,at=still} of placed){
    const shape=parts.get(part)?.[level]
    if(!shape)return
    const {position,normal,open,wear,material,index}=shape,own=new Uint32Array(open.length),mirrored=at.determinant()<0
    for(let i=0;i<open.length;i++){
      const coat=coats[materials[material[i]]] as Coat|undefined
      if(!coat)return
      let to=lists.get(coat.finish)
      if(!to)lists.set(coat.finish,to={p:[],n:[],c:[],s:[],i:[]})
      own[i]=to.s.length
      to.p.push(...spot.fromArray(position,3*i).applyMatrix4(at).toArray())
      to.n.push(...spot.fromArray(normal,3*i).transformDirection(at).toArray())
      base.setHex(coat.color)
      if(coat.worn!==undefined)base.lerp(bare.setHex(coat.worn),wear[i]/255)
      // Lamps light themselves.
      if(coat.finish==='paint'||coat.finish==='print')base.multiplyScalar(open[i]/255)
      to.c.push(base.r,base.g,base.b)
      to.s.push(coat.surface??0)
    }
    for(let i=0;i<index.length;i+=3){
      const [a,b,c]=mirrored?[index[i],index[i+2],index[i+1]]:[index[i],index[i+1],index[i+2]]
      lists.get(coats[materials[material[a]]].finish)!.i.push(own[a],own[b],own[c])
    }
  }
  const group=new Group()
  for(const [finish,{p,n,c,s,i}] of lists){
    const shape=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(p,3)).setAttribute('color',new Float32BufferAttribute(c,3))
    if(finish==='paint')shape.setAttribute('surfaceId',new Uint8BufferAttribute(s,1))
    shape.setAttribute('normal',new Float32BufferAttribute(n,3)).setIndex(i)
    const mesh=new Mesh(shape,finishes[finish])
    mesh.name=finish
    if(finish==='paint')mesh.renderOrder=-2
    // The simple shape in the code goes on throwing the shadow.
    mesh.receiveShadow=finish==='paint'
    group.add(mesh)
  }
  return group
}
