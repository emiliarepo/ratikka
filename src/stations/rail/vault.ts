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

/** Five stone seats around the centre line of the airport platforms. */
export function stones(m:StationBatch,p:LinePose,s:number,floor:number,colour:number){
  for(const [d,r] of [[-.75,-.55],[-.7,.6],[.1,.05],[.8,-.6],[.85,.55]]){
    m.solid.axis(p,r,floor+.27,s+d,.55,.42,.55,colour)
    m.axis(p,r,floor+.03,s+d,.5,.07,.5,0x8d9294)
  }
  m.seats.push(xyz(p,0,floor,s))
}
