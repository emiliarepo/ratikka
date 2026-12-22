import {type Face,type Workshop,iron,granite,limestone,plaster,zinc,shade,honey,clay,frame,pale} from './craft.js'
import {shed} from './roof.js'

export function gallery(f:Face,u:number,width:number,low:number,high:number,depth:number,n:number){
  const w=f.w,front=f.sub(u-width/2,u+width/2,depth)
  f.box(u,width,low,low+.95,-.01,depth,plaster)
  f.box(u,width+.06,low+.93,low+1,-.01,depth+.025,honey)
  f.panel(u,width,low+1,high,.03,shade)
  f.box(u,width+.15,high-.1,high,-.03,depth+.09,iron)
  for(let i=0;i<n;i++){
    const x=.25+(width-.5)*i/(n-1)
    const p=(y:number)=>front.p(x,y,-.19)
    for(let k=-2;k<=2;k++){
      const a=k*.52
      const centre=front.p(x+.2*Math.sin(a),low+1.49,-.19+.2*Math.cos(a))
      w.stone.post(centre,.042,.074,0xb5a892,.055,6)
    }
    w.stone.post(p(low+1),.213,high-low-1.08,limestone,.163,10)
    for(const dy of [1.13,1.25,1.32])w.stone.post(p(low+dy),.218,.04,granite,.215,10)
    if(low>13){
      front.box(x,.4,low-.31,low,-depth,-.03,granite)
      front.bar(front.p(x,low-.26,-.12),front.p(x,low-.56,-depth),.25,granite)
      for(let k=-2;k<=2;k++)front.panel(x+k*.063,.022,low-.28,low,-.023,shade)
    }
  }
}

function name(f:Face,u:number,y:number,d:number,number=false){
  const glyphs=number?['012543678','54301258']:['2103678 34','17','63012534 48','6031258 35']
  // Small brass inlays on a 3 by 3 grid.
  glyphs.forEach((g,i)=>{
    const x=u+(i-(glyphs.length-1)/2)*.34
    const p=(n:string)=>f.p(x+(+n%3-1)*.112,y+(1-Math.floor(+n/3))*.179,d)
    for(let k=1;k<g.length;k++)if(g[k]!==' '&&g[k-1]!==' ')f.bar(p(g[k-1]),p(g[k]),.037,0xe8c277)
  })
}

function plaque(f:Face,u:number,y:number,width:number,height:number,d:number){
  f.box(u,width+.09,y-.05,y+height+.05,d-.07,d,iron)
  f.panel(u,width,y,y+height,d+.012,0xeee7d6)
  f.panel(u,width*.72,y+height*.78,y+height*.86,d+.024,0x378280)
  for(let i=0;i<5;i++){
    const b=y+height*(.18+i*.102)
    f.panel(u,width*(i%2?.54:.73),b,b+.021,d+.024,0x706661)
  }
}

