import {deckFinish,studyWeather} from '../bridges/finish.js'
import {BackSide,Float32BufferAttribute} from 'three'
import {Batch,group,paint,xyz,lerp3} from '../view/mesh.js'
import {clamp} from '../core/route.js'
import {bridgeLevel} from '../core/spatial.js'

const surfaceColors={
  6:0xb7b3aa,7:0x66696e,8:0x995646,10:0xbbafa4,11:0x998e85,
  12:0xc0b7ad,13:0x888684,19:0xa7a39a
}
const concrete=0xa29d94, fascia=0x9f9e96,steel=0x677577, cap=0x878d87
function rail(m,a,b){
  const n=Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[2]-b[2])/2.3))
  const raised=(p,y)=>[p[0],p[1]+y,p[2]]
  for(let i=0;i<n;++i){
    const c=lerp3(a,b,i/n)
    m.beam(raised(c,.05),raised(c,1.144),.064,.068,steel)
    for(let k=1;k<11;k++){
      const v=lerp3(a,b,(i+k/11)/n)
      m.beam(raised(v,.237),raised(v,1.02),.019,.021,cap)
    }
  }
  for(const [h,w,color] of [[.078,.164,0xc0b8a8],[.24,.058,steel],[1.025,.046,steel],[1.145,.068,cap]]){
    m.beam(raised(a,h),raised(b,h),w,w,color)
  }
}
function build(d,mat,fittings){
  const slab=new Batch(),detail=new Batch(),coords=[]
  const [x,z,u,v,L]=d.axis
  const depth=d.depth??clamp(.05*L,.53,1.35)
  const base=(a,dy)=>[a[0],a[1]-dy,a[2]]
  for(const [kind,id,pts] of d.faces){
    const color=surfaceColors[kind]||concrete
    for(let i=0;i<pts.length;i+=9){
      const j=slab.p.length/3
      for(const k of [i,i+3,i+6])slab.vertex(pts.slice(k,k+3),color)
      for(const k of [i,i+3,i+6]){
        const a=pts[k]-x,b=pts[k+2]-z
        coords.push(b*u-a*v,a*u+b*v,kind===7&&d.name==='Hakaniemensilta'?31:kind)
      }
      slab.i.push(j,j+1,j+2)
      if(kind===12)continue
      for(const k of [i+6,i+3,i])slab.vertex(base(pts.slice(k,k+3),depth),0x6a6c68)
      coords.push(0,0,0,0,0,0,0,0,0)
      slab.i.push(j+3,j+4,j+5)
    }
  }
  for(const rim of [d.rim,...d.flanks||[]])for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i]
    if(Math.hypot(a[0]-b[0],a[2]-b[2])<.045)continue
    slab.quad(base(a,0),base(b,0),base(b,depth),base(a,depth),fascia)
    if(a[3]){
      slab.beam(base(a,.08),base(b,.08),.238,.189,concrete)
      slab.beam(base(a,depth*.84),base(b,depth*.84),.094,.109,0x676863)
      rail(detail,a,b)
    }
  }
  // Estimate the support spacing only for large crossings. Short canal
  // bridges remain clear of the navigable channel.
  for(const [x,h,z,tx,tz,flank] of d.supports||[]){
    const y=h-depth+.012,span=flank?2.36:3.88
    const point={x,y,z,tx,tz}
    slab.post([x,-.39,z],flank?.56:.71,y+.39,0x927f71,flank?.68:.92,12)
    slab.axis(point,0,-.238,0,span*1.9,.525,1.51,0xa8a496)
    slab.axis(point,0,-.045,0,span*1.82,.122,1.95,0xbfb8ab)
    slab.post([x,-.41,z],flank?.75:1,1.14,0x71675e,flank?.75:1,12)
  }
  const count=d.supports?0:Math.floor(L/(d.way==='w442579249'?30:42))
  const spread=d.outline.map(([a,b])=>(b-z)*u-(a-x)*v)
  const width=Math.max(...spread)-Math.min(...spread)
  for(let k=1;k<=count;k++){
    const t=k/(count+1),a=x+u*L*t,b=z+v*L*t
    const h=bridgeLevel(d.axis,a,b)-depth+.031
    const p={x:a,y:h,z:b,tx:u,tz:v}
    const span=Math.min(width*.41,6.65)
    const start=width<7?[0]:[-span*.56,span*.56]
    for(const side of start){
      slab.post(xyz(p,side,-h-.33),.625,h+.37,0x96948c,.736,12)
      slab.post(xyz(p,side,-h-.34),.764,.98,0x696b65,.754,12)
    }
    slab.axis(p,0,-.268,0,span*1.94,.571,1.45,0xa8a496)
  }
  const main=slab.mesh(mat,'deck '+(d.name||d.way),true)
  if(main){
    const attrs=new Float32Array(slab.p.length)
    attrs.set(coords)
    main.geometry.setAttribute('lane',new Float32BufferAttribute(attrs,3))
  }
  const fine=detail.mesh(fittings,'railings '+d.way)
  return {x:x+u*L*.5,z:z+v*L*.5,main,fine,L}
}
export function otherBridges(paths,weather){
  const root=group('Muut sillat'),mat=deckFinish(paint(),'SECONDARY',weather?.u??studyWeather()),fittings=paint(),list=[]
  // The slab has a reverse-wound soffit. Cast from that skin so the sun
  // cannot write the receiving carriageway into its own shadow footprint.
  mat.shadowSide=BackSide
  for(const deck of paths.crossings||[]){
    const model=build(deck,mat,fittings)
    if(model.main)root.add(model.main)
    if(model.fine)root.add(model.fine)
    list.push(model)
  }
  function update(p){
    for(const item of list){
      const dist=Math.hypot(p.x-item.x,p.z-item.z)-item.L*.53
      if(item.main){
        item.main.visible=dist<2200
        item.main.castShadow=dist<175
      }
      if(item.fine)item.fine.visible=dist<501
    }
  }
  return {root,update}
}
