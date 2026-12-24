import {paint} from '../../parts/platforms/finishes.js'
import {hallStrip} from '../../parts/platforms/wayfinding.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {CanvasTexture,Group,Vector2} from 'three'
import {planTriangles} from '../../parts/hall/deck.js'

import {reflectLindens} from './skylight.js'
import {facet,perforation,spotlight} from './material.js'
import {aaltoTietotieRing} from './b-approach.js'
export {aaltoTietotieBuilding} from './b-approach.js'
const black=0x202426,steel=0x484b4a,granite=0x858782

function tietotiePavilion(site:Group,solid:Batch,panes:Batch,high:boolean,open:boolean){
  const n=-site.rotation.y,c=Math.cos(n),s=Math.sin(n)
  const ring=aaltoTietotieRing.map(([x,z])=>{
    const a=x-site.position.x,b=z-site.position.z
    return new Vector2(a*c+b*s,b*c-a*s)
  })
  const box=solid.box.bind(solid)
  const point=({x,y:z}:Vector2,y:number):Point=>[x,y,z]
  const highSide=ring[0].clone().lerp(ring[1],.714),highEnd=ring[1].clone().lerp(ring[2],.441)
  const front=new Vector2(ring[0].x,-2.62),returnEdge=new Vector2(ring[5].x,-1.47)
  const roof=[front,highSide,highEnd,ring[2],ring[3],ring[4],returnEdge]
  const heights=[5.14,5.86,5.98,5.21,4.87,4.74,4.57]
  const joint=(a:Point,b:Point,h:number):Point=>[
    a[0]+(b[0]-a[0])*h,a[1]+(b[1]-a[1])*h,a[2]+(b[2]-a[2])*h]
  function ridge(a:Point,b:Point){
    const l=Math.hypot(b[0]-a[0],b[2]-a[2]),dx=.027*(b[2]-a[2])/l,dz=.027*(a[0]-b[0])/l
    const cap=([x,y,z]:Point,k:number):Point=>[x+k*dx,y+.055,z+k*dz]
    for(const k of [-1,1])solid.quad(a,b,cap(b,k),cap(a,k),steel)
    solid.quad(cap(a,-1),cap(b,-1),cap(b,1),cap(a,1),0x6a6b69)
  }
  function sheet(a:Point,b:Point,c:Point,color:number){
    solid.quad(a,b,c,c,color)
    if(!high)return
    const length=Math.hypot(b[0]-a[0],b[2]-a[2]),count=Math.ceil(length/.63)
    for(let i=1;i<count;i++)ridge(joint(a,b,i/count),joint(c,b,i/count))
  }
  const corner=point(ring[1],.47),side=point(highSide,heights[1]),end=point(highEnd,heights[2])
  sheet(side,end,corner,0x44444a)
  ridge(corner,side);ridge(corner,end);ridge(end,side)
  for(const [a,b,d] of planTriangles(roof.map(p=>[p.x,p.y]))){
    const p=point(roof[a],heights[a]),q=point(roof[b],heights[b]),r=point(roof[d],heights[d])
    sheet(p,q,r,0x393a3e)
  }
  function face(p:Vector2,q:Vector2,top:number,finish:number,sill:number,lintel:number,kind:'glass'|'solid'|'front'){
    const length=p.distanceTo(q),glazed=kind==='glass'||kind==='front'
    const count=Math.ceil(length/(high?.57:1.15))
    const sample=(t:number)=>p.clone().lerp(q,t)
    const outward=new Vector2((q.y-p.y)/length,(p.x-q.x)/length)
    for(let i=0;i<count;i++){
      const l=i/count,r=(i+1)/count,a=sample(l),b=sample(r)
      const u=sill+(lintel-sill)*l,v=sill+(lintel-sill)*r
      const m=top+(finish-top)*l,n=top+(finish-top)*r
      solid.quad(point(a,u),point(b,v),point(b,n),point(a,m),i%4?0x38383c:0x333438,[.78,.81,1.22,1.19])
      if(high){
        const d=a.clone().addScaledVector(outward,.039)
        solid.quad(point(a,u),point(d,u),point(d,m),point(a,m),0x212329)
        solid.quad(point(d,u),point(d.clone().lerp(b,.044),u),point(d.clone().lerp(b,.044),m),point(d,m),0x727274)
      }
    }
    const panels=Math.ceil(length/(glazed?1.69:1.17))
    for(let i=0;i<panels;i++){
      const l=i/panels,r=(i+1)/panels,a=sample(l),b=sample(r)
      const u=sill+(lintel-sill)*l,v=sill+(lintel-sill)*r
      const base=kind==='front'?-.05:.35
      solid.quad(point(a,-1.34),point(b,-1.34),point(b,base),point(a,base),i%3?0x585554:0x5b5855,[.46,.54,.91,.93])
      solid.quad(point(a,base),point(b,base),point(b,base+.051),point(a,base+.051),granite)
      if(high&&base>0){
        const inset=(d:number)=>point(a.clone().lerp(b,d).addScaledVector(outward,.008),base)
        solid.quad(point(a,-1.04),point(a.clone().lerp(b,.01),-1.04),inset(.01),inset(0),0x312f30)
        for(const y of [.01,-.33,-.67]){
          const c=a.clone().addScaledVector(outward,.01),d=b.clone().addScaledVector(outward,.01)
          solid.quad(point(c,y),point(d,y),point(d,y+.012),point(c,y+.012),0x252327)
        }
      }
      const m=glazed&&open?panes:solid
      m.quad(point(a,base),point(b,base),point(b,v),point(a,u),glazed?0x506169:0x333237,[.42,.51,1.25,1.16])
      const side=a.clone().lerp(b,Math.min(.2,.044/a.distanceTo(b)))
      side.addScaledVector(outward,.013)
      solid.quad(point(a,base),point(side,base),point(side,u),point(a,u),black)
      if(glazed)solid.quad(point(a,u-.04),point(b,v-.04),point(b,v),point(a,u),black)
    }
  }
  const sill=.407
  face(ring[0],highSide,5.32,heights[1],4.24,2.88,'glass')
  face(highSide,ring[1],heights[1],corner[1],2.88,sill,'glass')
  face(ring[1],highEnd,corner[1],heights[2],sill,3.54,'glass')
  face(highEnd,ring[2],heights[2],heights[3],3.54,2.86,'glass')
  face(ring[2],ring[3],heights[3],heights[4],2.86,3.49,'solid')
  face(ring[3],ring[4],heights[4],heights[5],3.49,3.46,'solid')
  face(ring[4],returnEdge,heights[5],heights[6],3.46,3.87,'solid')
  face(ring[5],ring[6],4.54,4.52,3.46,3.65,'solid')
  face(ring[6],ring[7],4.52,4.45,3.65,3.89,'solid')
  face(ring[8],ring[9],5.21,5.32,4.46,4.24,'front')
  face(ring[9],ring[0],5.32,5.32,4.24,4.24,'glass')
  const leading=point(front,heights[0]),inside=point(returnEdge,heights[6])
  function trim(a:Point,b:Point){
    const lower=([x,y,z]:Point):Point=>[x,y-.45,z]
    const len=Math.hypot(a[0]-b[0],a[2]-b[2]),n=Math.ceil(len/.54)
    for(let i=0;i<n;i++){
      const l=joint(a,b,i/n),r=joint(a,b,(i+1)/n)
      solid.quad(lower(l),lower(r),r,l,i%4?0x484749:0x403f41,[.6,.64,1.1,1.22])
      if(high)solid.quad(lower(l),lower(joint(l,r,.045)),joint(l,r,.045),l,0x1d1b1b)
    }
    ridge(a,b)
  }
  trim(leading,inside)
  trim(leading,point(ring[0],5.32))
  const map=perforation(high),copper=new Batch(p=>p,map,undefined,([x,,z])=>[x*1.14,z*1.14])
  const vertices=[point(front,4.69),point(returnEdge,4.12),point(ring[5],4.22),point(ring[0],4.87)]
  const well:Point=[-.83,4.57,.14]
  for(const [i,p] of vertices.entries()){
    const q=vertices[(i+1)%4]
    solid.quad(p,q,well,well,0x332627)
    const count=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/2.3)
    for(let j=0;j<count;j++){
      const a=joint(p,q,j/count),b=joint(p,q,(j+1)/count)
      facet(copper,a,b,well,()=>0xa15c41,j%3===0?.81:1.04)
    }
  }
  for(const [x,y,z] of [[-.27,4.49,-1.34],[1.83,4.55,-.84],[-3.72,4.24,-.64]]){
    box(x,y,z,1.37,.11,.21,black)
    for(const d of [-.51,-.17,.17,.51])spotlight(solid,[x+d,y,z],high)
  }
  box(0,2.67,.019,6.74,2.33,.16,black)
  for(const k of [-1,1]){
    const x=k*2.88
    ;(open?panes:solid).quad([x-.48,0,-.045],[x+.48,0,-.045],[x+.48,2.68,-.045],[x-.48,2.68,-.045],0x526265)
    box(k*3.32,-.035,.051,.12,4.39,.17,black)
    box(x,-.045,-.06,.96,.16,.13,steel)
    box(x,.88,-.069,.96,.023,.04,0xbdc4c6)
    box(k*2.87,.9,-1.12,.06,.062,2.16,0xc0c1bf)
    for(const z of [-2.18,-.21])box(k*2.87,-.08,z,.055,1.02,.054,0x939698)
  }
  const done=copper.finish(site)
  return ()=>{done();map.dispose()}
}

