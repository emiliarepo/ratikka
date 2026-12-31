import {ServiceLights} from '../../../render/service-lights.js'
import type {Material,Object3D} from 'three'
import {mix,clamp} from '../../../core/route.js'
import {Batch,xyz,type LinePose,type Point} from '../../../render/mesh.js'
import type {Section} from './data.js'
import {TrackBed} from './stones.js'
import type {CorridorSection} from '../../../stations/tunnel/alignment.js'
import {eastTrackOwnership} from '../../../stations/metro/east/track-bounds.js'
import {kulosaariFormationOwner,kulosaariFormationSkirt} from '../../../stations/metro/kulosaari/rail-aperture.js'

type Interval=readonly [number,number]
export type EastDirection={
  id:0|1
  points:readonly [number,number,number,number][]
  underpass?:Interval
  bridge?:Interval
  corridorSections?:CorridorSection[]
}
type Row=LinePose & {u:number}
const concrete=0xa7a49b,cap=0xc9c6bb,shade=0x656864,iron=0x414c50
const wall=2.08,cutEnd=175

// Use increasing distance away from the bridge for both tracks. Insert
// the exact span boundaries even when they fall between packed samples.
function track(mouth:Section,d:EastDirection){
  if(!d.underpass||!d.bridge)return
  const side=1-2*d.id,start=d.underpass[d.id],distance=(s:number)=>(s-start)*side
  const exit=distance(d.underpass[1-d.id])
  const near=distance(d.bridge[d.id]),far=distance(d.bridge[1-d.id])
  let points=d.points.filter(([s])=>distance(s)>0)
  if(d.id)points.reverse()
  const newTrack=eastTrackOwnership(d)
  if(newTrack){
    // The verified new rail renderer owns the end of the common
    // corridor; do not extend the legacy Kulosaari scenery under it.
    const border=newTrack.joining
    if(distance(border)<Math.max(far,cutEnd)-.002)throw Error('Conflicting eastern rail scenery ownership')
    const beyond=points.findIndex(p=>distance(p[0])>=distance(border))
    if(beyond<1)throw Error('Missing legacy/new eastern rail handoff')
    const a=points[beyond-1],b=points[beyond]
    const u=(border-a[0])/(b[0]-a[0])
    points=[...points.slice(0,beyond),[border,mix(a[1],b[1],u),mix(a[2],b[2],u),mix(a[3],b[3],u)]]
  }
  const [x,y,z]=xyz(mouth,side*mouth.half,side>0?mouth.south-mouth.y:0)
  const rows:Row[]=[{x,y,z,tx:mouth.tx,tz:mouth.tz,u:0}]
  for(const [s,x,y,z] of points){
    const a=rows.at(-1)!,u=distance(s)
    for(const k of [exit,cutEnd,near,far]){
      if(k<=a.u||k>=u)continue
      const t=(k-a.u)/(u-a.u)
      rows.push({u:k,x:mix(a.x,x,t),y:mix(a.y,y,t),z:mix(a.z,z,t),tx:0,tz:0})
    }
    rows.push({u,x,y,z,tx:0,tz:0})
  }
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i+1]??rows[i],length=Math.hypot(b.x-a.x,b.z-a.z)
    rows[i].tx=(b.x-a.x)/length
    rows[i].tz=(b.z-a.z)/length
  }
  return {rows,side,near,far,exit:rows.find(p=>p.u===exit)!}
}
type Track=NonNullable<ReturnType<typeof track>>

function span(m:Batch,fine:Batch,a:Row,b:Row){
  m.stripe(a,b,-2.16,2.16,-.29,concrete)
  m.stripe(a,b,-1.7,1.7,-.94,shade)
  for(const sign of [-1,1]){
    m.stripe(a,b,sign*2.16,sign*2.16,-.29,cap,-.66)
    m.stripe(a,b,sign*2.16,sign*1.7,-.66,shade,-.94)
    m.stripe(a,b,sign*1.89,sign*1.89,-.29,shade,.12)
    m.stripe(a,b,sign*1.89,sign*2.16,.12,cap)
    m.stripe(a,b,sign*2.16,sign*2.16,.12,concrete,-.29)
    fine.axis(a,sign*2,.68,0,.08,1.15,.08,iron)
    for(const h of [.65,1.22])fine.wire(xyz(a,sign*2,h),xyz(b,sign*2,h),.04,iron)
  }
}

