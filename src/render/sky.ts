import {BackSide,Mesh,SphereGeometry,type Data3DTexture,type Texture} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Loop,densityFogFactor,positionView,fog,inverseSqrt,positionWorld,pow,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,dot,exp,float,floor,fract,fwidth,max,min,mix,normalize,
  positionGeometry,pow2,sin,smoothstep,sqrt,texture,texture3D,uniform,varying,vec2,vec3,vec4} from 'three/tsl'
import {CLOUD_FAR,type Clouds} from './clouds.js'
import type {SkyUniforms} from './weather.js'
import {initialLevel} from './levels.js'

export const moonPos=vec3(-.64,.53,-.44).normalize()
/** The pole of the sky over Helsinki, and the direction of the south at a right angle to it. */
const POLE=vec3(0,.8675,-.4975),NOON=vec3(0,.4975,.8675)
/** Looks along the arc of a star. */
const STEPS=9

type Rim=Record<'sunside'|'belt'|'rim'|'sunDir',Node<'vec3'>>
const facing=({sunDir}:Pick<Rim,'sunDir'>,d:Node<'vec3'>)=>{
  const flat=d.xz.add(vec2(.0001,0)),sun=sunDir.xz.add(vec2(0,.0001))
  return clamp(dot(flat,sun).mul(inverseSqrt(dot(flat,flat).mul(dot(sun,sun)))).mul(.5).add(.5),0,1)
}
/** The sky keeps its colour all around only at noon. Warm the side of the sun near the edge, and lay a rose band over
 * the shadow of the earth opposite it. */
export const rimmed=(rim:Rim,d:Node<'vec3'>,col:Node<'vec3'>)=>{
  const y=clamp(d.y,0,1),side=facing(rim,d).toVar(),{x:band,y:reach,z:climb}=rim.rim
  const lift=y.sub(.17).div(.1),rose=exp(lift.mul(lift).negate()).mul(float(1).sub(smoothstep(.2,.75,side))).mul(band)
  return mix(mix(col,rim.belt,rose),rim.sunside,pow(side,reach).mul(exp(y.mul(climb).negate())))
}
/** At one optical depth the opposite bank retains about 60% of its contrast. */
export function clearAir(path:Node<'float'>){
  const square=path.mul(path).toVar()
  return square.div(square.add(1.48))
}

/** The haze in front of everything that is far away. Cheap, because each material mixes it in. */
export const hazeTowards=(u:Rim&Record<'hazeTint'|'horizon',Node<'vec3'>>&Record<'haze'|'sunBright'|'mist',Node<'float'>>)=>{
  const side=facing(u,positionWorld.sub(cameraPosition))
  // Exponential fog loses virtually all contrast by the far side of
  // a bay. Keep its near falloff but let clear air thin out over distance.
  const path=positionView.z.mul(u.haze).toVar()
  const clear=u.sunBright.mul(u.mist.oneMinus()).toVar()
  // A line of sight to a high roof crosses less of the dense surface
  // layer. Match the first 27 metres of the height fog in the light pass.
  const rise=max(0,positionWorld.y.sub(cameraPosition.y))
  const column=initialLevel.detail===2?path.mul(inverseSqrt(rise.mul(.029).add(1))):path
  const depth=mix(densityFogFactor(u.haze),clearAir(column),clear).toVar()
  const distant=smoothstep(.35,1,depth)
  // Blue light scatters first. The bright, neutral horizon lies behind
  // the islands, so it only takes over after the last few kilometres.
  const far=smoothstep(.75,5.6,path.negate())
  const layer=mix(distant,far,clear)
  const tint=u.hazeTint.mul(mix(vec3(1),vec3(.56,.71,.88),clear))
  const air=mix(tint,u.horizon,layer)
  const sun=mix(.48,.85,distant).mul(float(1).sub(clear.mul(.73).mul(far.oneMinus())))
  return fog(mix(air,u.sunside,pow(side,max(3,u.rim.y)).mul(sun)),depth)
}