export function entrance(f:Face){
  const w=f.w,u=f.length/2,threshold=10.36
  // Pointed granite surround with a second, recessed oak arch.
  for(const s of [-1,1]){
    f.box(u+1.48*s,1.22,9.25,11.44,-.02,.29,granite)
    for(let i=0;i<7;i++){
      const p=(j:number,outer:boolean,d:number)=>{
        const t=j/7
        return f.p(u+s*(outer?2.09:.87)*(1-t**1.26),11.44+(outer?2.85:1.04)*t,d)
      }
      w.stone.quad(p(i,false,.29),p(i,true,.29),p(i+1,true,.29),p(i+1,false,.29),[0x978985,0x847978,0xa0928b][i%3])
      for(const outer of [true,false])w.stone.quad(p(i,outer,.29),p(i,outer,0),p(i+1,outer,0),p(i+1,outer,.29),shade)
      w.tri(f.p(u,11.44,.08),p(i,false,.08),p(i+1,false,.08),0x583627)
    }
  }
  f.panel(u,1.74,threshold,11.44,.13,0x683923)
  for(const s of [-1,1]){
    const x=u+s*.413
    f.panel(x,.736,threshold+.09,11.42,.14,0x9b552c)
    f.panel(x,.62,threshold+.7,11.4,.15,0x364043,w.glass)
    f.panel(x,.58,threshold+.13,threshold+.49,.16,0x7d4024)
    for(const h of [10.9,10.98])f.panel(x,.79,h,h+.04,.18,iron)
    f.box(u+s*.115,.045,10.85,11.125,.18,.24,0xc79955)
  }
  for(let i=-3;i<=3;i++){
    const x=u+i*.208,h=12.4-Math.abs(i)*.232
    f.panel(x,.159,11.46,h,.1,0x617675,w.glass)
    f.panel(x,.031,11.06,11.4,.17,0xc28046)
  }
  for(const h of [11.08,11.67,11.9])f.panel(u,h>11.8?.71:1.48,h,h+.031,.19,0x995431)
  name(f,u,12.79,.325,true)
  name(f,u,13.43,.327)
  f.window(u,14.58,1.17,1.47)
  for(let i=0;i<7;i++){
    const d=.51+i*.442,y=threshold-i*.15
    f.box(u,2.38,8.35,y,d-.455,d+.01,granite)
    f.panel(u,2.38,y-.047,y,d+.02,limestone)
  }
  for(const s of [-1,1]){
    const x=u+s*1.04
    for(const d of [.45,1.47,2.89])f.bar(f.p(x,10.38-d*.34,d),f.p(x,11.27-d*.34,d),.043,iron)
    f.bar(f.p(x,11.177,.29),f.p(x,10.21,3.12),.065,iron)
    const bx=u+s*1.43
    f.box(bx,.61,8.3,10.3,2.34,2.95,granite)
    f.box(bx,.7,10.3,10.36,2.29,3.01,shade)
    w.stone.post(f.p(bx,10.36,2.65),.49,.38,limestone,.026,4)
    plaque(f,bx,9.36,.41,.61,2.99)
    const pot=(y:number)=>f.p(bx+.62*s,y,2.94)
    w.stone.post(pot(9.03),.17,.54,0x9c5339,.32,10)
    w.stone.post(pot(9.53),.35,.105,0xc9794b,.33,10)
    w.stone.post(pot(9.63),.35,.34,0x44583b,.22,9)
    w.stone.post(pot(9.97),.22,.19,0x658047,.04,9)
    for(let k=0;k<15;k++){
      const a=k*2.4,r=.26+.095*Math.sin(7*a),h=9.81+.12*Math.sin(5*a)
      const x=bx+.62*s+r*Math.sin(a),z=2.94+r*Math.cos(a)
      w.stone.post(f.p(x,h-.16,z),.106,.26,k%2?0x70834a:0x527042,.026,5)
    }
    w.stone.post(f.p(bx-.48*s,11.13,.44),.075,.26,0xffd18c,.084,8)
    f.panel(bx-.48*s,.16,11.14,11.36,.535,0xffe6aa,w.lamps)
  }
}

const gateA=[-249.52,1325.48] as const,gateB=[-237.58,1324.43] as const
const westA=[-252.74,1329.79] as const,westB=[-244.29,1364.46] as const
const left=[-247.313,1347.813] as const,right=[-246.603,1350.563] as const
// Include the projecting gate, outer tread and planters in walking checks.
export const barriers=[
  [gateA,gateB],[westA,gateA],[westA,left],[right,westB],[left,right],
  [[-245.37,1324.72],[-243.53,1324.56]],
  [[-247.76,1348.17],[-247.17,1350.47]],
  [[-247.79,1347.28],[-247.68,1347.71]],
  [[-246.87,1351.04],[-246.76,1351.48]]
] as const

