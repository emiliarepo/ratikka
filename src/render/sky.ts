import {BackSide,Mesh,SphereGeometry,type Texture} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Loop,densityFogFactor,positionView,fog,inverseSqrt,positionWorld,pow,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,dot,exp,float,floor,fract,max,min,mix,normalize,
  positionGeometry,sin,smoothstep,sqrt,step,texture,uniform,varying,vec2,vec3,vec4} from 'three/tsl'
import {flatClouds,flatShade} from './flat-clouds.js'
import {foldedAt,shownAt,thinnerAt,vaultAt} from './overcast.js'
import {COMING} from './clouds.js'
import type {SkyUniforms} from './weather.js'
import {rainVeil,storm} from './storm.js'
import {aureole} from './optics/photographer.js'
import {blizzard,drivenColour,whiteout} from './blizzard.js'
import {initialLevel} from './levels.js'
import {moonFace} from './night/moon.js'
import {createStars} from './night/stars.js'
import {createMilky} from './night/milky.js'
import {mains} from './mains.js'

/** The pole of the sky over Helsinki, and the direction of the south at a right angle to it. */
const POLE=vec3(0,.8675,-.4975),NOON=vec3(0,.4975,.8675)
/** Looks along the arc of a star. */
const STEPS=9

/** What the picture of a clear noon sky gets above the roofs, so that it comes out of the film as in photographs of the cathedral under a clear June sky: about 70 130 200
 * above the dome and 110 170 220 beside the columns, against a sunlit white of 225. Red is the channel that a real sky lacks. With too much of it the sky turned grey and
 * violet. The light that falls on the street, the haze and the edge of the sky stay as they are. */
const JUNE=vec3(.55,.71,.76)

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
  const glow=pow(side,reach).mul(exp(y.mul(climb).negate()))
  // Straight up there is no side. A phone has this in every material, and leaves that out.
  return mix(mix(col,rim.belt,rose),rim.sunside,initialLevel.compact?glow:glow.mul(smoothstep(0,.35,d.xz.length())))
}
/** At one optical depth the opposite bank retains about 60% of its contrast. */
export function clearAir(path:Node<'float'>){
  const square=path.mul(path).toVar()
  return square.div(square.add(1.48))
}

/** Only computers draw a thunderstorm in the sky. On a phone the sky just turns dark. */
export const stormy=()=>!!initialLevel.sky

/** The haze in front of everything that is far away. Cheap, because each material mixes it in. */
export const hazeTowards=(u:SkyUniforms)=>{
  const side=facing(u,positionWorld.sub(cameraPosition))
  // Exponential fog loses virtually all contrast by the far side of
  // a bay. Keep its near falloff but let clear air thin out over distance.
  const path=positionView.z.mul(u.haze).toVar()
  const clear=u.sunBright.mul(u.mist.oneMinus()).mul(u.lofty.oneMinus()).toVar()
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
  const glow=mix(air,u.sunside,pow(side,max(3,u.rim.y)).mul(sun)),colour=initialLevel.passes===3?glow.mul(unlitAir(u.night)):glow
  if(!stormy())return fog(colour,depth)
  const {amount,colour:rain}=rainVeil(u),driven=Fn(()=>{
    const share=float(0).toVar()
    if(!initialLevel.compact)If(blizzard.hard.greaterThan(0),()=>{share.assign(whiteout(positionWorld))})
    return share
  })().toVar(),both=max(depth.oneMinus().mul(amount.oneMinus()).oneMinus(),.0001).toVar(),all=both.oneMinus().mul(driven.oneMinus()).oneMinus()
  return fog(mix(mix(colour,rain,amount.div(both)),drivenColour(u.hazeTint),driven.div(all.max(.0001))),all)
}

/** How far a view goes into a front that is on its way. */
const gustAt=(u:SkyUniforms,d:Node<'vec3'>)=>smoothstep(.05,.3,dot(d.xz,COMING)).mul(smoothstep(45000,25000,u.front))

