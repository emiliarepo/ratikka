import {finite,numbers,record} from '../../core/rc.js'
import type {LinePose,Point} from '../../render/mesh.js'

export type Footprint={id:string,center:Point,dir:[number,number],width:number,length:number,bottom:number,top:number}

export function footprint(f:unknown):f is Footprint{
  return record(f)&&typeof f.id==='string'&&numbers(f.center)&&f.center.length===3&&
    numbers(f.dir)&&f.dir.length===2&&Math.abs(Math.hypot(...f.dir)-1)<.001&&
    finite(f.width)&&f.width>0&&finite(f.length)&&f.length>0&&finite(f.bottom)&&finite(f.top)&&f.top>f.bottom
}

export function frame({center:[x,y,z],dir:[tx,tz]}:Footprint){return {x,y,z,tx,tz}}

/** Metres along a way up and across it. */
export const along=(p:LinePose,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz
export const across=(p:LinePose,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
