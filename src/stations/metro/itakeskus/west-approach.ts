import {Group,Plane,Vector3,type MeshLambertMaterial,type PerspectiveCamera} from 'three'
import {Batch} from '../../../render/mesh.js'
import {alignment,type Direction} from '../../tunnel/alignment.js'
import {itisFineLip,itisFormationMask} from './formation-mask.js'
import type {Station,Point} from '../../parts/platforms/frame.js'

type Side={heel:Point;crown:Point;band:Point}
const centre=(p:Point,q:Point,b:number):Point=>p.map((x,i)=>x+(q[i]-x)*b) as Point

// The station box ends before Marjaniementie. Values are an authored
// visual envelope of its documented common deck, not measured soffit or
// parking dimensions. The two measured mouth edges are skewed; a common
// planar s setback would cover several metres of real open-air track.
export const itisWestBounds={
  west:[174.0,279.35],
  east:[21254.0,21131.4],
  waist:3.25,
  roof:4.25,
  roofDepth:.32,
} as const

/** Visual only: no route, switch, structure collider or surface changes. */
export function createItisWestApproach(dirs:readonly Direction[],stations:readonly Station[],mat:MeshLambertMaterial,formationView=false){
  const [e,w]=dirs
  const west=w?.corridorSections?.find(s=>s.way===300905151)
  const east=e?.corridorSections?.find(s=>s.way===7970703)
  if(e?.id!==0||w?.id!==1||!west||!east||west.kind!=='covered'||east.kind!=='covered'||
     Math.abs(west.fromS-170.673259)>.002||Math.abs(west.toS-281.940674)>.002||
     Math.abs(east.fromS-21129.143852)>.002||Math.abs(east.toS-21254.058363)>.002)
    throw Error('Western Itäkeskus cover needs the exact reviewed railway')
  const cover=new Group()
  cover.name='Itäkeskus western cover · fitted public route'
  const a=alignment(w,stations),b=alignment(e,stations)
  const segments=48
  const {west:[w0,w1],east:[e0,e1],waist,roof,roofDepth}=itisWestBounds
  const rows=[] as {west:Side;east:Side}[]
  for(let i=0;i<=segments;i++){
    const u=i/segments,sa=w0+(w1-w0)*u,sb=e0+(e1-e0)*u
    const aw=a.pose(sa),be=b.pose(sb)
    const y=Math.max(aw.y,be.y),base=Math.min(aw.y,be.y)-.35
    const width=Math.hypot(aw.x-be.x,aw.z-be.z)
    if(width<16.45||width>24||y+roof+roofDepth>10.2)
      throw Error('Western Itäkeskus visual envelope escaped the reviewed footprint')
    function side(p:typeof aw,map:typeof a,s:number):Side{
      const next=map.pose(s+.25),prev=map.pose(s-.25)
      const tx=next.x-prev.x,tz=next.z-prev.z,k=waist/Math.hypot(tx,tz)
      // Both clear walls are outward/right of the respective track;
      // the diagonal road edge must not reduce either lateral margin.
      const x=p.x-tz*k,z=p.z+tx*k
      return {heel:[x,base,z],band:[x,base+1.02,z],crown:[x,y+roof,z]}
    }
    rows.push({west:side(aw,a,sa),east:side(be,b,sb)})
  }
  const ceiling=new Batch(),walls=new Batch(),bed=new Batch(),details=new Batch()
  const wing=new Batch()
  const slab=[0x9b9590,0x928d89],lining=[0x96928c,0x8e8a84],low=0x5d5c57,gravel=0x454541
  const provedBed:([Point,Point,Point,Point])[]=[],provedApron:typeof provedBed=[]
  for(let i=1;i<rows.length;i++){
    const u=rows[i-1],v=rows[i],variety=Math.floor(i/3)%2
    ceiling.quad(u.west.crown,u.east.crown,v.east.crown,v.west.crown,slab[variety])
    const base:[Point,Point,Point,Point]=[u.west.heel,v.west.heel,v.east.heel,u.east.heel]
    bed.quad(...base,gravel)
    if(i>segments/2)provedBed.push(base)
    for(const k of ['west','east'] as const){
      const a=u[k],b=v[k]
      walls.quad(a.heel,a.band,b.band,b.heel,low)
      walls.quad(a.band,a.crown,b.crown,b.band,lining[variety])
      if(i%4===0&&i!==rows.length-1){
        // Narrow concrete pour joints and understated white service light;
        // finish choices are approximation, no signal/door functionality.
        const inward=k==='west'?'east':'west'
        const wall=centre(b.crown,v[inward].crown,.007)
        const foot=centre(b.heel,v[inward].heel,.007)
        details.beam(foot,wall,.036,.035,0x77746f)
        const p=centre(a.crown,u[inward].crown,.04),q=centre(b.crown,v[inward].crown,.04)
        p[1]-=.12;q[1]-=.12
        details.beam(centre(p,q,.32),centre(p,q,.86),.10,.055,0xc0bca7)
      }
    }
  }
  // Existing concrete road edge spans over the opening, not through it.
  const tail=rows.at(-1)!
  let fineLip:[Point,Point,Point,Point]|undefined
  if(formationView){
    // LiDAR shows about +5.0 m of lower open formation immediately
    // outside both skewed lips. Continue the bed for a few metres to
    // join the real terrain, not a dead end into the global sea layer.
    function apron(map:typeof a,s:number,y:number):Point{
      const p=map.pose(s),n=map.pose(s+.25),q=map.pose(s-.25)
      const dx=n.x-q.x,dz=n.z-q.z,k=waist/Math.hypot(dx,dz)
      return [p.x-dz*k,y,p.z+dx*k]
    }
    const midW=apron(a,w1+6.85,4.93),midE=apron(b,e1-7.3,4.93)
    // Keep almost all real fine terrain outside. Only the low part of
    // the skew just beneath the mapped overhead edge can use the
    // same supported replacement in both terrain renderers.
    fineLip=[tail.west.heel,apron(a,w1+itisFineLip[0],4.93),
      apron(b,e1-itisFineLip[1],4.93),tail.east.heel]
    // The skew projects differently along outside walls than along the
    // tracks themselves. Keep both new endpoints inside the plane
    // through the mapped, independent rail-centre portal coordinates.
    const wp=a.pose(west.toS),ep=b.pose(east.fromS)
    if(fineLip.some(p=>(ep.x-wp.x)*(p[2]-wp.z)-(ep.z-wp.z)*(p[0]-wp.x)>=-.05))
      throw Error('Western Itäkeskus fine render mask escaped the mapped mouth')
    const first:[Point,Point,Point,Point]=[fineLip[1],midW,midE,fineLip[2]]
    const seam:[Point,Point,Point,Point]=[midW,apron(a,w1+11.25,4.98),apron(b,e1-11.75,4.91),midE]
    for(const strip of [fineLip,first,seam])bed.quad(...strip,gravel)
    provedApron.push(first,seam)

    // The surveyed exterior levels differ markedly by side: the north
    // terrace is near +6.0..6.5, the south road edge +10.7..10.9.
    // Only model the lower retaining junction. The actual upper south
    // road is not a freestanding panel: leave its city geometry as-is
    // rather than stretching one tilted skin up to the +10.9 m datum.
    const returnTop=6.35
    const north=[
      [0,3.25,5.50,10.48,5.97,6.12],[2,3.28,5.55,10.48,5.99,6.14],
      [4,3.30,5.60,10.48,5.95,6.11],[6,3.32,5.62,10.48,6.03,6.19],
      [9,3.38,5.65,10.48,6.15,6.34],[12.5,3.45,5.74,10.48,6.24,6.53],
    ]
    const south=[
      [0,3.25,4.35,8.35,10.81,10.93],[2,3.27,4.41,8.35,10.79,10.90],
      [4,3.35,4.78,8.45,10.80,10.88],[6,3.46,5.23,8.60,10.74,10.86],
      [9,3.66,6.39,8.75,10.69,10.78],[12.5,3.95,7.61,8.95,10.62,10.69],
    ]
    for(const [map,anchor,sign,profile] of [[a,w1,1,north],[b,e1,-1,south]] as const){
      const shape=profile.map(([u,f,m,l,ym,yl])=>{
        const s=anchor+sign*u,p=map.pose(s),n=map.pose(s+.25),q=map.pose(s-.25)
        const dx=n.x-q.x,dz=n.z-q.z,k=Math.hypot(dx,dz)
        const point=(v:number,y:number):Point=>[p.x-dz*v/k,Math.min(y,returnTop),p.z+dx*v/k]
        return [point(f,4.86),point(m,ym),point(l,yl)]
      })
      for(let i=1;i<shape.length;i++){
        const [u,v]=[shape[i-1],shape[i]]
        wing.quad(u[0],v[0],v[1],u[1],0x8c867c)
        wing.quad(u[1],v[1],v[2],u[2],0x625e55)
      }
    }
  }
  const ground=fineLip?itisFormationMask(provedBed,provedApron,fineLip):undefined
  const [a0,b0]=[tail.west.crown,tail.east.crown]
  const top=(p:Point):Point=>[p[0],formationView?10.69:p[1]+roofDepth,p[2]]
  ceiling.quad(a0,b0,top(b0),top(a0),0x7d7771)
  // Eye sees the real city only on the open side of this skew portal.
  // This plane renders no geometry and does not change train admission.
  const gate=new Plane().setFromCoplanarPoints(
    new Vector3(...a0),new Vector3(...b0),new Vector3(...top(a0)))
  const inner=new Vector3(...rows[0].west.crown)
  if(gate.distanceToPoint(inner)>0)gate.negate()
  const gateCentre=new Vector3(...centre(a0,b0,.5)),look=new Vector3()
  const clip=[gate]
  const children=[
    ceiling.add(cover,mat,'Itis west deck underside'),walls.add(cover,mat,'Itis west concrete sides'),
    bed.add(cover,mat,'Itis west rail formation'),details.add(cover,mat,'Itis west surface joints'),
    wing.add(cover,mat,'Itis west measured shoulder returns'),
  ]
  return {group:cover,ground,sightline(camera:PerspectiveCamera){
    const p=camera.position
    if(!cover.parent||Math.abs(p.y-7.7)>5||Math.hypot(p.x-gateCentre.x,p.z-gateCentre.z)>133||
       gate.distanceToPoint(p)>5||camera.getWorldDirection(look).dot(gate.normal)<.27)return
    return clip
  },update({x,y,z}:{x:number;y:number;z:number}){
    cover.visible=Math.abs(y-6)<31&&Math.hypot(x-7222,z+4447)<315
  },dispose(){
    cover.removeFromParent()
    for(const child of children)child?.userData.dispose()
    cover.clear()
  }}
}