/** The clouds before the sky `behind` them, and in the fourth channel what they leave of it. The sky, the sea and the
 * panorama for everything else that mirrors ask here, so they agree. Flat clouds are in the sky alone. `wide` is a pixel in radians. Without it the thin ice clouds are left out. */
export function cloudsOver(u:SkyUniforms,d:Node<'vec3'>,behind:Node<'vec3'>,wide?:number){
  // A view below the horizon never meets a cloud, and straight down the way to one is infinite.
  const clouds=u.clouds.value,h=max(d.y,.0005).toVar(),up=vec3(d.x,h,d.z).toVar(),out=vec4(behind,1).toVar()
  if(!clouds)return out
  If(clouds.on.greaterThan(0),()=>{
    // A veil of high cloud is thicker along a low view. It shines around the sun, which it blurs, and long threads run through it.
    If(u.milk.greaterThan(.002),()=>{
      const beside=max(0,float(1).sub(dot(d,u.sunDir))).toVar(),thread=wide?clouds.wisps(up,wide,2.6).mul(.9).add(.72):float(.95)
      const hides=float(1).sub(exp(u.milk.mul(thread).mul(-1.25).div(h.add(.32)))).mul(smoothstep(-.02,.05,h)).toVar()
      const shine=exp(beside.mul(-3)).mul(.6).add(exp(beside.mul(-34)).mul(1.5)).add(1)
      out.assign(vec4(mix(out.rgb,u.milkLight.mul(shine).mul(u.milk.mul(-.26).add(.72)).mul(h.mul(-.22).add(1)),hides),hides.oneMinus()))
    })
    if(wide){
      // Ice throws most of the light on, so it shines around the sun.
      const ice=max(clouds.wisps(up,wide).mul(u.ice),clouds.drawn(up,wide)).mul(smoothstep(.01,.13,h)).mul(.6).toVar(),beside=max(0,float(1).sub(dot(d,u.sunDir)))
      out.assign(vec4(mix(out.rgb,u.iceLight.mul(exp(beside.mul(-7)).mul(1.1).add(1)),ice),out.a.mul(ice.oneMinus())))
    }
    const {sunny,open,share}=clouds.look(up)
    const tint=u.cloudLight.mul(sunny).add(u.cloudShade.mul(open.mul(.8).add(.3))).add(u.townLight.mul(open.oneMinus())).toVar(),far=min(clouds.away(up),u.front.add(1800).div(max(dot(d.xz,COMING),.03))).toVar()
    If(u.lid.greaterThan(0),()=>{
      const closed=vaultAt(u,up,smoothstep(.3,.7,open).mul(wide?.7:2)).mul(thinnerAt(u,up.xz.mul(far),far)).mul(foldedAt(u,open)).mul(wide?shownAt(u,up):1)
      tint.assign(tint.mul(u.lid.oneMinus()).add(closed))
    })
    // Far clouds take the colour of the air in front of them. An overcast day is grey but not hazy, so its deck shows its bands down to the shore.
    // A front is dark down to the ground, and grey rather than blue.
    const gust=gustAt(u,d).toVar()
    tint.assign(mix(tint,vec3(dot(tint,vec3(.2126,.7152,.0722))),gust.mul(.6)).mul(mix(1,open.mul(1.5).add(sunny).add(.08).min(1),gust)))
    const thick=far.div(mix(mix(23000,60000,u.lid),60000,gust)).toVar(),near=exp(thick.mul(mix(thick.min(3).sqrt(),1,max(u.lid,gust))).negate()),shown=share.mul(smoothstep(.001,mix(.05,.006,gust),h)).toVar()
    out.assign(vec4(mix(out.rgb,mix(behind,tint,near),shown),out.a.mul(shown.oneMinus())))
    // The storm stands lower than all other clouds, or before them.
    const gale=u.storm.value
    if(gale)If(storm.on.greaterThan(0),()=>{
      const over=(wide&&initialLevel.detail===2?gale.close:gale.kept)(d).toVar()
      out.assign(vec4(out.rgb.mul(over.a.oneMinus()).add(over.rgb),out.a.mul(over.a.oneMinus())))
    })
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
    const air=float(1).sub(exp(y.negate().mul(u.amber.mul(1.6).add(u.sheer.mul(initialLevel.compact?7.3:3.6)).add(5.7))))
    const a=mix(sqrt(u.horizon),sqrt(u.skyMid),air)
    const seen=rimmed(u,d,mix(a.mul(a),u.skyTop,smoothstep(.04,.77,y)).toVar()).toVar(),{value:aloft}=u.aloft
    if(aloft)If(aloft.on.greaterThan(0),()=>{seen.assign(seen.mul(aloft.behind(d)).add(aloft.at(d)))})
    return seen
  })
  /** Clean air leaves a small fierce sun. Haze, mist and the veil of high cloud spread its light. */
  const clean=stormy()?u.milk.mul(2.2).add(u.mist.mul(1.4)).min(1).oneMinus().mul(.94):float(0)
  const glow=Fn(([v]:[Node<'float'>])=>{
    const {amber,sunBright}=u
    const gold=mix(u.sunlight,vec3(1,.71,.33),amber)
    return gold.mul(sunBright).mul(amber.mul(.14).add(float(.07).mul(clean.mul(amber.oneMinus()).mul(.8).oneMinus())).mul(exp(v.mul(-14)))
      .add(amber.mul(1.6).add(.18).mul(exp(v.mul(-109)))))
      .add(stormy()?aureole(u.wide,u.close,v,clean):u.wide.mul(exp(v.mul(-3))).add(u.close.mul(exp(v.mul(-30)))))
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

/** The glow of a lit city low in a clear night sky. */
const OVER_TOWN=[.013,.0095,.0075] as const
/** What is left of the light of the air over a city without current, and how much more of the stars an eye sees by then. */
const UNLIT=.13,OPENED=.9
/** What is left of the light in the air at night when the lamps of the city below are out. It fades with the sky behind it, or far streets would shine before a black sky. */
export const unlitAir=(night:Node<'float'>)=>mix(1,UNLIT,mains.gone.mul(smoothstep(.25,.94,night)))

export function createDome(u:SkyUniforms,grains:Texture){
  const {noise,gradient,glow}=createAir(u,grains),flat=u.clouds.value?undefined:flatClouds(u,noise)
  const stars=initialLevel.detail===2?createStars():undefined,milky=initialLevel.passes===3&&stars?createMilky(grains):undefined
  const {amber,night,cloud,sunBright}=u
  const {sunlight,horizon,sunDir}=u
  const look=Fn(()=>{
    const d=normalize(varying(positionGeometry)).toVar()
    const h=max(0,d.y).toVar(),distSun=max(0,float(1).sub(dot(d,sunDir))).toVar()
    const col=gradient(d).toVar()
    const deep=initialLevel.passes>=2&&!initialLevel.compact?mix(vec3(1),JUNE,u.noon.mul(u.daylit).mul(smoothstep(.015,.42,h))).toVar():undefined
    if(deep)col.mulAssign(deep)
    if(flat)col.assign(flat.streaks(d,h,col))
    If(night.greaterThan(.25),()=>{
      const dark=smoothstep(.25,.94,night).mul(smoothstep(-.12,-.22,sunDir.y)).mul(float(1).sub(u.high.mul(smoothstep(.55,.95,cloud)))).toVar()
      // The lamps of the city light the air above it, so that every roof has an edge.
      if(initialLevel.passes===3)col.addAssign(vec3(...OVER_TOWN).mul(dark).mul(u.shutter).mul(h.mul(-3).exp()))
      const unlit=milky?mains.gone.mul(dark).toVar():undefined
      if(unlit)col.mulAssign(mix(1,UNLIT,unlit))
      // From above they come into view with their arcs.
      const turning=min(u.arcs.mul(40),1).toVar()
      if(stars){
        const q=vec3(dot(d,u.aries),dot(d,u.quarter),dot(d,POLE)).toVar(),light=vec3(0).toVar()
        If(turning.greaterThan(0),()=>{
          // Hours pass in seconds, so every star leaves an arc.
          Loop(STEPS,({i})=>{
            const back=float(i).div(STEPS).toVar(),angle=back.mul(u.arcs),c=cos(angle),s=sin(angle)
            light.assign(max(light,stars(vec3(q.x.mul(c).sub(q.y.mul(s)),q.x.mul(s).add(q.y.mul(c)),q.z),.0014).mul(back.oneMinus())))
          })
        }).Else(()=>{
          // Low stars flicker in the air.
          const own=dot(floor(q.mul(120)),vec3(3.7,5.3,7.1))
          light.assign(stars(q,undefined,unlit).mul(sin(u.t.mul(4.6).add(own)).mul(smoothstep(.1,.6,h).oneMinus()).mul(.25).add(1)))
        })
        if(milky&&unlit)If(unlit.greaterThan(0).and(turning.equal(0)),()=>{light.mulAssign(unlit.mul(OPENED).add(1));light.addAssign(milky(q).mul(unlit.mul(unlit)))})
        // The light of the city drowns the faint ones low down.
        const kept=unlit?mix(smoothstep(.015,.4,h),smoothstep(.0,.16,h),unlit):smoothstep(.015,.4,h),drowned=unlit?kept.oneMinus().mul(.16).mul(unlit.oneMinus()):kept.oneMinus().mul(.16)
        col.addAssign(max(light.sub(drowned),0).mul(dark).mul(u.shutter).mul(kept.mul(.85).add(.15)))
        const face=moonFace(d,u.moon,sunDir,POLE,u.moonlight.mul(.75).add(.25)).toVar(),shown=smoothstep(.02,-.1,sunDir.y).mul(smoothstep(-.015,.01,d.y)).toVar()
        // The dark part of it hides what lies behind.
        col.assign(mix(col,gradient(d),face.a.mul(shown)).add(face.rgb.mul(shown)))
        return
      }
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
      const l=max(0,float(1).sub(dot(d,u.moon)))
      col.addAssign(vec3(.86,.95,1).mul(dark).mul(exp(l.mul(-136)).mul(.06)
        .add(float(1).sub(smoothstep(.00009,.000134,l)).mul(1.2))))
    })
    const over=(flat?flat.over(d,h,distSun,col):cloudsOver(u,d,col,.0007)).toVar(),veil=over.a
    col.assign(over.rgb)
    const through=mix(veil,1,amber.mul(flat?.76:.2)).toVar(),hazy=flat?.53:mix(.53,.06,gustAt(u,d))
    col.addAssign(vec3(1,.88,.46).mul(amber.mul(through).mul(sunBright).mul(2.55).mul(exp(distSun.mul(-244)))))
    col.addAssign(glow(distSun).mul(mix(hazy as Node<'float'>,1,through)).mul(deep?mix(vec3(1),deep,smoothstep(.02,.3,distSun)):1))
    const disc=float(1).sub(smoothstep(.000046,.000081,distSun))
    col.addAssign(sunlight.mul(.44).mul(exp(distSun.mul(-340))).add(vec3(1,.98,.96).mul(disc).mul(6)).mul(sunBright.mul(through)))
    if(flat)col.assign(mix(col,mix(horizon,u.skyTop,smoothstep(0,.95,h)),u.lid.mul(.84)))
    const edge=rimmed(u,vec3(d.x,0,d.z),horizon).toVar()
    if(milky)edge.mulAssign(unlitAir(night))
    col.assign(mix(col,edge,min(.91,u.mist.mul(.93)).mul(exp(h.mul(-2)))))
    if(!initialLevel.compact)If(blizzard.hard.greaterThan(0),()=>{col.assign(mix(col,drivenColour(u.hazeTint),whiteout(d.mul(400).add(cameraPosition))))})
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
