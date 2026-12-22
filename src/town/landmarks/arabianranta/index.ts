import {civic, type Fabric, type Plan} from '../civic/fabric.js'
import type {Point} from '../../../render/mesh.js'

export const factory={x:1670,z:-4250,radius:690}
export const centre={x:1200,z:-3690,radius:420}

const cream=0xd4c4a4,brick=0x9b5039,iron=0x343b40
const panes=[0x516472,0x748589,0x40525c,0x697778]

type Front={
  start:Plan
  end:Plan
  bottom:number
  top:number
  rows:number
  bays:number
  colour:number
}

// Positive depth faces the street. Leave the stock entrances and plinth exposed.
function windows(shell:Fabric,glass:Fabric,detail:boolean,front:Front){
  const {start:[x,z],end:[u,v],bottom,top,rows,bays,colour}=front
  const length=Math.hypot(u-x,v-z),pitch=length/bays,h=(top-bottom)/rows
  const point=(d:number,y:number,depth:number):Point=>
    [x+((u-x)*d-(v-z)*depth)/length,y,z+((v-z)*d+(u-x)*depth)/length]
  function panel(m:Fabric,l:number,r:number,b:number,t:number,depth:number,c:number){
    m.quad(point(l,b,depth),point(r,b,depth),point(r,t,depth),point(l,t,depth),c)
  }
  panel(shell,.03,length-.03,bottom,top,.09,colour)
  panel(shell,.03,length-.03,top-.24,top,.18,iron)
  for(let i=0;i<bays;i++){
    const l=(i+.13)*pitch,r=(i+.87)*pitch
    for(let j=0;j<rows;j++){
      const b=bottom+j*h+.18*h,t=bottom+j*h+.82*h
      panel(shell,l,r,b,t,.14,iron)
      panel(glass,l+.09,r-.09,b+.09,t-.09,.18,panes[(i+j*3)%4])
      if(detail){
        const mid=(l+r)/2
        panel(shell,mid-.045,mid+.045,b,t,.22,cream)
        panel(shell,l,r,t-.55,t-.47,.24,cream)
        panel(shell,l-.1,r+.1,b-.1,b,.27,0xb7ab96)
      }
    }
  }
}

const glyphs={
  A:['01110','10001','10001','11111','10001','10001','10001'],
  R:['11110','10001','10001','11110','10100','10010','10001'],
  B:['11110','10001','10001','11110','10001','10001','11110'],
  I:['111','010','010','010','010','010','111']
}

function nameplate(m:Fabric,x:number,y:number,size:number,depth:number,colour:number){
  for(const letter of ['A','R','A','B','I','A'] as const){
    const rows=glyphs[letter]
    rows.forEach((row,j)=>{
      for(const run of row.matchAll(/1+/g)){
        const l=x+run.index*size,b=y+(6-j)*size
        m.rect(l,l+run[0].length*size,b,b+size,depth,colour)
      }
    })
    x+=(rows[0].length+1)*size
  }
}

function chimney(shell:Fabric,detail:boolean){
  const n=detail?24:12
  const ring=(i:number,y:number,r:number):Point=>
    [2.664+r*Math.cos(i*2*Math.PI/n),y,-1.17+r*Math.sin(i*2*Math.PI/n)]
  const profile=[
    [34.35,.72],[41.44,.59],[41.52,.7],[41.96,.7],[41.96,.43],[41.34,.43]
  ]
  for(let i=0;i<n;i++){
    for(let j=1;j<profile.length;j++){
      const [b,r]=profile[j-1],[t,s]=profile[j]
      shell.quad(ring(i,b,r),ring(i+1,b,r),ring(i+1,t,s),ring(i,t,s),
        j>3?iron:j>1?0x714338:i%3===0?0x994f36:0xaa5b3e)
    }
    shell.triangle(ring(i,41.34,.43),ring(i+1,41.34,.43),ring(0,41.34,0),0x241f1c)
  }
}

export function createArabiaFactory(quality:number){
  const x=1634.49,z=-4307.02,dx=14.7,dz=6.41
  return civic('Arabia 135',x,z,dx,dz,quality,(shell,glass,detail)=>{
    const angle=Math.atan2(dz,dx),c=Math.cos(angle),s=Math.sin(angle)
    const local=(u:number,v:number):Plan=>[(u-x)*c+(v-z)*s,(v-z)*c-(u-x)*s]
    const fronts:Front[]=[
      {start:local(1670.78,-4390.1),end:[0,0],bottom:14,top:30.7,rows:4,bays:23,colour:cream},
      {start:local(1575.79,-4157.89),end:local(1625.26,-4136.43),bottom:11.85,top:14.38,rows:1,bays:13,colour:brick},
      {start:local(1650.84,-4202.37),end:local(1711.42,-4176.03),bottom:9.6,top:21.2,rows:3,bays:16,colour:brick},
      {start:local(1715.88,-4186.25),end:local(1732.54,-4224.46),bottom:9.6,top:20.18,rows:3,bays:10,colour:brick},
      {start:local(1732.54,-4224.46),end:local(1740.9,-4243.63),bottom:9.6,top:19.65,rows:3,bays:5,colour:brick},
      {start:local(1759.9,-4287.18),end:local(1766.62,-4302.59),bottom:9.6,top:24.08,rows:4,bays:4,colour:brick}
    ]
    for(const front of fronts)windows(shell,glass,detail,front)
    shell.rect(.08,15.95,15,34.65,.11,cream)
    nameplate(shell,1.42,30.7,.4,.21,0x393336)
    for(let i=0;i<4;i++){
      const b=15.8+i*3.6
      glass.rect(2.4,13.55,b,b+2.25,.17,0x516473)
      for(let j=1;j<6;j++)shell.rect(2.3+j*1.86,2.52+j*1.86,b,b+2.25,.23,cream)
    }
    chimney(shell,detail)
  })
}

export function createArabiaCentre(quality:number){
  const dx=-45.713,dz=43.575,length=Math.hypot(dx,dz)
  return civic('Kauppakeskus Arabia',1218.43,-3711.65,dx,dz,quality,(shell,glass,detail)=>{
    windows(shell,glass,detail,{start:[0,0],end:[length,0],bottom:8.95,top:12,
      rows:1,bays:16,colour:brick})
    windows(shell,glass,detail,{start:[0,0],end:[54.7,0],bottom:12.02,top:16.84,
      rows:1,bays:14,colour:brick})
    const u=1240.71-1218.43,v=-3688.6+3711.65
    windows(shell,glass,detail,{start:[(u*dx+v*dz)/length,(v*dx-u*dz)/length],end:[0,0],
      bottom:9.1,top:16.76,rows:2,bays:8,colour:brick})
    shell.block(.2,length-.2,.03,.87,8.68,8.93,iron)
    shell.block(17.1,37.6,.28,.56,12.3,16.25,0x783c32)
    nameplate(glass,19.12,12.53,.5,.63,0xffefd4)
  })
}
