import type {Node} from 'three/webgpu'
import {Fn,dot,float,floor,fract,mix,vec2,vec3} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** A steady random number for a place, the same on every graphics card. */
export const speckAt=Fn(([p]:[V3])=>{
  const a=fract(p.mul(vec3(.1031,.103,.0973))).toVar()
  a.addAssign(dot(a,a.yzx.add(33.33)))
  return fract(a.x.add(a.y).mul(a.z))
}).setLayout({name:'speckAt',type:'float',inputs:[{name:'p',type:'vec3'}]}) as unknown as (p:V3)=>F
export const speck=(p:V2)=>speckAt(vec3(p.x,p.y,p.x))
/** Smooth noise between whole numbers, for wood, stone and stains. */
export const grain=Fn(([p]:[V2])=>{
  const i=floor(p).toVar(),f=fract(p).toVar(),u=f.mul(f).mul(float(3).sub(f.mul(2))).toVar()
  return mix(mix(speck(i),speck(i.add(vec2(1,0))),u.x),mix(speck(i.add(vec2(0,1))),speck(i.add(1)),u.x),u.y)
}).setLayout({name:'grain',type:'float',inputs:[{name:'p',type:'vec2'}]}) as unknown as (p:V2)=>F
/** The same in space, for things without a flat side to lay a pattern on. */
export const grain3=Fn(([p]:[V3])=>{
  const i=floor(p).toVar(),f=fract(p).toVar(),u=f.mul(f).mul(float(3).sub(f.mul(2))).toVar()
  const at=(x:number,y:number,z:number)=>speckAt(i.add(vec3(x,y,z)))
  const floorAt=(z:number)=>mix(mix(at(0,0,z),at(1,0,z),u.x),mix(at(0,1,z),at(1,1,z),u.x),u.y)
  return mix(floorAt(0),floorAt(1),u.z)
}).setLayout({name:'grain3',type:'float',inputs:[{name:'p',type:'vec3'}]}) as unknown as (p:V3)=>F
