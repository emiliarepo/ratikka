import {Points} from '../../core/route.js'
import {packed} from '../../core/cells.js'

/** The middle of a track: x, y and z last in each point. Points stand at most 32 m apart. */
export type Line=Points|readonly (readonly number[])[]
const pointOf=(line:Line,n:number):readonly number[]|undefined=>n>=line.length?undefined:line instanceof Points?line.at(n):line[n]
/** Blocks of 32 m hold cells of 2 m. Small blocks keep each build short. Animals act within
 * three by three tiles, or 400 blocks with the edges, so none is built twice on one street. */
const BLOCK=32,KEPT=512
/** Cells of 2 m, and the room a passing vehicle needs beside the middle of its track. */
const CELL=2,BESIDE=1.9,STOREY=2.5
const block=(x:number,z:number)=>Math.floor(x/BLOCK)*65536+Math.floor(z/BLOCK)
const cell=(x:number,z:number)=>Math.floor(x/CELL)*65536+Math.floor(z/CELL)

/**
 * Whether a place is on the tracks. Grass tracks and some railway beds are meadow or
 * soil in the ground data, so the material alone does not tell. A track on a bridge
 * or in a tunnel leaves the ground above or below it free.
 */
export function trackIndex(lines:readonly Line[]){
  // Which points of each line lie in a block, read once while the city loads.
  // Three numbers each: the line, its first point there and its last.
  const growing=new Map<number,number[]>()
  const add=(at:number,index:number,from:number,to:number)=>{
    const list=growing.get(at)
    if(!list){growing.set(at,[index,from,to]);return}
    const line=lines[index]
    // Services on the same track share its points, up to the first one after the block.
    if(line instanceof Points)for(let i=0;i<list.length;i+=3){
      const other=lines[list[i]],first=list[i+1]
      if(list[i+2]-first===to-from&&other instanceof Points&&line.shares(from,to-from+2,other,first))return
    }
    list.push(index,from,to)
  }
  for(const [index,line] of lines.entries()){
    let from=0,at=NaN
    for(let n=0;n<=line.length;n++){
      const key=n===line.length?NaN:line instanceof Points?block(line.x(n),line.z(n)):block(line[n][line[n].length-3],line[n][line[n].length-1])
      if(key===at)continue
      if(n)add(at,index,from,n-1)
      from=n;at=key
    }
  }
  const ranges=packed(growing)
  growing.clear()
  const blocks=new Map<number,Map<number,number[]>>()
  function cells(x:number,z:number){
    const key=block(x,z)
    let found=blocks.get(key)
    if(found)return found
    found=new Map()
    const left=Math.floor(x/BLOCK)*BLOCK,top=Math.floor(z/BLOCK)*BLOCK
    const right=(left+BLOCK)/CELL-1,bottom=(top+BLOCK)/CELL-1
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
      const near=ranges.get(block(x+i*BLOCK,z+k*BLOCK))??[]
      for(let at=0;at<near.length;at+=3)for(let line=lines[near[at]],n=near[at+1],to=near[at+2];n<=to;n++){
        // Most points are in the eight adjacent blocks. Reject a segment by
        // its ends before measuring or sampling it, including on return runs.
        const a=pointOf(line,n)!,b=pointOf(line,n+1)??a,ax=a[a.length-3],bx=b[b.length-3]
        if(Math.max(ax,bx)<left-CELL||Math.min(ax,bx)>left+BLOCK+CELL)continue
        const az=a[a.length-1],bz=b[b.length-1]
        if(Math.max(az,bz)<top-CELL||Math.min(az,bz)>top+BLOCK+CELL)continue
        const ay=a[a.length-2],by=b[b.length-2]
        const parts=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/CELL))
        for(let p=0;p<parts;p++){
          const t=p/parts,u=ax+(bx-ax)*t,y=ay+(by-ay)*t,v=az+(bz-az)*t
          if(u<left-CELL||u>left+BLOCK+CELL||v<top-CELL||v>top+BLOCK+CELL)continue
          // A 1.9 m offset on a 2 m grid reaches either this cell or its
          // neighbour. Visit each of those cells once, inside this block only.
          const x0=Math.max(left/CELL,Math.floor((u-BESIDE)/CELL)),x1=Math.min(right,Math.floor((u+BESIDE)/CELL))
          const z0=Math.max(top/CELL,Math.floor((v-BESIDE)/CELL)),z1=Math.min(bottom,Math.floor((v+BESIDE)/CELL))
          for(let col=x0;col<=x1;col++)for(let row=z0;row<=z1;row++){
            const id=col*65536+row,heights=found.get(id)
            if(!heights)found.set(id,[y])
            else if(Math.abs(heights[0]-y)>=1&&(heights.length===1||!heights.some(h=>Math.abs(h-y)<1)))heights.push(y)
          }
        }
      }
    }
    if(blocks.size>=KEPT)blocks.delete(blocks.keys().next().value!)
    blocks.set(key,found)
    return found
  }
  return (x:number,z:number,y:number)=>!!cells(x,z).get(cell(x,z))?.some(h=>Math.abs(h-y)<STOREY)
}