/** The parts of the air that the sky, the sea and wet ground all look up. */
export function createAir(u:SkyUniforms,grains:Texture){
  /** Smooth grain, one cell to the unit. */
  const noise=(p:Node<'vec2'>)=>texture(grains,p.div(256)).x
  const gradient=Fn(([d]:[Node<'vec3'>])=>{
    const y=clamp(d.y,0,1)
    // Interpolate radiance more gently through the blue / amber transition.
    const air=float(1).sub(exp(y.negate().mul(u.amber.mul(1.6).add(5.7))))
    const a=mix(sqrt(u.horizon),sqrt(u.skyMid),air)
    return rimmed(u,d,mix(a.mul(a),u.skyTop,smoothstep(.04,.77,y)).toVar())
  })
  const glow=Fn(([v]:[Node<'float'>])=>{
    const {amber,sunBright}=u
    const gold=mix(u.sunlight,vec3(1,.71,.33),amber)
    return gold.mul(sunBright).mul(amber.mul(.14).add(.07).mul(exp(v.mul(-14)))
      .add(amber.mul(1.6).add(.18).mul(exp(v.mul(-109)))))
      .add(u.wide.mul(exp(v.mul(-3)))).add(u.close.mul(exp(v.mul(-30))))
  })
  // Project the broad gaps in the bank onto the city from 900 metres.
  // High already projects its volume. The smaller levels use the same
  // grain as the sky, at the same scale and with the same wind.
  const cloudSun=(point:Node<'vec3'>)=>{
    const share=float(1).toVar()
    If(u.film.equal(0).and(u.cloud.greaterThan(.25)).and(u.cloud.lessThan(.9)),()=>{
      const toSun=u.sunDir.xz.div(max(.12,u.sunDir.y).add(.125))
      const base=point.xz.div(900).add(toSun).mul(.266).add(vec2(.00091,.00036).mul(u.cloudPhase)).add(vec2(.33,.72))
      const gap=noise(base.mul(6)).mul(.72).add(noise(base.mul(19)).mul(.28))
      const broken=smoothstep(.25,.55,u.cloud).mul(smoothstep(.63,.9,u.cloud).oneMinus())
      share.subAssign(smoothstep(.31,.66,gap).oneMinus().mul(broken).mul(.65))
    })
    return share
  }
  return {noise,gradient,glow,cloudSun}
}

