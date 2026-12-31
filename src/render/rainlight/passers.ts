import {Vector4,type Matrix4} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,dot,float,fract,int,max,min,mix,renderGroup,select,sign,smoothstep,uniformArray,vec2,vec3,vec4} from 'three/tsl'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Vehicles that panes know at once. */
const MOST=32
const rows=Array.from({length:MOST*3},()=>new Vector4()),count=number()
const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
/** What the side of a vehicle looks like: a tram of the city, one with lime green, the pub, a white train, a car, or something tall. */
export const TRAM=0,LIME=1,PUB=2,TRAIN=3,CAR=4,TALL=5
export const lookOf=(stock:string|undefined)=>!stock?TRAM:stock==='sparakoff'?PUB:stock==='x34'?LIME:stock.startsWith('sm')?TRAIN:TRAM
let used=0
export const noPassers=()=>{used=count.value=0}
/** A vehicle that stands or drives at `at`, half its width and length, and its lower and upper end in metres. `own` tells cars of many colours apart. */
export function passer({elements:e}:Matrix4,wide:number,long:number,low:number,top:number,look:number,own=0){
  if(used>=MOST)return
  const l=Math.hypot(e[8],e[10])||1,middle=(low+top)/2
  rows[used*3].set(e[12],e[13]+middle,e[14],long)
  rows[used*3+1].set(e[8]/l,e[9],e[10]/l,wide)
  rows[used*3+2].set((top-low)/2,look,own*.618034%1,low)
  count.value=++used
}
/** The first vehicle on the way of a ray, before `reach`: the metres to it, its place in the list or -1. A ray that starts inside one never meets it, so
 * no pane of a tram shows its own tram. */
export const passerOn=Fn(([p,r,reach]:[V3,V3,F])=>{
  const best=reach.toVar(),which=float(-1).toVar()
  Loop({start:int(0),end:int(count),type:'int'},({i}:{i:Node<'int'>})=>{
    const a=boxes.element(i.mul(3)).toVar(),b=boxes.element(i.mul(3).add(1)).toVar(),high=boxes.element(i.mul(3).add(2)).x
    const d=p.sub(a.xyz).toVar(),half=vec3(b.w,high,a.w),safe=(v:F)=>select(abs(v).lessThan(1e-5),1e-5,v)
    const from=vec3(d.x.mul(b.z).sub(d.z.mul(b.x)),d.y,d.x.mul(b.x).add(d.z.mul(b.z))).toVar(),way=vec3(safe(r.x.mul(b.z).sub(r.z.mul(b.x))),safe(r.y),safe(r.x.mul(b.x).add(r.z.mul(b.z)))).toVar()
    const one=half.negate().sub(from).div(way).toVar(),two=half.sub(from).div(way).toVar(),near=min(one,two).toVar(),far=max(one,two)
    const enter=max(near.x,max(near.y,near.z)).toVar()
    If(enter.greaterThan(0).and(enter.lessThan(min(far.x,min(far.y,far.z)))).and(enter.lessThan(best)),()=>{
      best.assign(enter)
      which.assign(float(i))
    })
  })
  return vec2(best,which)
})
/** How the vehicle at place `which` looks at `q`: its paint, in alpha how much of it is glass, and the way that side faces. */
export function sideOf(which:F,q:V3){
  const i=int(which).mul(3).toVar(),a=boxes.element(i).toVar(),b=boxes.element(i.add(1)).toVar(),c=boxes.element(i.add(2)).toVar(),d=q.sub(a.xyz).toVar()
  const x=d.x.mul(b.z).sub(d.z.mul(b.x)).toVar(),z=d.x.mul(b.x).add(d.z.mul(b.z)).toVar(),rise=d.y.add(c.x).add(c.w).toVar(),kind=c.y
  const is=(n:number)=>abs(kind.sub(n)).lessThan(.5),rail=kind.lessThan(TRAIN+.5)
  const roof=d.y.greaterThan(c.x.sub(.02)),end=abs(z).sub(a.w).greaterThan(abs(x).sub(b.w)).toVar()
  const normal=select(roof,vec3(0,1,0),select(end,vec3(b.x,0,b.z).mul(sign(z)),vec3(b.z,0,b.x.negate()).mul(sign(x)))).toVar()
  const lower=select(is(PUB),vec3(.36,.02,.015),select(is(TRAIN),vec3(.6,.6,.62),vec3(0,.21,.09))),belt=select(is(PUB),vec3(.5,.04,.02),select(is(LIME),vec3(.33,.55,.05),select(is(TRAIN),vec3(.2,.05,.3),vec3(.95,.55,.03))))
  const tram=mix(mix(lower,belt,smoothstep(2.68,2.74,rise)),vec3(.62,.64,.62),smoothstep(2.95,3.0,rise))
  const hue=c.z,coat=mix(vec3(.5,.51,.52),mix(vec3(.05,.055,.06),mix(vec3(.3,.03,.025),vec3(.04,.09,.2),smoothstep(.85,.86,hue)),smoothstep(.7,.71,hue)),smoothstep(.4,.41,hue))
  const paint=select(rail,tram,mix(coat,vec3(.03),smoothstep(.34,.3,rise)))
  // A window every metre and a half, with posts between them.
  const post=smoothstep(.03,.05,abs(fract(z.mul(.62)).sub(.5))),top=c.x.mul(2).add(c.w)
  const glass=select(rail,smoothstep(1.12,1.18,rise).mul(smoothstep(2.62,2.68,rise).oneMinus()).mul(max(post,select(end,1,0))),
    select(is(CAR),smoothstep(.92,.97,rise).mul(smoothstep(top.sub(.14),top.sub(.09),rise).oneMinus()),0))
  return {paint:vec4(paint,select(roof,0,glass)).toVar(),normal,rail}
}
