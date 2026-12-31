import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Fn,abs,exp,float,floor,fract,fwidth,length,max,mix,normalize,positionLocal,smoothstep,step,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Work} from '../../../core/works.js'
import {dress,ink} from '../../../render/dress.js'
import {grain,speck} from '../../../render/gpu/grain.js'
import {Batch,type Point} from './frame.js'
import {fromEye,turned} from './gleam.js'

type F=Node<'float'>
type V3=Node<'vec3'>

/** A stretch of floor along the edge of a platform, from so many metres to so many metres away from the edge. The last one goes on to the middle. */
export type Band=readonly [from:number,color:number]
export interface Paving {
  bands:readonly Band[]
  /** Metres along the platform and across it, and how much each row is shifted. */
  slab:readonly [number,number,number]
  /** How dark the joints are, how much the slabs differ, how coarse the stone is, and how dirty it has become. */
  joint:number;spread:number;speckle:number;dirt:number
  /** Polished floors show the rows of lamps, so many metres in from the edge and so many up. */
  /** People walk along the edge, some two metres from it. The stone is cleaner there, and brighter below the lamps over the edge. */
  walked?:boolean
  polish:number;lamps:readonly (readonly [inset:number,height:number])[]
}

/** Laid slabs, with joints, chips and the dirt of many feet. The rows of lamps lie in the floor as long lines, sharper towards the far end.
 * They are worked out from their height, so the room is not drawn again. */
function laid({slab:[l,w,shift],joint,spread,speckle,dirt,walked,polish,lamps}:Paving,origin:Point,axis:readonly number[],half:number){
  return Fn(()=>{
    const p=turned(axis,positionLocal.sub(vec3(...origin))).toVar(),pixel=length(fwidth(p)).toVar()
    const row=floor(p.z.div(w)),at=vec2(p.x.div(l).add(row.mul(shift)),p.z.div(w)).toVar(),f=fract(at).toVar()
    const rim=f.min(f.oneMinus()).mul(vec2(l,w)),gap=smoothstep(.003,float(.007).add(pixel.mul(.7)),rim.x.min(rim.y)).oneMinus()
    // Far away a joint is thinner than a pixel, and only its share of the darkness is left.
    const seam=gap.mul(float(.012).div(pixel.max(.012)).min(1)).mul(joint)
    const own=speck(floor(at).add(.5)).sub(.5).mul(spread).add(1)
    const fine=smoothstep(.004,.02,pixel).oneMinus(),coarse=smoothstep(.02,.07,pixel).oneMinus()
    const s=speck(floor(p.xz.mul(110)).add(7.5)),chips=step(.82,s).sub(step(s,.2)).mul(fine).mul(speckle)
      .add(grain(p.xz.mul(31)).sub(.5).mul(coarse).mul(speckle*1.6))
    const worn=grain(p.xz.mul(.6)).mul(.6).add(grain(p.xz.mul(3.1)).mul(.4)),stain=smoothstep(.62,.86,worn).mul(dirt*1.3).add(worn.mul(dirt))
    const base=ink.mul(own).mul(chips.add(1)).mul(seam.oneMinus()).mul(float(1+dirt*.45).sub(stain)).toVar()
    if(walked){
      const inset=float(half).sub(abs(p.z)).toVar(),path=exp(inset.sub(2.05).add(grain(vec2(p.x.mul(.13),p.z.mul(.2))).sub(.5)).div(.7).pow2().negate())
      // Where nobody walks, the dirt of the winters has stayed: in the middle, and in the joints.
      const left=grain(p.xz.mul(vec2(.9,1.3))).mul(.55).add(grain(p.xz.mul(4.7)).mul(.45))
      base.mulAssign(path.oneMinus().mul(left).mul(-.42).add(1.09))
      base.mulAssign(smoothstep(3.4,.5,inset).mul(.42).add(.8))
    }
    if(!polish)return base
    const ray=normalize(turned(axis,fromEye())).toVar(),down=ray.y.abs().max(.02).toVar()
    const glancing=down.oneMinus().pow(5).mul(.9).add(.05)
    let glow:F=float(0)
    for(const [inset,h] of lamps){
      const hit=p.z.add(ray.z.mul(float(h).div(down))),wide=float(.13).add(max(0,float(h).div(down).sub(h)).mul(.012)).add(down.mul(.22))
      for(const side of [-1,1])glow=glow.add(exp(hit.sub(side*(half-inset)).div(wide).pow2().negate()).mul(float(.17).div(wide.add(.04))))
    }
    const uneven=grain(p.xz.mul(vec2(.7,2.3))).mul(.5).add(.72).mul(seam.mul(1.4).min(1).oneMinus())
    return mix(base,base.add(vec3(1,.965,.9).mul(glow).mul(glancing).mul(uneven).mul(polish)),smoothstep(-.1,.02,ray.y).oneMinus())
  })() as V3
}

