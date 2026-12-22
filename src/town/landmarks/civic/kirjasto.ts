import {civic,type Fabric} from './fabric.js'
import type {Point} from '../../../render/mesh.js'

const brick=0x905043,stone=0xc6ad8c,frame=0xe6d4ad,granite=0x756660,clay=0x9c4337
const x0=-11.2,x1=11.2

function front(shell:Fabric,lit:Fabric,detail:boolean){
  function sash(x:number,b:number,t:number,w:number,z:number,cols:number,rows:number){
    const l=x-w/2,r=x+w/2
    shell.rect(l-.135,r+.135,b-.12,t+.15,z+.035,0x56372e)
    shell.rect(l-.08,r+.08,b-.08,t+.11,z+.06,frame)
    for(let i=0;i<cols;i++){
      const left=l+i*w/cols+.056,right=l+(i+1)*w/cols-.056
      const shade=(i+cols+rows)%3===1
      const pane=shade?shell:lit
      pane.rect(left,right,b,t,z+.082,shade?0x34404a:0x4c5c61)
      if(detail)shell.rect((left+right)/2-.024,(left+right)/2+.024,b,t,z+.1,stone)
    }
    for(let i=1;i<rows;i++){
      const y=b+(t-b)*i/rows
      shell.rect(l,r,y-.04,y+.04,z+.127,stone)
    }
    // The backs of these mouldings meet the wall. Keep only the exposed sides.
    function lip(left:number,right:number,outer:number,low:number,high:number,color:number){
      shell.rect(left,right,low,high,outer,color)
      for(const x of [left,right])shell.quad([x,low,z],[x,low,outer],[x,high,outer],[x,high,z],color)
      for(const y of [low,high])shell.quad([left,y,z],[right,y,z],[right,y,outer],[left,y,outer],color)
    }
    lip(l-.23,r+.23,z+.26,b-.19,b-.057,stone)
    lip(l-.15,r+.15,z+.21,t+.08,t+.24,frame)
  }
  for(const s of [-1,1]){
    const x=s*7.82
    sash(x,21.59,23.05,1.98,13,3,2)
    for(const y of [25.1,29.52])sash(x,y,y+2.35,3.38,13,3,3)
    sash(s*3.23,22.26,23.97,.78,14.95,1,3)
    sash(s*3.23,25.63,32.89,.8,14.95,1,6)
    for(let j=0;j<12;j++){
      const a=s*10.99,y=24.2+j*.84
      shell.rect(a-.2,a+.2,y,y+.39,13.07,stone)
    }
    for(const h of [25.25,26.8,31.25])shell.block(s*3.23-.67,s*3.23+.67,14.98,15.2,h,h+.17,stone)
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.28
    shell.rect(x-.027,x+.027,34.39,35.04,15.105,stone)
  }
  // The tall three-part reading-room window stands on the granite portal.
  sash(0,27,32.98,3.38,14.95,3,5)
  for(const s of [-1,1]){
    shell.block(1.7*s-.2,1.7*s+.2,14.97,15.29,22,27,stone)
    shell.block(1.7*s-.28,1.7*s+.28,14.98,15.36,22,23.53,granite)
  }
  shell.block(-1.54,1.54,14.96,15.21,22.27,26.78,stone)
  shell.rect(-1.21,1.21,22.59,24.38,15.24,0x744429)
  for(let i=0;i<4;i++){
    const x=-1.145+i*.58
    lit.rect(x,x+.51,23.02,24.27,15.29,0x493428)
  }
  for(let k=0;k<4;k++)shell.block(-1.8,1.8,14.99,16.58-k*.33,21.61,22.18+.156*k,0x8c817b)
  const point=(y:number,r:number,j:number,z:number):Point=>[r*Math.cos(j*Math.PI/12),y+r*Math.sin(j*Math.PI/12),z]
  for(let j=0;j<12;j++){
    shell.triangle([0,24.38,15.27],point(24.38,1.21,j,15.27),point(24.38,1.21,j+1,15.27),0x2a2926)
    shell.triangle([0,34.2,15],point(34.2,3.08,j,15),point(34.2,3.08,j+1,15),brick)
    shell.quad(point(34.2,3.02,j,15.05),point(34.2,3.02,j+1,15.05),
      point(34.2,3.25,j+1,15.05),point(34.2,3.25,j,15.05),stone)
    shell.quad(point(34.2,3.23,j,15.06),point(34.2,3.23,j+1,15.06),
      point(34.2,3.23,j+1,12.7),point(34.2,3.23,j,12.7),clay)
  }
  const oval=(r:number,i:number,z:number):Point=>[r*Math.cos(i*Math.PI/8),34.72+.65*r*Math.sin(i*Math.PI/8),z]
  for(let j=0;j<16;j++){
    shell.triangle([0,34.72,15.05],oval(.87,j,15.05),oval(.87,j+1,15.05),0x3f5158)
    shell.quad(oval(.87,j,15.08),oval(.87,j+1,15.08),oval(1.05,j+1,15.08),oval(1.05,j,15.08),stone)
  }
  for(const x of [-.35,0,.35])shell.rect(x-.039,x+.039,34.21,35.22,15.12,frame)
}