export function createDome(u:SkyUniforms,grains:Texture,banks:Data3DTexture,clouds?:Clouds){
  const {noise,gradient,glow}=createAir(u,grains)
  const {amber,night,cloud,sunBright}=u
  const {sunlight,horizon,sunDir}=u
  /** The same grain without the creases that straight blends leave between large cells. */
  const soft=(p:Node<'vec2'>)=>{
    const at=p.sub(.5).toVar(),f=fract(at)
    return noise(floor(at).add(.5).add(f.mul(f).mul(vec2(3).sub(f.mul(2)))))
  }
  const density=(p:Node<'vec3'>)=>texture3D(banks,p,float(0)).r
  const look=Fn(()=>{
    const d=normalize(varying(positionGeometry)).toVar()
    const h=max(0,d.y).toVar(),distSun=max(0,float(1).sub(dot(d,sunDir))).toVar()
    const col=gradient(d).toVar()
    // A few high streaks in otherwise clear air. Stretch the grain along
    // the wind and let perspective draw the bands together at the horizon.
    If(cloud.lessThan(.36).and(sunDir.y.greaterThan(.08)),()=>{
      const p=d.xz.div(max(h,.045)).add(vec2(.00091,.00036).mul(u.cloudPhase)).add(vec2(.73,.41).mul(u.cloudField))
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
      col.assign(mix(col,u.cloudLight,veil.mul(.34).mul(smoothstep(.23,.36,cloud).oneMinus())))
    })
    If(night.greaterThan(.25),()=>{
      const dark=smoothstep(.25,.94,night).mul(smoothstep(-.12,-.22,sunDir.y)).mul(float(1).sub(u.high.mul(smoothstep(.55,.95,cloud)))).toVar()
      // From above they come into view with their arcs.
      const turning=min(u.arcs.mul(40),1).toVar()
      If(turning.greaterThan(0),()=>{
        // Hours pass in seconds, so the sky turns around its pole and every star leaves an arc.
        const flat=vec2(d.x,dot(d,NOON)).div(dot(d,POLE).add(1)).mul(300).toVar(),light=float(0).toVar()
        Loop(STEPS,({i})=>{
          const back=float(i).div(STEPS).toVar(),angle=u.heavens.sub(back.mul(u.arcs)).toVar(),c=cos(angle),s=sin(angle)
          const uv=vec2(flat.x.mul(c).add(flat.y.mul(s)),flat.y.mul(c).sub(flat.x.mul(s))).toVar(),point=fract(uv).sub(.5)
          const star=smoothstep(.986,1,texture(grains,floor(uv).add(.5).div(256)).level(float(0)).b)
          light.assign(max(light,star.mul(exp(dot(point,point).mul(-14))).mul(back.oneMinus())))
        })
        col.addAssign(vec3(.74,.86,1).mul(light).mul(dark).mul(u.shutter).mul(turning).mul(.2).mul(smoothstep(.01,.14,h)))
      })
      If(turning.lessThan(1),()=>{
        const uv=d.xz.div(h.add(1)).mul(690).toVar(),point=fract(uv).sub(.5)
        const star=texture(grains,floor(uv).add(.5).div(256)).level(float(0)).b
        col.addAssign(vec3(.69,.85,1).mul(smoothstep(.997,1,star).mul(.57).mul(exp(dot(point,point).mul(-18)))
          .mul(dark).mul(turning.oneMinus()).mul(smoothstep(.04,.4,h))))
      })
      const l=max(0,float(1).sub(dot(d,moonPos)))
      col.addAssign(vec3(.86,.95,1).mul(dark).mul(exp(l.mul(-136)).mul(.06)
        .add(float(1).sub(smoothstep(.00009,.000134,l)).mul(1.2))))
    })
    const veil=float(1).toVar(),slope=d.xz.div(h.add(.125)).toVar(),across=fwidth(slope).toVar()
    if(clouds)If(clouds.on.greaterThan(0).and(h.greaterThan(.001)),()=>{
      const seen=clouds.look(d).toVar(),share=max(seen.a,.001),sunny=seen.r.div(share).toVar(),open=seen.g.div(share).toVar()
      const rim=sunlight.mul(sunBright).mul(exp(distSun.mul(-6.5)).mul(.42).add(.09)).toVar()
      const scatter=vec3(.39,.135,.038).mul(amber).mul(exp(distSun.mul(-5)))
      const tint=mix(u.cloudShade.mul(open.mul(.85).add(.32)),u.cloudLight.mul(1.08),sunny).add(rim.mul(sunny).mul(seen.a.oneMinus().mul(2).add(1))).add(scatter.mul(sunny.mul(.58).add(.42)))
      // Far clouds take the colour of the air in front of them.
      const near=exp(seen.b.div(share).mul(-CLOUD_FAR/24000)),shown=seen.a.mul(smoothstep(.001,.05,h)).toVar()
      col.assign(mix(col,mix(col,tint,near),shown))
      veil.assign(float(1).sub(shown))
    })
    If(cloud.greaterThan(.25).and(h.greaterThan(.006)).and(clouds?clouds.on.lessThan(.5):true),()=>{
      // Six samples through a bank, bottom to top. Perspective is softened
      // near the sea line to integrate distant banks into the air colour.
      const drift=vec2(.00091,.00036).mul(u.cloudPhase).toVar()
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
      col.assign(mix(col,bank.add(col.mul(veil)),aerial))
      veil.assign(mix(1,veil,aerial))
    })
    // A solid deck can vary in thickness without opening up blue holes.
    // The thin side of a bank takes diffuse light from the hidden sun.
    if(clouds)If(u.deck.greaterThan(.01).and(u.high.greaterThan(0)).and(h.greaterThan(.01)),()=>{
      // Project onto a curved deck so the lower bank is not stretched
      // into narrow streaks at the horizon. Rotate each finer layer.
      const q=d.xz.div(h.mul(.55).add(.43)).mul(1.7).add(vec2(.0013,.00049).mul(u.cloudPhase)).toVar()
      const curl=vec2(q.x.sub(q.y.mul(.78)),q.y.add(q.x.mul(.78))).toVar()
      const bank=noise(q).mul(.56).add(noise(curl.mul(2.1)).mul(.29)).add(noise(q.mul(7.7)).mul(.15))
      const cover=smoothstep(.22,.78,bank)
      const thin=exp(distSun.mul(-1.6)).mul(.68).add(.45)
      const light=mix(u.cloudShade.mul(.52),u.cloudLight.mul(thin),cover)
      const share=u.deck.mul(smoothstep(.01,.22,h)).mul(u.high).mul(u.night.oneMinus())
      col.assign(mix(col,light,share.mul(.82)))
    })
    const through=mix(veil,1,amber.mul(.76)).toVar()
    col.addAssign(vec3(1,.88,.46).mul(amber.mul(through).mul(sunBright).mul(2.55).mul(exp(distSun.mul(-244)))))
    col.addAssign(glow(distSun).mul(mix(.53,1,through)))
    const disc=float(1).sub(smoothstep(.000046,.000081,distSun))
    col.addAssign(sunlight.mul(.44).mul(exp(distSun.mul(-340))).add(vec3(1,.98,.96).mul(disc).mul(6)).mul(sunBright.mul(through)))
    col.assign(mix(col,mix(horizon,u.skyTop,smoothstep(0,.95,h)),u.lid.mul(.84)))
    const edge=rimmed(u,vec3(d.x,0,d.z),horizon).toVar()
    col.assign(mix(col,edge,min(.91,u.mist.mul(.93)).mul(exp(h.mul(-2)))))
    return vec4(mix(edge,col,smoothstep(-.034,.022,d.y)),1)
  })
  const material=new NodeMaterial()
  material.name='Sky'
  material.side=BackSide
  material.depthWrite=false
  // Three fogs even a fragment of our own unless told not to.
  material.fog=false
  material.fragmentNode=look()
  // Beyond everything else. The far end of a reversed depth range is zero.
  const far=uniform(0).onRenderUpdate(({renderer})=>renderer?.reversedDepthBuffer?0:1)
  material.vertexNode=Fn(()=>{
    const clip=cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(cameraPosition.add(positionGeometry),1)).toVar()
    return vec4(clip.xy,clip.w.mul(far),clip.w)
  })()
  const dome=new Mesh(new SphereGeometry(1024,48,20),material)
  dome.frustumCulled=false
  dome.renderOrder=9999
  dome.name='Taivas'
  return dome
}
