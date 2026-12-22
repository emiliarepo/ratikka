import {lerp3,type Point} from '../../../render/mesh.js'
import {blades,type Plan} from './site.js'
import {aluminium,blue,box,frame,green,light,panel,pearl,steel,triangle,type Shell} from './finish.js'

// The low deck terminates in a semicircular recess in the raised roof.
// Rows are paired controls on the rim, crown and southern panorama window,
// taken from the municipal roof triangles, with their short sides averaged.
type Section=readonly [rim:Point,crown:Point,back:Point]
const arch:Section[]=[
  [[0,25.63,58.46],[0,26.56,70.55],[0,26.29,115.4]],
  [[4.51,25.31,57.14],[5,26.39,70.55],[4.57,26.18,115.69]],
  [[9.55,24.17,51.68],[10,25.94,70.55],[9.13,25.85,116.56]],
  [[12.2,23.17,45.2],[15,25.31,70.55],[13.7,25.31,118]]
]
function crown({metal:m,detail}:Shell,side:number){
  const flip=([u,y,v]:Point):Point=>[u*side,y,v]
  const flat=([u,,v]:Point):Point=>[u,19.62,v]
  const valley=([u]:Point):Point=>[u,19.62,19.51]
  for(let i=1;i<arch.length;i++){
    const [a,b,c]=arch[i-1].map(flip),[d,e,f]=arch[i].map(flip)
    m.quad(valley(a),valley(d),flat(d),flat(a),0x8c999d)
    m.quad(flat(a),flat(d),d,a,frame)
    m.quad(a,d,e,b,aluminium)
    m.quad(b,e,f,c,aluminium)
    if(detail){
      m.beam(a,d,.15,.13,pearl)
      for(let j=1;j<=6;j++){
        const t=j/7
        m.wire(lerp3(flat(a),a,t),lerp3(flat(d),d,t),.048,steel)
      }
    }
  }
  const [a,b]=arch[3].map(flip),lip:Point=[15*side,19.62,19.51],breakpoint:Point=[15*side,23.31,53.29]
  triangle(m,valley(a),lip,flat(a),0x8c999d)
  triangle(m,lip,a,flat(a),frame)
  triangle(m,lip,breakpoint,a,aluminium)
  triangle(m,a,breakpoint,b,aluminium)

  // The deep side fascia curves down into the neck of the departure hall.
  const x=15*side,edge=x+side*.078
  m.quad([x,18.3,19.51],lip,breakpoint,[x,18.3,53.29],pearl)
  m.quad([x,18.3,53.29],[edge,18.3,53.29],[edge,23.31,53.29],breakpoint,pearl)
  const curve:Plan[]=[[53.29,18.3],[56,18.2],[57.5,17.8],[58.7,17.05],
    [59.45,15.92],[60.12,14.4],[64.2,2.6],[70.55,2.6]]
  for(let i=1;i<curve.length;i++){
    const [v,y]=curve[i-1],[w,h]=curve[i]
    const high=(z:number)=>23.31+2*(z-53.29)/(70.55-53.29)
    m.quad([edge,y,v],[edge,h,w],[edge,high(w),w],[edge,high(v),v],pearl)
  }
  if(detail)for(let i=0;i<32;i++){
    const v=20+i*1.52
    const h=v<53.29?19.62+(v-19.51)*3.69/33.78:23.31+(v-53.29)*2/17.26
    const u=v<53.29?x+.016*side:edge+.016*side
    m.quad([u,18.3,v],[u,18.3,v+.023],[u,h-.021,v+.435],[u,h-.021,v+.412],0xb0bec3)
  }
}

function panorama({metal:m,glass:g,lights:l,detail}:Shell,side:number){
  // The central view over the gulf is concave in plan. Both halves share
  // a centre and meet the straight glass of the outer wings.
  const end:Point=[48.54*side,19.2,132.06]
  const line=arch.map(([, , [u,y,v]]):Point=>[u*side,y,v])
  line.push(end)
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    const p=(t:number,y:number,d=0):Point=>[a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t+d]
    const top=(t:number)=>a[1]+(b[1]-a[1])*t
    const n=i===4?16:2
    for(let j=0;j<n;j++){
      const s=j/n,t=(j+1)/n
      g.quad(p(s,13.07),p(t,13.07),p(t,top(t)-.64),p(s,top(s)-.64),j%3===0?green:blue)
      if(detail||j%2===0)m.beam(p(s,12.97),p(s,top(s)-.56),.108,.125,frame)
    }
    m.quad(p(0,11.59),p(1,11.59),p(1,13.07),p(0,13.07),aluminium)
    m.quad(p(0,a[1]-.64),p(1,b[1]-.64),b,a,pearl)
    for(const y of [14.1,17.5])m.quad(p(0,y,.031),p(1,y,.031),p(1,y+.072,.031),p(0,y+.072,.031),frame)
    l.quad(p(0,13.02,.04),p(1,13.02,.04),p(1,13.13,.04),p(0,13.13,.04),light)
    triangle(m,[0,11.59,70.55],p(0,11.59),p(1,11.59),0xa4a8a6)
  }
}

