import * as T from 'three'
import type {UniformNode} from 'three/webgpu'
import {Fn,abs,attribute,float,floor,fract,fwidth,length,max,min,mix,mod,positionLocal,positionWorld,smoothstep,step,varying,vec2,vec3} from 'three/tsl'
import {grain,speck} from '../../../render/gpu/grain.js'
import {LitMaterial} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {rime} from '../../../render/frost.js'
import {initialLevel} from '../../../render/levels.js'
import {steeped,waterline} from '../../../render/waterline.js'
import {plainPiece} from '../../../render/packed.js'
import {Batch,group,paint,xyz,type Point,type LinePose,type Ink} from '../../../render/mesh.js'
import {finite,list,numbers,record} from '../../../core/rc.js'
import {backfill,type Ground} from './backfill.js'

type Sample=[x:number,y:number,z:number,nx:number,nz:number,distance:number]
type Fixture=[id:string,kind:string,along:number]
type Quay=[id:string,kind:number,a:Sample,b:Sample,rail:string|null,fixtures:Fixture[]]
type Height=(p:Sample)=>number

function sample(value:unknown):value is Sample{
  return numbers(value)&&value.length>=6
}
function placement(value:unknown):value is Fixture{
  return list(value)&&typeof value[0]==='string'&&typeof value[1]==='string'&&finite(value[2])
}
function quay(value:unknown):value is Quay{
  if(!list(value)||typeof value[0]!=='string'||!finite(value[1])||!sample(value[2])||!sample(value[3])||
     !(value[4]===null||typeof value[4]==='string')||!list(value[5]))return false
  for(const item of value[5])if(!placement(item))return false
  return true
}
function along(a:Sample,b:Sample,t:number):Sample{
  const at=(i:number)=>a[i]+(b[i]-a[i])*t
  return [at(0),at(1),at(2),at(3),at(4),at(5)]
}

// Coordinates are metres along the original ring, N2000 elevation and finish.
// Filter both the joints and the grain before they shrink below a pixel.
function masonry(snow:UniformNode<'float',number>){
  const mat=new LitMaterial()
  mat.side=T.DoubleSide
  mat.colorNode=Fn(()=>{
    const one=float(1),wall=varying(attribute<'vec3'>('quay','vec3')),p=wall.xy
    const footprint=max(.0001,length(fwidth(p))).toVar(),stone=step(.5,wall.z).toVar(),cap=step(1.5,wall.z).toVar(),earth=step(2.5,wall.z)
    const span=mix(mix(vec2(3.6,2.4),vec2(1.21,.43),stone),vec2(1.75,9),cap).toVar(),cell=p.div(span).toVar()
    cell.x.addAssign(mod(floor(cell.y),2).mul(.5).mul(stone))
    const edge=float(.5).sub(abs(fract(cell).sub(.5))).mul(span).toVar()
    const joint=min(edge.x,edge.y.add(cap))
    const seam=one.sub(smoothstep(.004,footprint.mul(.45).add(.012),joint)).mul(one.sub(smoothstep(.018,.15,footprint)))
    // Height is constant across the coping. Sample its grain in plan,
    // keeping the joints aligned with the vertical faces.
    const texturePoint=mix(p,positionLocal.xz,cap).toVar()
    const tint=speck(floor(cell)).sub(.5),stain=grain(texturePoint.mul(vec2(2.7,.48))).toVar(),chips=grain(texturePoint.mul(68)).sub(.5)
    const dry=smoothstep(.22,.74,p.y.add(stain.sub(.5).mul(.14)))
    const base=attribute<'vec3'>('color','vec3').mul(tint.mul(mix(.16,.33,stone)).add(1).add(stain.sub(.5).mul(.22))
      .add(chips.mul(.38).mul(one.sub(smoothstep(.008,.045,footprint)))).sub(seam.mul(.53))).mul(mix(vec3(.32,.39,.33),vec3(1),dry))
    // On retaining concrete the third coordinate runs down from the coping.
    // Water follows the casting joints, then spreads out towards the foot.
    const depth=max(0,wall.z.negate()).toVar()
    const cast=smoothstep(.001,.02,depth)
    const run=smoothstep(.42,.78,stain.add(one.sub(smoothstep(.02,.23,edge.x)).mul(.46)))
    const drip=run.mul(one.sub(smoothstep(.12,stain.mul(3.7).add(.6),depth)))
    const lip=one.sub(smoothstep(.05,.42,depth))
    const panel=one.sub(smoothstep(.012,.065,edge.x.add(footprint.mul(.18))))
    const shade=lip.mul(.54).add(drip.mul(.42)).add(panel.mul(.25)).add(.15)
    // Keep the coping in the same courses as the blocks below. The narrow
    // dark green band follows mean water level, never the top of a block.
    const fine=one.sub(smoothstep(.018,.09,footprint))
    const pits=grain(texturePoint.mul(23)).sub(.5).mul(fine).toVar()
    const chipped=joint.add(pits.mul(.024)).toVar()
    const rim=one.sub(smoothstep(.012,.04,chipped)).mul(fine)
    const glint=one.sub(smoothstep(.002,.016,abs(chipped.sub(.045)))).mul(fine)
    const masonry=base.mul(one.add(tint.mul(.34)).add(pits.mul(.45)).sub(rim.mul(.33)).add(glint.mul(.26)))
    const mark=p.y.add(stain.sub(.5).mul(.21)).add(pits.mul(.087)).sub(rim.mul(.06)).toVar()
    const moss=one.sub(smoothstep(.20,.39,mark))
    const salt=one.sub(smoothstep(.013,.087,abs(mark.sub(.46))))
    const stoneAt=masonry.add(salt.mul(.039)).toVar(),mossy=masonry.mul(mix(vec3(.34,.63,.24),vec3(1),one.sub(moss))).add(salt.mul(.039))
    // On Ultra the waves wet the wall, and what grows there is the same as on every stone in the sea.
    const soaked=initialLevel.deep?mix(steeped(stoneAt,waterline(positionWorld)),mossy,rime.mul(.8)):mossy
    const face=mix(soaked,base.mul(vec3(.94,.99,1.04)).mul(max(.21,one.sub(shade))),cast)
    // Earth has no joints, only clods and stones.
    const clods=grain(p.mul(1.9)).sub(.5).mul(.5).add(grain(positionLocal.xz.mul(7.3)).sub(.5).mul(.6)).add(chips.mul(.7).mul(fine)).add(.95)
    const filled=mix(face,attribute<'vec3'>('color','vec3').mul(clods),earth)
    return mix(filled,vec3(.72,.76,.81),cap.mul(snow).mul(.66))
  })()
  return steady(mat)
}

