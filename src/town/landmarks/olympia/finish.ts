import {hour} from '../hour.js'
import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,diffuseColor,dot,float,floor,fract,fwidth,length,max,min,mix,positionLocal,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {dress} from '../../../render/dress.js'
import {seen} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {Batch,paint,type Ink,type Vertex} from '../../../render/mesh.js'

export const tile=1,glass=2,lamp=3,soffit=4,paving=5
export const cream=0xe7e3d8,frame=0xefece0,steel=0x475159,sill=0x94938c
export class Parts extends Batch {
  private kinds:number[]=[]
  kind=0
  override vertex(p:Vertex,color:Ink){
    super.vertex(p,color)
    this.kinds.push(this.kind)
  }
  panel(x:number,z:number,w:number,lo:number,hi:number,color:number,kind=0){
    this.kind=kind
    this.quad([x,lo,z],[x+w,lo,z],[x+w,hi,z],[x,hi,z],color)
    this.kind=0
  }
  box(x:number,z:number,w:number,d:number,lo:number,hi:number,color:number,kind=0){
    this.kind=kind
    this.axis({x,y:0,z,tx:0,tz:-1},0,(hi+lo)/2,0,w,hi-lo,d,color)
    this.kind=0
  }
  build(group:T.Group,material:T.Material,name:string,shadow=false){
    const mesh=this.add(group,material,name,shadow)
    if(!mesh)throw Error('Missing Olympia geometry')
    mesh.geometry.setAttribute('finish',new T.Uint8BufferAttribute(this.kinds,1))
    return mesh
  }
}

