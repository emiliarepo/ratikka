import type { HallBatches, TicketHall } from '../passage/hall.js'
import type { Point } from '../stations/frame.js'

export const steel=0xa7aaaa, carbon=0x20272c, paper=0xfffaeb, red=0xe53419
export const light=[1.36,1.36,1.36,1.36]
export const sides=[-1,1]

export function shopShell(h:TicketHall,{plain,tiles,hallSigns}:HallBatches,high:boolean){
  const {start:a,end:e,halfWidth:w,ceiling:y}=h
  const length=e-a, mid=(a+e)/2, box=plain.box.bind(plain)
  function flat(x:number,u:number,z:number,v:number,t:number,c:number,lit=false) {
    plain.quad([x,t,z],[u,t,z],[u,t,v],[x,t,v],c,lit?light:undefined)
  }
  function face(x:number,u:number,z:number,t:number,v:number,c:number,sh=[.48,.5,.92,.89]) {
    plain.quad([x,t,z],[u,t,z],[u,v,z],[x,v,z],c,sh)
  }
  function label(p:Point,q:Point,height:number,row:number) {
    hallSigns.quad(p,q,[q[0],q[1]+height,q[2]],[p[0],p[1]+height,p[2]],
      0xffffff,light,1,.196,1-(row+1)/5+.002)
  }
  // Falloff under a lit soffit; do not shade an entire floor tile uniformly.
  function paving(c:number,edge:number,pitch:number) {
    const n=high?16:8
    function wash(i:number,j:number){
      return 1.08-.19*Math.cos(2*Math.PI*i/n)**2-edge*Math.abs(2*j/n-1)**2
    }
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const x=a+length*i/n,u=x+length/n,z=w*(2*j/n-1),v=z+2*w/n
      tiles.quad([x,0,z],[x,0,v],[u,0,v],[u,0,z],c,
        [wash(i,j),wash(i,j+1),wash(i+1,j+1),wash(i+1,j)],(v-z)/pitch,(u-x)/pitch,(x-a)/pitch)
    }
  }
  function lintel(x:number,tint:number) {
    plain.quad([x,3.54,-1.8],[x,3.54,1.8],[x,y,1.8],[x,y,-1.8],tint)
    for(const k of sides)plain.quad([x,2.95,k*1.8],[x,3.54,k*1.21],[x,3.54,k*1.8],[x,3.54,k*1.8],tint)
  }
  function reader(x:number,z:number){
    box(x,.02,z,.125,.027,.125,carbon)
    box(x,.045,z,.069,1.14,.074,steel)
    box(x,1.16,z,.09,.19,.16,0x0d579e)
    for(const k of sides){
      const u=x+.048*k
      plain.quad([u,1.2,z-.041],[u,1.2,z+.041],[u,1.29,z+.041],[u,1.29,z-.041],0x57b8ed,light)
    }
  }
  function pillar(x:number,z:number,r:number,dark:boolean) {
    const n=high?24:12
    const tone=dark?0x343a42:0xbdb9b2
    const edges=[0,.18,1.19,1.65,1.76,1.86,2.26,y]
    const tints=dark?[.4,.42,.68,.96,.8,.68,.95,.56]:[.34,.73,.6,.73,1.45,.76,.98,.71]
    function shade(i:number){
      const t=2*Math.PI*i/n
      return .43+.39*Math.cos(2*t+.45)**2+(dark?2.16:.76)*Math.cos(3*t-.22)**22
    }
    for(let i=0;i<n;i++){
      const q=2*Math.PI*i/n,u=2*Math.PI*(i+1)/n
      const l=x+r*Math.cos(q),v=z+r*Math.sin(q),d=x+r*Math.cos(u),k=z+r*Math.sin(u)
      for(let j=1;j<edges.length;j++){
        const lo=edges[j-1],hi=edges[j]
        const t=tints[j-1],t1=tints[j]
        plain.quad([l,lo,v],[d,lo,k],[d,hi,k],[l,hi,v],tone,
          [t*shade(i),t*shade(i+1),t1*shade(i+1),t1*shade(i)])
      }
    }
  }
  return {a,e,w,y,mid,length,box,flat,face,label,paving,lintel,reader,pillar}
}
