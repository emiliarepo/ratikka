import {SIZE,cellKey} from '../../town/ground/spatial.js'
import type {Route} from '../../core/route.js'

export type Lines=Readonly<Record<string,Pick<Route,'points'|'step'>>>
/** Cells of 2 m, and the room a passing vehicle needs beside the middle of its track. */
const CELL=2,BESIDE=1.9,STOREY=2.5
const cell=(x:number,z:number)=>Math.floor(x/CELL)*65536+Math.floor(z/CELL)

/**
 * Whether a place is on the tracks. Grass tracks and some railway beds are meadow or
 * soil in the ground data, so the material alone does not tell. A track on a bridge
 * or in a tunnel leaves the ground above or below it free.
 */
export function trackIndex(lines:Lines){
  // Which points of each line lie in a tile, read once when the first animal asks.
  let ranges:Map<string,[Lines[string],number,number][]>|undefined
  function survey(){
    const found=new Map<string,[Lines[string],number,number][]>()
    for(const line of Object.values(lines)){
      const {points}=line
      let from=0,i=NaN,k=NaN
      for(let n=0;n<=points.length;n++){
        const p=points[n],a=p?Math.floor(p[0]/SIZE):NaN,b=p?Math.floor(p[2]/SIZE):NaN
        if(a===i&&b===k)continue
        if(n){
          const key=i+'_'+k,list=found.get(key)
          if(list)list.push([line,from,n-1])
          else found.set(key,[[line,from,n-1]])
        }
        from=n;i=a;k=b
      }
    }
    return found
  }
  const tiles=new Map<string,Map<number,number[]>>()
  function cells(x:number,z:number){
    const key=cellKey(x,z)
    let found=tiles.get(key)
    if(found)return found
    ranges??=survey()
    found=new Map()
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++)for(const [line,from,to] of ranges.get(cellKey(x+i*SIZE,z+k*SIZE))??[]){
      const {points,step}=line,parts=Math.max(1,Math.ceil(step/CELL))
      for(let n=from;n<=to;n++){
        const a=points[n],b=points[n+1]??a
        for(let p=0;p<parts;p++){
          const t=p/parts,u=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,v=a[2]+(b[2]-a[2])*t
          for(const du of [-BESIDE,0,BESIDE])for(const dv of [-BESIDE,0,BESIDE]){
            const id=cell(u+du,v+dv),heights=found.get(id)
            if(!heights)found.set(id,[y])
            else if(!heights.some(h=>Math.abs(h-y)<1))heights.push(y)
          }
        }
      }
    }
    if(tiles.size>=16)tiles.delete(tiles.keys().next().value!)
    tiles.set(key,found)
    return found
  }
  return (x:number,z:number,y:number)=>!!cells(x,z).get(cell(x,z))?.some(h=>Math.abs(h-y)<STOREY)
}
