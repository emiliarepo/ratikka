import {Group} from 'three'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// HMT 1:400 p.3 (2021-02-12), registered to independent plaza/stair
// controls. These are actual XZ observations, not surveyed floor Y.
// The existing passenger deck remains the immutable level reference.
// https://ahjojulkaisu.hel.fi/DAA7AC80-8E6A-CE28-A27E-77CF10500002.pdf
const comb=[788.905,-1969.316] as const,cross=[785.532,-1964.086] as const,aisle=[783.945,-1959.453] as const
const perimeter=[
  [729.7,-6,-1805.5709],[786.9209,-6,-1911.0496],[750.9038,-6,-1929.88],[694.2217,-6,-1824.1108]
] as const
const width=2.16, head=2.77, radius=.29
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
  const fittedWidths=[2.44,2.47,2.32,width,width,width]
  const bands:Band[]=centres.map((p,i)=>{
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
  group.name='Sörnäinen · fitted north passenger apron (private source)'
  const art=new Batch(p=>p)
  const pt=(p:XZ,r:number):Point=>[p[0],y+r,p[1]]
  const dark=0x56534e,stone=0xa6a49e,yellow=0xe1b537,soffit=0x46464a,white=0xfff5d9
  const qu=(a:XZ,b:XZ,c:XZ,d:XZ,h:number,color:number,light?:number[])=>
    art.quad(pt(a,h),pt(b,h),pt(c,h),pt(d,h),color,light)
  for(let i=1;i<bands.length;i++){
    const a=bands[i-1],b=bands[i],lo=(d:Band,t:number):XZ=>
      [d.left[0]+(d.right[0]-d.left[0])*t,d.left[1]+(d.right[1]-d.left[1])*t]
    const distance=Math.hypot(a.a[0]-b.a[0],a.a[1]-b.a[1]),n=Math.ceil(distance/.84)
    const mix=(p:XZ,q:XZ,t:number):XZ=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]
    for(let j=0;j<n;j++)for(const [l,r,c] of [[0,.12,dark],[.12,.475,stone],[.475,.525,dark],[.525,.88,stone],[.88,1,dark]] as const){
      const x=j/n,z=(j+1)/n
      qu(mix(lo(a,l),lo(b,l),x),mix(lo(a,r),lo(b,r),x),mix(lo(a,r),lo(b,r),z),mix(lo(a,l),lo(b,l),z),0,c,
        [.9,.89,.94,.94])
    }
    qu(a.left,b.left,b.right,a.right,head,soffit)
    for(const side of ['left','right'] as const){
      for(const [p,q,c] of [[0,.24,dark],[.24,2.43,yellow],[2.43,head,soffit]] as const)
        art.quad(pt(a[side],p),pt(b[side],p),pt(b[side],q),pt(a[side],q),c,[.66,.66,.83,.83])
    }
    for(let j=0;j<distance-1.05;j+=3.6){
      const s=(j+.57)/distance,t=(j+1.3)/distance
      qu(mix(lo(a,.39),lo(b,.39),s),mix(lo(a,.61),lo(b,.61),s),
         mix(lo(a,.61),lo(b,.61),t),mix(lo(a,.39),lo(b,.39),t),head-.035,white,[1.65,1.65,1.65,1.65])
    }
  }
  const dispose=art.finish(group)
  const result=Object.freeze({group,contact,headroom:head-.035,wallHalf:width,
    floorY:y,stations:centres,sections:rows,toeSection:Object.freeze({left:bands[0].left,right:bands[0].right}),contains:owns,canStand,
    bodyFoot:(u:number,v:number)=>world([u,0,v]),
    dispose(){issued.delete(result);group.removeFromParent();dispose()},
  })
  issued.set(result,station)
  return result
}
export type SornainenNorthApron=NonNullable<ReturnType<typeof createSornainenNorthApron>>
export const isSornainenNorthApron=(fit:SornainenNorthApron|undefined,station:Station)=>
  !!fit&&issued.get(fit)===station
