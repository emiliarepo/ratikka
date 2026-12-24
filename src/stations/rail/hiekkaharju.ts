import type {Group} from 'three'
import {xyz,type LinePose} from '../../render/mesh.js'
import type {Canopy} from './canopy.js'
import {platformBoard} from './platform-boards.js'
import {glowing,type StationBatch} from './station-batch.js'

const white=0xe6e5de,rib=0xd3d2ca,steel=0x9da1a2,red=0xb3302b,cable=0xdfe0dc
/** Pale slabs along the edges with a yellow line. Red-brown bricks lie between them. */
export const hiekkaBands=[[0,1.05,0xd9d5ca],[1.05,1.17,0xe0ab38],[1.17,1.5,0xd9d5ca]] as const
export const atHiekkaharju=({ids}:{ids:string[]})=>ids.some(id=>id==='w462493915'||id==='w30744222')
export const brick=0x9d6a5c

/** A white roof that rises to both tracks, hung with cables from the tops of its round masts. */
export function hiekkaharju({axis:[a,b],width,name}:Canopy,m:StationBatch,root:Group,level:(x:number,z:number,y:number)=>number){
  const [x,y,z]=a,len=Math.hypot(b[0]-x,b[2]-z),half=width/2
  const p:LinePose={x,y,z,tx:(b[0]-x)/len,tz:(b[2]-z)/len}
  const height=(s:number)=>{const [u,,v]=xyz(p,0,0,s);return level(u,v,y)-y}
  /** Height of the underside at a distance from the middle. */
  const soffit=(r:number)=>3.32+.62*Math.abs(r)/half
  for(const side of [-1,1]){
    const e=side*half,at=(r:number,h:number,s:number)=>xyz(p,r,soffit(r)+h,s)
    m.quad(at(0,.17,0),at(e,.17,0),at(e,.17,len),at(0,.17,len),0xc9cbc8)
    m.quad(at(0,.1,0),at(e,.1,0),at(e,.1,len),at(0,.1,len),white)
    m.beam(at(e,.06,-.03),at(e,.06,len+.03),.12,.26,white)
    for(const s of [0,len])m.beam(at(0,.06,s),at(e,.06,s),.1,.26,white)
    for(const f of [.27,.52,.77])m.beam(at(e*f,.04,0),at(e*f,.04,len),.07,.1,rib)
  }
  m.axis(p,0,3.31,len/2,.46,.2,len,white)
  const bays=Math.round((len-5)/6.4),step=(len-5)/bays,posts:number[]=[],benches:number[]=[]
  for(let i=0;i<=bays;i++){
    const s=2.5+step*i,h=height(s)
    posts.push(s)
    m.post(xyz(p,0,h-.05,s),.17,6.35-h,white,.17,14)
    m.post(xyz(p,0,6.3,s),.17,.05,rib,.01,14)
    m.post(xyz(p,0,h,s),.215,1.02,steel,.215,14)
    m.post(xyz(p,0,h+1.02,s),.215,.03,steel,.17,14)
    for(const side of [-1,1]){
      m.beam(xyz(p,0,3.33,s),xyz(p,side*half*.97,soffit(half)-.02,s),.17,.2,white)
      for(const d of [-1.7,1.7])m.wire(xyz(p,side*.15,6.05,s),xyz(p,side*half*.86,soffit(half*.86)+.2,s+d),.022,cable)
    }
    if(i===bays)continue
    // Bell lamps hang between the masts.
    for(const side of [-1,1])for(const d of [.25,.75]){
      const r=side*half*.62,at=s+step*d,top=soffit(r)
      m.post(xyz(p,r,top-.2,at),.02,.24,rib)
      m.post(xyz(p,r,top-.52,at),.2,.34,white,.075,12)
      m.post(xyz(p,r,top-.55,at),.15,.05,glowing,.15,10)
    }
    if(i%2!==1)continue
    const centre=s+step/2,ground=height(centre)
    benches.push(centre)
    m.seats.push(xyz(p,0,ground,centre))
    for(let j=-4;j<=4;j++)m.axis(p,j*.062,ground+.46,centre,.044,.035,2.1,red)
    for(const d of [-.85,.85]){
      m.axis(p,0,ground+.42,centre+d,.54,.05,.05,red)
      for(const r of [-.22,.22])m.axis(p,r,ground+.2,centre+d,.05,.42,.05,red)
    }
  }
  // Departure boards hang under the inner half of the roof.
  for(const side of [-1,1]){
    const s=2.5+step+.4
    platformBoard(root,m,p,side*1.94,2.77,s,side*p.tz>0?'3':'4',name,'Sandkulla')
    for(const d of [-.9,.9])m.axis(p,side*1.94+d,3.32,s,.04,.5,.04,steel)
  }
  return (u:number,v:number)=>{
    const r=Math.abs((v-z)*p.tx-(u-x)*p.tz),s=(u-x)*p.tx+(v-z)*p.tz
    return r<.5&&posts.some(q=>Math.abs(s-q)<.5)||r<.6&&benches.some(q=>Math.abs(s-q)<1.3)
  }
}

/** The lines on both halves of the platform count from here. */
const middle=[5742,-14905] as const
/** Pale lines across the bricks, from one row of edge slabs to the other. */
export function brickLines(points:readonly (readonly [number,number,number])[],m:StationBatch,level:(x:number,z:number,y:number)=>number|undefined){
  // The long axis of the platform.
  let best=0,ax=1,az=0
  for(let i=1;i<points.length;i++){
    const dx=points[i][0]-points[i-1][0],dz=points[i][2]-points[i-1][2],l=Math.hypot(dx,dz)
    if(l>best){best=l;ax=dx/l;az=dz/l}
  }
  const [,oy]=points[0],[ox,oz]=middle,rim=points.map(([x,y,z])=>({s:(x-ox)*ax+(z-oz)*az,r:(z-oz)*ax-(x-ox)*az,y}))
  const from=Math.min(...rim.map(q=>q.s)),to=Math.max(...rim.map(q=>q.s))
  for(let s=Math.ceil((from+3)/6.4)*6.4;s<to-3;s+=6.4){
    const hits:number[]=[]
    for(let i=1;i<rim.length;i++){
      const a=rim[i-1],b=rim[i]
      if(a.s>s!==b.s>s)hits.push(a.r+(b.r-a.r)*(s-a.s)/(b.s-a.s))
    }
    hits.sort((a,b)=>a-b)
    if(hits.length!==2)continue
    const n=Math.max(1,Math.ceil(hits[1]-hits[0])),spot=(r:number,d:number):[number,number,number]|null=>{
      const x=ox+ax*(s+d)-az*r,z=oz+az*(s+d)+ax*r,h=level(x,z,oy)
      return h===undefined?null:[x,h+.013,z]
    }
    for(let i=0;i<n;i++){
      const r0=hits[0]+(hits[1]-hits[0])*i/n+.001,r1=hits[0]+(hits[1]-hits[0])*(i+1)/n-.001
      const q=[spot(r0,0),spot(r1,0),spot(r1,.14),spot(r0,.14)]
      if(q[0]&&q[1]&&q[2]&&q[3])m.quad(q[0],q[1],q[2],q[3],0xd9d5ca)
    }
  }
}
