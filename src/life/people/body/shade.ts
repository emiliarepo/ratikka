import {UNIT,type Form} from './clay.js'

/** The triangles of a body that a shadow map with coarse points can show. They use the corners that the body has:
 * of those within the same cube of `grain` metres on the same bone, one stands for all. At most `most` triangles. */
export function shadeOf({position,skin,index,vertices}:Form,grain:number,most:number):Uint16Array{
  const to=new Uint16Array(vertices),size=grain*UNIT,cube=(v:number)=>Math.round(v/size)+128
  const cells=new Map<number,number>(),kept:number[]=[],seen=new Set<number>()
  for(let i=0;i<vertices;i++){
    const key=((cube(position[i*4])*256+cube(position[i*4+1]))*256+cube(position[i*4+2]))*256+skin[i*4]
    let first=cells.get(key)
    if(first===undefined)cells.set(key,first=i)
    to[i]=first
  }
  for(let i=0;i<index.length;i+=3){
    const a=to[index[i]],b=to[index[i+1]],c=to[index[i+2]]
    if(a===b||b===c||c===a)continue
    const low=Math.min(a,b,c),high=Math.max(a,b,c),key=(low*65536+a+b+c-low-high)*65536+high
    if(seen.has(key))continue
    seen.add(key)
    kept.push(a,b,c)
  }
  return kept.length>most*3?shadeOf({position,skin,index,vertices} as Form,grain*1.3,most):new Uint16Array(kept)
}
