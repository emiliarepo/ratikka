import {finite,list,numbers,record} from '../../../core/rc.js'
import type {Vertex} from '../../../render/mesh.js'

export function rows<T>(value:unknown,read:(row:unknown)=>row is T):value is T[]{
  if(!list(value))return false
  for(const entry of value)if(!read(entry))return false
  return true
}
export function vertex(value:unknown):value is Vertex{
  return numbers(value)&&value.length>=3
}
export function rim(value:unknown):value is Vertex[]{
  return rows(value,vertex)
}

type Axis=readonly [x:number,z:number,u:number,v:number,length:number,...profile:number[]]
type Outline=[x:number,z:number][]
export type DeckAxis={way:string,axis:Axis,outline:Outline}
function outlinePoint(value:unknown):value is Outline[number]{
  return numbers(value)&&value.length===2
}
export function deckAxis(value:Record<string,unknown>):value is Record<string,unknown> & DeckAxis{
  return typeof value.way==='string'&&numbers(value.axis)&&value.axis.length>=5&&rows(value.outline,outlinePoint)
}
export function crossingRows(paths:unknown):unknown[]{
  if(!record(paths)||!paths.crossings)return []
  if(!list(paths.crossings))throw new Error('Bad RC crossings list')
  return paths.crossings
}
export function optionalNumber(value:unknown):value is number|null|undefined{
  return value==null||finite(value)
}
