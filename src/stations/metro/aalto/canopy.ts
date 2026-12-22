import type {Group} from 'three'
import {Batch,type Point,type stationFrame} from '../../parts/platforms/frame.js'
import {paint} from '../../parts/platforms/finishes.js'
import {perforation,facet,spotlight,metalTint,sides} from './material.js'

export const aaltoRoofHeight=7.8,aaltoFasciaInset=.24
type Frame=ReturnType<typeof stationFrame>

export function lightChannel(length:number,row:number,t:number){
  const pitch=length/Math.ceil(length/4.6)
  const rake=row%4===1?1:-1
  return pitch*row+rake*t*(2.45+.53*Math.cos(row))+.69*Math.sin(row*1.52)*Math.abs(t)
}

export function* aaltoCrown({half,length,world}:Frame,solid:Batch,rock:Batch,high:boolean,group:Group){
  const skin=perforation(high),copper=new Batch(world,skin,undefined,([x,,z])=>[x/1.94,z/1.94])
  const glow=paint(128,128,c=>{
    const tint=c.createRadialGradient(64,124,0,64,124,63)
    tint.addColorStop(0,'#ffdea8')
    tint.addColorStop(.28,'#ffd397ab')
    tint.addColorStop(1,'#ffce7900')
    c.fillStyle=tint;c.fillRect(0,0,128,128)
  })
  const pools=new Batch(world,glow)
  const n=Math.ceil(length/4.6),m=8
  const width=(x:number)=>half(x)-.038
  const trackRoof=3.75,portalRoof=5.25-1.1 // Bore heights are relative to the rail.
  function section(i:number,t:number):number{
    if(i<=0)return 0
    if(i>=n)return length
    if(i%2===1)return lightChannel(length,i,t)
    return (section(i-1,t)+section(i+1,t))/2
  }
  function height(x:number,t:number){
    const roll=.45+.21*Math.cos(x*.21+t*2)+.09*Math.sin(x*.48-t*4)
    return aaltoRoofHeight-.07-roll*(1-t*t)-.06*(1+Math.sin(.21*x+t))
  }
  function at(i:number,t:number,offset=0):Point{
    const x=(section(Math.floor(i),t)+section(Math.ceil(i),t))/2+offset
    return [x,height(x,t),t*(width(x)-.54)]
  }
  const tone=([x,,z]:Point)=>{
    const rim=Math.abs(z)/(width(x)-.54)
    const blue=Math.exp(-((z-1.6*Math.sin(x*.19))**2)/4.3)
    const amber=rim**4*(.54+.46*Math.cos(x*.53+z*.39))
    const pool=.5+.5*Math.sin(x*.8+z*.16)
    return metalTint(amber,blue*(.25+.75*pool),pool)
  }
  for(let i=0;i<2*n;i++){
    yield
    const row=i/2,lower=i%4===2?.205:0,upper=i%4===1?-.205:0
    for(let j=0;j<m;j++){
      yield
      const t=2*j/m-1,u=2*(j+1)/m-1
      const a=at(row,t,lower),b=at(row+.5,t,upper),c=at(row+.5,u,upper),d=at(row,u,lower)
      const grade=(p:number)=>.85+.22*Math.sin(53*i+97*j+p)+.08*Math.sin(1.7*i+.5*j+p)
      const faces=(i+j)%2?[a,b,c,d]:[b,c,d,a]
      const [l,h,r,k]=faces
      solid.quad(l,h,r,k,0x2d1f1b)
      facet(copper,l,h,r,tone,grade(0))
      facet(copper,r,k,l,tone,grade(2.4))
    }
    for(const s of sides){
      yield
      const a=at(row,s),b=at(row+.5,s)
      const x=a[0],u=b[0],p=(x:number,y:number,d=0):Point=>[x,y,s*(width(x)-.032-d)]
      solid.quad(a,b,p(u,b[1]),p(x,a[1]),0x221f1c)
      solid.quad(p(x,a[1]-.23),p(u,b[1]-.23),p(u,b[1]),p(x,a[1]),0x181716)
      const y=[3,3.83,4.96,6.23,6.83,a[1]-.23],shades=[.88,.97,1.02,.91,.69,.36]
      for(let j=1;j<y.length;j++){
        const point=(v:number,k:number):Point=>p(v,k===y.length-1?height(v,s)-.23:y[k])
        const colour=0xb6b1b5
        solid.quad(point(x,j-1),point(u,j-1),point(u,j),point(x,j),colour,[shades[j-1],shades[j-1],shades[j],shades[j]])
        if(j<4)solid.quad(p(x,y[j],.004),p(u,y[j],.004),p(u,y[j]+.012,.004),p(x,y[j]+.012,.004),0x726f70)
      }
      solid.quad(p(x,3,.006),p(x+.012,3,.006),p(x+.012,a[1]-.23,.006),p(x,a[1]-.23,.006),0x767578)
      solid.quad(p(x,2.93,.11),p(u,2.93,.11),p(u,3.045,.11),p(x,3.045,.11),0x231e21)
      const pit=(a:number,y:number,d:number):Point=>[a,y,s*(half(a)+d)]
      const inner=(v:number)=>pit(v,trackRoof,v===0||v===length?0:.028)
      solid.quad(pit(x,2.4,-.21),pit(u,2.4,-.21),inner(u),inner(x),0x181818)
      solid.quad(inner(x),inner(u),pit(u,trackRoof,4.7),pit(x,trackRoof,4.7),0x131318)
      if(i===0||i===2*n-1){
        const end=i===0?0:length
        solid.quad(inner(end),pit(end,trackRoof,4.7),pit(end,portalRoof,4.7),pit(end,portalRoof,0),0x131318)
      }
      solid.quad(pit(x,2.397,-.265),pit(u,2.397,-.265),pit(u,2.397,-.121),pit(x,2.397,-.121),0xffe6bd,[1.32,1.32,1.32,1.32])
      if(i%6===3){
        solid.box(x,3.24,s*(width(x)-.24),1.31,.18,.31,0x2b2a30)
        for(const d of [-.27,-.09,.09,.27])solid.box(x+d,3.412,s*(width(x)-.32),.077,.028,.082,0xffefd8)
        pools.quad(p(x-1.42,3.38,.014),p(x+1.42,3.38,.014),p(x+1.42,5.46,.014),p(x-1.42,5.46,.014),0xfff9ea)
      }
    }
  }
  for(let i=1;i<n;i+=2){
    yield
    for(let j=0;j<m;j++){
      yield
      const t=2*j/m-1,u=2*(j+1)/m-1
      const a=at(i,t,-.207),b=at(i,t,.207),c=at(i,u,.207),d=at(i,u,-.207)
      solid.quad(a,b,c,d,0x100f10)
      if(j%3!==1){
        const p=at(i,(u+t)*.5)
        spotlight(solid,[p[0],(a[1]+c[1]+b[1]+d[1])/4-.045,p[2]],high)
      }
    }
  }
  // The copper stops short of the side walls, so its edge is not at the wall's own height there.
  const lap=.15
  for(const x of [0,length])for(let j=0;j<m;j++){
    yield
    const t=j*2/m-1,u=(j+1)*2/m-1
    solid.quad([x,4.18,width(x)*t],[x,4.18,width(x)*u],[x,height(x,u)+lap,width(x)*u],[x,height(x,t)+lap,width(x)*t],0x211e21)
  }
  rock.quad([0,8,-width(0)],[length,8,-width(length)],[length,8,width(length)],[0,8,width(0)],0x241c1c)
  const dispose=yield* copper.finishing(group)
  group.children.at(-1)!.name='Aalto platform folded Cor-Ten ceiling'
  const free=yield* pools.finishing(group,.74)
  return ()=>{dispose();skin.dispose();free();glow.dispose()}
}