function lining(m:Batch,fine:Batch,lights:ServiceLights,a:Row,b:Row,side:number,end:number,i:number){
  const edge=side*wall,outside=edge+side*.52
  // The north bank drops almost five metres before meeting the ballast.
  function height(p:Row){
    if(p.u<end-2)return 4.31
    return side<0?clamp(5.2-(p.u-58)*.05,.24,5.2):clamp(4.5-(p.u-end)*.42,.24,4.5)
  }
  const h=height(a),k=height(b)
  const inside=a.u<end
  m.quad(xyz(a,edge,-.56),xyz(b,edge,-.56),xyz(b,edge,k),xyz(a,edge,h),inside?0x55595a:concrete)
  m.quad(xyz(a,edge,h),xyz(b,edge,k),xyz(b,outside,k),xyz(a,outside,h),cap)
  m.quad(xyz(a,outside,h),xyz(b,outside,k),xyz(b,outside,-2),xyz(a,outside,-2),shade)
  m.stripe(a,b,edge-side*.025,edge-side*.025,-.53,iron,.12)
  fine.beam(xyz(a,edge,.15),xyz(a,edge,h),.046,.046,shade)
  if(i===0||b.u===cutEnd){
    const p=i===0?a:b,top=height(p)
    m.quad(xyz(p,edge,-.56),xyz(p,edge,top),xyz(p,outside,top),xyz(p,outside,-.56),concrete)
  }
  if(!inside)return
  for(const y of [.65,.84,3.55])fine.wire(xyz(a,edge-side*.05,y),xyz(b,edge-side*.05,y),.038,iron)
  if(i%3===1){
    fine.axis(a,edge-side*.06,3.14,0,.13,.28,1.72,iron)
    lights.tube(xyz(a,edge-side*.14,3.14,-.75),xyz(a,edge-side*.14,3.14,.75),.06,.15)
    fine.axis(a,edge-side*.03,1.22,0,.07,.45,.16,0xe29b33)
  }
}

function buildTrack(tracks:TrackBed,m:Batch,fine:Batch,lights:ServiceLights,{rows,side,near,far}:Track,end:number,kulosaariA:boolean){
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1],bridge=a.u>=near&&a.u<far
    tracks.lay(a,b,side,bridge?'bridge':'bank',a.u,b.u-a.u)
    if(bridge)span(m,fine,a,b)
    else{
      for(const sign of [-1,1]){
        m.stripe(a,b,sign*1.75,sign*1.93,-.51,0x625e55,-.56)
        // Only the old ground-to-formation vertical skins crossed the
        // actual public underpass; keep the rail, ballast and shadow caster.
        const d=sign*1.93
        if(!kulosaariA||!kulosaariFormationSkirt(m,
          [xyz(a,d,-.56),xyz(a,d,-6.5),xyz(b,d,-6.5),xyz(b,d,-.56)],0x777368))
          m.stripe(a,b,d,d,-.56,0x777368,-6.5)
      }
    }
    if(a.u===near||a.u===far){
      const offset=a.u===near?-.42:.42
      m.axis(a,0,-3.47,offset,4.32,6.36,.86,concrete)
      m.axis(a,0,-.8,offset,4.4,.34,.92,shade)
    }
    if(a.u<cutEnd){
      lining(m,fine,lights,a,b,side,end,i)
      m.stripe(a,b,-side*2.58,side*wall,side>0?-.55:-.54,0x52514e)
    }
  }
}

// A line through the two mapped tunnel ends meets the outer walls at
// different stations. Extend the slab to those intersections.
function roofEdge(t:Track,e:Row,w:Row){
  const dx=w.x-e.x,dz=w.z-e.z
  const offset=(p:Row)=>{
    const [x,,z]=xyz(p,t.side*(wall+.24))
    return (x-e.x)*dz-(z-e.z)*dx
  }
  const i=t.rows.findIndex(p=>offset(p)<0),a=t.rows[i-1],b=t.rows[i]
  const f=offset(a)/(offset(a)-offset(b))
  return mix(a.u,b.u,f)
}