function wing({metal:m,glass:g,lights:l,detail}:Shell,side:number){
  const start:Point=[15*side,25.31,70.55],end:Point=[48.7*side,19.27,103.3]
  const back:Point=[48.54*side,19.2,132.06]
  const rear:Point=[13.7*side,25.31,118]
  m.quad(start,end,back,rear,aluminium)
  const p=(t:number,y:number,offset=0):Point=>[
    side*(15+33.7*t+.697*offset),y,70.55+32.75*t-.717*offset]
  const top=(t:number)=>25.31-6.04*t
  const sill=(t:number)=>13.04+.29*t
  const head=(t:number)=>17.38-.2*t
  // Angled glass, folded apron and broad aluminium brow.
  m.quad(p(0,11.59),p(1,11.59),p(1,sill(1)),p(0,sill(0)),aluminium)
  for(let i=0;i<24;i++){
    const a=i/24,b=(i+1)/24
    g.quad(p(a,sill(a)),p(b,sill(b)),p(b,head(b),.75),p(a,head(a),.75),i%4?blue:green)
    if(detail||i%2===0)m.beam(p(a,sill(a)),p(a,head(a),.78),.094,.12,steel)
  }
  m.quad(p(0,head(0),.75),p(1,head(1),.75),end,start,pearl)
  l.quad(p(0,13,.04),p(1,13.29,.04),p(1,13.4,.04),p(0,13.11,.04),light)
  // Ribbons projected on the tapered plane. A tiny outward stand-off keeps
  // the louvre slits above its surface at the long tram approach distance.
  const fin=(t:number,f:number)=>p(t,head(t)+(top(t)-head(t))*f,.83-.75*f)
  for(let j=0;j<5;j++){
    const y=.16+j*.114,t=.16+.016*j
    m.quad(fin(t,y),fin(.91-j*.065,y+.021),fin(.9-j*.065,y+.054),fin(t+.035,y+.043),steel)
    triangle(m,fin(t-.043,y+.014),fin(t,y),fin(t+.035,y+.043),frame)
  }
  // Silver haunch at the inner corner. The edge eases out over the glass.
  const curve:Plan[]=[[.0,2.6],[.043,2.6],[.104,14.5],[.118,15.85],[.14,16.75],[.166,17.18],[.2,17.31]]
  for(let j=1;j<curve.length;j++){
    const [t,y]=curve[j-1],[u,h]=curve[j]
    const offset=(v:number)=>.08+.75*Math.max(0,(v-13)/4.2)
    m.quad(p(t,y,offset(y)),p(u,h,offset(h)),p(u,head(u),.864),p(t,head(t),.864),pearl)
  }
  // Close the folded corners above and below the projecting window.
  const edge=15.078*side
  m.quad([edge,2.6,70.55],p(0,2.6,.08),p(0,head(0),.864),[edge,head(0),70.55],pearl)
  m.quad([edge,head(0),70.55],p(0,head(0),.864),start,[edge,25.31,70.55],pearl)
  triangle(m,end,p(1,head(1),.75),p(1,11.59),frame)
  // Radial soffit fan meets the one beneath the panorama elevation.
  const centre:Point=[0,11.59,70.55]
  triangle(m,centre,p(0,11.59),p(1,11.59),0xa4a8a6)
  triangle(m,centre,p(1,11.59),[back[0],11.59,back[2]],0xa4a8a6)
  m.quad(p(1,11.59),end,back,[back[0],11.59,back[2]],frame)
  panel(m,[15*side,70.55],[0,115.4],2.55,11.59,0x939fa1)
  if(detail){
    for(let j=0;j<4;j++)for(let i=0;i<3;i++){
      const u=side*(21.6+j*7.1),v=83+j*7.5+i*7.2
      l.quad([u-.13,11.55,v],[u+.13,11.55,v],[u+.13,11.55,v+1],[u-.13,11.55,v+1],light)
    }
  }
}

export function hall(b:Shell){
  for(const side of [-1,1]){
    crown(b,side)
    panorama(b,side)
    wing(b,side)
  }
  for(const [x,z] of blades){
    box(b.metal,x,z,.64,3.5,2.52,11.59,0xc0c5bf)
    if(b.detail){
      box(b.metal,x,z,.95,3.74,11.14,11.58,aluminium)
      box(b.metal,x,z,.82,3.68,2.48,3.72,steel)
    }
  }
}
