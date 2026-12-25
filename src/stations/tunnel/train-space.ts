import type {Direction} from './alignment.js'
import type {Point} from '../parts/platforms/frame.js'

// Half the width of a train with some air beside it, and from just above the rails to its roof.
const HALF=1.75,LOW=.05,HIGH=3.9
const CELL=16

/** Tells whether a point stands where trains run on any of these tracks. Lines that part or cross draw a tunnel each. */
export function trainSpace(directions:readonly Pick<Direction,'points'>[]){
  type Piece=readonly [a:Direction['points'][number],b:Direction['points'][number]]
  const cells=new Map<string,Piece[]>(),cell=(v:number)=>Math.floor(v/CELL)
  for(const {points} of directions)for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    for(let u=cell(Math.min(a[1],b[1])-HALF);u<=cell(Math.max(a[1],b[1])+HALF);u++)
      for(let v=cell(Math.min(a[3],b[3])-HALF);v<=cell(Math.max(a[3],b[3])+HALF);v++){
        const row=cells.get(u+'_'+v)
        if(row)row.push([a,b])
        else cells.set(u+'_'+v,[[a,b]])
      }
  }
  return ([x,y,z]:Point)=>!!cells.get(cell(x)+'_'+cell(z))?.some(([[,ax,ay,az],[,bx,by,bz]])=>{
    const dx=bx-ax,dz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
    const up=y-ay-t*(by-ay)
    return up>LOW&&up<HIGH&&Math.hypot(x-ax-t*dx,z-az-t*dz)<HALF
  })
}
export type TrainSpace=ReturnType<typeof trainSpace>
