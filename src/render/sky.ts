import {BackSide,Mesh,SphereGeometry,type Texture} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Loop,densityFogFactor,positionView,fog,inverseSqrt,positionWorld,pow,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,dot,exp,exp2,float,floor,fract,max,min,mix,normalize,
  positionGeometry,sin,smoothstep,sqrt,step,texture,uniform,varying,vec2,vec3,vec4} from 'three/tsl'
import {MOON} from './clouds.js'
import {flatClouds,flatShade} from './flat-clouds.js'
import type {SkyUniforms} from './weather.js'
import {initialLevel} from './levels.js'

export const moonPos=vec3(...MOON)
/** The pole of the sky over Helsinki, and the direction of the south at a right angle to it. */
const POLE=vec3(0,.8675,-.4975),NOON=vec3(0,.4975,.8675)
/** Looks along the arc of a star. */
const STEPS=9
/** How fast the stars thin out as they get brighter. */
const STARS=40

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

/** The light that the thinner places of a closed deck let through more or less, in stops, from -1 to 1 of `THIN`: long slow waves, `far` metres from
 * above the eye, which stands at `phases` in them. */
const WAVES=[[.00098,.00041,.6,.052],[-.00037,.00125,.4,.037]] as const
export const THIN=.19
const thinner=({thin}:Pick<SkyUniforms,'thin'>,far:Node<'vec2'>)=>{
  const [one,two]=WAVES.map(([x,z,share],i)=>sin(dot(far,vec2(x,z)).add(i?thin.y:thin.x)).mul(share))
  return one.add(two)
}
/** The same above the eye, `at` a place and after `passed` on the clock of the clouds. */
export function thinAbove({thin}:Pick<SkyUniforms,'thin'>,{x,z}:{x:number;z:number},passed:number){
  const phases=WAVES.map(([a,b,,pace])=>(a*x+b*z-passed*pace)%(2*Math.PI))
  thin.value.set(phases[0],phases[1],thin.value.z)
  return WAVES.reduce((sum,[,,share],i)=>sum+Math.sin(phases[i])*share,0)
}
/** A closed sky as bright as the light that the street gets from it. It is brighter overhead than at the horizon, less so over snow, which lights it
 * from below, with a pale place before the sun. */
export const vaultAt=(u:Pick<SkyUniforms,'vault'|'rise'|'pale'|'sunDir'>,d:Node<'vec3'>)=>
  u.vault.mul(max(d.y,0).sub(2/3).mul(u.rise).add(1).add(u.pale.mul(exp(max(0,float(1).sub(dot(d,u.sunDir))).mul(-7)))))

/** The clouds before the sky `behind` them, and in the fourth channel what they leave of it. The sky, the sea and the
 * panorama for everything else that mirrors ask here, so they agree. Flat clouds are in the sky alone. `wide` is a pixel in radians. Without it the thin ice clouds are left out. */
export function cloudsOver(u:SkyUniforms,d:Node<'vec3'>,behind:Node<'vec3'>,wide?:number){
  // A view below the horizon never meets a cloud, and straight down the way to one is infinite.
  const clouds=u.clouds.value,h=max(d.y,.0005).toVar(),up=vec3(d.x,h,d.z).toVar(),out=vec4(behind,1).toVar()
  if(!clouds)return out
  If(clouds.on.greaterThan(0),()=>{
    if(wide){
      // Ice throws most of the light on, so it shines around the sun.
      const ice=clouds.wisps(up,wide).mul(smoothstep(.01,.13,h)).mul(.6).toVar(),beside=max(0,float(1).sub(dot(d,u.sunDir)))
      out.assign(vec4(mix(out.rgb,u.iceLight.mul(exp(beside.mul(-7)).mul(1.1).add(1)),ice),ice.oneMinus()))
    }
    const {sunny,open,share}=clouds.look(up)
    const tint=u.cloudLight.mul(sunny).add(u.cloudShade.mul(open.mul(.8).add(.3))).add(u.townLight.mul(open.oneMinus())).toVar(),far=clouds.away(up).toVar()
    If(u.lid.greaterThan(0),()=>{
      const thin=thinner(u,up.xz.mul(far)).sub(thinner(u,vec2(0))).mul(exp(far.div(-9000))).mul(u.thin.z)
      tint.assign(mix(tint,vaultAt(u,up).mul(exp2(thin)).mul(open.sub(.5).mul(mix(.4,1.1,u.heavy)).add(1)),u.lid))
    })
    // Far clouds take the colour of the air in front of them. An overcast day is grey but not hazy, so its deck shows its bands down to the shore.
    const near=exp(far.negate().div(mix(26000,60000,u.lid))),shown=share.mul(smoothstep(.001,.05,h)).toVar()
    out.assign(vec4(mix(out.rgb,mix(behind,tint,near),shown),out.a.mul(shown.oneMinus())))
  })
  return out
}