function at([x,y,z,nx,nz]:Sample,offset:number,h:number):Point{
  return [x+nx*offset,y+h,z+nz*offset]
}

function finish(batch:Batch,uv:number[],a:Sample,b:Sample,kind:number,level:number){
  const strip=(o:number,h:number,r:number,k:number,color:Ink,style=2)=>{
    const A=at(a,o,h),B=at(b,o,h),C=at(b,r,k),D=at(a,r,k)
    batch.quad(A,B,C,D,color)
    uv.push(a[5],A[1],style,b[5],B[1],style,b[5],C[1],style,a[5],D[1],style)
  }
  // Projecting foundation covers the small facets where the 1 m terrain
  // grid crosses the surveyed edge. Coping straddles the original line.
  const foot=(p:Sample)=>Math.max(.26,p[1]*.54)
  const stone=kind?0x95817b:0x9c988e
  const footing=(x:number,h:Height,r:number,k:Height,color:Ink)=>{
    const A=at(a,x,h(a)-a[1]),B=at(b,x,h(b)-b[1]),C=at(b,r,k(b)-b[1]),D=at(a,r,k(a)-a[1])
    batch.quad(A,B,C,D,color)
    uv.push(a[5],A[1],kind,b[5],B[1],kind,b[5],C[1],kind,a[5],D[1],kind)
  }
  footing(.33,p=>p[1]-.215,.33,foot,stone)
  footing(.33,foot,.64,p=>foot(p)-.19,kind?0x756660:0x797871)
  footing(.64,p=>foot(p)-.19,.67,()=>-.32,0x64645f)
  if(level<2){
    strip(.33,-.215,.42,-.19,0x514c48)
    strip(.42,-.19,.42,-.032,0xafa59b)
    strip(.42,-.032,.39,0,0xd4cdc1)
  }else strip(.33,-.215,.39,0,0xaea59a)
  strip(.39,0,-.57,0,0xbfb5aa)
  strip(-.57,0,-.61,-.085,0x91857e)
  strip(-.61,-.085,-1.62,-.13,0x9b948b)
  strip(-1.62,-.13,-1.62,-Math.max(a[1],b[1])-.2,0x726960)
}

