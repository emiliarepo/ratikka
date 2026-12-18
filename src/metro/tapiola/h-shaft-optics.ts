import {lowerHRoute,upperHRoute} from './h-route.js'
import type {Point} from '../stations/frame.js'

// The exact car shaft, not the whole H vestibule or the walk below it.
// Width/depth follow the authored moving car plus its real side shell.
export const hShaftCentre=lowerHRoute[0]
const towards=upperHRoute.at(-2)!
export const hShaftYaw=Math.atan2(towards[0]-hShaftCentre[0],towards[2]-hShaftCentre[2])
const sine=Math.sin(hShaftYaw),cosine=Math.cos(hShaftYaw)
const hx=1.006,hz=1.243
// Exact -41_-3 terrain ranges 3.268–3.699 across this shaft. Allow
// centimeter quantisation, not any other slab or the raised +8.10 deck.
// The unchanged Stage sea is the horizontal +.20 surface.
const layers={terrain:[3.24,3.73],water:[.196,.204]} as const
type Layer=keyof typeof layers
const local=([x,y,z]:Point)=>[(x-hShaftCentre[0])*cosine-(z-hShaftCentre[2])*sine,y,
  (x-hShaftCentre[0])*sine+(z-hShaftCentre[2])*cosine] as const

export function hShaftOpticsAt(layer:Layer,at:Point){
  const [x,y,z]=local(at),[lo,hi]=layers[layer]
  return Math.abs(x)<hx&&Math.abs(z)<hz&&y>lo&&y<hi
}
export function hShaftWorld(x:number,y:number,z:number):Point{
  return [hShaftCentre[0]+x*cosine+z*sine,y,hShaftCentre[2]-x*sine+z*cosine]
}
const e=hShaftWorld(hx,0,hz),f=hShaftWorld(hx,0,-hz)
const spanX=Math.max(Math.abs(e[0]-hShaftCentre[0]),Math.abs(f[0]-hShaftCentre[0]))
const spanZ=Math.max(Math.abs(e[2]-hShaftCentre[2]),Math.abs(f[2]-hShaftCentre[2]))
function fragment(layer:Layer,world:'worldPos'|'vSurface'){
  const [lo,hi]=layers[layer],s=(x:number)=>x.toFixed(9)
  return `{vec2 hShaftXY=${world}.xz-vec2(${s(hShaftCentre[0])},${s(hShaftCentre[2])});
    float hShaftU=dot(hShaftXY,vec2(${s(cosine)},${s(-sine)}));
    float hShaftV=dot(hShaftXY,vec2(${s(sine)},${s(cosine)}));
    if(abs(hShaftU)<${s(hx)}&&abs(hShaftV)<${s(hz)}
      &&${world}.y>${s(lo)}&&${world}.y<${s(hi)})discard;}`
}
export function hShaftSeaCut(){return fragment('water','vSurface')}
export function hShaftTerrainFragment(x:number,z:number,size:number){
  if(![x,z,size].every(Number.isFinite)||size<=0||x>hShaftCentre[0]+spanX||x+size<hShaftCentre[0]-spanX||
     z>hShaftCentre[2]+spanZ||z+size<hShaftCentre[2]-spanZ)return ''
  return fragment('terrain','worldPos')
}
