import {finite,list,record} from '../../../core/rc.js'
import type {Building} from '../../ground/spatial.js'
import type {FrontRow} from '../solid/fronts.js'

export interface StreetRow extends FrontRow {
  shops:readonly {x:number;y:number;width:number;kind:string;name:string;id:string}[]
  doors:readonly {id?:string;x:number;y:number;label:string}[]
  street?:{fi:string;sv:string;right:boolean;y:number}|null
}
export type DisplayPanel=readonly [x:number,z:number,yaw:number,width:number,y:number,low:number,free:boolean]

function streetRow(value:unknown):value is StreetRow {
  if(!record(value))return false
  const {wall,shops,doors,street}=value
  return list(wall)&&wall.length===4&&Array.from(wall).every(finite)
    &&list(shops)&&Array.from(shops).every(row=>record(row)&&finite(row.x)&&finite(row.y)
      &&finite(row.width)&&typeof row.kind==='string'&&typeof row.name==='string'&&typeof row.id==='string')
    &&list(doors)&&Array.from(doors).every(row=>record(row)&&finite(row.x)&&finite(row.y)&&typeof row.label==='string')
    &&(street==null||record(street)&&finite(street.y)&&typeof street.fi==='string'
      &&typeof street.sv==='string'&&typeof street.right==='boolean')
}

export function streetRows(value:unknown):readonly StreetRow[]{
  return list(value)?value.filter(streetRow):[]
}

// Do not leave an opaque generated leaf drawn in an owned physical
// passage. Retain every shop, sign and unrelated door in the packed row.
export function visibleStreetRows(value:unknown,building:Pick<Building,'ownedStreetFrontOpenings'>){
  const rows=streetRows(value),openings=building.ownedStreetFrontOpenings
  if(!openings?.length)return rows
  return rows.map(row=>{
    const matched=openings.filter(o=>row.doors.some(d=>d.id===o.id))
    if(!matched.length)return row
    const [x,z,u,v]=row.wall,run=Math.hypot(u-x,v-z)
    const along=([a,b]:readonly [number,number])=>((a-x)*(u-x)+(b-z)*(v-z))/run
    const doors=row.doors.filter(d=>!matched.some(o=>o.id===d.id))
    let shops=row.shops
    for(const {edge} of matched){
      const a=along(edge[0]),b=along(edge[1]),lo=Math.min(a,b)-.083,hi=Math.max(a,b)+.083
      // A generated shop panel can spill into the real doorway by more
      // than its frame. Trim only its overlapping interval on this row.
      shops=shops.flatMap(shop=>{
        const l=shop.x-shop.width/2,r=shop.x+shop.width/2
        if(r<=lo||l>=hi)return [shop]
        return [[l,Math.min(lo,r)],[Math.max(hi,l),r]].flatMap(([l,r])=>
          r-l>.16?[{...shop,x:(l+r)/2,width:r-l}]:[])
      })
    }
    return {...row,doors,shops}
  })
}

/** The named shops, doors and street signs of a building, from the city's own list or its tile. */
export function frontsOf(records:unknown,building:Building){
  if(building.landmark)return []
  return visibleStreetRows((record(records)?records[building.id]:undefined)||(record(building.sompa)?building.sompa.fronts:undefined),building)
}

function panel(value:unknown):value is DisplayPanel {
  return list(value)&&value.length===7&&value.slice(0,6).every(finite)&&typeof value[6]==='boolean'
}

export function displayPanels(value:unknown):readonly DisplayPanel[]{
  return list(value)?value.filter(panel):[]
}
