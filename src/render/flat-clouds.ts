import {Data3DTexture,LinearFilter,RedFormat,RepeatWrapping} from 'three'
import type {Node} from 'three/webgpu'
import {If,Loop,exp,float,floor,fract,fwidth,max,mix,pow2,smoothstep,texture3D,vec2,vec3,vec4} from 'three/tsl'
import {clamp,mix as between,smooth} from '../core/route.js'
import type {SkyUniforms} from './weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type Noise=(p:V2)=>F

// One periodic density field. Sampling along the ray gives the
// cloud banks height without a full-resolution stack of weather textures.
function cloudGrain(){
  const size=64, field=new Float32Array(size**3)
  let seed=3814
  for(let n=4;n<=32;n*=2){
    const grid=new Float32Array(n**3)
    for(let i=0;i<grid.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)|0
      grid[i]=(seed>>>0)/4294967296-.5
    }
    const ramp=Array.from({length:size},(_,i)=>{
      const u=i*n/size,a=Math.floor(u)
      return [a,(a+1)%n,smooth(u-a)]
    })
    let index=0
    const weight=.69*(4/n)**.83
    for(const [z,Z,f] of ramp)for(const [y,Y,g] of ramp){
      const a=n*(y+n*z),b=n*(Y+n*z),c=n*(y+n*Z),d=n*(Y+n*Z)
      for(let j=0;j<size;j++){
        const x=ramp[j][0],X=ramp[j][1],h=ramp[j][2]
        const lo=between(between(grid[a+x],grid[a+X],h),between(grid[b+x],grid[b+X],h),g)
        const hi=between(between(grid[c+x],grid[c+X],h),between(grid[d+x],grid[d+X],h),g)
        field[index++]+=weight*between(lo,hi,f)
      }
    }
  }
  const map=new Data3DTexture(Uint8Array.from(field,x=>clamp(128+x*255,0,255)),size,size,size)
  map.format=RedFormat
  map.wrapS=map.wrapT=map.wrapR=RepeatWrapping
  map.magFilter=LinearFilter
  // Three has no mipmaps for a texture with depth on WebGPU.
  map.minFilter=LinearFilter
  map.needsUpdate=true
  return map
}

const drifted=(u:SkyUniforms)=>vec2(.00091,.00036).mul(u.cloudPhase)

/** The share of the sun that their gaps let through to a wall or the ground, from 900 metres up. */
export function flatShade(u:SkyUniforms,noise:Noise,point:V3){
  const share=float(1).toVar()
  // The last pass has a map of the sun, so this leaves it to that.
  If(u.film.equal(0).and(u.cloud.greaterThan(.25)).and(u.cloud.lessThan(.9)),()=>{
    const toSun=u.sunDir.xz.div(max(.12,u.sunDir.y).add(.125))
    const base=point.xz.div(900).add(toSun).mul(.266).add(drifted(u)).add(vec2(.33,.72))
    const gap=noise(base.mul(6)).mul(.72).add(noise(base.mul(19)).mul(.28))
    const broken=smoothstep(.25,.55,u.cloud).mul(smoothstep(.63,.9,u.cloud).oneMinus())
    share.subAssign(smoothstep(.31,.66,gap).oneMinus().mul(broken).mul(.65))
  })
  return share
}

/** Six flat layers of cloud in the sky alone. Every level whose `sky` is false has them, and so has a browser without WebGPU.
 * They take one small texture and no pictures. */