export function garden(w:Workshop){
  const north=w.face(gateB,gateA),corner=w.face(gateA,westA),west=w.face(westA,left),south=w.face(right,westB)
  for(const [f,h] of [[north,10.68],[corner,10.68],[west,10.01],[south,10.01]] as const){
    f.stonework(8.13,h)
    f.finish(h,h+.115,.157,shade)
    f.box(f.length/2,f.length,h-.23,h+.07,-.29,.018,granite)
    if(f===west||f===south){
      for(let j=0;j<f.length/.24-1;j++){
        const x=(j+.5)*.24
        w.stone.quad(f.p(x-.11,h+.067,.19),f.p(x+.11,h+.067,.19),f.p(x+.11,h+.26,-.1),f.p(x-.11,h+.26,-.1),j%3?siennaTile:clay)
      }
    }
  }
  const u=north.length*.57
  north.box(u,2.33,9,11.71,-.41,.14,granite)
  north.panel(u,1.81,9.01,11.38,.359,0x231e1c)
  for(let i=-7;i<=7;i++)north.panel(u+i*.118,.107,9.01,11.38,.378,i%2?0x44332b:0x523c30)
  north.box(u,1.95,11.31,11.58,-.06,.394,limestone)
  for(const s of [-1,1]){
    const a=north.p(u+1.69*s,10.74,.35),b=north.p(u,13.45,.35)
    w.tri(a,b,north.p(u,10.74,.35),frame)
    w.stone.quad(a,b,north.p(u,13.45,-.75),north.p(u+1.69*s,10.74,-.75),iron)
    north.bar(a,b,.137,zinc)
  }
  for(const x of [-.79,.79]){
    for(const y of [9.78,11.05])north.box(u+x,.38,y,y+.082,.38,.406,iron)
  }
  for(let i=0;i<9;i++){
    const y=11.68+.187*i
    north.panel(u,2*(13.43-y)*.592,y,y+.15,.38,zinc)
  }
  north.box(u+.56,.15,9.99,10.06,.376,.445,0xd7ae58)
  plaque(north,u+3.26,9.46,2.16,.93,.12)
}
const siennaTile=0xb36240

export function eastPorch(f:Face){
  const c=f.length/2
  gallery(f,c,3.6,10.94,13.18,.97,3)
  shed(f,c,4,13.19,1.14,1.7)
  for(const i of [-1,0,1])f.window(c+i*.94,14.95,.49,.79,1,false)
  for(const i of [-1,1])plaque(f,c+i*.95,10.61,1.75,1.08,1.09)
}

// Huvilakuja is open at grade under the upper corridor.
export function bridge(w:Workshop){
  const f=w.face([-216.921,1327.213],[-221.879,1328.114])
  const width=f.length,back=-7.19
  for(const d of [0,back]){
    f.panel(width/2,width,14.51,19.26,d,plaster)
    f.panel(width/2,width,16.3,17.1,d+.025,limestone)
    for(let i=0;i<16;i++){
      const x=width*i/16,r=width*(i+1)/16
      const h=(t:number)=>14.48-.92*(t*2/width-1)**2
      w.stone.quad(f.p(x,h(x),d),f.p(r,h(r),d),f.p(r,14.51,d),f.p(x,14.51,d),plaster)
      if(!d)w.stone.quad(f.p(x,h(x)),f.p(r,h(r)),f.p(r,h(r),back),f.p(x,h(x),back),honey)
    }
  }
  for(let i=0;i<8;i++){
    const u=(i+.5)*width/8
    for(const s of [-1,1])f.bar(f.p(u,16.49,.05),f.p(u+s*.24,16.93,.05),.057,granite)
    f.panel(u,.09,16.36,16.81,.062,pale)
  }
  // Continue the flat roof over the west abutment all the way to the
  // neighbouring gable. The alley itself has no floor or supports here.
  f.box((width+2.32)/2,width+2.62,19.24,19.43,back-.08,.09,zinc)
  for(const d of [0,back])f.panel(width+1.16,2.32,18.55,19.25,d,plaster)
  w.stone.quad(f.p(width+2.32,18.55),f.p(width+2.32,19.25),
    f.p(width+2.32,19.25,back),f.p(width+2.32,18.55,back),plaster)
  const side=w.face([-220.31,1335.18],[-221.879,1328.114])
  side.wall(19.26,11.6)
  side.window(2.3,11.85,1.46,1.94)
  side.window(5.58,15.48,1.58,1.81)
}
