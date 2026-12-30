import type {PaintedWall} from '../../buildings/index.js'
import {clearance} from '../../buildings/residential/place.js'
import {inside,type Residence} from '../../buildings/residential/layout.js'
import {localSurface,type Tile} from '../../ground/spatial.js'

/** The socket of a pole on a wall. `east` and `south` point away from the wall. */
export interface Mast {x:number;y:number;z:number;east:number;south:number;size:number;
  /** Which houses keep a day, and when each of them puts its flag out, from 0 to 1. */
  roll:number}
/** Metres that a pole of size 1 reaches away from the wall and up, as it stands at 45°, and those of its flag along the pole and away from it. */
export const POLE=2.2,HOIST=.9,FLY=HOIST*18/11,OUT=POLE*Math.SQRT1_2
/** How high above the pavement the socket must be, so that wet cloth hangs clear of everybody's head, and how high a ladder goes. */
const LOW=2.65,HIGH=7.2
/** Metres of front for each flag. */
const APART=34
/** What ground says that people walk or drive there: asphalt of pavements, setts and squares. A yard has none of it. */
const STREET:ReadonlySet<number>=new Set([10,11,22,23,24,25])

/** The places for flags on the fronts of a house towards a street: beside the door, or above the shops. */
export function mastsOf(b:Pick<Residence,'rings'|'seed'|'base'|'top'>,{walls,storey}:{walls:readonly PaintedWall[];storey:number},tile:Tile,shops:boolean){
  const out:Mast[]=[]
  for(const wall of walls){
    const {dx,dz,lo,hi,openings}=wall,width=hi-lo
    if(!wall.upright||width<7)continue
    const middle=wall.at((lo+hi)/2,b.base+2),street=[2,3.5,5.5,8].filter(d=>STREET.has(localSurface(tile,middle.x-dz*d,middle.z+dx*d).id)).length
    if(street<2||!inside(b,middle.x+dz*.3,middle.z-dx*.3)||inside(b,middle.x-dz*.5,middle.z+dx*.5))continue
    const doors=shops?[]:openings.filter(o=>o.door)
    /** Whether the socket finds plain wall, and the flag hangs clear of balconies and trees. */
    const free=(u:number,y:number)=>u>lo+1&&u<hi-1&&wall.covers(u-.12,u+.12,y-.2,y+.2)&&!openings.some(o=>
      o.balcony?o.left-1.4<u&&o.right+1.4>u&&o.bottom<y+OUT+.4&&o.top>y-1:o.left-.16<u&&o.right+.16>u&&o.bottom-.1<y+.2&&o.top+.12>y-.2)
    const count=Math.max(1,Math.round(width/APART))
    for(let i=0;i<count;i++){
      const want=lo+(i+.5)*width/count,spots:{u:number;y:number;far:number}[]=[]
      for(const {left,right} of doors)for(const side of [-1,1]){
        const u=(left+right)/2+side*((right-left)/2+.6),{x,z}=wall.at(u,b.base)
        spots.push({u,y:localSurface(tile,x-dz*.45,z+dx*.45).y+2.75,far:Math.abs(u-want)})
      }
      // Without a door on the street it hangs on a pier between two windows, over the ground floor.
      for(let k=0;k<=wall.spans;k++){
        const u=lo+k*wall.pitch
        spots.push({u,y:b.base+storey+.55,far:Math.abs(u-want)+12})
      }
      for(const {u,y,far} of spots.sort((p,q)=>p.far-q.far)){
        if(far>width/count/2+12)break
        if(y+OUT>b.top-.3||!free(u,y))continue
        const {x,z}=wall.at(u,y),grade=clearance(tile,b,x,z,dx,dz,.8,OUT+.2,true)
        if(!(y-grade>LOW&&y-grade<HIGH)||out.some(o=>Math.hypot(o.x-x,o.z-z)<7))continue
        const roll=((Math.imul(b.seed+i*7919+Math.round(lo*10),0x9e3779b1)>>>0)%4096)/4096
        out.push({x,y,z,east:-dz,south:dx,size:y-grade>3.4?1.22:1,roll})
        break
      }
    }
  }
  return out
}
