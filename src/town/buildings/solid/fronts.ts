import {finite,list,record} from '../../../core/rc.js'

export interface FrontRow {
  wall:readonly [number,number,number,number]
  shops:readonly {x:number;width:number;y?:unknown}[]
  doors:readonly {x:number}[]
}
export interface BayPlane {dx:number;dz:number;x:number;z:number;lo:number;hi:number;spans:number}

function frontRow(value:unknown):value is FrontRow{
  if(!record(value))return false
  const {wall,shops,doors}=value
  return list(wall)&&wall.length===4&&Array.from(wall).every(finite)
    &&list(shops)&&Array.from(shops).every(row=>record(row)&&finite(row.x)&&finite(row.width))
    &&list(doors)&&Array.from(doors).every(row=>record(row)&&finite(row.x))
}

export function frontRows(value:unknown):readonly FrontRow[]|undefined{
  if(!list(value))return
  return value.filter(frontRow)
}

// Reserve only the ground-floor bays occupied by real shops and entrances.
// Use the same projected bay phase as the masonry, even on a split wall.
// The low bit in houseInfo.z still means brick. The remaining 23 bits are
// exact in a flat float attribute and cover the longest furnished run.
export function occupiedBays(p:BayPlane,rows:readonly FrontRow[]|null|undefined,cx:number,cz:number){
  if(!rows||!p.spans||p.spans>23)return 0
  let mask=0
  const pitch=(p.hi-p.lo)/p.spans
  for(const {wall:[x,z,u,v],shops,doors} of rows){
    const length=Math.hypot(u-x,v-z)
    const dx=(u-x)/length,dz=(v-z)/length
    if(Math.abs(dx*p.dx+dz*p.dz)<.999)continue
    if(Math.abs((x-cx-p.x)*dz-(z-cz-p.z)*dx)>.06)continue
    function reserve(at:number,half:number){
      const mid=((x-cx+dx*at)*p.dx+(z-cz+dz*at)*p.dz-p.lo)/pitch
      for(let i=0;i<p.spans;i++){
        if(Math.abs(i+.5-mid)<half/pitch+.44)mask|=1<<i
      }
    }
    for(const shop of shops)reserve(shop.x,shop.width/2)
    for(const door of doors)reserve(door.x,.835)
  }
  return mask
}

/** From the pavement to the top of the board over a shop. */
export const BOARD=3.31
/** How high the shops reach that cut into a window, or nothing if none does. A window that a shop hides as a whole may stay,
 * for the streets too far away to get their shops. The corners of the window are places in the city, because the wall of a shop
 * can be a short piece at a slight angle to the wall of the house, and the pavement can lie several floors above the lowest one. */
export function shopsInFrontOf(rows:readonly FrontRow[],[ax,az]:readonly [number,number],[bx,bz]:readonly [number,number],bottom:number,top:number){
  let reach:number|undefined
  for(const {wall:[x,z,u,v],shops} of rows){
    const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length,window=Math.hypot(bx-ax,bz-az)
    // The same side of the house, and the same line of its wall.
    if(((bx-ax)*dx+(bz-az)*dz)/window<.97)continue
    const lo=(ax-x)*dx+(az-z)*dz,hi=(bx-x)*dx+(bz-z)*dz
    for(const {x:middle,width,y} of shops){
      const left=middle-width/2,right=middle+width/2
      if(!finite(y)||bottom>y+BOARD-.1||top<y+.1||hi<left+.02||lo>right-.02)continue
      const at=(Math.max(lo,left)+Math.min(hi,right))/2,share=(at-lo)/(hi-lo)
      if(Math.abs((ax+(bx-ax)*share-x)*dz-(az+(bz-az)*share-z)*dx)>.6)continue
      if(lo<left-.02||hi>right+.02||top>y+BOARD+.05)reach=Math.max(reach??-Infinity,y+BOARD)
    }
  }
  return reach
}
