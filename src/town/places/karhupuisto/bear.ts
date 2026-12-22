import {Batch, linePose, xyz, type Point} from '../../../render/mesh.js'

// Original little granite bear. The long axis of the surveyed foot points
// down the slope. All measurements above the plinth are interpretations.
export function bear(m:Batch, corners:Point[], near:boolean){
  const [a,b,c]=corners
  const p=linePose((a[0]+c[0])/2,Math.max(...corners.map(v=>v[1])),(a[2]+c[2])/2,
    Math.atan2(b[2]-c[2],b[0]-c[0]))
  const width=Math.hypot(b[2]-a[2],b[0]-a[0]), length=Math.hypot(b[2]-c[2],b[0]-c[0])
  m.axis(p,0,.105,0,width,.52,length,0x806963)
  m.axis(p,0,.464,0,width-.11,.202,length-.11,0xac8880)
  m.axis(p,0,.593,0,width-.07,.07,length-.07,0xcfaaa0)
  if(near){
    m.axis(p,0,.221,length/2+.011,.36,.15,.025,0x635749)
    for(let i=0;i<3;i++)m.axis(p,0,.249-i*.03,length/2+.025,.232-i*.031,.011,.005,0xb7a381)
  }
  // Loft the back, shoulder hump, brow and tapered muzzle together. Facet
  // colours break up the large sunny faces without a photographic texture.
  type Section = [along:number, y:number, radius:number, height:number]
  const stone=[0xa36c60,0xa97568,0xb37e6e,0x996357,0xab7867,0xa27469]
  function carve(offset:number,sections:Section[],n:number,ink?:number){
    let prev:Point[]=[]
    for(const [j,[d,y,w,h]] of sections.entries()){
      const ring:Point[]=[]
      for(let i=0;i<n;i++){
        const angle=(i+.5)*Math.PI*2/n
        ring.push(xyz(p,offset+w*Math.cos(angle),y+h*Math.sin(angle),d))
      }
      if(j)for(let i=0;i<n;i++){
        const next=(i+1)%n
        m.quad(prev[i],prev[next],ring[next],ring[i],ink??stone[(i*5+j*7+Math.floor(i*j/3))%stone.length])
      }
      const end=j===0||j===sections.length-1
      if(end)for(let i=1;i<n-1;i++){
        const start=m.p.length/3, color=ink??stone[0]
        m.vertex(ring[0],color);m.vertex(ring[i],color);m.vertex(ring[i+1],color)
        m.i.push(start,start+(j?1:2),start+(j?2:1))
      }
      prev=ring
    }
  }
  const n=near?12:8
  carve(0,[[-.81,1.15,.135,.17],[-.73,1.21,.298,.324],[-.49,1.255,.36,.37],
    [-.18,1.274,.337,.397],[.12,1.335,.374,.414],[.289,1.34,.343,.383],
    [.425,1.273,.28,.317],[.54,1.244,.263,.272],[.68,1.175,.235,.245],
    [.741,1.075,.174,.18],[.885,1.021,.12,.099]],n)
  for(const s of [-1,1]){
    carve(.197*s,[[-.74,.955,.091,.26],[-.60,1.043,.164,.411],[-.41,1.08,.165,.437],
      [-.23,1.065,.10,.138]],n)
    carve(.217*s,[[-.61,.71,.123,.082],[-.488,.727,.124,.092],[-.278,.723,.106,.064]],6)
    carve(.216*s,[[.045,1.20,.105,.214],[.225,1.065,.161,.416],
      [.365,1.076,.125,.372],[.463,.957,.078,.199]],n)
    carve(.221*s,[[.237,.732,.114,.10],[.398,.728,.15,.099],[.593,.718,.11,.08]],6)
    carve(.197*s,[[.428,1.442,.052,.066],[.48,1.477,.093,.119],[.539,1.451,.066,.089]],8)
    if(near){
      carve(.172*s,[[.667,1.227,.026,.026],[.706,1.218,.031,.023]],6,0x5c3c39)
      for(let i=0;i<3;i++){
        const side=.22*s+(i-1)*.056
        m.beam(xyz(p,side,.75,.578),xyz(p,side,.694,.612),.014,.016,0x82594e)
      }
    }
  }
  carve(0,[[.844,1.06,.107,.068],[.914,1.045,.082,.054]],8,0x664443)
  carve(0,[[.14,.712,.11,.082],[.4,.711,.272,.215],[.621,.70,.236,.195],[.817,.662,.12,.042]],8,0x875b51)
}