function roof(m:Batch,e:Track,w:Track,south:number,north:number){
  function edge(t:Track,u:number){
    const p=t.rows.find(p=>p.u>=u)!
    return xyz(p,t.side*(wall+.24),0,u-p.u)
  }
  const level=([x,,z]:Point,y:number):Point=>[x,y,z]
  const low=8.245,high=8.3
  let a=edge(e,0),d=edge(w,0)
  m.beam(level(a,8.58),level(d,8.58),.7,.66,concrete)
  for(const p of [a,d])m.axis({...e.rows[0],x:p[0],z:p[2]},0,2.1,-.28,.6,5,.56,concrete)
  // Follow the bend. A single chord leaves a slit above the north wall.
  for(let i=1;i<=12;i++){
    const b=edge(e,south*i/12),c=edge(w,north*i/12)
    m.quad(level(a,low),level(b,low),level(c,low),level(d,low),0x42494d)
    m.quad(level(a,high),level(b,high),level(c,high),level(d,high),concrete)
    a=b
    d=c
  }
  m.beam(level(a,8.48),level(d,8.48),.43,.44,cap)
  return [a,d]
}

// Piecewise-linear wall offsets in the terrain fragment shader. Sample
// inside the concrete so neither the bank nor a hole shows through.
function boundary({rows,side}:Track){
  const samples=rows.filter((p,i)=>p.u===cutEnd||p.u<cutEnd&&i%8===0)
  const points=samples.map(p=>xyz(p,side*(wall+.23)))
  let line=''
  for(let i=1;i<points.length;i++){
    const [x,,z]=points[i-1],[u,,v]=points[i]
    if(i<points.length-1)line+='worldPos.x<'+u.toFixed(5)+'?'
    line+=`(${z.toFixed(5)}+(worldPos.x-${x.toFixed(5)})*${((v-z)/(u-x)).toFixed(7)})`
    if(i<points.length-1)line+=':'
  }
  return line
}

export function eastLine(mouth:Section,directions:readonly EastDirection[],kulosaariA=false){
  if(kulosaariA&&!kulosaariFormationOwner(directions))throw Error('Kulosaari rail aperture requires the exact fitted track pair')
  const [e,w]=directions.map(d=>track(mouth,d))
  if(!e||!w)return
  const south=roofEdge(e,e.exit,w.exit),north=roofEdge(w,e.exit,w.exit)
  const m=new Batch(),fine=new Batch(),lights=new ServiceLights()
  const [b,c]=roof(m,e,w,south,north)
  const tracks=new TrackBed(m,fine)
  buildTrack(tracks,m,fine,lights,e,south,kulosaariA)
  buildTrack(tracks,m,fine,lights,w,north,kulosaariA)
  const end=e.rows.find(p=>p.u===cutEnd)!
  // The tracks meet the slanting portal at different distances. Allow the
  // same bed half-width as at the branch mouths, but keep the ballast below.
  const start=mouth.x-2.4,bed=Math.min(mouth.y,mouth.south)-.3
  const shader=`
    if(worldPos.x>${start} && worldPos.x<${end.x} && (worldPos.x>${mouth.x} || worldPos.y>${bed}) &&
       worldPos.z<(${boundary(e)}) && worldPos.z>(${boundary(w)}) &&
       (worldPos.y<8.27 || worldPos.x>${b[0]}+(worldPos.z- (${b[2]}))*${(c[0]-b[0])/(c[2]-b[2])}))discard;
  `
  return {
    cut(x:number,z:number,size:number){
      return x>end.x||x+size<start||z>mouth.z+6||z+size<end.z-6?'':shader
    },
    build(root:Object3D,mat:Material){
      const main=m.add(root,mat,'Kulosaaren rata',true)!
      const detail=fine.add(root,mat,'Kulosaaren rata – ratapölkyt')!
      const {bulbs}=lights,rails=tracks.add(root,'Kulosaaren rata – sepeli')
      const lamps=lights.add(root,bulbs,'Kulosaaren alikulku')!
      const cleanup=lamps.userData.dispose
      lamps.userData.dispose=()=>{cleanup();bulbs.dispose()}
      const last=e.rows.at(-1)!
      // Keep actual builder identity: no display-name search, no new cab mesh.
      return {lamps:lights.lamps,update(x:number,z:number){
        const t=clamp((x-mouth.x)/(last.x-mouth.x),0,1)
        const d=Math.hypot(x-mix(mouth.x,last.x,t),z-mix(mouth.z,last.z,t))
        main.visible=d<2300
        main.castShadow=d<240
        detail.visible=d<435
        if(rails)rails.visible=d<2300
        lamps.visible=Math.hypot(x-mouth.x,z-mouth.z)<435
      }}
    }
  }
}
