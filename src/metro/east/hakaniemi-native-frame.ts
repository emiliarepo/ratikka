import {treadClearance} from '../escalator/index.js'
import {hakaniemiDeepSlots} from './hakaniemi-deep-lifts.js'
import {hakaniemiNorthBank,hakaniemiNorthFlightFit} from './hakaniemi-north-fit.js'

export const hakaniemiNativeStation='1000105'

// The original Stage sea plane is at +0.20, including under land. It
// intersects the two K1 deep shafts and a short segment of the main bank;
// the +0.66 hall, short street lift and −21 island itself do not need a cut.
const mainBank=hakaniemiNorthBank.find(f=>f.kind==='escalator-bank')!
const bank=hakaniemiNorthFlightFit(mainBank)
const [bankX,,bankZ]=mainBank.from
const [ex,,ez]=mainBank.to
const dx=(ex-bankX)/bank.run,dz=(ez-bankZ)/bank.run
const centre=bank.run/2,midY=bank.level(centre)
const low=centre+(midY-.2-treadClearance)/bank.slope
const high=centre+(midY-.14+4.45)/bank.slope
const shafts=hakaniemiDeepSlots.map(([a,,b])=>[a[0],b[0],a[1],b[1]])

export function hakaniemiNativeSeaContains(x:number,z:number){
  const u=x-bankX,v=z-bankZ,s=u*dx+v*dz,w=-u*dz+v*dx
  return shafts.some(([a,b,c,d])=>a<x&&x<b&&c<z&&z<d)||
    low<s&&s<high&&Math.abs(w)<mainBank.halfWidth
}
export function hakaniemiNativeSeaCut(){
  const t=(n:number)=>n.toFixed(6)
  const slots=shafts.map(([a,b,c,d])=>`if(vSurface.x>${t(a)}&&vSurface.x<${t(b)}&&vSurface.z>${t(c)}&&vSurface.z<${t(d)})discard;`).join('')
  return `${slots}{vec2 hkWater=vSurface.xz-vec2(${t(bankX)},${t(bankZ)});
  float hkS=dot(hkWater,vec2(${t(dx)},${t(dz)}));
  if(hkS>${t(low)}&&hkS<${t(high)}&&abs(dot(hkWater,vec2(${t(-dz)},${t(dx)})))<${t(mainBank.halfWidth)})discard;}`
}
