import type {Group} from 'three'
import {Batch,type Point,type Station,type stationFrame} from '../../parts/platforms/frame.js'
import {paint} from '../../parts/platforms/finishes.js'
import {islandDirectory} from '../../parts/platforms/information.js'
import {sides} from './material.js'

type Frame=ReturnType<typeof stationFrame>
const benchFractions=[.29,.52,.72],directories=[.4,.84],bins=[.344,.665]
const frameColour=0x23252b,anodised=0xbcbebc

export function aaltoSeating({world,length}:Frame,solid:Batch,group:Group,station:Station,line:readonly Station[],block:(x:number,z:number,r:number)=>void){
  const weave=paint(128,128,c=>{
    c.fillStyle='#9da2a4';c.fillRect(0,0,128,128)
    c.fillStyle='#212021'
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)c.fillRect(i*8,j*8,6,6)
  })
  const mesh=new Batch(world,weave)
  const box=solid.box.bind(solid)
  for(const fraction of benchFractions){
    const x=length*fraction
    for(let i=-3;i<=3;i++)block(x+i*.58,0,.81)
    for(const i of [-1,0,1]){
      const mid=x+1.86*i
      box(mid,0,0,.24,.059,.92,0x928e8b)
      for(const s of sides){
        const edge=(u:number,y:number,v:number):Point=>[mid+u,y,v*s]
        const a=edge(-.108,.049,.46),b=edge(.108,.049,.46),c=edge(.108,.39,.255),d=edge(-.108,.39,.255)
        solid.quad(a,b,c,d,0xc6beb1,[.71,.68,.39,.42])
        if(s===1)solid.quad(a,d,edge(-.108,.39,-.255),edge(-.108,.049,-.46),0xb2aaa0,[.72,.47,.47,.72])
        if(s===1)solid.quad(b,c,edge(.108,.39,-.255),edge(.108,.049,-.46),0xe2ddd1,[.75,.41,.41,.75])
      }
    }
    box(x,.34,0,3.98,.12,.92,0x70685f)
    box(x,.43,0,4,.34,.36,0x8e8071)
    box(x,.78,0,4.04,.04,.39,0x958777)
    for(const s of sides){
      const cross=[[.828,.171],[.793,.168],[.527,.247],[.453,.293],[.424,.355],[.445,.723],[.425,.776],[.38,.778]]
      for(let j=0;j<8;j++){
        const mid=x+(j-3.5)*.51
        const at=(u:number,i:number):Point=>[mid+u,cross[i][0],cross[i][1]*s]
        for(let i=1;i<cross.length;i++){
          const a=at(-.239,i-1),b=at(.239,i-1),c=at(.239,i),d=at(-.239,i)
          const light=[.54,1.15,.85,.66,.55,1.16,.65,.38]
          mesh.quad(a,b,c,d,0x595c5e,[light[i-1],light[i-1],light[i],light[i]],2.42,Math.hypot(a[1]-d[1],a[2]-d[2])*5.1)
          for(const k of sides){
            const rim=(p:Point,h:number):Point=>[p[0],p[1]-h,p[2]-h*s*.46]
            const l=at(k*.246,i-1),r=at(k*.246,i)
            solid.quad(l,r,rim(r,.034),rim(l,.034),frameColour,[1.34,1.12,.51,.5])
            solid.quad(at(k*.235,i-1),at(k*.235,i),r,l,frameColour)
          }
        }
        box(mid,.796,s*.17,.49,.034,.035,0x21242a)
        box(mid,.387,s*.774,.496,.04,.018,0x202126)
        if(j%2===1)for(const k of j===1?[-2,0]:[0]){
          const u=mid+(k+.5)*.51
          box(u,.441,.636*s,.024,.185,.029,frameColour)
          box(u,.62,.474*s,.024,.027,.342,frameColour)
        }
      }
    }
  }
  const places=directories.map(u=>u*length)
  for(const x of places){
    block(x,0,.56)
    box(x,0,0,.29,.069,1.1,0x595d5d)
    for(const k of sides)box(x,.068,k*.457,.131,.432,.084,0x36393e)
    box(x,.446,0,.21,1.98,1.032,0x272937)
    box(x,2.403,0,.214,.022,1.04,0x171c22)
    box(x,2.096,0,.216,.013,1.032,0x46484e)
  }
  for(const f of bins){
    const x=length*f
    block(x,0,.224)
    const n=20
    const side=(i:number,y:number,r:number):Point=>[x+Math.sin(i*Math.PI*2/n)*r,y,Math.cos(i*Math.PI*2/n)*r]
    for(let i=0;i<n;i++){
      const gloss=.43+.63*Math.sin(i*.53)**4
      for(const [a,b,r,tint] of [[0,.09,.16,0x696768],[.09,.73,.208,anodised],[.73,.956,.194,0x252327],[.95,1.006,.214,0xbfc4c6]]){
        solid.quad(side(i,a,r),side(i+1,a,r),side(i+1,b,r),side(i,b,r),tint,[gloss*.85,gloss*.85,gloss,gloss])
      }
      if(i%3===0)solid.quad(side(i,.676,.218),side(i+.55,.676,.218),side(i+.55,.961,.218),side(i,.961,.218),anodised)
      solid.quad(side(i,1.006,.214),side(i+1,1.006,.214),[x,1.006,0],[x,1.006,0],anodised)
    }
  }
  const free=mesh.finish(group),release=islandDirectory(group,world,station,line,places)
  return ()=>{free();release();weave.dispose()}
}

