import {paint,terrazzo} from '../stations/finishes.js'
import {add,mix,normal,section as rim,unit} from '../access/passage.js'
import {Group} from 'three'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

export const longTop=[805.905,-1994.870] as const
export const bankLanes=[-1,-1,1] as const
export const bankHalf=2.40,lobbyWidth=4.42
const perimeter=[
  [729.7,-6,-1805.5709],[786.9209,-6,-1911.0496],[750.9038,-6,-1929.88],[694.2217,-6,-1824.1108]
] as const
const width=lobbyWidth, head=3.46, radius=.29
type XZ=readonly [number,number]
type Band={a:XZ;left:XZ;right:XZ}
type Floor=readonly [XZ,XZ,XZ,XZ]
const side=(a:XZ,b:XZ,x:number,z:number)=>(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0])
function interior(poly:Floor,x:number,z:number,pad:number){
  return poly.every((a,i)=>{
    const b=poly[(i+1)%poly.length]
    return side(a,b,x,z)>=pad*Math.hypot(b[0]-a[0],b[1]-a[1])-1e-7
  })
}
function span(a:Band,b:Band):Floor{
  const p:Floor=[a.left,a.right,b.right,b.left]
  return side(p[0],p[1],(a.a[0]+b.a[0])/2,(a.a[1]+b.a[1])/2)>0?p:[p[3],p[2],p[1],p[0]]
}
const issued=new WeakMap<object,Station>()

