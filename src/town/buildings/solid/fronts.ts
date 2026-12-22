import {finite,list,record} from '../../../core/rc.js'

export interface FrontRow {
  wall:readonly [number,number,number,number]
  shops:readonly {x:number;width:number}[]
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
