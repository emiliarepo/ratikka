// Ilmala waterworks. Retain the measured footprints and roof datums.
// No texture atlas, photo projection or independent draw per window.
import type {MeshLambertMaterial} from 'three'
import {Fn,If,abs,dot,float,floor,fract,fwidth,max,mod,normalLocal,positionLocal,select,smoothstep,vec2,vec3} from 'three/tsl'
import {dress,ink,painted} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import type {Point} from '../../../render/mesh.js'
import {civic,edge,type Fabric,type Plan} from './fabric.js'
import {first,second,terraces,parapets,steps,tread,inner,east,divider,top,back,turn,
        risers,landing,yard,rear,coping} from './ilmalantori.js'

const brick=0x845d53,deep=0x735049,shade=0x483e3b
const concrete=0xb9afa0,grit=0x8d8982,steel=0x485052,zinc=0x858d87,window=0x48707c

function rectangle(x0:number,x1:number,z0:number,z1:number):Plan[]{
  return [[x0,z0],[x1,z0],[x1,z1],[x0,z1]]
}

// The brick tanks occupy the entire upper half, except for the access slot
// between the 1969 pair. Use complete courses, not translucent wall overlays.
function reservoir(m:Fabric,g:Fabric,detail:boolean,ring:Plan[],newer=false){
  const soffit=55.58,roof=newer?70.32:70.74
  const sill=newer?42.55:45.78,floors=newer?4:3
  const low=newer?37.7:44.2
  m.cap(ring,roof,newer?0xb6b8af:0x758156)
  m.cap(ring,soffit,shade)
  for(let i=0;i<ring.length;i++){
    const {length:w,p,panel}=edge(ring[i],ring[(i+1)%ring.length])
    const gap=newer&&w>5&&w<6&&Math.abs(ring[i][0])<3&&Math.abs(ring[i][1])<17
    if(gap){
      panel(m,0,w,low,roof,steel)
      for(let j=0;j<9;j++){
        const b=sill+(roof-sill)*j/9
        for(let l=0;l<3;l++)panel((l+2*j)%5===0?g:m,l*w/3+.09,(l+1)*w/3-.09,b+.2,b+2.86,window,.09)
      }
      continue
    }
    panel(m,0,w,soffit,roof,newer?0x89635b:brick)
    m.beam(p(0,roof),p(w,roof),.18,.19,grit)
    m.beam(p(0,soffit+.05),p(w,soffit+.05),.13,.14,deep)
    if(detail&&w>7){
      // Narrow fixing covers and a continuous band of darker face brick.
      panel(m,0,w,58.74,58.98,deep,.045)
      const n=Math.max(2,Math.round(w/8))
      for(let j=0;j<n;j++){
        const x=(j+.5)*w/n
        panel(m,x-.16,x+.16,57.65,58.02,shade,.055)
        panel(m,x-.16,x+.16,58.02,58.12,grit,.068)
      }
    }

    // Recessed office floors within the exposed concrete frame.
    panel(m,0,w,low,sill,grit,-.12)
    panel(m,0,w,sill,soffit,newer?0x554d49:deep,-.38)
    const bays=Math.max(1,Math.round(w/(newer?6.05:6.37)))
    for(let j=0;j<=bays;j++){
      const u=j*w/bays
      m.beam(p(u,low,-.22),p(u,soffit,-.22),.55,.56,concrete)
      if(j===bays)break
      const end=(j+1)*w/bays
      for(let l=0;l<floors;l++){
        const h=(soffit-sill)/floors,y=sill+l*h,door=l===0&&j===Math.floor(bays/2)
        const left=u+.39,right=end-.39
        const pane=(j*31+i*7+l*3)%11
        const to=door||(pane%4===0&&l>0)?g:m
        const base=door?y:y+(newer?.69:.96)
        panel(to,left,right,base,y+h-.48,[0x536e76,0x67818b,0x415861,window][pane%4],-.29)
        panel(m,left,right,y+h-.42,y+h-.26,newer?grit:brick,-.22)
        if(detail||door){
          const n=door?2:newer?3:4
          for(let k=1;k<n;k++){
            const mid=left+(right-left)*k/n
            panel(m,mid-.057,mid+.057,base,y+h-.45,pane%3?concrete:steel,-.18)
          }
          panel(m,left,right,y+h-1.08,y+h-.99,steel,-.17)
        }
      }
    }
  }
}

