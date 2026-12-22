import {DoubleSide,MeshLambertMaterial,type Group} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import {Batch,lerp3,type Point} from '../../../render/mesh.js'

// Kirjokansi above AINOA. The survey rings run clockwise in x,z. Two long
// balcony fronts alternate with stepped gables on each pair of offset wings.
export const towers:ReadonlySet<string>=new Set(['bw496361774','bw496361775','bw713901959','bw713901960','bw713901961'])
const pitch=3.12,levels=7,balconyRun=30,balcony=1.28,terrace=.4
const concrete=0xefece3,frame=0x354250,oak=0xce905e
const panes=[0x658495,0x597382,0x455b69,0x748e9c,0x4f6979,0x899ca1]

function front(batch:Batch,a:Point,b:Point,top:number){
  const length=Math.hypot(b[0]-a[0],b[2]-a[2])
  const dx=(b[0]-a[0])/length,dz=(b[2]-a[2])/length
  const at=(u:number,y:number,d:number):Point=>[a[0]+u*dx+d*dz,y,a[2]+u*dz-d*dx]
  function face(l:number,r:number,y:number,h:number,d:number,color:number){
    batch.quad(at(l,y,d),at(r,y,d),at(r,y+h,d),at(l,y+h,d),color)
  }
  const base=top-levels*pitch
  if(length<balconyRun){
    face(0,length,base,(levels-1)*pitch,.08,concrete)
    const windows=length>10?[.34,.66]:length>6?[.5]:[]
    for(let i=0;i<levels-1;i++)for(const f of windows){
      const x=length*f,y=base+i*pitch+.69,w=f>.5?.41:.68
      face(x-w-.09,x+w+.09,y,1.96,.14,0xb6b8b2)
      face(x-w,x+w,y+.12,1.76,.2,panes[i%panes.length])
    }
    face(0,length,top-pitch,pitch,.09,frame)
    return
  }

  const bays=Math.round(length/1.45),width=length/bays
  for(const x of [0,length]){
    const end=(y:number,h:number,d:number)=>batch.quad(at(x,y,.04),at(x,y,d),at(x,y+h,d),at(x,y+h,.04),concrete)
    end(base,(levels-1)*pitch,balcony+.06)
    end(top-pitch,pitch,terrace+.06)
  }
  for(let i=0;i<levels;i++){
    const y=base+i*pitch,d=i===levels-1?terrace:balcony
    // Recessed glazing, pale balcony parapets and continuous shadow lines.
    face(0,length,y,pitch,.12,frame)
    for(let j=0;j<bays;j++){
      const l=j*width,r=l+width-.055
      face(l,r,y+.29,pitch-.34,.21,panes[(i*3+j+Math.floor(j/4))%panes.length])
      face(l,r,y+.28,.88,d,(j+i)%5===0?0x889da7:0x9caeb3)
    }
    face(0,length,y+1.16,.085,d+.04,frame)
    face(0,length,y,.28,d+.06,frame)
    batch.quad(at(0,y,.04),at(length,y,.04),at(length,y,d+.06),at(0,y,d+.06),0xadb4b5)
    for(let j=4;j<bays;j+=4)face(j*width-.1,j*width+.03,y+.29,pitch-.29,d-.05,frame)
  }
}

function canopy(batch:Batch,ring:Point[],i:number){
  const a=ring[i],b=ring[(i+1)%8]
  const end=(j:number)=>lerp3(ring[(i+j)%8],ring[(i+j+1)%8],.5)
  const l=end(6),r=end(2)
  // The two timber soffits rise outwards from a shared valley.
  const dx=r[0]-l[0],dz=r[2]-l[2]
  function eave(p:Point,q:Point):Point{
    const [x,y,z]=lerp3(p,q,1.22)
    const run=Math.abs((x-l[0])*dz-(z-l[2])*dx)/Math.hypot(dx,dz)
    return [x,y+run*.12,z]
  }
  const left=eave(l,a),right=eave(r,b)
  const edge=[lerp3(l,r,-.035),lerp3(left,right,-.035),lerp3(right,left,-.035),lerp3(r,l,-.035)]
  const foot=([x,y,z]:Point):Point=>[x,y-.08,z]
  const u=lerp3(l,left,1/1.22),v=lerp3(r,right,1/1.22)
  batch.quad(foot(a),foot(b),v,u,frame)
  batch.quad(foot(l),foot(a),u,l,frame)
  batch.quad(foot(r),foot(b),v,r,frame)
  const lid=edge.map(([x,y,z]):Point=>[x,y+.18,z])
  batch.quad(edge[0],edge[1],edge[2],edge[3],oak)
  batch.quad(lid[0],lid[1],lid[2],lid[3],0x777a79)
  for(let k=0;k<3;k++)batch.quad(edge[k],edge[k+1],lid[k+1],lid[k],0xafa79b)
}

export function ainoaResidences(tile:Tile,group:Group):()=>void{
  const batch=new Batch()
  for(const {id,rings,top} of tile.buildings){
    if(!towers.has(id)||typeof top!=='number'||top-levels*pitch<17||rings[0]?.[0]?.length!==8)continue
    const ring=rings[0][0].map(([x,z]):Point=>[x,top+.08,z])
    for(const [i,a] of ring.entries()){
      const b=ring[(i+1)%8]
      front(batch,a,b,top)
      if(Math.hypot(b[0]-a[0],b[2]-a[2])>=balconyRun)canopy(batch,ring,i)
    }
  }
  if(!batch.i.length)return ()=>{}
  const material=new MeshLambertMaterial({vertexColors:true,side:DoubleSide})
  const mesh=batch.add(group,material,'AINOA Kirjokansi',true)!
  return ()=>{mesh.removeFromParent();mesh.userData.dispose();material.dispose()}
}
