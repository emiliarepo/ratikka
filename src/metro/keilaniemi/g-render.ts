import type {KeilaSample} from './geometry.js'
import type {KeilaFit} from './plan.js'

// Only the hallway volumes split by the Stage's sea plane need a mask.
// Each strip uses the actual fitted stair or bank floor and roof range, not
// the station bounding box. Landscape, physical height, roads and rails stay put.
export function keilaGWaterCut(fit:KeilaFit){
  const spans=[{sample:fit.link.side,cuts:fit.link.sideBreaks,roof:3.24},
    {sample:fit.sample,cuts:fit.breaks,roof:4.30}] satisfies
    {sample:KeilaSample;cuts:readonly number[];roof:number}[]
  const cells=spans.flatMap(({sample,cuts,roof})=>cuts.flatMap((end,i)=>{
    const start=cuts[i-1]
    if(start===undefined||end-start<.001)return []
    const n=Math.ceil((end-start)/1.4)
    return Array.from({length:n},(_,k)=>{
      const a=start+(end-start)*k/n,b=start+(end-start)*(k+1)/n,c=(a+b)*.5
      const p=sample(c),limits=[sample(a),p,sample(b)]
      if(Math.min(...limits.map(x=>x.y))> .30||Math.max(...limits.map(x=>x.y))+roof<-.04)return
      return {p,half:Math.max(...limits.map(x=>x.half))+.14,long:(b-a)*.5+.22}
    }).filter(p=>p!==undefined)
  }))
  if(!cells.length)return ''
  const f=(v:number)=>v.toFixed(6)
  const x0=Math.min(...cells.map(c=>c.p.x))-8,x1=Math.max(...cells.map(c=>c.p.x))+8
  const z0=Math.min(...cells.map(c=>c.p.z))-8,z1=Math.max(...cells.map(c=>c.p.z))+8
  return `if(vSurface.x>${f(x0)}&&vSurface.x<${f(x1)}&&vSurface.z>${f(z0)}&&vSurface.z<${f(z1)}){
    ${cells.map(({p,half,long})=>`{vec2 j=vSurface.xz-vec2(${f(p.x)},${f(p.z)});
      if(abs(dot(j,vec2(${f(Math.sin(p.bearing))},${f(-Math.cos(p.bearing))})))<${f(long)}&&
         abs(dot(j,vec2(${f(Math.cos(p.bearing))},${f(Math.sin(p.bearing))})))<${f(half)})discard;}`).join('')}
  }`
}