// x is across the verified opening, −z faces the approach. At A only the
// metro threshold is modelled: existing Väre/A Bloc owns the building.
export function aaltoPortal(site:Group,map:CanvasTexture|undefined,campus:boolean,high:boolean,openCampus=false,openTietotie=false){
  const width=campus?4.84:5.27,height=campus?.38:.54,h=Math.round(1024*height/width)
  const signMap=paint(1024,h,c=>hallStrip(c,0,h,'Aalto-yliopisto','Aalto-universitetet',campus?'A':'B',{lift:campus}))
  const solid=new Batch(p=>p),panes=new Batch(p=>p),signs=new Batch(p=>p,signMap)
  const box=solid.box.bind(solid)
  function fascia(x:number,y:number,z:number){
    box(x,y-.05,z+.088,width+.09,height+.1,.12,black)
    signs.quad([x+width/2,y,z],[x-width/2,y,z],[x-width/2,y+height,z],[x+width/2,y+height,z],0xffffff)
  }
  function opening(x:number,width:number,z:number,retracted=false){
    for(const k of [-1,1]){
      const e=x+k*width/2
      box(e,-.03,z+.15,.12,2.77,.34,steel)
      box(e,.08,z+.34,.33,2.58,.19,black)
    }
    const edge=width/2-.15, gap=retracted?1.36:0, a=edge-gap
    // Keep the campus portal open in the physical pilot: the opaque
    // legacy door relief must not cover the actual walkable aperture.
    for(const k of [-1,1]){
      const l=x+k*(gap+a/2)
      const panel=openTietotie?panes:solid
      panel.quad([l-a*.47,.11,z+.48],[l+a*.47,.11,z+.48],[l+a*.47,2.6,z+.48],[l-a*.47,2.6,z+.48],
        0x566367,[.38,.55,1.31,1.04])
      box(l,.92,z+.44,a*.87,.035,.038,0xa9aea9)
      box(l+Math.sign(k)*a*.48,.11,z+.45,.044,2.47,.05,steel)
    }
    box(x,2.625,z+.23,width,.11,.44,steel)
  }
  let release:(()=>void)|undefined
  if(campus){
    const w=4.8,z=.11
    opening(0,w,z,openCampus)
    box(0,2.72,.24,w+.55,.84,.83,black)
    fascia(0,2.83,-.2)
    box(-w*.54,-.055,.45,.54,3.54,.9,0x423e38)
    box(w*.54,-.055,.45,.62,3.54,.9,0x423e38)
    // Restrained A Bloc lintel and white blade soffit at the public door.
    box(0,3.52,-.72,5.75,.20,1.85,black)
    for(let i=0;i<5;i++){
      const d=-.28-i*.28
      box(0,3.49,d,5.45,.031,.071,0xe1e0d9)
    }
    box(0,3.425,-1.34,.53,.061,.084,0xe4dec8)
  }else{
    release=tietotiePavilion(site,solid,panes,high,openTietotie)
    opening(0,4.92,-.13,openTietotie)
    fascia(0,2.74,-.182)
  }
  const done=solid.finish(site),doneSign=signs.finish(site),glazed=openTietotie?panes.finish(site,.36):undefined
  const reflections=openTietotie&&high?reflectLindens(site,true):undefined
  return {site,map:signMap,dispose(){reflections?.dispose();done();doneSign();glazed?.();release?.();signMap.dispose();map?.dispose()}}
}
