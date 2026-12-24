import type {Group} from 'three'
import {Batch} from '../platforms/frame.js'
import {paint} from '../platforms/finishes.js'
import {add,dist,mix,normal,point,sample,unit,type Plan,type Passage} from './passage.js'

const steel=0x9ca5ab,dark=0x242631,glow=0xfffdf5,copper=0xc6a461
export interface Materials {
  stone:number
  walls:number
  ceiling:number
  way:number
}

/** `slats` takes the sheets of the ceiling, for a room that draws its slats on them itself. */
export function passageFinish(art:Batch,colours:Materials,height:number,slats?:Batch){
  const grid=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#b8b5ae'
    c.fillRect(0,0,256,256)
    for(let i=0;i<16;i++){
      const n=244+(i*29%12)
      c.fillStyle='rgb('+n+','+n+','+n+')'
      c.fillRect(64*(i%4),64*Math.floor(i/4),63,63)
    }
  })
  const stone=new Batch(p=>p,grid,undefined,([x,,z])=>[(x-.084*z)/2.32,(z+.084*x)/2.32])
  const span=(p:Plan,q:Plan,h:number,g:number,w:number,c:number)=>{
    const dir=normal(unit(p,q)),a=add(p,dir,-w/2),b=add(q,dir,-w/2)
    art.quad(point(a,h),point(b,g),point(add(b,dir,w),g),point(add(a,dir,w),h),c)
  }
  function wall(a:Plan,b:Plan,y:number,end:number,style:'panel'|'shop'|'light'|'bank'='panel',roof=height){
    const len=dist(a,b),panes=Math.max(1,Math.round(len/(style==='shop'?1.39:1.04)))
    const band=(u:number,v:number,lo:number,hi:number,c:number,lit:number[])=>{
      const p=mix(a,b,u),q=mix(a,b,v),h=y+(end-y)*u,k=y+(end-y)*v
      art.quad(point(p,h+lo),point(q,k+lo),point(q,k+hi),point(p,h+hi),c,lit)
    }
    const l=[.39,.38,.77,.71],m=[.72,.76,1,.97],bright=[.91,.91,1.3,1.3]
    band(0,1,-.28,.116,dark,l)
    band(0,1,.116,.14,steel,m)
    band(0,1,roof-.09,roof+.05,dark,l)
    for(let j=0;j<panes;j++){
      const u=j/panes,v=(j+1)/panes,end=v-(style==='shop'?.04:.011)/len
      band(end,v,.14,roof-.09,style==='shop'?steel:dark,l)
      if(style==='shop'){
        band(u,end,.14,.83,0x829695,l)
        band(u,end,.83,1.20,0x9aaaa5,m)
        band(u,end,1.20,1.252,0xaa3635,m)
        band(u,end,1.252,2.1,j%3?0x374947:0x283835,[.56,.52,.71,.83])
        band(u,end,2.1,2.143,steel,l)
        band(u,end,2.143,roof-.09,0x324342,l)
        const s=u+(end-u)*.75
        band(s,s+(end-u)*.09,1.252,2.1,0x728889,[.36,.38,.45,.48])
      }else if(style==='bank'){
        band(u,end,.14,.86,0x6d7072,l)
        band(u,end,.86,.92,glow,bright)
        band(u,end,.92,roof-.09,colours.walls,[.81,.78,.62,.47])
      }else{
        const tint=style==='light'?0xe0ded2:colours.walls
        const fade=.62+(j%3)*.035
        band(u,end,.14,roof-.09,tint,[.56,.53,fade+.31,fade+.23])
      }
    }
  }
  function finish(s:Passage,shopSide?:0|1,daylight=0){
    const {y,rise,len,n,poly:[a,b],step,lanes,kind}=s
    const width=dist(a,b),p=(u:number,v:number,h=0)=>point(sample(s,u,v),y+rise*u+h)
    const panel=(start:number,end:number,left:number,right:number,h:number,colour:number,ints?:number[])=>
      art.quad(p(start,left,h),p(start,right,h),p(end,right,h),p(end,left,h),colour,ints)
    if(!step){
      const curb=kind==='street'
      const rows=Math.max(1,Math.round(len/1.76))
      for(let j=0;j<rows;j++){
        const t=j/rows,u=(j+1)/rows
        for(const [w,v,k,l] of [[0,.22,.59,.925],[.22,.78,.925,.94],[.78,1,.94,.62]]){
          stone.quad(p(t,w),p(t,v),p(u,v),p(u,w),curb?steel:colours.stone,[k,l,l*.93,k*.955])
        }
      }
      if(curb){
        for(const [w,v] of [[0,1],[0,0],[1,1]]){
          const q=sample(s,0,w),r=sample(s,w===v?1:0,v)
          art.quad(point(q,y-.22),point(r,y-.22),point(r,y+(w===v?rise:0)),point(q,y),steel)
        }
        panel(.74,.984,.01,.99,.003,dark)
        return
      }
      if(kind==='hall'){
        const v=.092/width
        panel(0,1,.5-v,.5+v,.006,colours.way)
        for(const side of [-1,1])panel(0,1,.5+v*side,.5+v*side*1.14,.005,steel)
      }
    }
    if(step)lanes.forEach((lane,i)=>{
      if(lane)return
      const w=1-(i+1)/lanes.length,v=1-i/lanes.length
      for(let j=0;j<n;j++){
        const t=j/n,u=(j+1)/n,h=y+rise*t,g=y+rise*u
        const a=sample(s,t,w),b=sample(s,t,v),c=sample(s,u,v),d=sample(s,u,w)
        art.quad(point(a,h),point(b,h),point(c,h),point(d,h),0xbcb9ac,[.57,.65,.97,.94])
        art.quad(point(d,h),point(c,h),point(c,g),point(d,g),0x726f68,[.84,.93,.49,.42])
        span(mix(a,d,.88),mix(b,c,.88),h+.002,h+.002,.042,j===0||j===n-1?copper:dark)
      }
      for(const edge of [w+.043,v-.043].filter((_,j)=>j===0?w===0:v===1)){
        const a=sample(s,0,edge),b=sample(s,1,edge)
        art.quad(point(a,y+.91),point(b,y+rise+.91),point(b,y+rise+.957),point(a,y+.957),steel)
        span(a,b,y+.957,y+rise+.957,.056,0xdedcce)
        for(let j=0;j<4;j++){
          const [x,z]=mix(a,b,(j+.5)/4)
          art.box(x,y+rise*(j+.5)/4,z,.03,.919,.03,steel)
        }
      }
    })
    const start=Math.max(s.open??0,daylight)/len
    if(start>=1-1e-6)return
    for(const i of [0,1] as const)if(s.walls[i])
      wall(sample(s,start,i),sample(s,1,i),y+rise*start,y+rise,shopSide===i?'shop':daylight>0||lanes.length===2?'light':step?'bank':kind!=='hall'?'light':'panel')
    const count=Math.max(1,Math.round(len*(1-start)/2.82))
    for(let i=0;i<count;i++){
      const t=start+(1-start)*i/count,u=start+(1-start)*(i+1)/count
      const mid=(t+u)/2,k=.029/len
      for(const [a,b,light] of [[t,mid,[.56,.6,1.04,1.01]],[mid,u,[1.01,1.04,.58,.56]]] as const){
        if(slats)slats.quad(p(a,0,height),p(a,1,height),p(b,1,height),p(b,0,height),colours.ceiling,[...light])
        else panel(a,b,0,1,height,colours.ceiling,[...light])
      }
      const fins=slats||s.skirt==='metal'?0:Math.ceil(len*(u-t)/.125)
      for(let j=0;j<fins;j++){
        const x=t+(u-t)*j/fins
        panel(x,x+.016/len,0,1,height-.009,0x706e68)
      }
      panel(mid-k*1.85,mid+k*1.85,.012,.988,height-.02,dark)
      panel(mid-k,mid+k,.014,.986,height-.031,glow,[1.9,1.9,1.9,1.9])
    }
  }
  return {wall,finish,disposeWith(group:Group){
    const release=stone.finish(group)
    return ()=>{release();grid?.dispose()}
  }}
}