// One opaque pass. All coordinates here are metres in the terminal frame.
// Fade the clinker joints before they can sparkle through the tram window.
type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1),night=number(),p=positionLocal,paint3=diffuseColor.rgb
const fleck=Fn(([cell]:[V2])=>{
  const q=fract(cell.xyx.mul(vec3(.1031,.103,.0973))).toVar()
  q.addAssign(dot(q,q.yzx.add(33.33)))
  return fract(q.x.add(q.y).mul(q.z))
})
const joint=Fn(([q]:[V2])=>{
  const w=max(fwidth(q),vec2(.001)).toVar(),g=smoothstep(float(.467).sub(w.mul(.55)),float(.467).add(w.mul(.55)),abs(fract(q).sub(.5))).toVar()
  return max(g.x,g.y).mul(one.sub(smoothstep(.35,1.1,max(w.x,w.y))))
})
/** 1 up to `a` and 0 from `b`. */
const below=(a:number|F,b:number|F,x:F)=>one.sub(smoothstep(a,b,x))
// Soft spill at the lintel and brushed-metal sliding door frames.
const vestibule=()=>below(5.2,6,abs(p.x.sub(40.39))).mul(below(2.4,3.5,abs(p.z.sub(3.4)))).mul(step(p.y,11.78)).mul(night)
const spill=()=>paint3.mul(vec3(.39,.29,.19)).mul(vestibule())
const terminal=seen(sum=>{
  const k=attribute<'float'>('finish','float'),uv=vec2(p.x.add(p.z),p.y).toVar(),wide=length(fwidth(uv)).toVar()
  const clinker=uv.div(vec2(.31,.196)).toVar(),blur=length(fwidth(clinker)).toVar(),course=joint(clinker).toVar(),bond=joint(clinker.div(vec2(4,6))).toVar()
  sum.addAssign(spill())
  If(k.greaterThan(.5).and(k.lessThan(1.5)),()=>{
    const tone=fleck(floor(clinker)).sub(.5)
    sum.mulAssign(vec3(.24,.32,.4).mul(tone).mul(below(.38,1.1,blur)).add(one.sub(course.mul(.25))))
    sum.mulAssign(one.sub(bond.mul(.12)))
  }).ElseIf(k.greaterThan(1.5).and(k.lessThan(2.5)),()=>{
    const a=uv.x.mul(.46).toVar(),bay=fleck(vec2(floor(a),floor(p.y.mul(.16)))).toVar(),inner=smoothstep(8.7,11.85,p.y).toVar()
    const stripe=step(.16,fract(a.mul(.72).add(.2))).mul(below(.025,.092,abs(p.y.sub(11.12)))).toVar()
    const room=step(.14,fract(a)).mul(.64).add(bay.mul(.08)).add(.28)
    const counter=step(p.y,bay.mul(.39).add(9.52)).mul(step(.25,fract(uv.x.mul(.232))))
    const lit=bay.mul(.6).add(below(4,12,abs(p.x.sub(40.4))).mul(.37)).add(.32).mul(one.sub(counter.mul(.58)))
    const hall=step(0,p.z).mul(step(8,p.y)).mul(step(p.y,12)).toVar()
    const reflection=below(0,.08,abs(p.y.sub(9.78).sub(sin(uv.x.mul(1.6)).mul(.04)))),rail=below(.014,.035,abs(p.y.sub(9.24)))
    const treeline=smoothstep(.04,.11,p.y.sub(10.05).add(bay.mul(.19)).add(sin(uv.x.mul(2.7)).mul(.07)))
    const sky=mix(vec3(.022,.035,.045),vec3(.16,.27,.39),inner).mul(treeline.mul(.53).add(.47))
    sum.assign(sum.mul(.39).add(sky.mul(bay.mul(.15).add(.54)).mul(one.sub(hour.mul(.94)))))
    sum.addAssign(hall.mul(one.sub(hour)).mul(reflection.mul(.08).add(stripe.mul(.13)).add(rail.mul(.064))))
    // Hints of the departure boards, lamps and counters behind the doors.
    const board=step(.22,fract(a)).mul(step(10.27,p.y)).mul(step(p.y,10.71)).mul(below(4,6,abs(p.x.sub(40.4))))
    const typebar=step(.67,fract(p.y.mul(13))).mul(step(.38,fract(uv.x.mul(7))))
    const display=vec3(.015,.07,.155).add(vec3(.47,.45,.28).mul(mix(.25,typebar,below(.028,.13,wide))))
    const veneer=step(9.03,p.y).mul(step(p.y,9.71)).mul(step(.38,fract(a.mul(.72))))
    sum.addAssign(vec3(.072,.048,.03).mul(veneer).mul(hall))
    sum.addAssign(vec3(1,.61,.28).mul(lit).mul(room)
      .mul(inner.mul(.39).add(.13).mul(night).add(hall.mul(.042)).add(stripe.mul(night.mul(.55).add(.07)))))
    sum.assign(mix(sum,display,hall.mul(board).mul(night.mul(.43).add(.32))))
  }).ElseIf(k.greaterThan(2.5).and(k.lessThan(3.5)),()=>{
    sum.addAssign(vec3(1,.77,.47).mul(night.mul(2.15).add(.18)))
  }).ElseIf(k.greaterThan(3.5),()=>{
    const pool=max(max(0,one.sub(abs(p.z.sub(7.35)).mul(.27))),step(44,p.x).mul(.47)).toVar()
    sum.addAssign(vec3(.31,.185,.092).mul(night).mul(pool.mul(pool).add(.23)))
  })
})
const stones=seen(sum=>{
  const q=p.xz.div(vec2(.32,.54)).toVar(),away=abs(p.x.sub(40.4)).toVar(),grate=below(.012,.065,fwidth(p.x)).toVar()
  sum.addAssign(spill())
  sum.mulAssign(fleck(floor(q)).sub(.5).mul(.13).sub(joint(q).mul(.27)).add(1))
  sum.mulAssign(select(min(away,abs(p.z.sub(5.3))).lessThan(.13),vec3(1.09,.77,.63),vec3(1)))
  const bars=smoothstep(.2,.8,fract(p.x.mul(17))).sub(.5).mul(grate).mul(.13).add(.41)
  sum.mulAssign(select(p.z.lessThan(4.35).and(away.lessThan(5.22)),bars,1))
  const slot=step(.43,fract(p.x.mul(21))).sub(.5).mul(grate).mul(.28).add(.32)
  sum.mulAssign(select(abs(p.z.sub(4.39)).lessThan(.05),slot,1))
  sum.addAssign(vec3(.22,.135,.064).mul(below(0,6,length(p.xz.sub(vec2(40.4,4)).mul(vec2(.68,1))))).mul(night))
})
const apron=abs(p.x.sub(40.4)).lessThanEqual(8.95).and(p.z.greaterThanEqual(.31)).and(p.z.lessThanEqual(10.47))
export const finish=()=>({walls:steady(dress(paint(),{},terminal)),stone:steady(dress(paint(),{maskNode:apron},stones)),night})
