import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {filmCurve} from '../film.js'
import {Break,Fn,If,Loop,abs,clamp,cos,dot,exp,exp2,float,floor,fract,int,inverseSqrt,length,log,max,min,mix,neutralToneMapping,normalize,pow,
  round,sRGBTransferOETF,screenCoordinate,select,sin,smoothstep,step,vec2,vec3,vec4} from 'three/tsl'
import {colour,matrix,number,pair,triple} from '../gpu/nodes.js'
import {look,passes,pictureNode,place} from '../gpu/passes.js'
import type {SkyUniforms} from '../weather.js'
import {cinemaNodes,type CinemaUniforms} from './cinema.js'
import {FAR,NEAR,contactShadow,shaded,skySeen} from './shade.js'
import {woven,type Space} from './space.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

export const opticsUniforms=()=>({
  spill:number(),exposure:number(1),sunEye:triple(),vertical:triple(),height:number(),sunClip:matrix(),scattering:number(),
  distantClip:matrix(),distant:number(),beam:colour(),skyFill:colour(),groundFill:colour(),fillEye:triple(),
  /** A little way towards the sun in its depth map. */
  towardsSun:number(),
  /** Does the sun shine on what is in view, and is the eye in a hall under the ground? */
  sunny:number(),below:number(),
  /** How much the roofs around count. */
  open:number(),distantTexel:number()})
export type OpticsUniforms=ReturnType<typeof opticsUniforms>
export type Pictures=Record<'raw'|'lighting'|'near'|'indirect'|'bright'|'wide'|'glow'|'spread'|'halo'|'spill',Texture>&{sun:TextureNode;distantSun:TextureNode}
/** Sizes in pixels of the small pictures. */
export const stepSizes=()=>({lighting:pair(1,1),near:pair(1,1)})
export type StepSizes=ReturnType<typeof stepSizes>

const one=float(1),TURN=6.2831853
const luminance=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))
/** Each step turns a direction by the same angle, so that the taps form a spiral. */
const turned=(d:V2)=>vec2(d.x.mul(-.73737).sub(d.y.mul(.67549)),d.x.mul(.67549).sub(d.y.mul(.73737)))
const both=(p:V2)=>min(p,vec2(1).sub(p))
const inwards=(p:V2)=>{const e=both(p).toVar();return min(e.x,e.y)}

