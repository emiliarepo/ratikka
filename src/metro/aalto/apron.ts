import {stationFrame} from '../stations/frame.js'
import type {PassageLayout} from '../passage/layout.js'

export const aaltoEndHalf=5.1

const aprons=new WeakMap<PassageLayout,ReturnType<typeof fit>>()

function fit(route:PassageLayout){
  const frame=stationFrame(route.station),end=route.aalto!.door==='A'?frame.length:0
  const p=route.sample(route.length),dx=Math.sin(p.bearing),dz=-Math.cos(p.bearing)
  const project=(z:number)=>{
    const [x,,v]=frame.world([end,0,z])
    return {s:route.length+(x-p.x)*dx+(v-p.z)*dz,d:-(x-p.x)*dz+(v-p.z)*dx}
  }
  const [left,right]=[project(-aaltoEndHalf),project(aaltoEndHalf)].sort((a,b)=>a.d-b.d)
  const toe=route.aalto!.landings[0],s=project(0).s
  const begin=Math.max(s-(end===0?14.35:5.8),toe)
  const point=(at:number,d:number)=>{
    const t=Math.max(0,1-Math.abs(at-s)/1.2)
    if(!t)return route.sample(at,d)
    const offset=left.s+(right.s-left.s)*(d-left.d)/(right.d-left.d)-s
    return route.sample(at+t*offset,d)
  }
  return {s,begin,neg:-left.d,pos:right.d,point}
}

export function aaltoApron(route:PassageLayout){
  let result=aprons.get(route)
  if(!result){result=fit(route);aprons.set(route,result)}
  return result
}
