import {CanvasTexture,RepeatWrapping,SRGBColorSpace} from 'three'
import type {Batch,Point} from '../stations/frame.js'

export const copper=0x99624c, bronze=0x8c5841, bone=0xd6d2c8, slate=0x31343a, seam=0x241d1c
export const sides=[-1,1]
export function perforation(high:boolean){
  const c=document.createElement('canvas'),n=high?256:128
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
  const count=high?36:20,step=n/count
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const x=(i+.5)*step,z=(j+.5)*step
    p.fillStyle='#413e3a';p.beginPath();p.arc(x,z,step*.205,0,Math.PI*2);p.fill()
    p.fillStyle='#d5ccbd';p.fillRect(x-step*.24,z+step*.18,step*.48,step*.065)
  }
  const map=new CanvasTexture(c)
  map.wrapS=map.wrapT=RepeatWrapping
  map.colorSpace=SRGBColorSpace
  map.anisotropy=high?8:2
  return map
}

// Four unequal fold facets share each module's ridges. Vary panel depths
// across both axes so converging silhouettes, not decals, describe the roof.
export function foldedPanel(b:Batch,p:readonly [Point,Point,Point,Point],ridge:Point,tint:number,light:number){
  const colors=[.77,.91,1.12,.97]
  for(let i=0;i<4;i++){
    const a=p[i],q=p[(i+1)%4]
    const mix=(v:Point,w:Point,f:number):Point=>[v[0]+(w[0]-v[0])*f,v[1]+(w[1]-v[1])*f,v[2]+(w[2]-v[2])*f]
    const mid=mix(ridge,mix(a,q,.5),.01)
    b.quad(mix(a,mid,.007),mix(q,mid,.007),mid,mid,tint,
      [colors[i]*light,colors[i]*light,(colors[i]+.14)*light,(colors[i]+.14)*light],1,1,(i%2)*.5)
  }
}
