import type {StationBatch} from './station-batch.js'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'

/** Half the width of the vaults at Aviapolis and Lentoasema. */
export const VAULT=13.5

// The black seats run along both sides of the platform enclosures.
export function enclosureSeats(m:StationBatch,p:LinePose,floor:number,r:number,s:number,colour:number){
  for(const side of [-1,1]){
    const seat=side*r
    m.solid.axis(p,seat,floor+.425,s,.5,.06,1.95,colour)
    for(const offset of [-.65,0,.65])m.axis(p,seat,floor+.47,s+offset,.49,.03,.626,0x35383a)
    for(const u of [-.75,.75]){
      m.axis(p,seat,floor+.19,s+u,.09,.38,.08,0x55595b)
      for(const h of [.02,.375])m.axis(p,seat,floor+h,s+u,.4,.04,.08,0x3a3f42)
    }
    m.seats.push(xyz(p,seat,floor,s))
  }
}

export function frames(points:Point[]){
  return points.map(([x,y,z],i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
    return {x,y,z,tx:dx/len,tz:dz/len}
  })
}

export function arch(p:LinePose,j:number,n:number,width:number,rise:number){
  const angle=Math.PI*j/n
  return xyz(p,width*Math.cos(angle),1.2+rise*Math.sin(angle))
}

// Join the two individual bores to the single vaulted room. Each half
// shares its outer edge with the hall and its inner edge with one tube.
export function endWall(m:Batch,p:LinePose,rise:number,tracks:LinePose[],colour=0x38383c,foot=0x444448){
  for(const [index,t] of tracks.entries()){
    const side=index===0?-1:1
    const outer=(j:number)=>arch(p,12-side*j,24,VAULT,rise)
    const inner=(j:number)=>arch(t,side<0?j:12-j,12,4,6.1)
    for(let j=0;j<12;j++)m.quad(outer(j),outer(j+1),inner(j+1),inner(j),colour)
    const base=xyz(p,0,-.47)
    m.quad(outer(0),inner(0),xyz(t,-side*4,-.46),base,foot)
    m.quad(outer(12),inner(12),xyz(t,side*4,-.46),xyz(p,side*VAULT,-.47),foot)
  }
}

/** One outward-facing seat. Keep the open frame and back within the original 55 cm footprint. */
export function airportSeat(m:StationBatch,p:LinePose,r:number,s:number){
  const steel=0x9ca5ab,slate=0x424b53,back=-Math.sign(r)
  m.solid.whole(()=>{
    for(let i=-2;i<=2;i++)m.solid.axis(p,r+i*.112,.45,s,.102,.056,.55,slate)
    for(const d of [-.19,.19]){
      m.solid.axis(p,r,.4,s+d,.49,.05,.046,steel)
      for(const foot of [-.19,.19])m.solid.axis(p,r+foot,.19,s+d,.046,.38,.046,steel)
      m.solid.beam(xyz(p,r+back*.19,.39,s+d),xyz(p,r+back*.25,.87,s+d),.04,.04,steel)
    }
    for(const h of [.65,.8])m.solid.axis(p,r+back*(.16+(h-.39)/8),h,s,.04,.13,.55,slate)
  })
}

/** The five places on each island face their nearest track. */
export function platformSeats(m:StationBatch,p:LinePose,s:number,floor:number){
  const deck={...p,y:p.y+floor}
  for(const [d,r] of [[-.75,-.55],[-.7,.6],[.1,.05],[.8,-.6],[.85,.55]])airportSeat(m,deck,r,s+d)
  m.seats.push(xyz(deck,0,0,s))
}
