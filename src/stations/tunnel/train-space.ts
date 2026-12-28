import type {Direction} from './alignment.js'
import type {Point} from '../parts/platforms/frame.js'
import {Cells} from '../../core/cells.js'

// Half the width of a train with some air beside it, and from just above the rails to its roof.
const HALF=1.75,LOW=.05,HIGH=3.9
const CELL=16

/** Tells whether a point stands where trains run on any of these tracks. Lines that part or cross draw a tunnel each. */
export function trainSpace(directions:readonly Pick<Direction,'points'>[]){
  // Each cell keeps the numbers of its pieces of track. There are far too many pieces for a pair each.
  const found=new Cells,cell=(v:number)=>Math.floor(v/CELL)
  const stride=Math.max(1,...directions.map(d=>d.points.length))
  for(const [n,{points}] of directions.entries())for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    for(let u=cell(Math.min(a[1],b[1])-HALF);u<=cell(Math.max(a[1],b[1])+HALF);u++)
      for(let v=cell(Math.min(a[3],b[3])-HALF);v<=cell(Math.max(a[3],b[3])+HALF);v++)found.add(u+65536*v,n*stride+i)
  }
  const cells=found.seal()
  return ([x,y,z]:Point)=>!!cells.get(cell(x)+65536*cell(z))?.some(id=>{
    const {points}=directions[Math.floor(id/stride)],[,ax,ay,az]=points[id%stride-1],[,bx,by,bz]=points[id%stride]
    const dx=bx-ax,dz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
    const up=y-ay-t*(by-ay)
    return up>LOW&&up<HIGH&&Math.hypot(x-ax-t*dx,z-az-t*dz)<HALF
  })
}
export type TrainSpace=ReturnType<typeof trainSpace>
