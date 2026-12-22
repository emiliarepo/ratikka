import {CanvasTexture,RepeatWrapping,SRGBColorSpace} from 'three'
import type {Batch,Point} from '../../parts/platforms/frame.js'

export const copper=0x99624c, bronze=0x8c5841, bone=0xd6d2c8, slate=0x31343a, seam=0x241d1c
export const sides=[-1,1]
export function perforation(high:boolean){
  const c=document.createElement('canvas'),n=high?512:256
  c.width=c.height=n
  const p=c.getContext('2d')!
  p.fillStyle='#f9f2ee';p.fillRect(0,0,n,n)
  // Deterministic, matte variation behind the perforation: no photo textures.
  for(let i=0;i<260;i++){
    const x=(i*127)%n,y=(i*17)%n,r=(i*29)%16+7
    const g=p.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,i%3?'#39201616':'#ffe6d238')
    g.addColorStop(1,'#22130700')
    p.fillStyle=g;p.fillRect(x-r,y-r,r*2,r*2)
  }
  const count=32,step=n/count
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const x=(i+.3+.38*(j%2))*step,z=(j+.5)*step
    p.fillStyle='#fff9ef';p.beginPath();p.arc(x,z+.075*step,step*.302,0,Math.PI*2);p.fill()
    p.fillStyle='#180f0e';p.beginPath();p.arc(x,z,step*.295,0,Math.PI*2);p.fill()
  }
  const map=new CanvasTexture(c)
  map.wrapS=map.wrapT=RepeatWrapping
  map.colorSpace=SRGBColorSpace
  map.anisotropy=high?8:2
  return map
}

export function metalTint(amber:number,blue:number,pool:number){
  const byte=(x:number)=>Math.min(255,Math.round(x))
  return byte(134+28*pool+107*amber+14*blue)<<16|
    byte(87+15*pool+91*amber+49*blue)<<8|byte(66+12*pool+53*amber+111*blue)
}

export function facet(batch:Batch,a:Point,b:Point,c:Point,tint:(p:Point)=>number,light:number){
  const inset=([x,y,z]:Point):Point=>[
    x*.988+.004*(a[0]+b[0]+c[0]),y*.988+.004*(a[1]+b[1]+c[1])-.013,
    z*.988+.004*(a[2]+b[2]+c[2])]
  const l=inset(a),r=inset(b),p=inset(c)
  batch.quad(l,r,p,p,[tint(a),tint(b),tint(c),tint(c)],[light,light,light,light])
}

export function spotlight(b:Batch,[x,y,z]:Point,high:boolean){
  const n=high?12:6
  for(let i=0;i<n;i++){
    const p=(j:number,r:number,h:number):Point=>[x+Math.sin(j*Math.PI*2/n)*r,y+h,z+Math.cos(j*Math.PI*2/n)*r]
    if(high)b.quad(p(i,.112,0),p(i+1,.112,0),p(i+1,.064,-.004),p(i,.064,-.004),0xffd791,[.012,.012,.51,.51])
    b.quad(p(i,.066,-.006),p(i+1,.066,-.006),[x,y-.006,z],[x,y-.006,z],0xffebc3,[1.3,1.3,2.1,2.1])
  }
}
