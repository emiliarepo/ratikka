import type {Batch, Vertex} from '../../../render/mesh.js'

// Centimetre DEM sampled at each centre in RC 1_-6. The two rows face
// one another across a six metre aisle. +local z points to the counter.
export const pitches: [x: number,z: number,y: number,side: number][]=[
  [281,-1049,2.790,1],[281.3,-1044,2.766,1],[281.6,-1039,2.736,1],
  [291,-1050,2.870,-1],[291.3,-1045,2.843,-1],[291.6,-1040,2.866,-1]
]
const c=Math.cos(.06),s=Math.sin(.06)
export function trading({clock,hour}: {clock?: number; hour?: number}){
  const day=Math.floor((clock??0)/86400)
  const h=hour??((clock??0)/3600)%24
  return (day%7+7)%7!==6 && h>=6.5 && h<15
}
export function occupied(x: number,z: number){
  if(x<278||x>295||z< -1053||z> -1036)return false
  return pitches.some(([a,b])=>{
    const dx=x-a,dz=z-b
    return Math.abs(dx*s+dz*c)<2.06 && Math.abs(dx*c-dz*s)<1.76
  })
}

export function tents(b: Batch){
  const cloth=[0xe77128,0xffae38,0xc8482d,0xe68c2c,0x537a67,0xf48229]
  const crops=[0xdd4836,0x9cad50,0xf29333,0xddb971,0x82556a,0xe3cd71]
  pitches.forEach(([x,z,y,side],i)=>{
    const p={x,y,z,tx:-c*side,tz:s*side}
    const at=(u: number,h: number,v: number): Vertex=>[x+side*(c*v-s*u),y+h,z-side*(c*u+s*v)]
    const box=(u: number,h: number,v: number,w: number,H: number,d: number,color: number)=>b.axis(p,u,h,-v,w,H,d,color)
    const fabric=cloth[i]
    for(const a of [-1,1]){
      for(const q of [-1,1])box(a*1.76,1.05,q*1.43,.083,2.44,.083,0x73695d)
      box(a*1.78,1.06,0,.062,2.33,2.88,fabric)
      box(a*1.78,.09,0,.09,.11,2.9,0x734430)
      for(const v of [-1.25,0,1.25])box(a*1.81,1.06,v,.04,2.27,.064,0x976438)
      box(a*1.78,2.13,0,.106,.1,2.92,0xffe6b5)
      const ridge=at(a*1.98,2.97,0),left=at(a*1.98,2.26,-1.7),right=at(a*1.98,2.26,1.7)
      b.quad(left,ridge,right,at(a*1.98,2.09,0),fabric)
      box(a*1.98,2.17,0,.036,.2,3.4,fabric)
      for(let j=0;j<10;j++){
        const l=-1.98+j*.396,r=l+.396
        const stripe=i%3===1&&j%2===0?0xffebbe:fabric
        b.quad(at(l,2.97,0),at(r,2.97,0),at(r,2.26,a*1.7),at(l,2.26,a*1.7),stripe)
        b.quad(at(l,2.26,a*1.7),at(r,2.26,a*1.7),at(r,2.04,a*1.7),at(l,2.04,a*1.7),stripe)
      }
      box(0,2.04,a*1.7,3.98,.045,.045,0xffedcd)
    }
    box(0,.95,-1.42,3.48,2.21,.04,0x864d30)
    box(0,.35,1,3.48,.98,.89,0x73583f)
    box(0,.81,1,3.53,.1,1.01,0xd8b080)
    box(0,.38,1.46,3.5,.84,.04,fabric)
    box(0,.67,-.95,3.44,.15,.65,0xaa794b)
    for(let j=0;j<5;j++){
      const u=(j-2)*.678
      box(u,.95,1,.65,.19,.82,0xb58150)
      box(u,1.05,1,.66,.05,.84,0xebc489)
      box(u,.95,1.414,.29,.066,.02,0x634031)
      const crop=crops[(i*3+j)%6]
      if(j%2===0){
        box(u,.62,1.49,.43,.22,.031,0xd7ae7b)
        box(u,.62,1.51,.38,.17,.025,0x344636)
        box(u,.625,1.53,.2,.027,.02,0xffedce)
      }
      for(let k=0;k<3;k++){
        const v=1.27-k*.257
        box(u,1.08+k*.04,v,.6,.095+k*.07,.236,crop)
        for(let l=-1;l<=1;l++){
          const h=1.114+k*.074+.015*Math.sin(l+j+k),a=u+l*.19
          b.post(at(a,h,v),.11,.083,crop,.08,5)
          b.post(at(a,h+.083,v),.08,.04,crop,0,5)
        }
      }
      box(u,.96,-.95,.58,.46,.54,0xad7544)
      box(u,1.2,-.95,.61,.07,.56,0xe0b584)
      b.post(at(u,1.23,-.95),.27,.21,crops[(i+j+2)%6],0,7)
    }
  })
}
