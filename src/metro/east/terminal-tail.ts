import type {M300Pose} from '../m300/index.js'
import {M300_LENGTH} from '../m300/index.js'

export type LeadPoint=[s:number,x:number,y:number,z:number]

// This type is not an allowed public data format. The exact local
// client/asset gate must verify the clock, cover and view receipts.
export interface EastLeadout {
  gate:'fitted-non-public-tunnel'
  splice:number
  phase:number
  physicalFork:number
  coverVerified:boolean
  fullBodyHidden:boolean
  points:LeadPoint[]
}
export type EastLeadouts=Record<'M1'|'M2',EastLeadout>

export function terminalLead(value:EastLeadout,direction:0|1,main:(s:number)=>M300Pose){
  if(value.gate!=='fitted-non-public-tunnel'||value.coverVerified!==true||value.fullBodyHidden!==true)
    throw Error('A Metro terminal lead needs exact private cover and sightline proof')
  const rows=value.points,{splice,phase,physicalFork}=value
  const exit=direction===0
  if(![splice,phase,physicalFork].every(Number.isFinite)||rows.length<4||
     !(exit ? splice<physicalFork&&physicalFork<phase : phase<physicalFork&&physicalFork<splice))
    throw Error('Invalid fitted Metro terminal extent')
  for(let i=0;i<rows.length;i++){
    const p=rows[i]
    if(p.length!==4||!p.every(Number.isFinite))throw Error('Invalid fitted Metro samples')
    if(!i)continue
    const a=rows[i-1],len=Math.hypot(p[1]-a[1],p[3]-a[3]),ds=p[0]-a[0]
    if(!(ds>0&&ds<=2.1&&len>.0001&&Math.abs(ds-len)<.04&&Math.abs(p[2]-a[2])/len<=.0321))
      throw Error('Invalid fitted Metro grade or sample step')
  }
  const coverFront=M300_LENGTH/2+1.5
  const start=rows[0][0],end=rows.at(-1)![0]
  if(exit ? start!==splice||end<phase+coverFront : end!==splice||start>phase-coverFront)
    throw Error('Fitted Metro terminal does not contain full train')
  function position(s:number){
    if(exit?s<splice:s>splice)return main(s)
    let low=0,high=rows.length-1
    while(low+1<high){
      const m=(low+high)>>1
      if(rows[m][0]<=s)low=m;else high=m
    }
    const a=rows[low],b=rows[high],t=(s-a[0])/(b[0]-a[0])
    // No extrapolation becomes a substitute for actually proven cover.
    if(t<-.00001||t>1.00001)throw Error('Fitted vehicle beyond reviewed tunnel')
    return {x:a[1]+t*(b[1]-a[1]),y:a[2]+t*(b[2]-a[2]),z:a[3]+t*(b[3]-a[3])}
  }
  const seam=position(splice),old=main(splice)
  if(Math.hypot(seam.x-old.x,seam.y-old.y,seam.z-old.z)>.002)
    throw Error('Fitted Metro lead has a position seam')
  const a=position(splice+(exit?.25:-.25))
  const n=Math.hypot(a.x-seam.x,a.z-seam.z)
  if(n<=.01|| (exit?1:-1)*((a.x-seam.x)*old.tx+(a.z-seam.z)*old.tz)/n<.9995)
    throw Error('Fitted Metro lead has a tangent seam')
  return {phase,pose(s:number):M300Pose{
    const p=position(s),a=position(s-.5),b=position(s+.5)
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)
    return {...p,tx:dx/n,tz:dz/n}
  }}
}
