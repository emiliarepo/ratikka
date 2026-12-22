import {CanvasTexture,Group,Mesh,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {PassageLayout as Layout} from '../../parts/passage/layout.js'
import {nativeEnvelope} from './passage.js'
import {aaltoSouthThreshold,fitAaltoSouthPassage} from './south-approach.js'

const sill=aaltoSouthThreshold.point,face=aaltoSouthThreshold.outward
const sin=Math.sin(face),cos=Math.cos(face)
const fmt=(n:number)=>n.toFixed(8)
const wallOwners=['bhsy103532949J','bhsy103532949J windows','bhsy103532949J curtain glazing','Aalto campus facade trim'] as const
export function fitAaltoSouthFacade(group:Group){
  const owners=group.children.filter((o):o is Mesh=>o instanceof Mesh&&wallOwners.some(x=>x===o.name))
  if(owners.length!==wallOwners.length||owners.some(o=>Array.isArray(o.material)))throw Error('Missing reviewed Aalto southeast facade owner')
  const materials=new Set(owners.map(o=>o.material))
  if(group.children.some(o=>o instanceof Mesh&&materials.has(o.material)&&!owners.includes(o)))
    throw Error('Aalto southeast facade materials are owned by a different surface too')
  for(const mat of materials){
    if(Array.isArray(mat))continue
    const prior=mat.onBeforeCompile.bind(mat)
    const key=mat.customProgramCacheKey()
    // Compose with the separately verified campus A cut on the same
    // opaque owner. Neither door erases the other's aperture.
    mat.onBeforeCompile=(shader,renderer)=>{
      prior(shader,renderer)
      shader.vertexShader='varying vec3 asDoor;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nasDoor=(modelMatrix*vec4(transformed,1.)).xyz;')
      shader.fragmentShader='varying vec3 asDoor;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         vec2 asD=asDoor.xz-vec2(${fmt(sill[0])},${fmt(sill[2])});
         float asS=dot(asD,vec2(${fmt(-sin)},${fmt(cos)}));
         float asU=dot(asD,vec2(${fmt(cos)},${fmt(sin)}));
         if(asS>.44&&asS<1.59&&abs(asU)<1.21&&asDoor.y>6.680&&asDoor.y<9.44)discard;`)
    }
    mat.customProgramCacheKey=()=>key+';aalto-southeast-door'
    mat.needsUpdate=true
  }
}
type Fit=ReturnType<typeof fitAaltoSouthPassage>
type Coords=readonly [number,number]
type Plane=[number,number,number,number]
function terrainMask(fit:Fit){
  const cells:Plane[][]=[]
  const edges:Coords[]=[]
  // Beyond the end of mapped w622645421 the branch is completely
  // inside the existing A gallery, whose established terrain cut owns it.
  const cellStep=.62,length=Math.min(12.049,fit.arc.length)
  const point=(s:number,k:1|-1):Coords=>{
    // The outside wall thickness, not the first camera or a broad box,
    // owns the small tolerance behind the branch's opaque skirt.
    const q=fit.route.sample(s,k*(fit.drawWidth(s)+.055))
    return [q.x,q.z]
  }
  for(let s=.035;s<length;s+=cellStep){
    const a=Math.max(.035,s-.018),b=Math.min(length,s+cellStep+.018)
    if(b-a<.0001)continue
    const ring=[point(a,-1),point(b,-1),point(b,1),point(a,1)]
    edges.push(...ring)
    cells.push(ring.map(([x,z],i)=>{
      const q=ring[(i+1)%ring.length],dx=q[0]-x,dz=q[1]-z,k=Math.hypot(dx,dz)
      return [x,z,-dz/k,dx/k]
    }))
  }
  return {cells,bounds:[Math.min(...edges.map(p=>p[0])),Math.min(...edges.map(p=>p[1])),
    Math.max(...edges.map(p=>p[0])),Math.max(...edges.map(p=>p[1]))]}
}
const apron=(x:number,z:number)=>(x-sill[0])*-sin+(z-sill[2])*cos>.035
export function aaltoSouthTerrainProbe(fit:Fit,x:number,y:number,z:number){
  return y>6.686&&y<7.56&&apron(x,z)&&terrainMask(fit).cells.some(row=>
    row.every(([a,b,nx,nz])=>(x-a)*nx+(z-b)*nz>-.0004))
}
export function aaltoSouthTerrainCut(fit:Fit){
  const {cells,bounds:[x0,z0,x1,z1]}=terrainMask(fit)
  const checks=cells.map(row=>'('+row.map(([x,z,nx,nz])=>
    `dot(worldPos.xz-vec2(${fmt(x)},${fmt(z)}),vec2(${fmt(nx)},${fmt(nz)}))>-.0004`).join('&&')+')').join('||')
  return (x?:number,z?:number,size=0)=>{
    if(x!==undefined&&z!==undefined&&(x>x1||x+size<x0||z>z1||z+size<z0))return ''
    return `{vec2 asD=worldPos.xz-vec2(${fmt(sill[0])},${fmt(sill[2])});
      if(worldPos.x>${fmt(x0-.002)}&&worldPos.x<${fmt(x1+.002)}&&worldPos.z>${fmt(z0-.002)}&&worldPos.z<${fmt(z1+.002)}&&
        dot(asD,vec2(${fmt(-sin)},${fmt(cos)}))>.035&&worldPos.y>6.686&&worldPos.y<7.56){
        if(${checks})discard;
      }}`
  }
}
type Skin={u:number;s:number}
function common(a:Layout){
  const p=a.sample(0),sin=Math.sin(p.bearing),cos=Math.cos(p.bearing)
  const at=(x:number,z:number):Skin=>({s:(x-p.x)*sin-(z-p.z)*cos,u:(x-p.x)*cos+(z-p.z)*sin})
  const into=(x:number,z:number)=>{
    const p=at(x,z),skin=nativeEnvelope(a,a.aalto!,p.s)
    return p.s>=0&&p.s<=20.25?Math.min(p.u+skin.neg,skin.pos-p.u):-1
  }
  return {at,into}
}
export function aaltoSouthWallOpening(a:Layout,fit:Fit):readonly [number,number]{
  const {into,at}=common(a), s:number[]=[]
  // The branch enters A through its negative side. Read the first/last
  // exact entry points of both margins; do not open the complete gallery.
  for(let i=2;i<fit.arc.length/.02;i++){
    const s0=i*.02
    for(const k of [-1,1]){
      const u0=k*fit.drawWidth(s0),u1=k*fit.drawWidth(s0+.02)
      const p=fit.route.sample(s0,u0),q=fit.route.sample(s0+.02,u1)
      if(into(p.x,p.z)<0&&into(q.x,q.z)>=0)s.push(at(q.x,q.z).s)
    }
  }
  if(s.length!==2)throw Error('Could not fit both edges of the southeast branch in the existing gallery')
  const lo=Math.min(...s)-.12,hi=Math.max(...s)+.12
  // The diagonal mouth projects wider along the old gallery wall than
  // its cross-section. Both measured edges stay ahead of the comb.
  if(lo<14.59||lo>14.83||hi<16.75||hi>17.15||hi>a.flights[0].s-2.24)
    throw Error('Southeast A opening exceeds the reviewed gallery wall')
  return [lo,hi]
}
export function* drawAaltoSouthBranch(a:Layout,fit:Fit){
  const group=new Group(),{route:r,arc,drawWidth}=fit,into=common(a).into
  group.name='Aalto southeast permanent branch'
  const b=new Batch(p=>p),frame=0x32373a,brick=0x9b6250,floor=0x94948f,bone=0xcccbd0,steel=0xa0abac
  const W=(s:number,h:number,u:number):Point=>{const p=r.sample(s,u);return [p.x,p.y+h,p.z]}
  function crop(points:Point[]){
    const keep:Point[]=[]
    for(let i=0;i<points.length;i++){
      const p=points[i],q=points[(i+1)%points.length],l=into(p[0],p[2]),h=into(q[0],q[2])
      if(l<=0)keep.push(p)
      if((l<0&&h>0)||(l>0&&h<0)){
        const t=l/(l-h)
        keep.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t])
      }
    }
    return keep
  }
  function skin(p:Point[],color:number,shade?:[number,number,number,number]){
    const k=crop(p)
    for(let i=1;i<k.length-1;i++)b.quad(k[0],k[i],k[i+1],k[i+1],color,shade)
  }
  const roof=3.56, end=arc.length-.12
  for(let s=0;s<end;s+=.32){
    yield
    const t=Math.min(end,s+.32),u=drawWidth(s),v=drawWidth(t)
    skin([W(s,0,-u),W(t,0,-v),W(t,0,v),W(s,0,u)],floor,[.97,.98,1.02,1.03])
    skin([W(s,roof,-u),W(t,roof,-v),W(t,roof,v),W(s,roof,u)],bone,[.87,.88,1.07,1.08])
    for(const k of [-1,1]){
      yield
      const d=k*u,e=k*v
      skin([W(s,-.12,d),W(t,-.12,e),W(t,.16,e),W(s,.16,d)],frame)
      skin([W(s,.16,d),W(t,.16,e),W(t,roof,e),W(s,roof,d)],s<2.3?steel:brick,[.64,.72,1.16,1.07])
      if(s>2.3){
        for(let h=.28;h<roof;h+=.18){
          skin([W(s,h,d-k*.008),W(t,h,e-k*.008),W(t,h+.011,e-k*.008),W(s,h+.011,d-k*.008)],0x92796e)
        }
      }
    }
    if(s>.84&&s<arc.length-4.1){
      skin([W(s,roof-.035,-u+.16),W(t,roof-.035,-v+.16),W(t,roof-.035,-v+.24),W(s,roof-.035,-u+.24)],0xfff5df,[1.3,1.3,1.3,1.3])
      skin([W(s,roof-.035,u-.16),W(t,roof-.035,v-.16),W(t,roof-.035,v-.24),W(s,roof-.035,u-.24)],0xfff5df,[1.3,1.3,1.3,1.3])
    }
  }
  const entrance=new Batch(([s,h,u])=>W(s,h,u))
  entrance.box(.19,2.82,0,.46,.255,2.52,frame)
  entrance.box(.19,0,-1.19,.46,2.85,.105,steel)
  entrance.box(.19,0,1.19,.46,2.85,.105,steel)
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=192
  const p=canvas.getContext('2d')!
  p.fillStyle='#c8382a';p.fillRect(0,0,1024,192)
  p.fillStyle='#233f59';p.fillRect(895,0,129,192)
  p.fillStyle='#fff9ed';p.font='bold 71px Arial';p.fillText('Aalto-yliopisto',25,82,847)
  p.font='49px Arial';p.fillText('Aalto-universitetet',26,152,846)
  p.font='bold 103px Arial';p.fillText('A',922,133,100)
  const sign=new CanvasTexture(canvas);sign.colorSpace=SRGBColorSpace
  const face=new Batch(([s,h,u])=>W(s,h,u),sign)
  face.quad([.01,2.86,-1.23],[.01,2.86,1.23],[.01,3.31,1.23],[.01,3.31,-1.23],0xffffff)
  const dispose=[yield* b.finishing(group),yield* entrance.finishing(group),yield* face.finishing(group)]
  return {group,dispose(){dispose.forEach(d=>d());sign.dispose();group.removeFromParent()}}
}