function penthouse(m:Fabric,g:Fabric,w:number,z:number,y:number,h:number){
  const ring=rectangle(-w,w,-z,z)
  m.block(-w,w,-z,z,y,y+h-.32,steel)
  m.block(-w-.41,w+.41,-z-.4,z+.4,y+h-.32,y+h,grit)
  for(let j=0;j<4;j++){
    const {length:d,panel}=edge(ring[j],ring[(j+1)%4])
    const n=Math.ceil(d/2.5)
    for(let i=0;i<n;i++)panel((i+2*j)%4===0?g:m,
      i*d/n+.08,(i+1)*d/n-.08,y+.52,y+h-.59,i%3?window:0x73949a,.075)
  }
}

// The reservoirs get very close to the car windows. Fade out each scale
// before it gets smaller than a pixel, including courses seen end-on.
const courses=Fn(()=>{
  const p=positionLocal,n=normalLocal,colour=painted.toVar(),one=float(1)
  const clay=vec2(select(abs(n.x).greaterThan(.7),p.z,p.x),p.y).div(vec2(.285,.101)).toVar(),pixel=max(fwidth(clay),vec2(.0001)).toVar()
  const coverage=one.sub(smoothstep(.24,1.08,max(pixel.x,pixel.y)))
  If(abs(n.y).lessThan(.15).and(colour.r.greaterThan(colour.g.mul(1.52))),()=>{
    clay.x.addAssign(mod(floor(clay.y),2).mul(.5))
    const join=abs(fract(clay).sub(.5)),width=vec2(.478,.448)
    const line=smoothstep(width.sub(pixel.mul(.5)),width.add(pixel.mul(.5)),join).toVar()
    const tile=fract(floor(clay).xyx.mul(vec3(.1031,.103,.0973))).toVar()
    tile.addAssign(dot(tile,tile.yzx.add(33.33)))
    const variation=fract(tile.x.add(tile.y).mul(tile.z)).sub(.5),mortar=max(line.x,line.y).toVar()
    colour.mulAssign(coverage.mul(variation.mul(.35).add(mortar.mul(.24))).add(1))
    colour.addAssign(vec3(.018,.021,.022).mul(coverage).mul(mortar))
  })
  return colour
})()
const masonry=(m:MeshLambertMaterial)=>steady(dress(m,{colorNode:courses}))

