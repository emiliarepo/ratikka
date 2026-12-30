import type {Node} from 'three/webgpu'
import {Fn,If,abs,dot,exp,float,floor,fract,hash,max,mix,pow,sin,smoothstep,sqrt,uint,vec2,vec3} from 'three/tsl'

type F=Node<'float'>;type V2=Node<'vec2'>;type V3=Node<'vec3'>
/** Kilometres up, the radius of the earth, and how high the thick air reaches that lets no sun through. */
const HIGH=83,EARTH=6371,THICK=17

const corner=(p:V2)=>hash(uint(p.x.add(4096)).mul(uint(7919)).add(uint(p.y.add(4096)).mul(uint(104729)))) as unknown as F
const grain=Fn(([p]:[V2])=>{
  const i=floor(p).toVar(),f=fract(p).toVar(),k=f.mul(f).mul(f.mul(-2).add(3)).toVar()
  return mix(mix(corner(i),corner(i.add(vec2(1,0))),k.x),mix(corner(i.add(vec2(0,1))),corner(i.add(vec2(1,1))),k.x),k.y)
})
const turned=(p:V2,by:number)=>vec2(p.x.mul(Math.cos(by)).add(p.y.mul(Math.sin(by))),p.y.mul(Math.cos(by)).sub(p.x.mul(Math.sin(by))))
const rough=(p:V2)=>grain(p).mul(.53).add(grain(turned(p,.7).mul(2.1).add(17)).mul(.3)).add(grain(turned(p,1.9).mul(4.3).add(41)).mul(.17)) as F

/** Silver clouds in the direction `d`: ice at the edge of space, still in the sun an hour after it has set for the town. */
export const silverClouds=(d:V3,sun:V3,age:F,seed:F)=>Fn(()=>{
  const out=vec3(0).toVar()
  If(d.y.greaterThan(.008),()=>{
    // The way to a shell around the earth.
    const b=d.y.mul(EARTH),far=sqrt(b.mul(b).add(2*EARTH*HIGH+HIGH*HIGH)).sub(b).toVar(),flat=d.xz.mul(far).toVar()
    const up=vec3(flat.x,d.y.mul(far).add(EARTH),flat.y).div(EARTH+HIGH),low=dot(up,sun).toVar()
    const above=sqrt(max(0,float(1).sub(low.mul(low)))).mul(EARTH+HIGH).sub(EARTH+THICK).toVar(),lit=smoothstep(0,34,above).toVar()
    If(lit.greaterThan(0),()=>{
      const p=flat.add(vec2(age.mul(-.05),age.mul(.022))).add(vec2(seed.mul(211).mod(4000),0)).toVar()
      const warp=vec2(rough(p.div(150)),rough(p.div(150).add(63))).sub(.5).toVar()
      const q=p.add(warp.mul(46)).toVar()
      // Where there are any, in wide patches.
      const field=smoothstep(.36,.62,rough(q.div(290).add(9))).toVar()
      // Long bands, drawn out from the north-east, and threads in them.
      const lane=turned(q,.42).toVar(),bands=rough(lane.div(vec2(170,21))).toVar(),threads=rough(lane.div(vec2(74,5.2)).add(31)),hairs=rough(lane.div(vec2(31,1.9)).add(57))
      const drawn=smoothstep(.34,.78,bands).toVar(),fine=smoothstep(.4,.8,threads.mul(.6).add(hairs.mul(.4)))
      // Short ripples lie across them, some eight kilometres from crest to crest, like sand under shallow water.
      const wave=dot(p.add(warp.mul(60)),vec2(Math.cos(1.05),Math.sin(1.05))).div(8.2).mul(Math.PI*2),where=smoothstep(.46,.62,rough(q.div(62).add(77)))
      const ripple=pow(sin(wave.add(rough(p.div(19)).mul(6.5))).mul(.5).add(.5),1.7).mul(where)
      // Now and then a bright front crosses them all.
      const front=exp(pow(abs(rough(turned(q,-.5).div(vec2(260,90)).add(5)).sub(.5)).mul(30),2).negate()).mul(.55)
      const whole=drawn.mul(.3).add(fine.mul(drawn.mul(.8).add(.12)).mul(.9)).add(ripple.mul(.55).mul(drawn.mul(.6).add(.4))).add(front.mul(fine.mul(.6).add(.4))).mul(field)
      // Ice this fine throws the light on ahead, so it is brightest over the place where the sun is.
      const ahead=dot(d,sun).mul(.5).add(.5),shine=pow(ahead,3).mul(1.5).add(.35),clear=exp(vec3(.035,.06,.11).negate().div(d.y.add(.03))).mul(1.25)
      out.assign(vec3(.4,.74,1.08).mul(whole).mul(shine).mul(lit).mul(clear))
    })
  })
  return out
})()
