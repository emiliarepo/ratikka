import type {PassageLayout} from '../../parts/passage/layout.js'
import {landingCuts,nativeEnvelope,nativePoint} from './passage.js'

const n=(x:number)=>x.toFixed(6)
export function roomCells(route:PassageLayout){
  const plan=route.aalto
  if(!plan)return []
  const cuts=[...new Set([...route.breaks,...plan.halls,...landingCuts(plan)])].filter(s=>s>=0&&s<=route.length).sort((a,b)=>a-b)
  return cuts.flatMap((end,i)=>{
    const start=cuts[i-1]
    if(start===undefined||end-start<1e-6)return []
    const count=Math.ceil((end-start)/1.4)
    return Array.from({length:count},(_,j)=>{
      const a=start+(end-start)*j/count,d=start+(end-start)*(j+1)/count,s=(a+d)/2
      const q=nativePoint(route,s),u=Math.sin(q.bearing),v=-Math.cos(q.bearing)
      const edges=[a+1e-6,s,d-1e-6].flatMap(t=>{
        const profile=nativeEnvelope(route,plan,t)
        return [-profile.neg,profile.pos].map(offset=>{
          const p=nativePoint(route,t,offset),dx=p.x-q.x,dz=p.z-q.z
          return {along:Math.abs(dx*u+dz*v),side:dz*u-dx*v,roof:profile.y}
        })
      })
      return {x:q.x,y:q.y,z:q.z,b:q.bearing,long:Math.max(...edges.map(e=>e.along))+.075,
        neg:-Math.min(...edges.map(e=>e.side))+.075,pos:Math.max(...edges.map(e=>e.side))+.075,
        roof:Math.max(...edges.map(e=>e.roof))}
    })
  })
}

type Cell=ReturnType<typeof roomCells>[number]
export function opening(p:string,c:Cell){
  const dx=Math.sin(c.b),dz=-Math.cos(c.b)
  return `{vec2 q=${p}.xz-vec2(${n(c.x)},${n(c.z)});
    float d=dot(q,vec2(${n(dx)},${n(dz)})),w=dot(q,vec2(${n(-dz)},${n(dx)}));
    if(abs(d)<${n(c.long)}&&w>-${n(c.neg)}&&w<${n(c.pos)})discard;}`
}

export function waterCut(parts:Cell[]){
  if(!parts.length)return ''
  const left=Math.min(...parts.map(c=>c.x))-9,right=Math.max(...parts.map(c=>c.x))+9
  const front=Math.min(...parts.map(c=>c.z))-9,back=Math.max(...parts.map(c=>c.z))+9
  return `if(vSurface.x>${n(left)}&&vSurface.x<${n(right)}&&vSurface.z>${n(front)}&&vSurface.z<${n(back)}){
    ${parts.map(c=>opening('vSurface',c)).join('')}}`
}
