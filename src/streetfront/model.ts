import {finite,list,record} from '../core/rc.js'
import type {FrontRow} from '../solid/fronts.js'

export interface StreetRow extends FrontRow {
  shops:readonly {x:number;y:number;width:number;kind:string;name:string;id:string}[]
  doors:readonly {x:number;y:number;label:string}[]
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

function panel(value:unknown):value is DisplayPanel {
  return list(value)&&value.length===7&&value.slice(0,6).every(finite)&&typeof value[6]==='boolean'
}

export function displayPanels(value:unknown):readonly DisplayPanel[]{
  return list(value)?value.filter(panel):[]
}