export function flatClouds(u:SkyUniforms,noise:Noise){
  const {amber,cloud,sunBright,sunlight,sunDir}=u,banks=cloudGrain()
  const density=(p:V3)=>texture3D(banks,p,float(0)).r
  /** The same grain without the creases that straight blends leave between large cells. */
  const soft=(p:V2)=>{
    const at=p.sub(.5).toVar(),f=fract(at)
    return noise(floor(at).add(.5).add(f.mul(f).mul(vec2(3).sub(f.mul(2)))))
  }
  /** A few high streaks in otherwise clear air. Stretch the grain along
   * the wind and let perspective draw the bands together at the horizon. */
  const streaks=(d:V3,h:F,col:V3)=>{
    const out=col.toVar()
    If(cloud.lessThan(.36).and(sunDir.y.greaterThan(.08)),()=>{
      const p=d.xz.div(max(h,.045)).add(drifted(u)).add(vec2(.73,.41).mul(u.cloudField))
      const q=vec2(p.x.add(p.y.mul(.4)),p.y.sub(p.x.mul(.4))).toVar()
      // Short wisps gather in loose banks. Break their outlines across
      // the wind as well as along it, so they taper into patches of blue.
      const bank=soft(q.mul(vec2(.83,1.24)).add(vec2(3.4,8.1)))
      const curl=soft(q.mul(vec2(2.7,4.1)).add(vec2(17.2,5.7))).sub(.5)
      const comb=q.add(vec2(.11,.18).mul(curl)).toVar()
      const patch=soft(comb.mul(vec2(3.4,6.8))).mul(.46).add(soft(comb.mul(vec2(8.7,13.2))).mul(.27))
      const width=fwidth(q).toVar()
      const detail=smoothstep(.009,.049,max(width.x,width.y)).oneMinus()
      const tips=noise(comb.mul(vec2(13,37))).mul(.17).add(noise(comb.mul(vec2(27,71))).mul(.10))
      const wisps=patch.add(mix(.135,tips,detail)).add(bank.sub(.5).mul(.48))
      const veil=smoothstep(.45,.84,wisps).mul(smoothstep(.08,.3,h)).mul(smoothstep(.04,.21,sunDir.y))
      out.assign(mix(out,u.cloudLight,veil.mul(.34).mul(smoothstep(.23,.36,cloud).oneMinus())))
    })
    return out
  }
  /** The banks before the sky `col` behind them, and in the fourth channel what they leave of it. */
  const over=(d:V3,h:F,distSun:F,col:V3)=>{
    const out=col.toVar(),veil=float(1).toVar(),slope=d.xz.div(h.add(.125)).toVar(),across=fwidth(slope).toVar()
    If(cloud.greaterThan(.25).and(h.greaterThan(.006)),()=>{
      // Six samples through a bank, bottom to top. Perspective is softened
      // near the sea line to integrate distant banks into the air colour.
      const drift=drifted(u).toVar()
      const base=slope.mul(.266).add(drift).add(vec2(.33,.72)).toVar()
      const erosion=noise(base.mul(116)).sub(.5).mul(.065).add(noise(base.mul(284)).sub(.5).mul(.034))
      // Rain and snow fall from a closed deck, which opens as they stop. Soft patches of light stand in for the gaps.
      const shut=u.deck
      const patches=smoothstep(.25,.75,noise(base.mul(6)).mul(.7).add(noise(base.mul(19)).mul(.3))).mul(.7).add(.15).toVar()
      const cover=amber.mul(.037).add(.565).add(erosion).sub(cloud.sub(.59).mul(.46)).sub(shut.mul(.55))
        .add(noise(base.mul(6)).sub(.5).mul(.14)).toVar()
      const light=vec3(sunDir.x,max(.23,sunDir.y),sunDir.z)
      const rim=sunlight.mul(sunBright).mul(exp(distSun.mul(-6.5)).mul(.34).add(.09)).toVar()
      // Backlit banks scatter into the view, especially at their thin edges.
      const scatter=vec3(.39,.135,.038).mul(amber).mul(exp(distSun.mul(-5))).toVar()
      // The banks have no mipmaps. Fade the detail out where it gets finer than a pixel.
      const span=across.mul(.266*4.68*64),fine=float(1).sub(smoothstep(.5,2,max(span.x,span.y))).toVar()
      const bank=vec3(0).toVar()
      Loop(6,({i})=>{
        const f=float(i).add(.5).div(6).toVar()
        const across=base.add(slope.mul(f.mul(.056)))
        const p=vec3(across.x,f.mul(.123).add(.34),across.y).toVar()
        const shape=density(p).toVar()
        const detail=density(p.zxy.mul(4.68).add(vec3(drift,0))).sub(.5)
        const thick=shape.add(detail.mul(fine).mul(.375)).sub(cover).sub(pow2(f.sub(.39)).mul(.44)).toVar()
        const a=smoothstep(-.017,.09,thick).mul(.79).toVar()
        const shade=density(p.add(light.mul(.058)))
        const lit=mix(smoothstep(-.106,.198,shape.sub(shade).add(f.mul(.16)).sub(thick.mul(.65))),patches,shut).toVar()
        const silver=smoothstep(.015,.11,thick).oneMinus().mul(lit).mul(shut.oneMinus())
        const tint=mix(u.cloudShade.mul(mix(.62,1,shut)),u.cloudLight,lit).add(rim.mul(lit.add(silver.mul(3)))).add(scatter.mul(lit.mul(.58).add(.42)))
        bank.addAssign(tint.mul(veil.mul(a)))
        veil.mulAssign(float(1).sub(a))
      })
      const aerial=smoothstep(.006,.16,h).mul(smoothstep(.03,.46,h).mul(.19).add(.81)).toVar()
      out.assign(mix(out,bank.add(out.mul(veil)),aerial))
      veil.assign(mix(1,veil,aerial))
    })
    return vec4(out,veil)
  }
  return {streaks,over}
}