/** A rectangle that stays open, for stairs and lifts. */
export interface Hole {l:number;r:number;back:number;front:number}
/** Lay the floor of one platform. */
export function* layPaving(group:Group,world:(p:Point)=>Point,range:readonly [number,number],half:(x:number)=>number,paving:Paving,y=0,holes:readonly Hole[]=[]):Work<()=>void>{
  const batch=new Batch(world),[l,r]=range,{bands}=paving
  const xs=[...new Set([l,r,...holes.flatMap(h=>[h.l,h.r]),...Array.from({length:Math.ceil((r-l)/8)},(_,i)=>l+i*8)].filter(x=>x>=l&&x<=r))].sort((a,b)=>a-b)
  for(const [i,b] of xs.slice(1).entries()){
    const a=xs[i],x=(a+b)/2,shut=holes.filter(h=>x>h.l&&x<h.r)
    for(const side of [-1,1])for(const [k,[from,color]] of bands.entries()){
      const outer=(u:number)=>side*(half(u)-from),inner=(u:number)=>k+1<bands.length?side*(half(u)-bands[k+1][0]):0
      const [low,high]=[outer(x),inner(x)].sort((p,q)=>p-q)
      const cuts=[...new Set([low,high,...shut.flatMap(h=>[h.back,h.front])].filter(z=>z>=low&&z<=high))].sort((p,q)=>p-q)
      for(const [j,to] of cuts.slice(1).entries()){
        const z=cuts[j],mid=(z+to)/2
        if(shut.some(h=>mid>h.back&&mid<h.front))continue
        const edge=(v:number,u:number)=>v===outer(x)?outer(u):v===inner(x)?inner(u):v
        batch.quad([a,y,edge(z,a)],[a,y,edge(to,a)],[b,y,edge(to,b)],[b,y,edge(z,b)],color)
      }
    }
  }
  const before=new Set(group.children),free=yield* batch.finishing(group),origin=world([0,0,0]),end=world([1,0,0]),far=Math.hypot(end[0]-origin[0],end[2]-origin[2])
  const axis=[(end[0]-origin[0])/far,(end[2]-origin[2])/far]
  for(const mesh of group.children)if(!before.has(mesh)&&mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)
    dress(mesh.material,{colorNode:laid(paving,origin,axis,half((l+r)/2))})
  return free
}

/** A round column: steel around its foot as far as `sleeve` metres, and what it is made of above. The steel is brushed, so that
 * it carries the lamps as pale stripes from top to bottom. */
export function column(batch:Batch,x:number,z:number,radius:number,height:number,color:number,sleeve=0){
  const sides=20,at=(i:number,y:number,r=radius):Point=>[x+Math.cos(i/sides*2*Math.PI)*r,y,z+Math.sin(i/sides*2*Math.PI)*r]
  const steel=(i:number)=>{const aside=Math.abs(Math.sin(i/sides*2*Math.PI));return .34+.95*Math.exp(-(((aside-.42)/.2)**2))+.25*Math.exp(-(((aside-.9)/.12)**2))}
  const matt=(i:number)=>.62+.3*Math.abs(Math.sin(i/sides*2*Math.PI+.6))
  for(let i=0;i<sides;i++){
    const a=matt(i),b=matt(i+1),c=steel(i),d=steel(i+1)
    if(sleeve)batch.quad(at(i,0,radius+.012),at(i+1,0,radius+.012),at(i+1,sleeve,radius+.012),at(i,sleeve,radius+.012),0x9b9a96,[c*.75,d*.75,d,c])
    batch.quad(at(i,sleeve),at(i+1,sleeve),at(i+1,height),at(i,height),color,[a,b,b*.9,a*.9])
  }
}

/** The floors of the eastern branches, from photographs. */
const grey={slab:[.6,.4,.5],joint:.4,spread:.12,speckle:.1,dirt:.16,polish:0,lamps:[]} as const
export const pavings={
  puotila:{bands:[[0,0xe4e2d8],[1.2,0xb08a35],[1.32,0x5b5853],[1.56,0xc9a68a]],slab:[.3,.3,0],joint:.34,spread:.09,speckle:.13,dirt:.12,polish:1.5,lamps:[[0,3.95]]},
  rastila:{...grey,bands:[[0,0x8d857c],[.62,0x5f5a55],[1.02,0xb98a3c],[1.14,0x857d75]],slab:[.4,.4,0],spread:.16},
  vuosaari:{...grey,bands:[[0,0x55524e],[.55,0xbab7b0]],slab:[.3,.3,0],joint:.55,dirt:.2,spread:.1},
  myllypuro:{...grey,bands:[[0,0x9a9180],[1.22,0xd8d4c6],[1.27,0x81796d]],slab:[2.4,1.2,0],joint:.35,spread:.1,dirt:.15,speckle:.08},
  kontula:{...grey,bands:[[0,0xa5a29b],[1.32,0x4b4946],[1.38,0x85827d],[1.44,0x4b4946],[1.5,0x85827d],[1.56,0x4b4946],[1.62,0x7c7a76]],slab:[.5,.25,.5],joint:.3,speckle:.3,dirt:.24,walked:true},
  mellunmaki:{...grey,bands:[[0,0x9c958a],[1.32,0xd3cbb0],[1.36,0x7c776f]],slab:[.6,.3,.5],walked:true},
} satisfies Record<string,Paving>

/** A bench of wooden slats on both sides of one back, on steel feet. */
export function slatBench(batch:Batch,x:number,length=2.5){
  const wood=[0xc7a878,0xbd9b69,0xcdb083],steel=0x7d8286
  let n=0
  for(const side of [-1,1]){
    for(let k=0;k<5;k++)batch.box(x,.425+(k===4?.012:0),side*(.11+k*.088),length,.03,.072,wood[n++%3])
    for(let k=0;k<4;k++)batch.box(x,.5+k*.095,side*(.075-k*.014),length,.078,.026,wood[n++%3])
  }
  for(const u of [-1,1]){
    batch.box(x+u*length*.36,0,0,.09,.4,.09,steel)
    batch.box(x+u*length*.36,.385,0,.07,.04,.86,steel)
    batch.box(x+u*length*.36,0,0,.24,.015,.24,steel)
  }
}