/** A wall that holds up the ground on its left. Each point has its foot and its top. A guard keeps walkers from the drop. */
type Retaining=[kind:number,points:number[],guard?:number]
const PARAPET=2,PAINTED=3
function retaining(value:unknown):value is Retaining{
  return list(value)&&finite(value[0])&&numbers(value[1])&&value[1].length>=8&&value[1].length%4===0&&
    (value[2]===undefined||finite(value[2]))
}
/** Offsets from the line in metres, heights from the top: face, coping and back. */
const PROFILE=[[.3,-.13],[.36,-.13],[.36,0],[-.3,0],[-.3,-.35]] as const,SLAB=[[.3,0],[-.3,0]] as const
/** A concrete parapet, from its outer foot over the top to the walkway. */
const SOLID=[[.24,0],[.24,.84],[.02,.84],[.02,-.02]] as const,CAST=[0xaeaaa1,0xc4c0b6,0xaeaaa1]
// East Pasila painted the handrails of each block in its own colour.
const HANDRAIL=[0x2f6d98,0xc99c2b,0xc3c7c4,0x9c3c34]
const COPING=[0x857f77,0xbab4aa,0xc6c1b7,0x8a857d]

function retain(batch:Batch,details:Batch,uv:number[],[kind,p,guard]:Retaining,level:number){
  const n=p.length/4,stone=kind?0xa19891:0xaaa79f,profile=level<2?PROFILE:SLAB
  const point=(i:number,d:number,y:number):Point=>{
    // Neighbouring panels share a mitred corner.
    const a=Math.max(0,i-1),b=Math.min(n-1,i+1)
    const side=(j:number,k:number)=>{
      const x=p[k*4]-p[j*4],z=p[k*4+1]-p[j*4+1],l=Math.hypot(x,z)||1
      return [-z/l,x/l]
    }
    const [ax,az]=side(a,i===a?b:i),[bx,bz]=side(i===b?a:i,b),mx=ax+bx,mz=az+bz
    const f=2/Math.max(1,mx*mx+mz*mz)
    return [p[i*4]+mx*f*d,y,p[i*4+1]+mz*f*d]
  }
  const face=(A:Point,B:Point,C:Point,D:Point,s:number,t:number,style:number,color:Ink)=>{
    batch.quad(A,B,C,D,color)
    const left=style||Math.min(0,A[1]-D[1]),right=style||Math.min(0,B[1]-C[1])
    uv.push(s,A[1],left,t,B[1],right,t,C[1],style,s,D[1],style)
  }
  for(let i=0,s=0;i+1<n;i++){
    const j=i+1,t=s+Math.hypot(p[j*4]-p[i*4],p[j*4+1]-p[i*4+1]),top=p[i*4+3],next=p[j*4+3]
    const [d,h]=profile[0]
    face(point(i,d,p[i*4+2]),point(j,d,p[j*4+2]),point(j,d,next+h),point(i,d,top+h),s,t,kind,stone)
    for(let k=1;k<profile.length;k++){
      const [a,u]=profile[k-1],[b,v]=profile[k]
      face(point(i,a,top+u),point(j,a,next+u),point(j,b,next+v),point(i,b,top+v),s,t,2,COPING[level<2?k-1:2])
    }
    if(guard&&guard>=PARAPET&&level<2)for(let k=1;k<SOLID.length;k++){
      const [a,u]=SOLID[k-1],[b,v]=SOLID[k]
      face(point(i,a,top+u),point(j,a,next+u),point(j,b,next+v),point(i,b,top+v),s,t,2,CAST[k-1])
    }
    if(guard&&level<2){
      const solid=guard>=PARAPET,x=solid?.13:.12,foot=solid?.84:0
      const color=guard===PAINTED?HANDRAIL[Math.abs(Math.floor(p[0]/160)+2*Math.floor(p[1]/160))%4]:solid?0x6d7474:0x444c4e
      const bars=solid?[1.03]:level?[.52,1.05]:[.18,.47,.76,1.05]
      for(const y of bars)details.beam(point(i,x,top+y),point(j,x,next+y),.05,.05,color)
      const A=point(i,x,top+foot),B=point(j,x,next+foot),m=level?0:Math.max(1,Math.round((t-s)/2)),h=bars[bars.length-1]-foot
      for(let q=0;q<m;q++){
        const at=(c:number):number=>A[c]+(B[c]-A[c])*q/m
        details.beam([at(0),at(1),at(2)],[at(0),at(1)+h,at(2)],.045,.045,color)
      }
    }
    s=t
  }
  if(level<2)for(const i of [0,n-1]){
    if(guard&&guard>=PARAPET){
      const y=p[i*4+3]
      face(point(i,.24,y),point(i,.02,y),point(i,.02,y+.84),point(i,.24,y+.84),0,.3,2,CAST[0])
    }
    const foot=p[i*4+2],top=p[i*4+3]
    face(point(i,.3,foot),point(i,-.3,foot),point(i,-.3,top),point(i,.3,top),0,.6,kind,stone)
  }
}