export function aaltoPaving({length,half}:Frame,tiles:Batch,side:number){
  const bands=[0,.41,.55,.88,1.35,2.07,2.98,3.46,3.5,4.06,5.2,6.1,6.54,6.97]
  const centres=benchFractions.map(f=>f*length),cases=directories.map(f=>f*length),cans=bins.map(f=>f*length)
  const xs=[...new Set([.32,1.08,2.4,length-.32,length-1.08,length-2.4,...Array.from({length:46},(_,i)=>length*i/45),...centres.flatMap(x=>[-2.7,-2,-1.7,-1.18,0,1.18,1.7,2,2.7].map(o=>x+o)),
    ...[...cases,...cans].flatMap(x=>[x-.6,x-.18,x,x+.18,x+.6])])].sort((a,b)=>a-b)
  const shadow=(x:number,z:number)=>{
    const at=(u:number,w:number,r:number)=>Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.44)**2+(z/r)**2))
    const bench=Math.max(...centres.map(u=>at(u,1.79,.766)))
    return 1-.56*bench-.48*Math.max(...cases.map(u=>at(u,.04,.59)),...cans.map(u=>at(u,.06,.36)))
  }
  const light=(x:number,d:number,z:number)=>{
    const warm=Math.exp(-((d-1.11)**2)/1.46)*(.81+.19*Math.sin(.82*x+side)**2)
    const skylight=.04*Math.cos(.45*x)+.046*Math.sin(.31*x+z)
    const end=Math.exp(-(Math.min(x,length-x)**2)/1.76)*Math.max(0,Math.min(1,6.1-Math.abs(z)))
    return shadow(x,z)*(.67+.405*warm+skylight+.83*end)
  }
  const rail=side<0?-2.59:2.49
  const path=(x:number,d:number):Point=>[x,.004,rail+d]
  for(const [a,b,color] of side<0?[[-.22,.22,0xe6dec8],[.22,.25,0xeacf8d]]:[[-.025,.025,0xeacf8d]])
    tiles.quad(path(0,a),path(length,a),path(length,b),path(0,b),color,[1.26,.98,.92,1.14],length/4,(b-a)/4)
  for(let i=1;i<xs.length;i++)for(let j=0;j<bands.length;j++){
    const a=xs[i-1],b=xs[i],u=bands[j],v=bands[j+1]
    const p=(x:number,d:number):Point=>[x,0,d===undefined?0:side*(half(x)-d)]
    const l=p(a,u),r=p(b,u),q=p(b,v),k=p(a,v)
    const colours=[0xd4cfc5,0xecc554,0xf2eee6,0xf3e7d0,0xeee3d1,0xded7d5,0xd5d1d1,0xffffff,0xdfdcd8]
    const tint=colours[j]??(a<1.09||b>length-1.09?0xd4cabe:0xc2bdbb)
    tiles.quad(l,r,q,k,tint,[l,r,q,k].map(([x,,z])=>light(x,half(x)-Math.abs(z),z)),(b-a)/4,((v??half(a))-u)/4,u/4)
  }
}