function stair(m:Fabric,g:Fabric,detail:boolean){
  for(const [a,b,c,d,lo,hi] of terraces){
    m.quad([a,lo,c],[a,hi,d],[b,hi,d],[b,lo,c],0x8e8a82)
  }
  for(const [x,z,u,v,y,h] of parapets){
    const len=Math.hypot(u-x,v-z)
    const at=(d:number,offset:number):Point=>[x+(u-x)*d,y+(h-y)*d+offset,z+(v-z)*d]
    m.quad([x,32,z],[u,32,v],at(1,0),at(0,0),0x805f59)
    m.beam(at(0,.01),at(1,.01),.31,.2,concrete)
    m.beam(at(0,1.08),at(1,1.08),.09,.09,steel)
    m.beam(at(0,.37),at(1,.37),.055,.055,steel)
    const n=Math.ceil(len/(detail?2.45:4.7))
    for(let i=0;i<n;i++){
      const t=i/n
      if(detail)m.beam(at(t,.1),at(t,1.08),.072,.072,steel)
      else m.quad(at(t-.04/len,.14),at(t+.04/len,.14),at(t+.04/len,1.1),at(t-.04/len,1.1),steel)
      if(detail&&i>0&&i%3===0){
        const {panel}=edge([x,z],[u,v])
        panel(m,t*len-.045,t*len+.045,38,y+(h-y)*t-.09,shade,.042)
      }
    }
  }
  // The terrace meets an irregular bank at the yard, so close the cut
  // ends too. Keep vertical returns away from the mapped stair flights.
  for(const [a,b,c,d,lo,hi] of [
    [-28,-34,36,-34,yard,yard],[36,-34,36,25,yard,yard],
    [20,25,36,25,yard,yard],[20,25,20,48,yard,44.77],
  ]){
    m.quad([a,39,b],[c,39,d],[c,hi,d],[a,lo,b],grit)
  }

  // Service way w28926896 ends on the upper level, next to w138669863.
  // Keep the walk out of the stair landing clear of parking bays.
  const paving=(l:number,r:number,a:number,b:number,y:number,color:number)=>
    m.quad([l,y,a],[l,y,b],[r,y,b],[r,y,a],color)
  paving(38.45,44.55,-28.3,18.05,yard+.04,0x67696b)
  paving(44.55,49.76,-24,16,yard+.04,0x747674)
  paving(36.06,50.2,18.05,20.28,yard+.04,0xaaa79e)
  paving(50.18,57.83,-26,20.29,yard+.045,0x79835a)
  paving(50.08,50.29,-26,20.29,yard+.082,concrete)
  if(detail)for(let j=0;j<=16;j++)
    paving(44.66,49.6,-24+j*2.49,-23.9+j*2.49,yard+.078,0xcacac2)
  // The gates and service fittings are decorative. Keep their fronts
  // inside the strip reserved by the coping.
  for(const [a,b,t,y] of [
    [[43.7,-53.6],[43.7,-45.5],3.72,40.22],
    [[east,back],[east,25],9.5,40.31],[[east,back],[east,25],38.6,40.17],
    [[-28,-53.6],[43.7,-53.6],23.5,40.07],[[-28,-53.6],[43.7,-53.6],53.7,40.2],
  ] as const){
    const {panel}=edge(a,b)
    panel(m,t-1.26,t+1.26,y-.23,y+2.86,shade,.06)
    for(const dir of [-1,1]){
      const x=t+dir*.54
      panel(m,x-.51,x+.51,y-.16,y+2.53,steel,.11)
      panel(m,x-.41,x+.41,y+1.52,y+2.32,0x283941,.16)
      if(detail){
        panel(m,t+dir*.13-.035,t+dir*.13+.035,y+.92,y+1.31,concrete,.18)
        for(let j=0;j<6;j++)panel(m,x-.43,x+.43,y+.22+j*.1,y+.27+j*.1,shade,.17)
      }
    }
    panel(g,t-.44,t+.44,y+2.96,y+3.12,0xffebb2,.14)
  }
  // Two opposed flights and their intermediate landing at the plaza wall.
  m.block(inner,east,turn,back,39.2,landing,0x97928a)
  m.block(inner,east,back-.08,back+.02,39.5,yard,deep)
  for(const [x,z,u,v] of [[inner,top,inner,back],[inner,back,east,back]]){
    const y=yard+1.08
    m.beam([x,y,z],[u,y,v],.09,.09,steel)
    m.beam([x,y-.68,z],[u,y-.68,v],.05,.05,steel)
    for(let i=0;i<4;i++){
      const a=x+(u-x)*i/4,b=z+(v-z)*i/4
      m.beam([a,yard+.08,b],[a,y,b],.067,.067,steel)
    }
  }
  m.block(inner-.08,inner+.04,top,back,39.5,yard,brick)
  m.block(divider-.08,divider+.08,top,turn,39.5,yard,deep)
  m.block(east-.07,east+.055,-41.24,back,39.5,landing,brick)
  m.block(east-.14,east+.13,-41.24,back,landing,landing+.14,concrete)
  m.block(divider-.15,divider+.15,top,turn,yard,yard+.13,concrete)
  m.block(inner-.15,inner+.15,top,back,yard,yard+.13,concrete)
  m.block(inner,east,back-.18,back+.16,yard,yard+.13,concrete)
  for(const f of steps){
    const {x0,x1,start,end,from,to}=f
    const dz=(end-start)/risers
    for(let i=0;i<risers;i++){
      const y=tread(f,i),d=start+dz*i
      m.quad([x0,y,d],[x0,y,d+dz],[x1,y,d+dz],[x1,y,d],concrete)
      m.quad([x0,y,d],[x1,y,d],[x1,y-(to-from)/risers,d],[x0,y-(to-from)/risers,d],grit)
    }
    for(const x of [x0+.2,x1-.2]){
      m.beam([x,from+.93,start],[x,to+.93,end],.075,.075,steel)
      for(let j=0;j<5;j++){
        const z=start+(end-start)*j/4,y=from+(to-from)*j/4
        m.beam([x,y-.08,z],[x,y+.93,z],.072,.072,steel)
      }
    }
  }
}

