import {Batch,xyz,type LinePose,type Point} from '../../../render/mesh.js'

const leaf=[0x527039,0x607d3e,0x779243,0x50724b,0x668346]
const petals=[0xf197ab,0xbc456e,0xf5c951,0xf4eee2,0xa67aca,0xe66647,0x843d67]
const highlight=[0xffcada,0xed6089,0xffed86,0xfff9ea,0xd7b5ee,0xff9a73,0xce5584]
const green=[0x79934e,0xa4ad59,0x91aa52,0x94a869]
const tau=Math.PI*2

// One shared tip and a jagged perimeter. The tip of each stem is also the
// centre of its bloom so the outside flowers stay attached on the slopes.
function rosette(m:Batch,x:number,y:number,z:number,r:number,h:number,n:number,
  phase:number,bottom:number,top:number,stem?:Point){
  const base=m.p.length/3
  m.vertex([x,y+h,z],top)
  for(let i=0;i<n;i++){
    const a=phase+tau*i/n, d=r*(i%2?.76:1)
    m.vertex([x+Math.cos(a)*d,y+Math.sin(3*a)*h*.18,z+Math.sin(a)*d],bottom)
    m.i.push(base,base+1+(i+1)%n,base+1+i)
  }
  if(stem){
    const [u,v,w]=stem,j=m.p.length/3,dx=.028*Math.cos(phase),dz=.028*Math.sin(phase)
    m.vertex([u-dx,v,w-dz],0x526838)
    m.vertex([u+dx,v,w+dz],0x587441)
    m.i.push(j,j+1,base)
  }
}

// Repeatable variations without per-frame randomness or new textures.
function variation(x:number,z:number){
  const a=Math.sin(x*47.54+z*61.5)*10343.31
  return a-Math.floor(a)
}

export function lawn(m:Batch,[x,y,z]:Point){
  const f=variation(x,z), n=m.p.length/3
  for(let i=0;i<4;i++){
    const a=f*tau+i*2.39,c=Math.cos(a),s=Math.sin(a)
    const j=n+i*3
    m.vertex([x-c*.09,y-.044,z-s*.09],0x526838)
    m.vertex([x+c*.116,y-.044,z+s*.116],0x677d43)
    m.vertex([x-s*.18,y+.068+f*.102,z+c*.18],green[i])
    m.i.push(j,j+1,j+2)
  }
}

export function flowers(m:Batch,[x,y,z]:Point,near:boolean){
  const f=variation(x,z), a=f*tau
  // Alternating ribbons, pierced by a high burgundy and gold centre.
  const dx=x-360.7,dz=z+1570.7
  const d=Math.hypot(dx+dz*.23,dz*.91)
  const wave=d+.9*Math.sin(dx*.67+dz*.27)+.48*Math.sin(dz*.95)+.47*f
  const row=wave<2.65?6:wave<3.6?2:wave<5.4?0:wave<6.45?3:wave<8?4:wave<9.5?1:5
  const h=.46+.22*f+.24*Math.max(0,1-d*.105)
  rosette(m,x,y-.097,z,near?.49:.73,h,near?7:5,a,0x384f29,leaf[Math.floor(f*5)])
  // Three or four massed flowers at different heights per near cluster.
  const count=near?(f<.45?3:4):1
  for(let i=0;i<count;i++){
    const angle=a+i*2.4,r=i?.198+.06*f:0
    const u=x+Math.cos(angle)*r,v=z+Math.sin(angle)*r
    const top=y+h-r*.79+.06*Math.cos(i+a)
    const colour=i===2&&f>.74?3:row
    const size=near?.094+f*.049:.26
    rosette(m,u,top+.018,v,size,-.045,near?6:4,angle,petals[colour],highlight[colour],
      [x,y+.16,z])
  }
}

export function shrub(m:Batch,[x,y,z]:Point,near:boolean){
  const f=variation(x,z), h=.55+f*.39
  rosette(m,x,y-.08,z,.74,h,8,f*6,0x344c31,leaf[Math.floor(f*5)])
  if(!near)return
  for(let i=0;i<6;i++){
    const a=i*2.4+f*6,r=i?.36:.02
    const u=x+r*Math.cos(a),v=z+r*Math.sin(a)
    rosette(m,u,y+h*(.6-.81*r),v,.39,.39,6,a,0x3f6344,green[i%4])
    if(i%2)rosette(m,u,y+h*(.6-.81*r)+.389,v,.09,-.05,5,a,0xc6737e,0xffedd7)
  }
}

export function trough(m:Batch,p:LinePose,near:boolean){
  for(let i=0;i<11;i++){
    const f=variation(p.x+i,p.z-i),along=(i-5)*.24
    const [x,y,z]=xyz(p,-.27+.23*Math.sin(i*2.4),.563,along)
    const h=.26+f*.35
    rosette(m,x,y,z,.39,h,near?8:5,i,0x334d32,leaf[i%5])
    if(!near)continue
    for(let j=0;j<3;j++){
      const a=i*1.72+j*2.42
      const u=x+.13*Math.cos(a),v=z+.13*Math.sin(a),dy=y+h-.13
      const tip:Point=[u+.08*Math.sin(a),dy+.12+f*.16,v+.08*Math.cos(a)]
      const start=m.p.length/3
      m.vertex([u-.035,dy-.14,v],0x375934)
      m.vertex([u+.035,dy-.14,v],0x51683b)
      m.vertex(tip,green[j])
      m.i.push(start,start+1,start+2)
      rosette(m,tip[0],tip[1]-.041,tip[2],.067,.084,5,a,petals[(i+j)%6],highlight[(i+j)%6])
    }
  }
}
