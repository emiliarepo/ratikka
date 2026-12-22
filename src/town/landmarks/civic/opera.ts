import type {Point} from '../../../render/mesh.js'
import {civic,edge,type Fabric,type Plan} from './fabric.js'

const tile=0xe6e1d7,shade=0xcecdc5,marble=0xefece1,steel=0x627175,dark=0x293d41
const hall:Plan[]=[[-12.4,59.7],[-12.4,-44.1],[-3.9,-44.1],[-3.9,-59.4],[-1.8,-59.4],[-1.8,-62.4],
  [18.4,-62.4],[18.4,-66.7],[29.5,-66.7],[29.5,-27],[28.68,27.7],[29.4,27.7],[29.4,50.8],
  [28.6,50.8],[28.6,55.25],[22.4,55.25],[22.4,54.4],[21,54.4],[21,59.43],[-1.3,59.43],[-1.3,59.7]]
const tower:Plan[]=[[-5.15,-3.3],[-4.5,-7],[-3,-9.7],[-.8,-13.3],[21.4,-13.3],[21.05,15.95],
  [-.52,15.95],[-2.4,14.46],[-4.06,11.06],[-5.15,6.9]]

function theatre(shell:Fabric,lit:Fabric,detail:boolean){
  function mass(ring:Plan[],base:number,top:number,shade:number){
    shell.cap(ring,top,0x899093)
    ring.forEach((start,i)=>{
      const {p,panel,length:w}=edge(start,ring[(i+1)%ring.length])
      panel(shell,0,w,base,top,shade)
      if(w>3)shell.beam(p(0,top),p(w,top),.29,.19,marble)
      if(detail&&w>13){
        for(let l=2.7;l<w;l+=2.7)panel(shell,l,l+.045,base,top,0xb4b6b3,.022)
      }
    })
  }
  function windows(a:Plan,b:Plan,y:number,h:number,n:number,tight=false){
    if(!detail&&n>6)n=Math.round(n*.68)
    const {panel,length:w}=edge(a,b)
    panel(shell,0,w,y-.095,y+h+.095,steel,.047)
    const bay=w/n
    for(let i=0;i<n;i++){
      const l=i*bay,r=l+bay
      const glass=[0x4c6069,0x435f68,0x44606c,0x738a8d,0x8b9b9e][i%5]
      panel(i%4===0?shell:lit,l,r,y,y+h,glass,.064)
      panel(shell,l,l+(tight?.09:.21),y-.09,y+h+.09,marble,.11)
      if(detail&&h>1.86)panel(shell,l,r,y+h*.68,y+h*.68+.071,steel,.086)
    }
  }
  mass(hall,2,24.78,tile)
  mass(tower,24.74,36.59,marble)
  shell.block(-4,20,-11,13,36.51,36.74,0x75797c)
  for(const z of [-8,-2,4,10])for(const x of [3,11]){
    shell.block(x,x+4,z,z+1.47,36.69,36.84,0x959b99)
  }
  for(const z of [-10.2,-4.65,.9,6.45,12]){
    const x=21.4-(z+13.3)*.35/29.25
    const {panel}=edge([x,z],[x-.01,z+.56])
    panel(shell,0,.56,31.72,33.02,0x666456,.039)
  }
  shell.block(-1.38,.05,15.56,16.3,25.48,35.88,shade)
  shell.block(20.37,21.5,15.3,16.2,24.45,35.94,tile)
  // Dressing rooms along the return of the stage, seen across Töölönlahti.
  windows([-12.4,-35.25],[-12.4,-43.27],13.28,1.55,5)
  windows([-12.4,-35.25],[-12.4,-43.27],18.51,1.59,5)
  windows([-3.9,-46.25],[-3.9,-57.81],13.28,1.64,6)
  windows([-3.9,-46.25],[-3.9,-57.81],18.51,1.64,6)
  windows([-12.4,57.59],[-12.4,43.89],13.15,2.4,7)
  windows([-12.4,58.74],[-12.4,42.96],20.84,1.57,9)
  windows([-.88,-62.4],[17.31,-62.4],16.62,1.38,10)
  windows([-.88,-62.4],[17.31,-62.4],21.11,1.38,10)
  shell.block(-12.49,-5.24,-26.1,16.04,24.7,28.46,shade)
  shell.block(-12.55,-4.57,-26.19,16.1,28.41,28.86,marble)
  // Workshops face Helsinginkatu. Set-back band, lintels and tall loading bays.
  shell.block(-11.72,-1.31,59.59,64.22,5.63,17.1,shade)
  shell.block(-4,-1.31,64.19,66.64,6.34,17.22,marble)
  shell.block(18.14,20.94,59.42,62.12,6.3,22.26,tile)
  windows([18,59.43],[.06,59.43],10.3,4.91,8,true)
  windows([17.94,59.43],[.1,59.43],18.2,1.63,10)
  windows([19.76,59.43],[-.95,59.43],22.12,1.65,14,true)
  windows([-4.8,64.22],[-10.99,64.22],11.13,3.54,4)
  windows([-1.55,59.7],[-11.83,59.7],21.96,1.79,7,true)
  for(const x of [1.32,7.17,13.07]){
    shell.rect(x,x+4.3,7.2,11.05,59.67,dark)
    for(let j=0;j<4;j++)lit.rect(x+j*1.03+.16,x+j*1.03+.99,8.52,10.81,59.72,0x42545b)
  }
  for(let j=1;j<9;j++){
    const x=.16+j*1.93
    shell.rect(x,x+.067,10.43,15.2,59.68,0x98a39f)
  }
  windows([-1.66,66.64],[-3.72,66.64],10.75,2.26,2)
  shell.block(.2,17.97,59.5,61.63,11.07,11.46,steel)
  for(const x of [1.15,6.83,12.66,17.1])shell.block(x,x+.22,60.87,61.17,7.05,11.11,steel)
  // West entrance, glazed doors and the curved steel canopy.
  shell.block(29.48,31.12,-64.14,-26.4,6.54,16.84,tile)
  shell.block(28.7,39.82,-26.4,19.5,6.44,17.74,tile)
  shell.block(39.73,41.57,13.23,16.08,7.18,15.23,marble)
  windows([29.47,-60.72],[29.47,-29.4],20.07,1.82,15)
  windows([29.46,-58.72],[29.46,-36.04],17.23,1.41,12)
  windows([31.12,-61.9],[31.12,-32.72],12.09,2.4,14)
  windows([39.82,-23.44],[39.82,11.95],12.21,3.29,18,true)
  windows([29.4,28.31],[29.4,50.65],22.22,1.44,17,true)
  windows([29.4,30.05],[29.4,47.78],18.47,1.42,11)
  const {panel}=edge([29.4,30.55],[29.4,48.55])
  panel(shell,0,18,8.03,16.2,dark,.24)
  for(let j=0;j<6;j++){
    const l=3*j
    panel(lit,l+.24,l+2.86,8.34,11.93,0x304952,.32)
    panel(shell,l+1.46,l+1.57,8.25,12.01,steel,.38)
    panel(lit,l+.17,l+2.86,12.33,16.08,0x61777b,.33)
    if(detail)for(let k=1;k<=4;k++)panel(shell,l+.11,l+2.91,12.46+.72*k,12.55+.72*k,shade,.39)
  }
  for(let i=0;i<=3;i++)shell.block(29.43,30.71,30.28+i*6,30.74+i*6,7.9,17.52,marble)
  const canopy=(j:number,x:number):Point=>[x,11.32+Math.sin(j*Math.PI/12)*1.44,32+j*1.24]
  for(let j=0;j<12;j++){
    shell.quad(canopy(j,29.8),canopy(j+1,29.8),canopy(j+1,35.73),canopy(j,35.73),steel)
    shell.beam(canopy(j,35.73),canopy(j+1,35.73),.16,.22,dark)
  }
  for(const z of [32.15,46.56])shell.post([35.21,7.58,z],.128,3.94,dark)
  // Lake facade. The winter garden turns into a barrel vault above the glazing.
  shell.block(-28.14,-12.21,-35.08,41.73,1.94,17.85,shade)
  shell.block(-38.06,-28.11,-39.8,42.96,2,18.05,marble)
  shell.block(-41.58,-36.07,-35.3,37.22,1.99,13.68,0x455b61)
  shell.block(-29.22,-12.45,-14,14.57,17.5,22.89,tile)
  windows([-12.44,39.8],[-12.44,19.2],19.5,2.38,11)
  windows([-41.58,37.12],[-41.58,-35.26],4.6,8.96,detail?43:23,true)
  for(let k=0;k<4;k++){
    const y=5.38+2.2*k
    shell.beam([-41.73,y,-35.4],[-41.73,y,37.32],.15,.145,0x96a099)
  }
  const arc=(a:number,z:number):Point=>[-37.82-3.93*Math.cos(a*Math.PI/12),13.56+4.46*Math.sin(a*Math.PI/12),z]
  for(let k=0;k<6;k++){
    shell.quad(arc(k,-35.28),arc(k,37.23),arc(k+1,37.23),arc(k+1,-35.28),k<2?0x607d8b:0x9caeb1)
    for(const z of [-35.28,37.23])shell.triangle(arc(k,z),arc(k+1,z),[-37.86,13.55,z],tile)
    if(detail)for(let j=0;j<=16;j++){
      const z=37.23-j*4.53
      shell.beam(arc(k,z),arc(k+1,z),.106,.108,0x5c6e71)
    }
  }
}

export function createOpera(quality=1){
  return civic('Kansallisooppera',-899.83,-1300.45,-.844406,.535704,quality,theatre)
}