export function createSteps(space:Space,sky:SkyUniforms,u:OpticsUniforms,cinema:CinemaUniforms,sizes:StepSizes,skyOpen:(p:V3,n:V3)=>F,maps:Pictures,grains:Texture){
  const {image,pixel,frustum,ray,rangeAt,eyeAt,normalAt,broadNormalAt}=space,{night,dusk,high,film,sunlight,airTint,amber,adaptation}=sky
  const picture=(name:Exclude<keyof Pictures,'sun'|'distantSun'>)=>pictureNode(maps[name])
  const spill=picture('spill')
  const snapped=()=>floor(place.div(pixel)).add(.5).mul(pixel).toVar()

  /** Hidden sky in X, sunbeams in Y, metres in Z and the shadows of small things in W. */
  function field(slices:number,taps:number,small:number,steps:number,far:number){
    const seen=skySeen(space,slices,taps),sunless=contactShadow(space,u.sunEye,small)
    const surroundings=(uv:V2,p:V3,[seed,shift]:F[])=>{
      const hidden=float(0).toVar(),shadow=float(0).toVar(),depth=p.z.negate().toVar()
      If(depth.lessThan(FAR),()=>{
        const n=broadNormalAt(p,uv).toVar()
        hidden.assign(one.sub(seen(uv,p,n,seed,shift)).mul(one.sub(smoothstep(NEAR,FAR,depth))))
        If(u.sunny.greaterThan(0).and(depth.lessThan(60)).and(dot(n,u.sunEye).greaterThan(.04)),()=>{
          shadow.assign(sunless(p,n,seed).mul(one.sub(smoothstep(35,60,depth))))
        })
      })
      return vec2(hidden,shadow)
    }
    // Integrate the illuminated part of the viewing ray in the existing
    // directional shadow volume. This also sees casters outside the viewport.
    const shafts=(view:V3,seed:F)=>{
      const beam=float(0).toVar()
      If(u.scattering.greaterThanEqual(.001),()=>{
        const full=length(view).toVar(),metres=min(full,76).toVar(),dir=normalize(view).toVar(),phase=max(dot(dir,u.sunEye),0).toVar()
        const air=pow(phase,4).mul(.009).add(pow(phase,24).mul(.115)).toVar()
        If(air.greaterThanEqual(.001).and(metres.greaterThanEqual(.5)),()=>{
          // Concentrate the optical depth near the viewer, where gaps in the
          // canopy and street wall cast the most legible shadows.
          const density=one.sub(exp(metres.div(-31))).toVar(),light=float(0).toVar()
          const start=u.sunClip.mul(vec4(0,0,0,1)).xyz.toVar(),travel=u.sunClip.mul(vec4(dir,0)).xyz.toVar()
          Loop(steps,({i})=>{
            const t=float(i).add(seed).div(steps)
            const q=start.add(travel.mul(log(one.sub(density.mul(t))).mul(-31))).toVar(),edge=min(q,vec3(1).sub(q)).toVar()
            light.addAssign(smoothstep(0,.065,min(min(edge.x,edge.y),edge.z)).mul(passes(maps.sun,q)))
          })
          const veil=density.mul(light.div(steps)).toVar()
          // Raise local contrast where only part of the ray is lit.
          beam.assign(u.scattering.mul(air).mul(veil).mul(float(1.65).sub(veil.mul(.85))))
          if(far){
            // Sunbeams between buildings, down the whole street.
            const end=min(full,520).toVar()
            If(u.distant.greaterThan(0).and(end.greaterThan(70)),()=>{
              start.assign(u.distantClip.mul(vec4(0,0,0,1)).xyz)
              travel.assign(u.distantClip.mul(vec4(dir,0)).xyz)
              light.assign(0)
              Loop(far,({i})=>{
                const t=float(i).add(seed).div(far).toVar(),q=start.add(travel.mul(mix(66,end,t.mul(t)))).toVar()
                light.addAssign(select(inwards(q.xy).lessThan(0),1,passes(maps.distantSun,q)))
              })
              beam.addAssign(u.scattering.mul(pow(phase,3).mul(.012).add(pow(phase,16).mul(.10))).mul(light.div(far)).mul(one.sub(exp(end.sub(66).div(-240)))))
            })
          }
        })
      })
      return beam
    }
    return Fn(()=>{
      const uv=snapped(),p=eyeAt(uv).toVar(),weave=woven(),surface=surroundings(uv,p,weave).toVar()
      return vec4(surface.x,shafts(p,weave[0]),p.z.negate(),surface.y)
    })()
  }

  // Light carried between surfaces a few metres apart, at quarter resolution.
  // RGB is sunlit colour seen from the receiver and alpha is the blocked sky.
  // A 4 x 4 rotation pattern matches the resolve below, so the pattern cancels
  // without a history buffer.
  const gather=(taps:number,reach:number)=>Fn(()=>{
    const uv=snapped(),z=rangeAt(uv).toVar(),sum=vec4(0).toVar()
    If(z.lessThanEqual(170).and(z.greaterThanEqual(.6)),()=>{
      const p=ray(uv).mul(z).toVar(),n=normalAt(p,uv).toVar()
      const metres=z.mul(2).mul(pixel.y).mul(frustum.y).toVar(),radius=min(reach,metres.mul(.31).div(pixel.y)).toVar()
      const cx=int(screenCoordinate.x).bitAnd(int(3)).toVar(),cy=int(screenCoordinate.y)
      const seed=float(cx.mul(4).add(cy.add(cx.mul(2)).bitAnd(int(3)))).add(.5).div(16).toVar()
      const angle=seed.mul(TURN).toVar(),dir=vec2(cos(angle),sin(angle)).toVar()
      Loop(taps,({i})=>{
        const f=float(i).add(fract(seed.mul(7).add(.3))).div(taps).toVar()
        const q=uv.add(dir.mul(radius.div(metres).mul(f).mul(f.sqrt()).add(2)).mul(pixel)).toVar()
        If(inwards(q).greaterThan(.002),()=>{
          const delta=eyeAt(q).sub(p).toVar(),r2=dot(delta,delta).toVar()
          const facing=max(0,dot(n,delta).mul(inverseSqrt(max(r2,1e-8))).sub(.06)),share=max(0,one.sub(r2.div(radius.mul(radius))))
          sum.addAssign(vec4(min(look(image,q).rgb,vec3(1.4)),1).mul(facing).mul(share))
        })
        dir.assign(turned(dir))
      })
      sum.mulAssign(one.sub(smoothstep(90,170,z)).div(taps))
    })
    return sum
  })()
  const settle=Fn(()=>{
    const near=picture('near'),z=rangeAt(place).toVar(),sum=vec4(0).toVar(),total=float(0).toVar()
    for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
      const q=place.add(vec2(x,y).div(sizes.near)).toVar(),dz=rangeAt(q).sub(z).div(z.mul(.05).add(.05)).toVar()
      const w=float((Math.abs(x)===2?1:2)*(Math.abs(y)===2?1:2)).div(dz.mul(dz).mul(4).add(1)).toVar()
      sum.addAssign(look(near,q).mul(w))
      total.addAssign(w)
    }
    return sum.div(total)
  })()
  // Bilateral prefilter at field resolution, then a depth-guided quadratic
  // B-spline at display resolution. Never accumulate history across camera cuts.
  const smooth=Fn(()=>{
    const raw=picture('raw'),centre=look(raw,place).toVar(),out=vec4(0,0,centre.z,0).toVar()
    If(centre.z.lessThanEqual(FAR).or(centre.y.greaterThanEqual(.0005)),()=>{
      const sum=vec4(0).toVar()
      for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
        const s=look(raw,place.add(vec2(x,y).div(sizes.lighting))).toVar(),dz=s.z.sub(centre.z).div(centre.z.mul(.044).add(.018)).toVar()
        const w=one.div(dz.mul(dz).add(1)).mul((x%2||!x?1:.5)*(y%2||!y?1:.5))
        sum.addAssign(vec4(s.xyw,1).mul(w))
      }
      out.assign(vec4(sum.xy.div(sum.w),centre.z,sum.z.div(sum.w)))
    })
    return out
  })()
  const lampLight=(at:V2)=>select(u.spill.greaterThan(.5),look(spill,at).rgb,vec3(0))
  const extract=Fn(()=>{
    const bright=(uv:V2)=>{
      const c=min(look(image,uv).rgb.add(lampLight(uv)),vec3(8)).toVar(),l=luminance(c).mul(u.exposure).toVar()
      const threshold=mix(1.05,.42,dusk),knee=clamp(l.sub(threshold).add(.22),0,.44).toVar()
      return c.mul(max(knee.mul(knee).div(.88),l.sub(threshold)).div(max(l,.001)))
    }
    const d=pixel.mul(vec2(1,-1))
    return vec4(bright(place.add(pixel)).add(bright(place.sub(pixel))).add(bright(place.add(d))).add(bright(place.sub(d))).mul(.25),1)
  })()
  const blur=(from:'bright'|'wide'|'glow'|'spread',stride:number,size:V2)=>Fn(()=>{
    const source=picture(from),d=vec2(stride).div(size).toVar(),at=(x:number,y:number)=>look(source,place.add(d.mul(vec2(x,y)))).rgb
    const c=at(0,0).mul(4).add(at(1,0).add(at(-1,0)).add(at(0,1)).add(at(0,-1)).mul(2)).add(at(1,1)).add(at(-1,-1)).add(at(1,-1)).add(at(-1,1))
    return vec4(c.mul(.0625),1)
  })()

  const {paneAt,raindrops,beaded,glare,exposed}=cinemaNodes({...cinema,airTint,sunlight},grains,space)
  // Neutral subtracts the smallest channel near black. That deepens blue shade
  // into navy and drops night streets to black. Roll each channel through a
  // gentle toe and a long shoulder instead, so bright light bleeds to white.
  const develop=(light:V3)=>{
    const raised=light.mul(u.exposure).mul(film).toVar()
    const c=mix(raised,vec3(luminance(raised)),float(.07).sub(smoothstep(0,.6,amber).mul(.07))).toVar()
    return filmCurve(c)
  }
  // Integrate an exponentially thinning layer between eye and surface. The two
  // quadrature points keep a clear view over the fog from high bridge decks.
  const atmosphere=(c:ReturnType<V3['toVar']>,z:F)=>{
    const v=ray(place).mul(z).toVar(),reach=length(v).toVar()
    const shadow=one.sub(smoothstep(.055,.32,dot(c,vec3(.21,.72,.07)))).toVar()
    c.mulAssign(adaptation.mul(.18).mul(smoothstep(2,6,reach)).mul(shadow).mul(one.sub(smoothstep(16,40,reach))).add(1))
    If(z.lessThanEqual(2600).and(reach.greaterThanEqual(5)),()=>{
      const rise=dot(v,u.vertical),height=max(vec2(0),u.height.add(rise.mul(vec2(.211325,.788675))))
      const layer=dot(exp2(height.div(-27)),vec2(.5)),optical=reach.sub(5).mul(sky.air).mul(layer)
      const amount=one.sub(exp(optical.negate())).mul(one.sub(smoothstep(1200,2600,z)))
      const forward=max(0,dot(v.div(reach),u.sunEye)).toVar()
      const haze=mix(airTint,sunlight,sky.lowSun.mul(pow(forward,6).mul(.58).add(pow(forward,20).mul(.28))))
      // Subtle Baltic aerial perspective lifts distant shadow troughs slightly more than sunlit peaks.
      c.assign(mix(c,haze,clamp(amount.mul(shadow.mul(.22).mul(one.sub(night)).add(1)),0,.92)))
    })
  }
  // Share of the light left where a building outside the detailed sun map
  // blocks the sun. Same diffuse terms as the materials, without the albedo.
  const farShade=Fn(([p,z]:[V3,F])=>{
    const share=float(1).toVar(),q=u.sunClip.mul(vec4(p,1)).xyz.toVar()
    const rim=min(q,one.sub(q)).toVar(),gap=min(rim.x,rim.y,rim.z).toVar()
    // Still water shades itself inside the detailed map, fading out over this rim.
    const sea=abs(u.height.add(dot(p,u.vertical)).sub(.2)).lessThan(z.mul(.0002).add(.03)).toVar()
    const part=select(sea,one.sub(smoothstep(0,.13,gap)),step(gap,0)).toVar()
    If(part.greaterThan(0),()=>{
      const n=normalAt(p,place).toVar(),facing=max(0,dot(n,u.sunEye)).toVar()
      If(facing.greaterThanEqual(.01),()=>{
        const s=u.distantClip.mul(vec4(p.add(n.mul(z.mul(.0012).add(.35))),1)).xyz.toVar(),edge=min(s,vec3(1).sub(s)).toVar()
        const valid=smoothstep(0,.05,min(edge.x,edge.y)).mul(step(0,edge.z)).toVar()
        If(valid.greaterThan(0),()=>{
          const t=u.distantTexel,lit=float(0).toVar()
          for(const [x,y] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]])lit.addAssign(passes(maps.distantSun,s.add(vec3(t.mul(x),t.mul(y),u.towardsSun))))
          const fill=mix(u.groundFill,u.skyFill,dot(n,u.fillEye).mul(.5).add(.5)).toVar(),kept=fill.div(fill.add(u.beam.mul(facing)))
          const fog=exp(z.mul(z).mul(sky.haze).mul(sky.haze).negate())
          // Water mostly mirrors the sky, so a shadow takes less from it than from land.
          share.assign(mix(1,select(sea,.8,luminance(kept)),part.mul(valid).mul(one.sub(lit.mul(.25))).mul(fog).mul(u.distant)))
        })
      })
    })
    return share
  })
  /** How much of the light on a surface comes from the sky, and not from the sun. Same diffuse terms as the materials. */
  const skyShare=Fn(([p,n,z]:[V3,V3,F])=>{
    const share=float(1).toVar()
    If(u.sunny.greaterThan(0),()=>{
      const facing=max(0,dot(n,u.sunEye)).toVar()
      If(facing.greaterThan(.005),()=>{
        const off=p.add(n.mul(z.mul(.001).add(.03))).toVar(),q=u.sunClip.mul(vec4(off,1)).xyz.toVar(),rim=min(q,one.sub(q)).toVar(),lit=float(1).toVar()
        If(min(rim.x,rim.y,rim.z).greaterThan(0),()=>{lit.assign(passes(maps.sun,q))})
          .ElseIf(u.distant.greaterThan(0),()=>{
            const s=u.distantClip.mul(vec4(off,1)).xyz.toVar()
            lit.assign(select(inwards(s.xy).lessThan(0),1,passes(maps.distantSun,s.add(vec3(0,0,u.towardsSun)))))
          })
        const fill=mix(u.groundFill,u.skyFill,dot(n,u.fillEye).mul(.5).add(.5)).toVar()
        share.assign(luminance(fill.div(fill.add(u.beam.mul(facing).mul(lit)))))
      })
    })
    return share
  })
  const composite=(smear:number)=>Fn(()=>{
    const z=rangeAt(place).toVar(),uv=place.toVar(),drop=vec3(0).toVar(),glass=float(0).toVar(),aboard=cinema.carSide.w.lessThan(50)
    const p=ray(place).mul(z).toVar()
    If(film.greaterThan(0).and(aboard),()=>{
      const on=paneAt(p).toVar()
      glass.assign(on.z)
      If(cinema.wetGlass.greaterThan(.5),()=>{
        drop.assign(raindrops(on.xy,on.xy.fwidth()))
        drop.z.mulAssign(glass)
        uv.assign(clamp(uv.sub(drop.xy.mul(step(.001,drop.z)).mul(vec2(.055,.085))),pixel,one.sub(pixel)))
        // A bead beside the frame still looks out at the street.
        If(paneAt(eyeAt(uv)).z.lessThan(.5),()=>{uv.assign(place)})
      })
    })
    const fx=vec3(0).toVar()
    If(z.lessThanEqual(FAR).or(u.scattering.greaterThan(.001)),()=>{
      const lighting=picture('lighting'),size=sizes.lighting,at=place.mul(size).sub(.5).toVar(),base=floor(at.add(.5)).toVar(),sum=vec4(0).toVar()
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const q=base.add(vec2(x,y)).toVar(),s=look(lighting,q.add(.5).div(size)).toVar()
        const dz=s.z.sub(z).div(z.mul(.036).add(.012)).toVar(),d=abs(q.sub(at)).toVar(),rest=float(1.5).sub(d)
        const k=mix(float(.75).sub(d.mul(d)),rest.mul(rest).mul(.5),step(vec2(.5),d)).toVar()
        sum.addAssign(vec4(s.xyw,1).mul(k.x.mul(k.y).div(dz.mul(dz).add(1))))
      }
      fx.assign(sum.xyz.div(max(sum.w,.09)))
    })
    const c=exposed(smear)(place,uv,p,z,aboard.not().or(glass.greaterThanEqual(.5))).add(lampLight(uv)).toVar()
    If(z.lessThan(FAR),()=>{
      const n=normalAt(p,place).toVar(),sky=skyShare(p,n,z).toVar(),bright=luminance(c).toVar()
      c.mulAssign(one.sub(fx.z.mul(one.sub(sky))))
      // Lamps, lit windows and screens have light of their own.
      sky.mulAssign(one.sub(smoothstep(.25,.9,bright).mul(max(dusk,u.below))))
      c.mulAssign(mix(vec3(1),shaded(one.sub(fx.x),c.div(max(bright,.02)).mul(.14)),sky))
      If(u.open.greaterThan(0),()=>{c.mulAssign(mix(1,skyOpen(p,n),sky.mul(u.open).mul(one.sub(night.mul(.35)))))})
    })
    If(u.distant.greaterThan(0).and(z.greaterThan(40)).and(z.lessThan(900)),()=>{c.mulAssign(farShade(p,z))})
    If(film.greaterThan(0).and(z.lessThan(170)),()=>{
      const indirect=picture('indirect'),size=sizes.near,at=place.mul(size).sub(.5).toVar(),base=floor(at).toVar(),f=at.sub(base).toVar()
      const near=vec4(0).toVar(),total=float(1e-4).toVar()
      for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]]){
        const q=base.add(vec2(x,y)).add(.5).div(size).toVar(),dz=rangeAt(q).sub(z).div(z.mul(.05).add(.05)).toVar()
        const w=(x?f.x:one.sub(f.x)).mul(y?f.y:one.sub(f.y)).add(.002).div(dz.mul(dz).mul(4).add(1)).toVar()
        near.addAssign(look(indirect,q).mul(w))
        total.addAssign(w)
      }
      near.divAssign(total)
      c.addAssign(near.rgb.mul(1.7).mul(c).div(c.add(.24)))
    })
    If(high.greaterThan(0),()=>{
      atmosphere(c,z)
    })
    c.addAssign(sunlight.mul(fx.y).add(look(picture('glow'),place).rgb.mul(mix(.16,high.mul(.075).add(.32),dusk))))
    If(film.greaterThan(0),()=>{
      // Wide scatter through damp air. Lamps and windows glow into the night.
      c.addAssign(look(picture('halo'),uv).rgb.mul(dusk.mul(.24).add(.05).add(cinema.wetGlass.mul(.10))))
      c.assign(beaded(c,drop))
      c.addAssign(glare(place,glass))
    })
    If(high.greaterThan(0),()=>{
      const vig=place.mul(2).sub(1)
      c.mulAssign(one.sub(dot(vig,vig).mul(.065)))
    })
    const shown=vec3(0).toVar()
    If(film.greaterThan(0),()=>{shown.assign(develop(c))}).Else(()=>{shown.assign((neutralToneMapping as unknown as (c:V3,e:F)=>V3)(c,u.exposure))})
    return vec4((sRGBTransferOETF as unknown as (c:V3)=>V3)(shown),1)
  })()
  return {field,gather,settle,smooth,extract,blur,composite}
}
