import {BufferGeometry,Color,Float32BufferAttribute} from 'three'
import type {Model} from '../../render/models.js'
import {CLOTH,GLASS,GRAINED,LAMP,RUBBER,SMOOTH,STEEL} from './kit.js'
import {BLACK,METAL,MOULDED,PLATE,SEAL} from './fittings.js'

/** What a material of a model is in a cab: its colour and finish, how far hands have polished it, and its colour where they have worn an edge. */
interface Coat {ink:number;finish:number;polish?:number;worn?:number}
const coats:Readonly<Record<string,Coat>>={
  desk:{ink:MOULDED,finish:GRAINED,worn:0x5c5f61},lining:{ink:0x3c3f41,finish:GRAINED},plate:{ink:PLATE,finish:GRAINED,worn:0x4c4f51},frame:{ink:BLACK,finish:SMOOTH,polish:.2,worn:0x34373a},
  lip:{ink:0x47494b,finish:GRAINED,polish:.45,worn:0x5e6163},seal:{ink:SEAL,finish:RUBBER},hole:{ink:0x050506,finish:RUBBER},steel:{ink:METAL,finish:STEEL,polish:.4},screw:{ink:0x6d7173,finish:STEEL},
  neck:{ink:0x2c2f32,finish:STEEL},foam:{ink:0x101113,finish:CLOTH},led:{ink:0x35b562,finish:LAMP,polish:.9},glass:{ink:0x0a0c0e,finish:GLASS}
}
/** How much of a number of the finish says how closed a corner is, from 0 in the open. The finishes are whole numbers. */
export const SHUT=.4

const ink=new Color(),worn=new Color()
/** Parts of a model as one shape with the lists that a cab has. Gives nothing if a part is missing or has a material without a coat. */
export function fineShape({materials,parts}:Model,wanted:readonly string[]){
  const shapes=wanted.flatMap(name=>parts.get(name)?.[0]??[]),points=shapes.reduce((sum,{open})=>sum+open.length,0)
  if(shapes.length<wanted.length)return
  const position=new Float32Array(3*points),normal=new Float32Array(3*points),color=new Float32Array(3*points),trim=new Float32Array(2*points),index:number[]=[]
  let first=0
  for(const shape of shapes){
    position.set(shape.position,3*first)
    normal.set(shape.normal,3*first)
    for(const i of shape.index)index.push(first+i)
    for(let i=0;i<shape.open.length;i++){
      const coat=coats[materials[shape.material[i]]] as Coat|undefined
      if(!coat)return
      const rubbed=shape.wear[i]/255,{ink:own,finish,polish=0}=coat
      ink.setHex(own)
      if(coat.worn!==undefined)ink.lerp(worn.setHex(coat.worn),rubbed)
      ink.toArray(color,3*(first+i))
      trim.set([finish+SHUT*(1-shape.open[i]/255),Math.max(polish,coat.worn===undefined?0:rubbed*.7)],2*(first+i))
    }
    first+=shape.open.length
  }
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(position,3)).setAttribute('normal',new Float32BufferAttribute(normal,3)).setAttribute('color',new Float32BufferAttribute(color,3))
    .setAttribute('uv',new Float32BufferAttribute(new Float32Array(2*points),2)).setAttribute('trim',new Float32BufferAttribute(trim,2)).setIndex(index)
}