function fixture(batch:Batch,p:LinePose,kind:string){
  const steel=0x9babae, iron=0x383c3c
  if(kind==='rescue_ladder'){
    for(const s of [-.235,.235]){
      batch.beam(xyz(p,.805,-p.y,s),xyz(p,.805,.21,s),.047,.047,steel)
      batch.beam(xyz(p,.805,.21,s),xyz(p,.19,.21,s),.047,.047,steel)
      batch.beam(xyz(p,.19,.21,s),xyz(p,.19,0,s),.047,.047,steel)
    }
    for(let y=-.12;y>-p.y;y-=.29)
      batch.beam(xyz(p,.805,y,-.235),xyz(p,.805,y,.235),.038,.038,steel)
  }else if(kind==='life_ring'){
    batch.axis(p,-.41,.655,0,.068,1.31,.068,iron)
    batch.axis(p,-.41,.026,0,.2,.052,.2,iron)
    batch.axis(p,-.395,1.22,0,.14,.05,.47,steel)
    const ring=(i:number)=>xyz(p,-.29,1.05+.31*Math.sin(i*Math.PI/12),.31*Math.cos(i*Math.PI/12))
    for(let i=0;i<24;i++)batch.beam(ring(i),ring(i+1),.108,.108,i%6===1?0xfff1cf:0xf54b18)
  }else if(kind==='bollard'){
    batch.axis(p,-.31,.035,0,.38,.07,.45,iron)
    batch.post(xyz(p,-.31,.07),.134,.25,iron,.109)
    batch.axis(p,-.31,.32,0,.28,.09,.43,iron)
  }
}

function hasGround(tile:Record<string,unknown>):tile is Record<string,unknown>&Ground{
  return tile.h instanceof Int16Array&&tile.ground instanceof Uint8Array&&tile.blocked instanceof Uint8Array&&finite(tile.x)&&finite(tile.z)&&finite(tile.dim)&&finite(tile.factor)
}

export function createQuays(){
  const snow=number(),wall=masonry(snow),metal=paint()
  function makeTile(tile:unknown,level:number){
    if(!record(tile))return null
    const {quays=[],retaining:held=[]}=tile,ground=hasGround(tile)?tile:null
    if(!list(quays)||!list(held))throw new Error('Bad RC quays list')
    if(!quays.length&&!held.length)return null
    const root=group('Quays'),body=new Batch(),details=new Batch(),uv:number[]=[]
    for(const row of quays){
      if(!quay(row))throw new Error('Bad RC quay segment')
      const [,kind,a,b,rail,items]=row
      finish(body,uv,a,b,kind,level)
      if(ground)backfill(body,uv,a,b,ground)
      if(level===2)continue
      if(rail){
        for(const y of [.48,1.04])details.beam(at(a,-.2,y),at(b,-.2,y),.052,.052,0x3e4748)
        details.beam(at(a,-.2,0),at(a,-.2,1.04),.064,.064,0x444c4e)
        if(!level){
          const n=Math.ceil((b[5]-a[5])/.16)
          for(let j=1;j<n;j++){
            const t=j/n,v=along(a,b,t)
            details.beam(at(v,-.2,.11),at(v,-.2,1.02),.019,.019,0x4c5455)
          }
          details.beam(at(a,-.2,.11),at(b,-.2,.11),.037,.037,0x444c4e)
        }
      }
      for(const [,type,u] of items){
        const [x,y,z]=along(a,b,u)
        const d=Math.hypot(b[0]-a[0],b[2]-a[2])
        fixture(details,{x,y,z,tx:(b[0]-a[0])/d,tz:(b[2]-a[2])/d},type)
      }
    }
    for(const row of held){
      if(!retaining(row))throw new Error('Bad RC retaining wall')
      retain(body,details,uv,row,level)
    }
    const mesh=body.add(root,wall,'Waterfront masonry')
    if(!mesh)throw new Error('Missing waterfront masonry')
    mesh.geometry.setAttribute('quay',new T.Float32BufferAttribute(uv,3))
    plainPiece(details.add(root,metal,'Quay fittings',level===0))
    return root
  }
  return {makeTile,update({season}:{season?:string}){snow.value=season==='winter'?1:0},
    dispose(){wall.dispose();metal.dispose()}}
}
