import {aaltoBThreshold,aaltoTietotieRing} from './b-approach.js'
import {aaltoPassageEnvelope} from './passage.js'
import type {Layout} from '../passage/walk.js'

const n=(x:number)=>x.toFixed(6)
type RoomCell={x:number;y:number;z:number;heading:number;long:number;neg:number;pos:number;roof:number}
function cells(route:Layout):RoomCell[]{
  const b=route.aalto
  if(b?.door!=='B')return []
  const cuts=[...new Set([...route.breaks,...b.halls,...b.flights.flatMap(f=>[f.s,f.s+f.run])])].sort((a,b)=>a-b)
  return cuts.flatMap((end,i)=>{
    const start=cuts[i-1]
    if(start===undefined||end-start<1e-6)return []
    const count=Math.ceil((end-start)/1.4)
    return Array.from({length:count},(_,j)=>{
      const a=start+(end-start)*j/count,d=start+(end-start)*(j+1)/count,s=(a+d)/2
      const q=route.sample(s),profiles=[a+1e-6,s,d-1e-6].map(t=>aaltoPassageEnvelope(route,b,t))
      return {x:q.x,y:q.y,z:q.z,heading:q.bearing,long:(d-a)*.5+.20,
        neg:Math.max(...profiles.map(v=>v.neg))+.06,pos:Math.max(...profiles.map(v=>v.pos))+.06,
        roof:Math.max(...profiles.map(v=>v.y))}
    })
  })
}
const inside=(p:string,c:RoomCell)=>{
  const dx=Math.sin(c.heading),dz=-Math.cos(c.heading),u=Math.cos(c.heading),v=Math.sin(c.heading)
  return `vec2 bQ=${p}.xz-vec2(${n(c.x)},${n(c.z)});
    float bD=dot(bQ,vec2(${n(dx)},${n(dz)})),bW=dot(bQ,vec2(${n(u)},${n(v)}));`
}
const width=(c:RoomCell)=>`abs(bD)<${n(c.long)}&&bW>${n(-c.neg)}&&bW<${n(c.pos)}`
export function aaltoBWaterCut(route:Layout){
  const parts=cells(route).filter(c=>c.y<.31&&c.y+c.roof>-.35)
  if(!parts.length)return ''
  const left=Math.min(...parts.map(c=>c.x))-9,right=Math.max(...parts.map(c=>c.x))+9
  const front=Math.min(...parts.map(c=>c.z))-9,back=Math.max(...parts.map(c=>c.z))+9
  return `if(vSurface.x>${n(left)}&&vSurface.x<${n(right)}&&vSurface.z>${n(front)}&&vSurface.z<${n(back)}){
    ${parts.map(c=>`{${inside('vSurface',c)}if(${width(c)})discard;}`).join('')}}`
}
export function aaltoBTerrainCut(route:Layout){
  const parts=cells(route).filter(c=>c.y+c.roof>8.41&&c.y<10.7)
  const [x,,z]=aaltoBThreshold.point,a=aaltoBThreshold.outward
  const edges=aaltoTietotieRing.map(([x,z],i)=>{
    const [u,v]=aaltoTietotieRing[(i+1)%aaltoTietotieRing.length]
    return z===v?'':`if((worldPos.z>${n(z)})!=(worldPos.z>${n(v)})&&
      worldPos.x<${n(x)}+(worldPos.z-(${n(z)}))*${n((u-x)/(v-z))})bIn=!bIn;`
  }).join('')
  const glsl=`{vec2 bM=worldPos.xz-vec2(${n(x)},${n(z)});bool bIn=false;
    if(dot(bM,vec2(${n(-Math.sin(a))},${n(Math.cos(a))}))>.04&&worldPos.y>8.87&&worldPos.y<10.7){
      ${edges}
      if(bIn){${parts.map(c=>`{${inside('worldPos',c)}if(${width(c)})discard;}`).join('')}}
    }}`
  // The real building outline owns the close collar. No cut reaches the
  // long existing approach, the four unresolved steps, or Line 15.
  return (cellX?:number,cellZ?:number,size=0)=>cellX!==undefined&&cellZ!==undefined&&
    (cellX> -6910||cellX+size< -6949||cellZ> -1716||cellZ+size< -1749)?'':glsl
}