function library(shell:Fabric,lit:Fabric,detail:boolean){
  shell.block(x0,x1,-9.6,13,20.68,34.08,brick)
  shell.block(x0-.04,x1+.04,-9.63,13.02,20.5,23.86,granite)
  shell.block(-4.57,4.57,12.99,14.95,20.68,34.28,0x995039)
  shell.block(-4.6,4.6,13.02,14.97,20.53,24.56,granite)
  shell.block(-11.49,11.49,-9.82,13.22,33.78,34.23,0x6a3c2b)
  for(const s of [-1,1]){
    const x=11.3*s
    for(const z of [-7,-2.62,1.93,6.42,10.64])for(const y of [25,29.45]){
      const f=(t:number,l:number,lo:number,hi:number,c:number,m:Fabric)=>{
        m.quad([t,lo,z-l],[t,hi,z-l],[t,hi,z+l],[t,lo,z+l],c)
      }
      f(x,1.35,y-.14,y+2.57,stone,shell)
      f(x+s*.04,1.19,y,y+2.4,0x39464d,lit)
      f(x+s*.075,.058,y,y+2.4,frame,shell)
    }
    shell.block(s*7.23-.61,s*7.23+.61,6.1,7.44,36,39.78,0x954531)
    shell.block(s*7.23-.76,s*7.23+.76,5.99,7.54,39.78,39.99,0x692e25)
  }
  const rim:Point[]=[[-11.53,34.24,-9.9],[11.53,34.24,-9.9],[11.53,34.24,13.3],[-11.53,34.24,13.3]]
  const hip:Point[]=[[-7.3,38.67,-5],[7.1,38.67,-5],[7.1,38.67,8.48],[-7.3,38.67,8.48]]
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    shell.quad(rim[i],rim[j],hip[j],hip[i],i%2?clay:0xb34a30)
    shell.triangle(hip[i],hip[j],[0,39.99,1.55],0x84311d)
  }
  shell.roof(-4.7,4.7,8.88,14.937,34.28,38.13,0,clay)
  shell.triangle([-4.69,34.25,14.92],[0,38.1,14.92],[4.69,34.25,14.92],brick)
  // Reading room apse on the Fleminginkatu side.
  for(let j=0;j<14;j++){
    const P=(i:number,y:number):Point=>[8.75*Math.cos(i*Math.PI/14),y,-9.58-5.3*Math.sin(i*Math.PI/14)]
    shell.quad(P(j,20.8),P(j+1,20.8),P(j+1,30.23),P(j,30.23),0x904635)
    shell.triangle(P(j,30.23),P(j+1,30.23),[0,34.1,-9.58],clay)
    if(j%2){
      const glass=(i:number,y:number):Point=>{const [x,,z]=P(i,y);return [x*1.012,y,z-.063]}
      lit.quad(glass(j,25.15),glass(j+1,25.15),glass(j+1,28.27),glass(j,28.27),0x505c5b)
    }
  }
  front(shell,lit,detail)
}

export function createKirjasto(quality=1){
  return civic('Kallion kirjasto',428.26,-1532.14,.799183,.601087,quality,library)
}
