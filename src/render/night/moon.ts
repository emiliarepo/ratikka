import type {Node} from 'three/webgpu'
import {Fn,If,cross,dot,exp,float,max,mix,normalize,smoothstep,sqrt,vec2,vec3,vec4} from 'three/tsl'

type V3=Node<'vec3'>
/** Its radius in the sky, in radians. The real one is .0045. Nobody believes how small that is on a screen. */
const WIDE=.0092
/** The dark seas, as seen from the north of the earth: to the right, up, how wide and how high in radii, and how dark. */
const SEAS=[[-.52,.5,.3,.27,1],[-.62,.05,.26,.42,.85],[-.24,-.32,.2,.17,.7],[-.62,-.4,.13,.13,.75],[.28,.45,.21,.18,1],[.44,.13,.25,.2,1],
  [.72,.28,.12,.1,.95],[.7,-.06,.19,.2,.8],[.5,-.25,.12,.11,.7],[-.08,.82,.36,.06,.45]] as const
/** Bright craters with their rays. */
const RAYS=[[-.12,-.68,.1],[-.35,.16,.06],[-.62,.14,.04]] as const

/** The moon and the light around it in the direction `d`. `sun` lights it from where the sun really stands, so its horns point the right way.
 * `north` is the way to the pole of the sky, `light` how much of it shines. */
export const moonFace=(d:V3,moon:V3,sun:V3,north:V3,light:Node<'float'>)=>Fn(()=>{
  const off=max(0,float(1).sub(dot(d,moon))).toVar(),low=smoothstep(-.02,.3,moon.y),tint=mix(vec3(1.15,.62,.26),vec3(.98,.98,1),low).toVar()
  const out=tint.mul(light).mul(exp(off.mul(-150)).mul(.016).add(exp(off.mul(-1500)).mul(.09))).toVar(),cover=float(0).toVar()
  If(off.lessThan(WIDE*WIDE*.62),()=>{
    const right=normalize(cross(moon,north)).toVar(),up=cross(right,moon)
    const p=vec2(dot(d,right),dot(d,up)).div(WIDE).toVar(),r=dot(p,p).toVar()
    const inside=smoothstep(1.06,.94,sqrt(r)).toVar(),deep=sqrt(max(0,r.oneMinus())).toVar()
    // The way out of the ground there, towards the eye in the middle.
    const n=right.mul(p.x).add(up.mul(p.y)).sub(moon.mul(deep)),lit=smoothstep(-.03,.3,dot(n,sun))
    const dark=float(0).toVar(),bright=float(0).toVar()
    for(const [x,y,a,b,k] of SEAS){const q=p.sub(vec2(x,y)).div(vec2(a,b));dark.assign(max(dark,smoothstep(1.35,.55,dot(q,q)).mul(k)))}
    for(const [x,y,a] of RAYS){const q=p.sub(vec2(x,y)).div(a);bright.addAssign(exp(dot(q,q).negate()).mul(.35))}
    const ground=mix(1,.5,dark).add(bright).mul(mix(.82,1,deep))
    out.addAssign(tint.mul(ground).mul(lit.mul(1.75).add(.018)).mul(inside))
    cover.assign(inside)
  })
  return vec4(out,cover)
})()
/** How much of its light reaches the street: none when it is new or down. */
export function moonlight(moon:{x:number;y:number;z:number},sun:{x:number;y:number;z:number}){
  const full=(1-moon.x*sun.x-moon.y*sun.y-moon.z*sun.z)/2,up=Math.min(1,Math.max(0,(moon.y+.01)/.3))
  return Math.max(0,full)**1.6*up*up*(3-2*up)
}
