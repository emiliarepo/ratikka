import type {Point} from '../../../render/mesh.js'
import {civic,edge,type Fabric,type Plan} from './fabric.js'

const brick=0xb16b58,red=0x9d5949,stone=0xc5b6a1,copper=0x5c8876,slate=0x426858
function cross(shell:Fabric,x:number,y:number,z:number,r:number){
  shell.beam([x,y-r*1.7,z],[x,y+r,z],.17*r,.17*r,0xf5ebd7)
  shell.beam([x-r*.79,y,z],[x+r*.79,y,z],.16*r,.16*r,0xf5ebd7)
}

function bellTower(shell:Fabric,lit:Fabric,detail:boolean){
  const ring:Plan[]=[[3.3,-17.5],[10.96,-17.5],[10.96,-9.86],[3.3,-9.86]]
  for(let i=0;i<4;i++){
    const {length:w,p,panel}=edge(ring[i],ring[(i+1)%4])
    panel(shell,0,w,16.9,66.94,i%2?red:brick)
    for(const y of [33.45,39.16,44.86,50.57,56.26,65.94]){
      panel(shell,0,w,y-.16,y,0x844b3b,.043)
      if(detail)for(let k=.47;k<w;k+=1.38)panel(shell,k,k+.21,y+.21,y+.46,0x6d4035,.043)
    }
    for(let k=0;k<5;k++){
      const l=.83+1.32*k
      panel(shell,l,l+.65,56.91,65.22,0x63382e,.064)
      panel(lit,l+.11,l+.53,57.02,65.03,0x6c9484,.084)
      for(let j=0;j<(detail?13:6);j++){
        const y=57.37+j*(detail?.601:1.28)
        panel(shell,l+.11,l+.53,y,y+.116,0x385b56,.112)
      }
    }
    const at=(k:number,r:number,d=.125)=>p(w/2+r*Math.sin(k*Math.PI/6),53.48+r*Math.cos(k*Math.PI/6),d)
    for(let j=0;j<12;j++){
      shell.triangle(p(w/2,53.48,.088),at(j,1.15,.088),at(j+1,1.15,.088),0x6f4538)
      shell.beam(at(j,.82),at(j,1.09),.109,.115,0xfbe2b5)
    }
    for(const [k,r] of [[10,.71],[2,.94]])shell.beam(at(k,0,.2),at(k,r,.2),.093,.1,0xe9cc94)
  }
  shell.block(2.94,11.31,-17.86,-9.5,66.73,67.16,0x774632)
  shell.block(2.78,11.47,-18,-9.36,67.16,67.39,slate)
  for(let j=0;j<4;j++){
    const e=(k:number):Point=>[ring[k][0],67.4,ring[k][1]]
    shell.triangle(e(j),e((j+1)%4),[7.12,68.12,-13.68],copper)
  }
  shell.post([7.12,68.04,-13.7],.52,1.07,0xe6cf97,.1)
  cross(shell,7.12,70.99,-13.7,1.42)
}

