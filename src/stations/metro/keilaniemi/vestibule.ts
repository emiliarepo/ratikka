import {footprint} from '../../parts/access/footprint.js'
import {dot,normal,sub,unit,type Plan} from '../../parts/access/passage.js'
import {openingDistance,type StreetThreshold} from '../../parts/access/street-portal.js'
import {direction,KEILA_A,KEILA_B,keilaShells,right,slide,type XZ} from './geometry.js'

export const vestibuleBay=4.34
export const ticketHall={
  height:3.15,corner:41,pier:[44.3,12.24],well:[49.91,13.735],directory:[51,8.39],mapWidth:3.12,
} as const

const pair=(start:number)=>({
  start,end:start+4.56,centre:start+2.28,doors:[start+1.14,start+3.42],
})
export const streetLifts=pair(12.53)
export const platformLifts=pair(4.6)

export function glazedVestibule(north:boolean,door:StreetThreshold){
  const [x,y,z]=door.point,origin:XZ=[x,z],yaw=door.outward
  const forward=direction(yaw),across=right(yaw)
  const {ring}=keilaShells[north?KEILA_B:KEILA_A]!
  const half=vestibuleBay/2,second=door.secondOffset??0
  const start=slide(origin,yaw,0,-half),end=slide(origin,yaw,0,second+half)
  const rim=north?[...ring.slice(0,3),slide(origin,yaw,-.22,dot(sub(ring[3],origin),across)),start,end,...ring.slice(4)]:
    [...ring.slice(0,3),start,end,...ring.slice(5)]
  const mouth=rim.indexOf(start)
  const tangent=unit(end,rim[mouth+2]),inward=normal(tangent)
  function blocksNotice(p:Plan){
    const rel=sub(p,end),u=dot(rel,tangent),v=dot(rel,inward)
    return u>.27&&u<5.24&&v>-.61&&v<.04
  }
  const along=dot(tangent,across),depth=dot(tangent,forward)
  const notice=(u:number,h:number,v:number):[number,number,number]=>
    [half+second+along*u-depth*v,h,depth*u+along*v]
  const cuts=footprint([rim],y-.043,y+.8,0)
  const panes=rim.map((p,i)=>({p,n:normal(unit(p,rim[(i+1)%rim.length]))}))
  const back=north?23.26:22.94,limit=north?-13.9:-4.8
  function inside(p:Plan,s:number,d:number){
    return s>limit+.32&&s<=22&&d<back-.32&&cuts.contains([p[0],y,p[1]])
  }
  function blocks(p:Plan,s:number,d:number){
    const rel=sub(p,origin),u=dot(rel,across),v=dot(rel,forward)
    if(v> -1.02&&v<.3&&u> -half-.24&&u<second+half+.24)return openingDistance(door,u)>door.halfWidth-.22
    if(!inside(p,s,d))return false
    if(s>21.59&&!(Math.abs(d-20)<2.47||streetLifts.doors.some(u=>Math.abs(d-u)<.66)))return true
    return panes.some(({p:a,n})=>dot(sub(p,a),n)<.32)
  }
  return {rim,mouth,door,notice,blocksNotice,inside,blocks,limit,back,terrain:cuts.terrain}
}
export type GlazedVestibule=ReturnType<typeof glazedVestibule>

export const islandOpenings={bank:-1.2,divider:4.4,lift:platformLifts.end,panels:[-1.11,2.4,4.4,7.27,platformLifts.end-.09]} as const
