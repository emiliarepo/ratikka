import {concourseSigns} from '../access/concourse-signs.js'
import {terrazzo} from '../stations/finishes.js'
import {section as rim,unit} from '../access/passage.js'
import {Group} from 'three'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// HMT 1:400 p.3 (2021-02-12), registered to independent plaza/stair
// controls. These are actual XZ observations, not surveyed floor Y.
// The existing passenger deck remains the immutable level reference.
// https://ahjojulkaisu.hel.fi/DAA7AC80-8E6A-CE28-A27E-77CF10500002.pdf
export const longTop=[805.905,-1994.870] as const,comb=[788.905,-1969.316] as const
export const bankHalf=2.40,lobbyWidth=4.42
const cross=[785.532,-1964.086] as const,aisle=[783.945,-1959.453] as const
const perimeter=[
  [729.7,-6,-1805.5709],[786.9209,-6,-1911.0496],[750.9038,-6,-1929.88],[694.2217,-6,-1824.1108]
] as const
const width=2.16, head=2.97, radius=.29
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

/** Reversible fitted lower passenger apron. No surveyed height or public
 * native portal is asserted. Upstream bank must own the real comb in the
 * same world and supply compatible floor contact before any admission. */
export function createSornainenNorthApron(station:Station){
  if(station.id!=='1000106'||station.platform.length!==perimeter.length||station.platform.some((p,i)=>
    p.length!==3||p.some((a,k)=>a!==perimeter[i][k])))return
  const {world,local,length}=stationFrame(station),y=station.platform[0][1]
  const section=(u:number,v:number):XZ=>{const [x,,z]=world([u,0,v]);return [x,z]}
  const centres:XZ[]=[comb,cross,aisle,section(length+10,-.08),section(length+3,0),section(length,0)]
  const fittedWidths=[lobbyWidth,3.83,2.42,width,width,width]
  const axis=unit(longTop,comb),[left,right]=rim(comb,axis,bankHalf)
  const bands:Band[]=centres.map((p,i)=>{
    if(i===0){
      const [left,right]=rim(p,axis,lobbyWidth)
      return {a:p,left,right}
    }
    if(i>=centres.length-2){
      const u=i===centres.length-1?length:length+3
      return {a:p,left:section(u,-width),right:section(u,width)}
    }
    const a=centres[Math.max(i-1,0)],b=centres[i+1]
    const d=[b[0]-a[0],b[1]-a[1]],w=fittedWidths[i]/Math.hypot(...d)
    return {a:p,left:[p[0]-w*d[1],p[1]+w*d[0]],right:[p[0]+w*d[1],p[1]-w*d[0]]}
  })
  // End lip and adjacent platform floor are physically shared but never
  // drawn twice. An 0.74m contact-only overlap covers the stock 0.55m
  // normal platform rim guard; the original slab supplies the floor.
  const inner:Band={a:section(length-.74,0),
    left:section(length-.74,-width),right:section(length-.74,width)}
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
  const canStand=(x:number,z:number)=>raw(x,z)&&spokes.every(([a,b])=>raw(x+a,z+b)||
    acrossEnd(bands[0],bands[1].a,x+a,z+b)||acrossEnd(inner,bands.at(-1)!.a,x+a,z+b))
  const owns=(p:Point)=>Math.abs(p[1]-y)<=.028&&canStand(p[0],p[2])
  // Admit a reverse gait tick from the genuine existing slab only within
  // the exact inner mouth collar. Never grant the disconnected comb-side
  // landing, rail clearance area, or generic teleport/route authority.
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
  group.name='Sörnäinen · northern platform passage'
  const art=new Batch(p=>p)
  const pt=(p:XZ,r:number):Point=>[p[0],y+r,p[1]]
  const granite=typeof document==='undefined'?undefined:terrazzo().stone
  const slabs=new Batch(p=>p,granite,undefined,([x,,z])=>[(x+z*.55)/3.12,(z-x*.55)/3.12])
  const signs=concourseSigns(art,station.fi,station.sv)
  const dark=0x4a4240,stone=0xd4cbbc,yellow=0xea9d0e,soffit=0x18181e,white=0xfff5ec
  const qu=(a:XZ,b:XZ,c:XZ,d:XZ,h:number,color:number,light?:number[])=>
    art.quad(pt(a,h),pt(b,h),pt(c,h),pt(d,h),color,light)
  for(let i=1;i<bands.length;i++){
    const a=bands[i-1],b=bands[i],lo=(d:Band,t:number):XZ=>
      [d.left[0]+(d.right[0]-d.left[0])*t,d.left[1]+(d.right[1]-d.left[1])*t]
    const distance=Math.hypot(a.a[0]-b.a[0],a.a[1]-b.a[1]),n=Math.ceil(distance/.84)
    const mix=(p:XZ,q:XZ,t:number):XZ=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]
    const floor=(u:number,v:number,l:number,r:number,c:number,before:number,after:number)=>{
      const p=(s:number,t:number)=>pt(mix(lo(a,t),lo(b,t),s),0)
      slabs.quad(p(u,l),p(u,r),p(v,r),p(v,l),c,[before,after,after*.90,before*.87])
    }
    for(let j=0;j<n;j++){
      const x=j/n,z=(j+1)/n,t=x+.27/n
      const light=.98+.13*Math.cos(j*1.7)
      const inset=i===1&&j<=3?0:.091
      for(const [l,r,g,h] of [[0,.09,.43,.75],[.09,.5,.75,1.31],[.5,.91,1.31,.75],[.91,1,.75,.43]]){
        floor(t,z,l,r,stone,g*light,h*light)
        floor(x,t,l,r,(l===0||r===1)&&inset?stone:0x685954,g*light,h*light)
      }
    }
    qu(a.left,b.left,b.right,a.right,head,soffit)
    for(const side of ['left','right'] as const){
      const wall=(start:number,end:number,low:number,high:number,c:number)=>{
        const u=mix(a[side],b[side],start),v=mix(a[side],b[side],end)
        art.quad(pt(u,low),pt(v,low),pt(v,high),pt(u,high),c,[.64,.67,.95,.9])
      }
      wall(0,1,0,.39,dark)
      wall(0,1,.39,.45,0x73706c)
      wall(0,1,2.25,2.47,0xe5e2df)
      wall(0,1,2.47,2.72,0xd42119)
      wall(0,1,2.72,head,soffit)
      const panels=Math.round(distance/1.53)
      for(let j=0;j<panels;j++){
        const start=j/panels,end=(j+1)/panels-.023/distance
        wall(end,(j+1)/panels,.45,2.25,dark)
        for(let r=0;r<3;r++){
          const h=.45+r*.6
          wall(start,end,h,h+.587,yellow)
          wall(start,end,h+.587,h+.592,0xb46a12)
          wall(start,end,h+.592,h+.6,soffit)
        }
      }
      if(distance>9){
        const p=lo(a,side==='left'?.005:.995),q=lo(b,side==='left'?.005:.995)
        const [u,v]=unit(p,q),k=side==='left'?-1:1
        for(const at of [.25,.75])signs.face(mix(p,q,at),[-v*k,u*k],y+2.473,3.55,.243,'name')
      }
    }
    const panels=Math.max(1,Math.round(distance/2.42))
    const strip=(s:number,t:number,l:number,r:number,h:number,c:number)=>
      qu(mix(lo(a,l),lo(b,l),s),mix(lo(a,r),lo(b,r),s),mix(lo(a,r),lo(b,r),t),mix(lo(a,l),lo(b,l),t),h,c)
    for(let j=0;j<panels;j++){
      for(const t of [0,.5])strip((j+t)/panels,(j+t+.094)/panels,0,1,head-.11,0x353439)
      for(const k of [.13,.5,.87])strip(j/panels,(j+1)/panels,k-.01,k+.01,head-.079,0x2d2c2d)
      strip((j+.2)/panels,(j+.36)/panels,.026,.974,head-.136,0x5b5550)
      for(let k=0;k<6;k++){
        const w=.936/6,l=.032+k*w
        strip((j+.226)/panels,(j+.33)/panels,l+.002,l+w-.002,head-.145,white)
      }
    }
    if(i===1)for(let j=0;j<52;j++){
      const q=.075+j*.0164
      strip(.70,.77,q,q+.007,.004,0xcac1b2)
    }
    if(i===3)signs.hanging(mix(a.a,b.a,.77),unit(a.a,b.a),y,2.97,
      'platform',['A–E','Hämeentie','Tavastvägen','↑'],head)
  }
  const releaseFloor=slabs.finish(group),dispose=art.finish(group),releaseSigns=signs.finish(group)
  const result=Object.freeze({group,contact,headroom:head-.035,wallHalf:width,
    floorY:y,stations:centres,sections:rows,toeSection:Object.freeze({left,right}),contains:owns,canStand,
    bodyFoot:(u:number,v:number)=>world([u,0,v]),
    dispose(){issued.delete(result);group.removeFromParent();releaseFloor();granite?.dispose();dispose();releaseSigns()},
  })
  issued.set(result,station)
  return result
}
export type SornainenNorthApron=NonNullable<ReturnType<typeof createSornainenNorthApron>>
export const isSornainenNorthApron=(fit:SornainenNorthApron|undefined,station:Station)=>
  !!fit&&issued.get(fit)===station