function church(shell:Fabric,lit:Fabric,detail:boolean){
  // Nave, lower aisle, parish wings and the projecting chancel.
  shell.block(11.4,28,-17.1,23.5,16.6,35.9,brick)
  shell.block(9.58,11.4,-9.9,23.43,17.1,31.72,red)
  shell.block(13.45,24.87,-23.48,-17.1,16.7,33.8,red)
  shell.roof(11.2,28.22,-17.62,23.85,35.88,41.01,0,copper,brick)
  shell.roof(13.17,25.15,-23.64,-17.13,33.76,37.18,0,slate,red)
  shell.quad([9.34,31.91,-9.94],[11.4,33.08,-9.94],[11.4,33.08,23.6],[9.34,31.91,23.6],slate)
  shell.triangle([9.58,31.71,23.43],[11.41,33.08,23.43],[11.41,31.71,23.43],red)
  if(detail)for(let j=-16;j<=23;j+=1.69){
    for(const x of [11.2,28.22])shell.beam([x,35.917,j],[19.7,41.05,j],.048,.042,slate)
  }
  for(const z of [-12.4,-6.25,-.1,6.05,12.2,18.35]){
    shell.block(28,28.4,z-2.67,z-2.27,18,35.86,red)
    const {p,panel}=edge([28,z-1.6],[28,z+1.6])
    panel(shell,0,3.2,22.94,32.56,0x754133,.05)
    panel(lit,.21,2.99,23.11,32.39,0x475259,.095)
    for(const x of [1.01,1.6,2.19])panel(shell,x-.055,x+.055,23.14,32.42,0x846b51,.14)
    for(let y=24.2;y<32;y+=1.5)panel(shell,.15,3.1,y,y+.085,0x896453,.15)
    shell.beam(p(-.16,22.94,.11),p(3.36,22.94,.11),.34,.2,stone)
  }
  for(let j=0;j<9;j++){
    const x=12.19+j*1.89
    shell.rect(x-.15,x+.15,34.68,35.83+Math.min(j,8-j)*.51,23.92,0x8e4732)
  }
  shell.rect(18.86,20.54,24.58,34.16,23.56,0x8a4431)
  lit.rect(19.15,20.25,24.79,34.03,23.59,0x364950)
  shell.rect(19.64,19.76,25,34.06,23.63,0x83624c)
  for(const x of [16.27,22.21])shell.block(x,x+.91,23.49,25.64,19.17,25.3,stone)
  shell.block(16.26,23.13,23.52,25.65,23.71,25.2,stone)
  shell.roof(16.15,23.24,23.49,25.85,25.17,26.96,0,slate,stone)
  shell.rect(17.46,21.94,19.16,23.72,23.55,0x513527)
  for(let j=0;j<12;j++){
    const at=(k:number):Point=>[19.7+2.32*Math.cos(k*Math.PI/12),23.67+2.28*Math.sin(k*Math.PI/12),25.7]
    shell.triangle([19.7,23.67,25.7],at(j),at(j+1),0x604c3e)
  }
  for(const x of [18.1,19.18,20.26,21.34])shell.rect(x-.41,x+.41,19.54,23.6,23.61,0x976439)
  for(let j=0;j<3;j++)shell.block(16,23.4,23.58,26.29-j*.32,18.7,19.27+.143*j,0x8e8883)
  cross(shell,19.7,38.09,23.99,.85)
  cross(shell,19.7,38.13,-17.8,.82)
  for(const z of [-17.72,-23.74]){
    const x=z<-20?19.16:19.7,y=z<-20?33.6:35.76
    shell.rect(x-4.9,x+4.9,y-.24,y,z,0x854234)
    for(let i=-5;i<=5;i++){
      const l=x+i*.73
      shell.rect(l-.135,l+.135,y+.13,y+.48+.21*(5-Math.abs(i)),z,0x854234)
    }
  }
  for(const x of [14.2,17.1,20,22.9]){
    shell.rect(x,x+1.23,26.1,30.88,-23.52,0x783c31)
    lit.rect(x+.13,x+1.1,26.26,30.71,-23.55,0x534945)
    shell.rect(x-.12,x+1.35,25.89,26.12,-23.58,stone)
  }
  shell.block(-27.94,10.8,-15.95,-3.84,16.62,28.44,red)
  shell.block(-27.96,-16.37,-3.84,20.9,17.35,28.44,red)
  shell.roof(-28.19,-16.11,-16.2,21.26,28.39,31.7,5.78,copper)
  shell.quad([-22,31.71,-9.91],[9.35,31.71,-9.91],[9.35,28.4,-3.53],[-16.1,28.4,-3.53],slate)
  shell.quad([-22,31.71,-9.91],[9.35,31.71,-9.91],[9.35,28.4,-16.3],[-16.1,28.4,-16.3],copper)
  for(let j=-26;j<7;j+=3.62)for(const y of [20.52,24.23]){
    shell.rect(j,j+1.83,y,y+2.2,-16.01,stone)
    lit.rect(j+.13,j+1.7,y+.1,y+2.06,-16.06,0x4c5d5f)
  }
  for(let j=-13;j<20;j+=3.8)for(const y of [21.05,24.59]){
    const {panel}=edge([-27.96,j],[-27.96,j+2])
    panel(shell,0,2,y,y+2,stone,-.054)
    panel(lit,.13,1.87,y+.13,y+1.84,0x516573,-.096)
  }
  bellTower(shell,lit,detail)
}

export function createPaavali(quality=1){
  return civic('Paavalinkirkko',775.56,-3073.43,.731517,.681823,quality,church)
}
