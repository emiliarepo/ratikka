import {paintedWalls} from '../index.js'
import type {Building,Tile} from '../../ground/spatial.js'
import {inside} from './layout.js'
import {clearance,frame,type Instance} from './place.js'

const slab=0xbcb7ad,iron=0x24282a,stone=0xa39c90
const parapets=[0xd9d3c4,0xc4beb2,0xcfc4ab,0xb7b9b6,0x8b9392]
/** Free height under a balcony over the ground, in metres. */
const HEADROOM=4.2

/** Balconies that hang outside the walls of old houses, at the glazed doors that the layout of the wall has for them.
 * A classic house has iron railings, one of the thirties a rendered parapet, and a jugend house either. Only for tiles close by. */
export function hangingBalconies(b:Building & {seed:number},shell:unknown,tile:Tile,fronts:unknown,solids:Instance[]){
  const painted=paintedWalls(shell,tile.x+96,tile.z+96,fronts,tile.h)
  if(!painted)return
  // The shader paints far balconies by the same rule.
  const irons=b.kind==='classic'||b.kind==='jugend'||(typeof b.year==='number'&&b.year<1930)
  const depth=.8+.07*(b.seed%4),wide=1.95+.15*(b.seed%5),front=parapets[Math.floor(b.seed/3)%parapets.length]
  for(const wall of painted.walls)if(wall.upright)for(const {left,right,bottom,top,balcony} of wall.openings)if(balcony){
    const w=Math.min(wall.pitch*.85,wide),middle=(left+right)/2,y=bottom-.02
    const {x,z}=wall.at(middle,bottom),{dx,dz}=wall,box=frame(solids,x,z,dx,dz)
    if(!inside(b,x+dz*.3,z-dx*.3)||inside(b,x-dz*.5,z+dx*.5))continue
    if(top-bottom<1.88||wall.openings.some(o=>!o.balcony&&o.top>y-.12&&o.bottom<y+1&&o.right>middle-w/2&&o.left<middle+w/2)||
       middle-w/2<wall.lo+.4||middle+w/2>wall.hi-.4||!wall.covers(left-.05,right+.05,y-.3,top)||
       !(clearance(tile,b,x,z,dx,dz,w,depth,true)<y-.16-HEADROOM)){
      // No room for a balcony. A railing across the door keeps people in.
      const half=(right-left)/2+.06
      for(const h of [.12,.55,1])box(0,y+h,.09,half*2,.04,.04,iron)
      continue
    }
    box(0,y-.055,depth/2,w,.11,depth,slab)
    if(!irons){
      box(0,y+.355,depth-.04,w,.71,.055,front)
      for(const s of [-1,1])box(s*(w/2-.04),y+.355,depth/2-.04,.055,.71,depth-.08,front)
      for(const s of [-1,1]){
        box(s*(w/2-.04),y+.825,depth-.04,.035,.25,.035,iron)
        box(s*(w/2-.04),y+.95,depth/2,.035,.04,depth,iron)
      }
      box(0,y+.95,depth-.04,w,.04,.05,iron)
      continue
    }
    for(const s of [-1,1])box(s*(w/2-.22),y-.3,depth*.3,.16,.3,depth*.6,stone)
    for(const h of [.1,.72,.98]){
      box(0,y+h,depth-.05,w-.06,h>.9?.05:.03,.04,iron)
      for(const s of [-1,1])box(s*(w/2-.05),y+h,depth/2,.04,h>.9?.05:.03,depth-.1,iron)
    }
    const n=Math.round(w/.2)
    for(let k=0;k<=n;k++)box((k/n-.5)*(w-.1),y+.49,depth-.05,k%n?.022:.05,.98,k%n?.022:.05,iron)
    for(const s of [-1,1])for(let d=.2;d<depth-.2;d+=.2)box(s*(w/2-.05),y+.49,d,.022,.98,.022,iron)
  }
}
