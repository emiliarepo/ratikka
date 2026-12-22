import {aaltoBThreshold,aaltoTietotieRing} from './b-approach.js'
import {opening,roomCells,waterCut} from './clearance.js'
import type {PassageLayout as Layout} from '../../parts/passage/layout.js'

const n=(x:number)=>x.toFixed(6)
function cells(route:Layout){return route.aalto?.door==='B'?roomCells(route):[]}
export function aaltoBWaterCut(route:Layout){
  return waterCut(cells(route).filter(c=>c.y<.31&&c.y+c.roof>-.35))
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
      if(bIn){${parts.map(c=>opening('worldPos',c)).join('')}}
    }}`
  // The real building outline owns the close collar. No cut reaches the
  // long existing approach, the four unresolved steps, or Line 15.
  return (cellX?:number,cellZ?:number,size=0)=>cellX!==undefined&&cellZ!==undefined&&
    (cellX> -6910||cellX+size< -6949||cellZ> -1716||cellZ+size< -1749)?'':glsl
}
