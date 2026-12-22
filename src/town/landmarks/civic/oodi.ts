import type {Point} from '../../../render/mesh.js'
import {civic,edge,type Fabric,type Plan} from './fabric.js'

// Along the railway from north to south, positive Z toward Kansalaistori.
// The surveyed ground line and projecting balcony have very different plans.
const frontage:Plan[]=[[-75,15.95],[-41.8,14.6],[-25.3,13.3],[-8.8,9.2],[-6.5,12.3],
  [-3.1,14.2],[2.9,14.3],[7.1,12.3],[8.8,9.2],[15.9,9.1],[34.8,10.3],[75,15.95]]
const outline:Plan[]=[...frontage,[54,-15.95],[-75,-15.95]]
const timber=[0xd69a57,0xe6b16c,0xe0a362,0xe7b372,0xd8a05d,0xe9b16b,0xdaa360]
const reflection=[0x638497,0x6f94a4,0x94b0bc,0x769cae,0x6c90a6]
function roof(x:number){
  return 25.45+.91*Math.cos((x-2)*.084)+.48*Math.sin(x*.041)
}
function west(x:number){
  return Math.min(15.95+(x+75)*.155,15.95+(75-x)*.251,29.88)
}
function arch(x:number){
  return 3.75+11.85*Math.max(0,1-((x+1)/62)**2)
}
function joinery(shell:Fabric,lit:Fabric,detail:boolean){
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length]
    const {length,p,panel}=edge(a,b)
    const square=i<frontage.length-1,entrance=square&&i>=3&&i<=7
    const n=Math.ceil(length/(square?(detail ? .95 : 1.75):(detail ? 2.16 : 3.85)))
    for(let j=0;j<n;j++){
      const l=j*length/n,r=(j+1)*length/n
      const x=p((l+r)/2,0)[0],low=Math.max(arch(x),arch(p(l,0)[0]),arch(p(r,0)[0]))
      const glow=entrance||((j+i)%7<2)
      const bottom=square?low:9.6
      const hue=timber[(j*3+i)%timber.length]
      if(bottom>4){
        if(square){
          const at=(d:number)=>arch(p(d,0)[0])
          const front=glow?lit:shell
          front.quad(p(l,2.4),p(r,2.4),p(r,at(r)),p(l,at(l)),glow?0x596e76:0x374e5a)
          if(bottom>8.5){
            panel(shell,l+.11,r-.11,6.65,7.22,j%3===0?0x42565b:0x607786,-.045)
            if(detail)panel(lit,l+.19,r-.15,6.68,6.79,0xdbbc80,-.065)
          }
        }else panel(glow?lit:shell,l,r,2.4,bottom+.01,glow?0x354956:0x233640)
        panel(shell,l,l+.085,3.54,square?arch(p(l,0)[0]):bottom,0x101f25,-.052)
        if(bottom>8)panel(shell,l,r,7.27,7.41,0x1e2c34,-.063)
        if(entrance){
          panel(shell,l+.11,r-.11,3.65,6.9,0x162632,-.095)
          panel(lit,l+.24,r-.24,3.94,6.75,0x597382,-.13)
          panel(shell,l+.21,r-.21,5.12,5.23,0xd7d3b6,-.15)
        }
      }
      if(square){
        // Vertical end grain at the foot of the arch.
        if(low<=4)panel(shell,l,r,2.4,low+.02,hue)
      }else{
        panel(shell,l,r,9.6,11.44,hue)
        panel(shell,l,r,11.44,12.5,0x775132)
        panel(shell,l,r,12.5,17.92,hue)
        if(detail)for(let k=0;k<5;k++){
          const s=l+(r-l)*k/5
          panel(shell,s,s+.057,9.6,17.92,0xb67f48,-.043)
        }
      }
    }
  }
}