export function createSornainenNorthApron(station:Station){
  if(station.id!=='1000106'||station.platform.length!==perimeter.length||station.platform.some((p,i)=>
    p.length!==3||p.some((a,k)=>a!==perimeter[i][k])))return
  const {world,local,length}=stationFrame(station),y=station.platform[0][1]
  const section=(u:number,v:number):XZ=>{const [x,,z]=world([u,0,v]);return [x,z]}
  const comb=section(length+10.2,0),axis=unit(longTop,comb)
  const [left,right]=rim(comb,axis,bankHalf)
  const apron=rim(comb,axis,lobbyWidth)
  const lip=(u:number):Band=>({a:section(u,0),left:section(u,-width),right:section(u,width)})
  const bands:Band[]=[{a:comb,left:apron[0],right:apron[1]},lip(length)]
  const centres=bands.map(b=>b.a)
  // Contact overlaps the island's 0.55 m rim guard. Only the island draws the overlap.
  const inner=lip(length-.74)
  const rows=bands.slice(1).map((b,i)=>span(bands[i],b))
  const support=[...rows,span(bands.at(-1)!,inner)]
  if(support.some(p=>p.some((a,i)=>side(a,p[(i+1)%4],...p[(i+2)%4])<=1e-6)))return
  const raw=(x:number,z:number)=>support.some(p=>interior(p,x,z,0))
  const between=(end:Band,x:number,z:number,pad=0)=>{
    const dx=end.right[0]-end.left[0],dz=end.right[1]-end.left[1],w=Math.hypot(dx,dz)
    const v=((x-end.left[0])*dx+(z-end.left[1])*dz)/w
    return v>=pad&&v<=w-pad
  }
  const acrossEnd=(end:Band,mid:XZ,x:number,z:number)=>{
    const a=side(end.left,end.right,x,z),b=side(end.left,end.right,mid[0],mid[1])
    return a*b<=0&&between(end,x,z)&&
      Math.abs(a)/Math.hypot(end.right[0]-end.left[0],end.right[1]-end.left[1])<=radius+.002
  }
  const spokes=[[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],
      [-radius*.707,radius*.707],[radius*.707,-radius*.707],[-radius*.707,-radius*.707]] as const
  const posts=[-bankHalf,-bankHalf/3,bankHalf/3,bankHalf].map(v=>add(add(comb,axis,.32),normal(axis),v))
  const supports=(x:number,z:number)=>raw(x,z)&&spokes.every(([a,b])=>raw(x+a,z+b)||
    acrossEnd(bands[0],bands[1].a,x+a,z+b)||acrossEnd(inner,bands.at(-1)!.a,x+a,z+b))
  const canStand=(x:number,z:number)=>supports(x,z)&&posts.every(([u,v])=>Math.hypot(u-x,v-z)>radius+.035)
  const owns=(p:Point)=>Math.abs(p[1]-y)<=.028&&canStand(p[0],p[2])
  const approachesIsland=(p:Point)=>{
    if(Math.abs(p[1]-y)>.028)return false
    const [u,,v]=local(p)
    return u<length-.715&&u>length-1.01&&Math.abs(v)<width-radius
  }
  const contact:StationContact={
    floor(at,x,z){
      if(!at.every(Number.isFinite)||!owns(at)&&!approachesIsland(at)||!canStand(x,z)||
        Math.hypot(x-at[0],z-at[2])>.235)return
      return y
    },
    obstructed(a,b){
      if(!owns(a)&&!approachesIsland(a)||!owns(b))return true
      return [1/4,1/2,3/4].some(k=>{
        const x=a[0]+k*(b[0]-a[0]),z=a[2]+k*(b[2]-a[2])
        return !canStand(x,z)&&!approachesIsland([x,y,z])
      })
    },
    ownsFloor:owns,
    canSave:()=>false,
  }
  const group=new Group()
  group.name='Sörnäinen · escalator landing'
  const art=new Batch(p=>p)
  const pt=(p:XZ,r:number):Point=>[p[0],y+r,p[1]]
  const granite=typeof document==='undefined'?undefined:terrazzo().stone
  const slabs=new Batch(p=>p,granite,undefined,([x,,z])=>[(x+z*.55)/3.12,(z-x*.55)/3.12])
  const dark=0x454344,stone=0xdedacc,yellow=0xeaa218,soffit=0x16151a,white=0xfffdf6
  const bloom=typeof document==='undefined'?undefined:paint(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'#fff')
    radial.addColorStop(.38,'#ffffff6a')
    radial.addColorStop(1,'#ffffff00')
    c.fillStyle=radial
    c.fillRect(0,0,128,128)
  })
  const reflections=new Batch(p=>p,bloom)
  for(const [x,z] of posts){
    const p=(a:number,h:number,r:number):Point=>[x+Math.sin(a)*r,y+h,z+Math.cos(a)*r]
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7,b=(i+1)*Math.PI/7
      const gloss=(u:number)=>.38+.32*Math.cos(u*2)+1.24*Math.cos(u*4)**12
      for(const [r,lo,hi,c] of [[.094,0,.033,0x939597],[.046,.033,1.08,0xcac9c2],[.061,1.08,1.177,0x473e38]])
        art.quad(p(a,lo,r),p(b,lo,r),p(b,hi,r),p(a,hi,r),c,[.63*gloss(a),.63*gloss(b),gloss(b),gloss(a)])
      art.quad(p(a,1.177,0),p(a,1.177,.061),p(b,1.177,.061),p(a,1.177,0),0xc4c5c6)
    }
    art.box(x,y+.62,z,.086,.32,.086,0x225d92)
    for(const dy of [.67,.78,.89])art.box(x,y+dy,z,.088,.038,.088,white)
  }
  const qu=(a:XZ,b:XZ,c:XZ,d:XZ,h:number,color:number,light?:number[])=>
    art.quad(pt(a,h),pt(b,h),pt(c,h),pt(d,h),color,light)
  for(let i=1;i<bands.length;i++){
    const a=bands[i-1],b=bands[i],lo=(d:Band,t:number):XZ=>
      [d.left[0]+(d.right[0]-d.left[0])*t,d.left[1]+(d.right[1]-d.left[1])*t]
    const distance=Math.hypot(a.a[0]-b.a[0],a.a[1]-b.a[1]),n=6
    const at=(s:number,t:number)=>mix(lo(a,t),lo(b,t),s)
    const glint=(s:number,t:number,w:number,h:number,c:number,elevation=.008)=>{
      reflections.quad(pt(at(s-h,t-w),elevation),pt(at(s-h,t+w),elevation),
        pt(at(s+h,t+w),elevation),pt(at(s+h,t-w),elevation),c)
    }
    for(const [j,lane] of bankLanes.entries()){
      const t=.5-(j-1)*bankHalf/(3*width),tint=lane===1?0xff5843:0x2bfabe
      glint(.42,t,.052,.42,tint)
      glint(.17,t,.062,.105,tint,head-.146)
      const glow=(x:number,h:number)=>pt(add(add(comb,axis,.402),normal(axis),(j-1)*bankHalf*2/3+x),h)
      reflections.quad(glow(-.613,1.91),glow(.613,1.91),glow(.613,3.07),glow(-.613,3.07),tint)
      glint(.083,t,.069,.083,white)
    }
    for(const t of [.18,.36,.5,.64,.82])glint(.44,t,.055,.48,white)
    const floor=(u:number,v:number,l:number,r:number,c:number,before:number,after:number)=>{
      const p=(s:number,t:number)=>pt(mix(lo(a,t),lo(b,t),s),0)
      slabs.quad(p(u,l),p(u,r),p(v,r),p(v,l),c,[before,after,after*.90,before*.87])
    }
    for(let j=0;j<n;j++){
      const x=j/n,z=(j+1)/n,t=x+.148/n
      const light=.98+.13*Math.cos(j*1.7)
      const inset=j<=1?0:.091
      for(const [l,r,g,h] of [[0,.09,.43,.75],[.09,.5,.75,1.31],[.5,.91,1.31,.75],[.91,1,.75,.43]]){
        floor(t,z,l,r,stone,g*light,h*light)
        floor(x,t,l,r,(l===0||r===1)&&inset?stone:0x685954,g*light,h*light)
      }
    }
    qu(a.left,b.left,b.right,a.right,head,soffit)
    for(const side of ['left','right'] as const){
      const wall=(start:number,end:number,low:number,high:number,c:number,lit=[.64,.67,.95,.9])=>{
        const u=mix(a[side],b[side],start),v=mix(a[side],b[side],end)
        art.quad(pt(u,low),pt(v,low),pt(v,high),pt(u,high),c,lit)
      }
      wall(0,1,0,.39,dark)
      wall(0,1,.39,.45,0x73706c)
      wall(0,1,2.25,2.47,0xe5e2df)
      wall(0,1,2.47,2.72,0xd42119)
      wall(0,1,2.72,head,soffit)
      const panels=Math.round(distance/1.95)
      for(let j=0;j<panels;j++){
        const start=j/panels,end=(j+1)/panels-.023/distance
        wall(end,(j+1)/panels,.45,2.25,dark)
        for(let r=0;r<3;r++){
          const h=.45+r*.6
          const tint=.31+.071*r+.16*Math.sin(2.15*j)
          wall(start,end,h,h+.47,yellow,[tint,tint+.08,tint+.26,tint+.23])
          wall(start,end,h+.47,h+.568,yellow,[tint+.23,tint+.26,tint+.45,tint+.33])
          wall(start,end,h+.568,h+.587,0xffcb51,[tint+.42,tint+.52,tint+.24,tint+.19])
          wall(start,end,h+.587,h+.592,0xb46a12)
          wall(start,end,h+.592,h+.6,soffit)
        }
      }
    }
    const panels=Math.max(1,Math.round(distance/1.94))
    const strip=(s:number,t:number,l:number,r:number,h:number,c:number)=>
      qu(mix(lo(a,l),lo(b,l),s),mix(lo(a,r),lo(b,r),s),mix(lo(a,r),lo(b,r),t),mix(lo(a,l),lo(b,l),t),h,c)
    for(let j=0;j<panels;j++){
      for(const t of [0,.5]){
        const s=(j+t)/panels,u=s+.094/panels
        strip(s,u,0,1,head-.11,0x39363a)
        for(const v of [s,u])art.quad(pt(at(v,0),head-.11),pt(at(v,1),head-.11),
          pt(at(v,1),head),pt(at(v,0),head),0x2e2c31,[.97,.94,.46,.43])
      }
      for(const k of [.13,.5,.87]){
        strip(j/panels,(j+1)/panels,k-.01,k+.01,head-.118,0x272529)
        strip(j/panels,(j+1)/panels,k+.009,k+.01,head-.121,0x656562)
      }
      strip((j+.2)/panels,(j+.36)/panels,.026,.974,head-.136,0x5b5550)
      for(let k=0;k<6;k++){
        const w=.936/6,l=.032+k*w
        strip((j+.226)/panels,(j+.33)/panels,l+.002,l+w-.002,head-.145,white)
      }
    }
    for(const t of [.095,.183]){
      const lo=head-.33,hi=head-.035
      for(const k of [t,t+.031])art.quad(pt(at(k,0),lo),pt(at(k,1),lo),pt(at(k,1),hi),pt(at(k,0),hi),
        0x918675,[.71,.62,.34,.29])
      strip(t,t+.031,0,1,lo,0x786c5e)
      strip(t-.002,t+.033,0,1,lo-.03,0xaba08f)
      strip(t+.01,t+.021,.094,.906,lo-.045,white)
    }
    for(let j=0;j<52;j++){
      const q=.075+j*.0164
      strip(.237,.299,q,q+.007,.004,0xcac1b2)
    }
    art.quad(pt(a.left,2.97),pt(a.right,2.97),pt(a.right,head),pt(a.left,head),soffit)
  }
  const releaseFloor=slabs.finish(group),dispose=art.finish(group),releaseGlow=reflections.finish(group,.21)
  const result=Object.freeze({group,contact,headroom:head-.035,wallHalf:width,
    floorY:y,stations:centres,sections:rows,toeSection:Object.freeze({left,right}),contains:owns,canStand,supports,
    bodyFoot:(u:number,v:number)=>world([u,0,v]),
    dispose(){issued.delete(result);group.removeFromParent();releaseFloor();granite?.dispose();releaseGlow();bloom?.dispose();dispose()},
  })
  issued.set(result,station)
  return result
}
export type SornainenNorthApron=NonNullable<ReturnType<typeof createSornainenNorthApron>>
export const isSornainenNorthApron=(fit:SornainenNorthApron|undefined,station:Station)=>
  !!fit&&issued.get(fit)===station