/** The parts of the air that the sky, the sea and wet ground all look up. */
export function createAir(u:SkyUniforms,grains:Texture){
  const clouds=u.clouds.value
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
  /** The share of the sun that reaches a wall or the ground. Where a last pass runs, it works that out for everything at once. */
  const cloudSun=(point:Node<'vec3'>)=>{
    if(!clouds)return flatShade(u,noise,point)
    const share=float(1).toVar()
    // The paving of those levels has no room for another texture either.
    if(initialLevel.compact)If(clouds.bare.greaterThan(0),()=>{share.assign(mix(1,clouds.through(point.xz),clouds.bare))})
    return share
  }
  return {noise,gradient,glow,cloudSun}
}

export function createDome(u:SkyUniforms,grains:Texture){
  const {noise,gradient,glow}=createAir(u,grains),flat=u.clouds.value?undefined:flatClouds(u,noise)
  const {amber,night,cloud,sunBright}=u
  const {sunlight,horizon,sunDir}=u
  const look=Fn(()=>{
    const d=normalize(varying(positionGeometry)).toVar()
    const h=max(0,d.y).toVar(),distSun=max(0,float(1).sub(dot(d,sunDir))).toVar()
    const col=gradient(d).toVar()
    if(flat)col.assign(flat.streaks(d,h,col))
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
        if(initialLevel.detail===2){
          // Every step fainter there are three times as many, and the air makes the low ones flicker. Each stands off the middle of its cell.
          const lots=texture(grains,floor(uv).add(.5).div(256)).level(float(0)).toVar(),big=pow(lots.r.mul(255).add(lots.g).div(256),STARS).toVar()
          const off=point.sub(lots.ga.sub(.5).mul(.5)).toVar(),twinkle=sin(u.t.mul(lots.a.mul(5).add(4)).add(lots.g.mul(40))).mul(smoothstep(.1,.7,h).oneMinus()).mul(.3).add(1)
          const hue=mix(vec3(1,.78,.55),vec3(.62,.8,1.15),smoothstep(.1,.6,lots.b))
          col.addAssign(hue.mul(step(.985,lots.b.mul(7.3).add(lots.a.mul(3.1)).fract()).mul(big.mul(1.7).add(.014)).mul(exp(dot(off,off).mul(mix(-17,-8,big)))))
            .mul(twinkle).mul(dark).mul(turning.oneMinus()).mul(smoothstep(.02,.3,h)))
          return
        }
        const star=texture(grains,floor(uv).add(.5).div(256)).level(float(0)).b
        col.addAssign(vec3(.69,.85,1).mul(smoothstep(.997,1,star).mul(.57).mul(exp(dot(point,point).mul(-18)))
          .mul(dark).mul(turning.oneMinus()).mul(smoothstep(.04,.4,h))))
      })
      const l=max(0,float(1).sub(dot(d,moonPos)))
      col.addAssign(vec3(.86,.95,1).mul(dark).mul(exp(l.mul(-136)).mul(.06)
        .add(float(1).sub(smoothstep(.00009,.000134,l)).mul(1.2))))
    })
    const over=(flat?flat.over(d,h,distSun,col):cloudsOver(u,d,col,.0007)).toVar(),veil=over.a
    col.assign(over.rgb)
    const through=mix(veil,1,amber.mul(flat?.76:.2)).toVar()
    col.addAssign(vec3(1,.88,.46).mul(amber.mul(through).mul(sunBright).mul(2.55).mul(exp(distSun.mul(-244)))))
    col.addAssign(glow(distSun).mul(mix(.53,1,through)))
    const disc=float(1).sub(smoothstep(.000046,.000081,distSun))
    col.addAssign(sunlight.mul(.44).mul(exp(distSun.mul(-340))).add(vec3(1,.98,.96).mul(disc).mul(6)).mul(sunBright.mul(through)))
    if(flat)col.assign(mix(col,mix(horizon,u.skyTop,smoothstep(0,.95,h)),u.lid.mul(.84)))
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