// Concrete edge beam and steel railing just behind the departure platform.
// The outer face retains the planted shoulder. Keep all posts off the ramp.
function railwayEdge(m:Fabric,detail:boolean){
  const {left,right,z}=rear,w=right-left,n=36
  const p=(x:number,y:number,d=0):Point=>[x,coping(x)+y,z+d]
  for(const [offset,width,height,color] of [
    [.09,.25,.26,concrete],[.34,.056,.06,steel],[1.24,.082,.08,steel]
  ]){
    m.beam(p(left,offset),p(right,offset),width,height,color)
  }
  for(let i=0;i<=n;i++){
    const x=left+w*i/n
    // Interior uprights have the same silhouette as the infill at phone detail.
    if(detail||i===0||i===n)m.beam(p(x,.15),p(x,1.24),.079,.079,steel)
    else m.quad(p(x-.0395,.15),p(x+.0395,.15),p(x+.0395,1.24),p(x-.0395,1.24),steel)
    if(i===n)continue
    const u=left+w*(i+1)/n
    m.quad(p(x,-2),p(u,-2),p(u,.15),p(x,.15),grit)
    const bars=detail?13:5
    for(let j=1;j<bars;j++){
      const b=x+(u-x)*j/bars
      m.quad(p(b-.014,.34),p(b+.014,.34),p(b+.014,1.24),p(b-.014,1.24),steel)
    }
  }
}

function original(m:Fabric,g:Fabric,detail:boolean){
  reservoir(m,g,detail,rectangle(-28.66,28.66,-30.03,27.32))
  // South stair tower, recessed roof plant, summer roof and small mast bases.
  m.block(16.62,26.35,27.24,30.02,44.7,74.77,brick)
  m.block(16.55,26.42,27.16,30.15,74.77,75.15,zinc)
  m.block(-15.73,15.77,-12.37,5.75,70.74,73.43,grit)
  m.block(-5.6,20.02,9.65,22.43,70.74,72.88,0x756960)
  m.block(16.42,26.41,22.4,27.32,70.74,74.76,brick)
  m.block(-10,6,6.1,9.63,70.74,71.19,steel)
  m.block(-7.5,7.5,-12.22,-7.55,73.42,73.93,zinc)
  for(let j=0;j<7;j++)m.rect(16.98,17.92,46.6+j*3.79,48.9+j*3.79,30.13,window)
  for(let i=0;i<9;i++){
    const z=8.5-i*2.7
    m.block(-23.3,-21.5,z,z+1.6,70.74,71.08,steel)
  }
  stair(m,g,detail)
  railwayEdge(m,detail)
}

function extension(m:Fabric,g:Fabric,detail:boolean){
  const ring:Plan[]=[[-45.2,-21.8],[-2.65,-21.8],[-2.65,-16],[2.65,-16],[2.65,-21.8],
    [45.2,-21.8],[45.2,21.8],[2.65,21.8],[2.65,16],[-2.65,16],[-2.65,21.8],[-45.2,21.8]]
  reservoir(m,g,detail,ring,true)
  penthouse(m,g,17.55,9.04,70.32,5.63)
  for(const sign of [-1,1]){
    for(let j=0;j<5;j++){
      const x=sign*(6.4+j*5.36)
      m.block(x-1.05,x+1.05,15.65,18.86,70.32,70.69,steel)
      m.block(x-1,x+1,15.73,18.77,70.69,70.86,0x9ca9a8)
    }
    m.block(-2.28,2.28,sign*22-1.85,sign*22+1.85,45.33,45.67,concrete)
  }
}

export function createIlmala(quality=1){
  return civic('Ilmala 1',first.x,first.z,first.dx,first.dz,quality,original,masonry)
}
export function createVesilinna(quality=1){
  return civic('Ilmala 2',second.x,second.z,second.dx,second.dz,quality,extension,masonry)
}