function library(shell:Fabric,lit:Fabric,detail:boolean){
  joinery(shell,lit,detail)
  // Brushed-steel jambs and a lit horizontal transom above the revolving doors.
  shell.block(-3.3,3.2,14.31,14.85,7.22,7.49,0x869395)
  lit.rect(-3.14,3.04,7.28,7.41,14.88,0xe6d5aa)
  for(let i=0;i<frontage.length-1;i++){
    const [a,u]=frontage[i],[b,v]=frontage[i+1]
    const count=Math.ceil((b-a)/(detail?.62:1.55))
    const section=(j:number)=>{
      const x=a+(b-a)*j/count,q=u+(v-u)*j/count
      const y=arch(x),z=west(x)
      const ridge=17.92-2.22*Math.exp(-(((x+2)/35)**2))
      const inner:Point=[x,y,q],outer:Point=[x,ridge,z]
      const lower:Point=[x,y*.62+ridge*.38,q+(z-q)*.67]
      const upper:Point=[x,y*.55+ridge*.45,q+(z-q)*.72]
      return {inner,lower,upper,outer,lip:[x,18.05,z] as Point,back:[x,18.05,q] as Point}
    }
    for(let j=0;j<count;j++){
      const l=section(j),r=section(j+1),t=timber[(j+3*i)%timber.length]
      shell.quad(l.inner,r.inner,r.lower,l.lower,j%3===0?0xb87e43:0xbf894f)
      shell.quad(l.lower,r.lower,r.upper,l.upper,0x93643c)
      shell.quad(l.upper,r.upper,r.outer,l.outer,t)
      shell.quad(l.outer,r.outer,r.lip,l.lip,0xd0904a)
      if(l.lip[0]===-75)shell.triangle(l.lip,r.lip,r.back,0x987b62)
      else if(r.lip[0]===75)shell.triangle(l.lip,r.lip,l.back,0x987b62)
      else shell.quad(l.lip,r.lip,r.back,l.back,0x987b62)
      if(detail&&j%2===0&&Math.abs(l.outer[0])<73)
        shell.quad([l.upper[0],l.upper[1]-.026,l.upper[2]+.025],[l.outer[0],l.outer[1]-.026,l.outer[2]+.025],
          [l.outer[0]+.041,l.outer[1]-.026,l.outer[2]+.025],[l.upper[0]+.041,l.upper[1]-.026,l.upper[2]+.025],0xab6c38)
    }
  }
  shell.cap(outline,17.92,0xb78247)
  // An uninterrupted glass reading room behind the west terrace. The white
  // ceramic frit gets denser up the panes and meets a gently rolling cornice.
  function panes(a:Plan,b:Plan){
    const {p,length}=edge(a,b)
    const n=Math.ceil(length/(detail?1.86:3.5))
    const at=(k:number,t:number,d=0)=>{
      const s=k*length/n,x=p(s,0)[0]
      return p(s,17.92+(roof(x)-17.92)*t,d)
    }
    for(let j=0;j<n;j++){
      const sky=reflection[(j+Math.floor(j/7))%5]
      const band=(m:Fabric,bottom:number,top:number,c:number)=>{
        m.quad(at(j,bottom),at(j+1,bottom),at(j+1,top),at(j,top),c)
      }
      band(j%4===0?shell:lit,0,.37,sky)
      band(lit,.37,.73,j%5===1?0xa9c3cf:0xb8ced9)
      band(shell,.73,1,0xdbe7e9)
      shell.quad(at(j,0,-.045),at(j+.035,0,-.045),at(j+.035,1,-.045),at(j,1,-.045),0xd6e0e0)
    }
  }
  const ridge=[-75,-41.8,-25.3,-8.8,8.8,15.9,34.8,54,75]
  for(let k=0;k<ridge.length-1;k++){
    const a=ridge[k],b=ridge[k+1],n=Math.ceil((b-a)/3)
    const east=(x:number)=>Math.max(-15.95,15.95+(x-75)*31.9/21)
    for(let j=0;j<n;j++){
      const x=a+(b-a)*j/n,u=a+(b-a)*(j+1)/n
      if(u===75)shell.triangle([x,roof(x),east(x)],[u,roof(u),15.95],[x,roof(x),15.95],0xe8edeb)
      else shell.quad([x,roof(x),east(x)],[u,roof(u),east(u)],[u,roof(u),15.95],[x,roof(x),15.95],0xe8edeb)
    }
    panes([a,15.95],[b,15.95])
    panes([b,east(b)],[a,east(a)])
  }
  panes([-75,-15.95],[-75,15.95])
  for(const [a,b] of [[-75,14.8],[14.8,20.5],[20.5,75]]){
    const {length,p,panel}=edge([a,west(a)],[b,west(b)])
    panel(shell,0,length,18.05,19.24,0x91abb6)
    shell.beam(p(0,19.26),p(length,19.26),.11,.095,0xf5f2e7)
    for(let m=0;m<length;m+=2.9)panel(shell,m,m+.065,18.05,19.28,0xdde8e8,-.028)
  }
}

export function createOodi(quality=1){
  return civic('Oodi',-437.47,-424.56,.049698,.998764,quality,library)
}
