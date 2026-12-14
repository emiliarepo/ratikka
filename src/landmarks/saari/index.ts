import {civic,type Fabric} from '../civic/fabric.js'

export const anchor={x:5832.445,z:-1059.705,radius:325}
const dx=5837.35-5827.54,dz=-1010.36+1109.05
const end=Math.hypot(dx,dz)/2-.08
const frame=0x202933,ochre=0xc29151

// Plain cut lettering, in metres from the middle of the tram-facing wall.
function lettering(lit:Fabric){
  const stroke=(x:number,y:number,r:number,t:number)=>lit.rect(x,r,y,t,.19,0xfff6df)
  const strip=(l:number,r:number,y:number,L:number,R:number,t:number)=>
    lit.quad([l,y,.19],[r,y,.19],[R,t,.19],[L,t,.19],0xfff6df)
  strip(-6,-4,13.6,-5.64,-4,14)
  lit.quad([-6,12.88,.19],[-5.6,12.796,.19],[-5.6,13.6,.19],[-6,13.6,.19],0xfff6df)
  lit.quad([-6,12.55,.19],[-4,12.05,.19],[-4,12.46,.19],[-6,12.88,.19],0xfff6df)
  lit.quad([-4.4,11.3,.19],[-4,11.3,.19],[-4,12.05,.19],[-4.4,12.15,.19],0xfff6df)
  strip(-6,-4.36,10.9,-6,-4,11.3)
  for(const x of [-3.35,-.65]){
    strip(x-.15,x+.27,10.9,x+.79,x+1,14)
    strip(x+1.73,x+2.15,10.9,x+1,x+1.21,14)
    const inset=(y:number)=>.27+.73*(y-10.9)/3.1
    strip(x+inset(12),x+2-inset(12),12,x+inset(12.4),x+2-inset(12.4),12.4)
  }
  stroke(2,10.9,2.4,14)
  stroke(2.4,13.6,4,14)
  stroke(3.6,12.65,4,13.6)
  stroke(2.4,12.25,4,12.65)
  strip(3.62,4.12,10.9,2.8,3.3,12.25)
  stroke(4.85,10.9,5.27,14)
}

function draw(shell:Fabric,lit:Fabric,detail:boolean){
  shell.rect(-end,end,8.48,15.3,.04,0xdedbd0)
  shell.rect(-end,end,5.9,8.48,.065,0x43484d)
  shell.rect(-end,end,15.11,15.32,.08,0xb7b5af)
  for(const [left,right,bays] of [[-48,-32,8],[-29,-10,10],[10,31,11],[34,48,7]]){
    const step=(right-left)/bays
    shell.rect(left,right,8.48,14.55,.07,frame)
    for(let i=0;i<bays;i++){
      const l=left+i*step+.042,r=l+step-.084
      lit.rect(l,r,8.58,10.65,.094,i%3===0?0x405363:0x516575)
      shell.rect(l,r,10.74,11.51,.1,i%4===0?0x9f673e:0xaf7950)
      shell.rect(l,r,11.6,12.04,.1,0x354151)
      lit.rect(l,r,12.12,14.46,.094,i%4===1?0x748e9d:0x637e92)
      if(detail){
        shell.rect(l,r,13.53,13.59,.12,frame)
        shell.rect(l,r,12.49,12.56,.12,0xa2adb3)
        shell.rect(l,r,10.31,10.36,.12,0x909aa0)
      }
    }
  }
  shell.rect(-8,8,8.48,14.8,.09,frame)
  shell.rect(-7.93,-6.82,8.49,14.79,.125,ochre)
  shell.rect(-6.8,7.9,8.49,9.12,.125,0x394554)
  if(detail){
    for(let i=0;i<34;i++){
      const x=6+i*.05
      shell.rect(x,x+.025,9.2,14.74,.135,ochre)
    }
  }
  lettering(lit)
}

export function createSaari(quality:number){
  return civic('Kauppakeskus Saari',anchor.x,anchor.z,dx,dz,quality,draw)
}
