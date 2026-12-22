import {bridgeLevel} from '../../ground/spatial.js'
import {Batch,group,paint,type Point,type Vertex} from '../../../render/mesh.js'
import type {DeckAxis} from './packed.js'

export function opastinsilta({axis,outline}:DeckAxis,well:Vertex[]){
  const [x,z,u,v,length]=axis
  const root=group('Opastinsilta'),steel=new Batch(),glass=new Batch()
  const local=(a:number,b:number)=>({s:(a-x)*u+(b-z)*v,r:(b-z)*u-(a-x)*v})
  const outside=outline.map(([a,b])=>local(a,b))
  const inside=well.map(([a,,b])=>local(a,b))
  const point=(s:number,r:number,h:number):Point=>{
    const a=x+s*u-r*v,b=z+s*v+r*u
    return [a,bridgeLevel(axis,a,b)+h,b]
  }
  const frame=0x535e66,trim=0xa7afb1
  function wall(start:number,end:number,edge:(s:number)=>number,bays:number){
    const at=(s:number,h:number)=>point(s,edge(s),h)
    for(let i=0;i<bays*2;i++){
      const a=start+(end-start)*i/(2*bays),b=start+(end-start)*(i+1)/(2*bays)
      steel.beam(at(a,.15),at(b,.15),.29,.3,frame)
      steel.beam(at(a,3.55),at(b,3.55),.29,.26,frame)
      steel.beam(at(a,i%2?3.46:.23),at(b,i%2?.23:3.46),.23,.19,frame)
      for(const h of [1.12,2.77])steel.beam(at(a,h),at(b,h),.065,.047,trim)
      steel.beam(at(a,.27),at(a,3.44),.07,.06,trim)
      glass.quad(at(a,.28),at(b,.28),at(b,3.44),at(a,3.44),0x92b7c1)
    }
  }
  // The packed outline and the light well taper independently.
  const west=Math.min(...inside.map(p=>p.s)),east=Math.max(...inside.map(p=>p.s))
  for(const side of [-1,1]){
    function edge(points:typeof inside,start:number,end:number){
      const corner=(s:number)=>points.reduce((best,p)=>side*p.r-Math.abs(p.s-s)>side*best.r-Math.abs(best.s-s)?p:best)
      const a=corner(start),b=corner(end)
      return (s:number)=>a.r+(b.r-a.r)*(s-a.s)/(b.s-a.s)
    }
    const outer=edge(outside,0,length),inner=edge(inside,west,east)
    const start=.13,end=length-.13
    wall(start,end,s=>outer(s)-side*.15,11)
    wall(west,east,s=>inner(s)+side*.15,7)
    for(let i=0;i<22;i++){
      const a=start+(end-start)*i/22,b=start+(end-start)*(i+1)/22
      const mid=(a+b)/2
      steel.beam(point(a,(outer(a)+inner(a))/2,3.78),point(b,(outer(b)+inner(b))/2,3.78),
        Math.abs(outer(mid)-inner(mid)),.22,trim)
    }
  }
  for(const s of [west,east]){
    const ends=inside.filter(p=>Math.abs(p.s-s)<.02).map(p=>p.r)
    const lo=Math.min(...ends),hi=Math.max(...ends)
    for(const h of [.09,1.15])steel.beam(point(s,lo,h),point(s,hi,h),.1,.1,frame)
    glass.quad(point(s,lo,.1),point(s,hi,.1),point(s,hi,1.14),point(s,lo,1.14),0x92b7c1)
  }
  const frameMaterial=paint(),glassMaterial=paint({transparent:true,opacity:.32,depthWrite:false})
  steel.add(root,frameMaterial,'Opastinsilta steel',true)
  glass.add(root,glassMaterial,'Opastinsilta glass')
  const release=root.userData.dispose
  root.userData.dispose=()=>{
    release()
    frameMaterial.dispose()
    glassMaterial.dispose()
  }
  return root
}
