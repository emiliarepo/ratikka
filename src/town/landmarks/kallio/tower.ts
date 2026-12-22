import {ash,cap,cu,dark,joint,pi,seam,sides,trim,type Face,type Stonework} from './masonry.js'
import type {Point} from '../../../render/mesh.js'

function cupola(m:Stonework,z:number,profile:[number,number][],count:number,square=false){
  const at=(i:number,j:number,rib=0):Point=>{
    const a=2*pi*i/count
    const [radius,h]=profile[j]
    const r=(radius+rib)/(square?Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))):1)
    return [r*Math.sin(a),h,z+r*Math.cos(a)]
  }
  for(let i=0;i<count;i++){
    for(let j=1;j<profile.length;j++){
      m.stone.quad(at(i,j-1),at(i+1,j-1),at(i+1,j),at(i,j),[cu,0x568b7d,0x4c8176,0x608f80][i%4])
      m.stone.quad(at(i-.033,j-1),at(i,j-1,.065),at(i,j,.065),at(i-.033,j),seam)
      m.stone.quad(at(i,j-1,.065),at(i+.033,j-1),at(i+.033,j),at(i,j),cap)
    }
  }
}

function belfry(f:Face){
  for(const s of sides)f.wall(s*4.54,39,78.35,2.77)
  f.wall(0,39,54,6.34)
  for(const h of [54,69.65,77.74]){
    f.box(0,h,.024,11.86,1.04,.22,0xaea698)
    f.panel(0,h-.56,.14,11.85,.075,joint)
  }
  for(const x of [-3,-1,1,3]){
    f.box(x,66,.055,.69,24.7,.63,trim)
    for(let i=0;i<23;i++)f.panel(x,54.72+i,.38,.69,.038,0x93867a)
    f.box(x,78.66,.19,.78,1.22,.71,0xab9e91)
    for(let i=0;i<3;i++)f.box(x+(i-1)*.18,78.14,.55,.096,.64,.12,trim)
    f.box(x,79.18,.26,.88,.15,.86,trim)
  }
  for(const x of [-2,0,2]){
    f.panel(x,65.96,-.41,1.37,24.4,dark)
    for(const s of sides)f.box(x+s*.69,66,-.16,.11,24.2,.53,joint)
    for(let i=0;i<19;i++)f.panel(x,55.55+i*.72,-.285,1.29,.12,0x776d67)
    f.box(x,55.2,-.01,1.38,.33,.79,cu)
    f.box(x,61.74,.01,1.36,1.34,.66,ash)
    f.box(x,69.52,.025,1.32,.93,.6,trim)
    // Inverted chevrons and rosettes sit above the deep belfry slots.
    for(let i=0;i<9;i++){
      const y=70.02+i*.68
      for(const s of sides){
        f.kit.stone.quad(f.point(x,y,-.04),f.point(x+s*.64,y+.34,-.04),
          f.point(x+s*.64,y+.87,-.04),f.point(x,y+.52,-.04),ash)
        f.kit.stone.quad(f.point(x,y,-.04),f.point(x+s*.64,y+.34,-.04),
          f.point(x+s*.64,y+.34,-.36),f.point(x,y,-.36),joint)
      }
    }
    for(let i=0;i<8;i++){
      const a=i*pi/4
      f.panel(x+.44*Math.cos(a),76.8+.44*Math.sin(a),.02,.245,.245,0xb7ada1)
    }
    f.box(x,76.8,.025,.42,.42,.45,trim)
  }
  for(let j=-4;j<=4;j++)f.box(j*1.04,79.18,-.84,.62,1.6,.59,ash)
  for(const s of sides)f.box(s*4.75,79.8,-1.06,1.06,2.94,1.31,0xb7ada1)
  const top=f.offset(0,-2.14)
  top.wall(0,80,85.1,7.6)
  top.box(0,85.08,.02,7.88,.18,.37,seam)
  for(let j=-2;j<=2;j++){
    top.panel(j*.72,83.8,.085,.36,1.42,dark)
    top.box(j*.72,83.13,.14,.38,.43,.27,trim)
  }
}

export function tower(m:Stonework){
  const z=-8.7,body=m.face(0,z)
  body.box(0,53.42,0,10.82,49.76,10.82,joint)
  for(let i=0;i<4;i++){
    const f=body.offset(0,0,i*pi/2).offset(0,5.92)
    belfry(f)
    for(const s of sides)f.box(s*5.72,58.45,-.18,.43,39.6,.43,ash)
    if(i===1||i===3){
      f.wall(0,30,39,11.84)
      f.box(0,41.84,.12,11.9,.18,.42,cu)
    }
  }
  body.box(0,79.04,0,9.49,1.9,9.49,dark)
  body.box(0,82.48,0,7.43,5.16,7.43,ash)
  body.box(0,85.14,0,7.98,.2,7.98,cu)
  cupola(m,z,[[3.74,85.18],[3.69,86.2],[3.36,87.4],[2.65,88.6],[1.45,89.41],[.96,89.56]],32,true)
  body.box(0,89.7,0,2.21,.35,2.21,seam)
  m.stone.post([0,89.82,z],1.27,1.07,cu,.75,12)
  body.box(0,92.55,0,.81,3.454,.78,0x364b46)
  body.box(0,92.9,0,2.74,.72,.86,0x354640)
  body.box(0,92.95,.444,2.42,.42,.08,0x637364)
}

export function choir(m:Stonework){
  const f=m.face(),n=14,a=2*pi/n,r=6.14,w=2*r*Math.sin(a/2)
  m.stone.post([0,28.96,0],5.49,16.3,joint,5.49,28)
  for(let i=-4;i<=4;i++){
    const bay=f.offset(0,0,i*a).offset(0,r*Math.cos(a/2))
    bay.wall(0,29,32.2,w)
    bay.box(0,32.25,0,w,.45,.48,trim)
    bay.grid(0,32.45,41.06,w,-.16,true)
    bay.box(0,41.21,0,w,.34,.43,trim)
    bay.wall(0,41.36,44.76,w)
    for(let k=-2;k<=2;k++){
      bay.box(.37*k,43.72,.083,.15,1.5,.15,0xb1a79a)
      bay.box(.37*k,42.84+.24*Math.abs(k),.14,.22,.21,.23,trim)
    }
    const post=bay.point(w/2,31.89,0)
    m.stone.post(post,.43,13.07,trim,.39,12)
    m.stone.post([post[0],44.73,post[2]],.49,.33,0xada396,.43,12)
    bay.box(0,44.96,-.09,w,.25,.51,seam)
    bay.box(0,45.81,-.15,w,1.59,.49,cu)
    bay.box(0,45.94,.13,.64,.64,.22,seam)
    bay.box(0,45.88,.24,.49,.5,.13,cap)
    bay.box(0,46.67,0,w,.22,.57,cap)
  }
  cupola(m,0,[[6.22,46.75],[6.06,48.02],[5.49,49.66],[4.58,50.84],[3.44,51.74],
    [1.95,52.46],[.28,52.74]],40)
  m.stone.post([0,52.7,0],.33,.75,seam,.044,8)
}
