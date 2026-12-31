import {Mesh,PlaneGeometry,Matrix4,WebGLCoordinateSystem,type DirectionalLight,type PerspectiveCamera,type RenderTarget,type Texture} from 'three'
import {MeshBasicNodeMaterial,type Node,type TextureNode} from 'three/webgpu'
import {Break,Fn,If,Loop,cameraPosition,int,ivec2,log2,screenCoordinate,sqrt,clamp,cos,dot,exp,exp2,float,floor,fract,hash,length,log,max,min,mix,modelWorldMatrix,normalize,positionLocal,positionWorld,pow,reflect,select,sin,smoothstep,
  step,texture,uint,varying,vec2,vec3,vec4} from 'three/tsl'
import {flares,flaresOnWater} from './flares.js'
import {ICE_COVER,MIRROR_REACH} from './land.js'
import {initialLevel} from './levels.js'
import {four,matrix,number,pair} from './gpu/nodes.js'
import {depthOf,lightMap,look,passes,pick,pictureNode} from './gpu/passes.js'
import type {Keep} from './gpu/openings.js'
import {clearAir,cloudsOver,createAir,rimmed,stormy,unlitAir} from './sky.js'
import {SQUARES,UNSEEN,breeze,createWaves,type Waves} from './sea-waves.js'
import {plates} from './pack.js'
import {laneAt,ruffled,stillAt} from './calm.js'
import {pelted,spattered} from './sea-rain.js'
import {rainVeil} from './storm.js'
import {wakeAt} from './wakes.js'
import {blow,wind as air} from './wind.js'
import type {SkyRenderer,SkyUniforms} from './weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1)
/** A turn of `p`, and the same turn back. The first two numbers are the first column. */
const turn=(p:V2,a:number,b:number)=>vec2(p.x.mul(a).sub(p.y.mul(b)),p.x.mul(b).add(p.y.mul(a)))

/** `p` seen along and across a way that is one metre long. */
const turnBy=(p:V2,way:V2)=>vec2(p.dot(way),p.dot(vec2(way.y.negate(),way.x)))

interface Around {
  grains:Texture;waves:Texture;mirror:RenderTarget;sun:DirectionalLight;renderer:SkyRenderer
  /** True where the sea stays, see land.ts. */
  keep:Keep
  protection:(at?:V2)=>F
  coast:(radius:number,at?:V2)=>Node<'vec4'>
  /** How sheltered the water is, also where a current keeps the ice in pieces. */
  drift:(at:V2)=>F
}

// A half-metre lattice at the eye, doubling its pitch as the shorter
// waves disappear. Outside the swell the sea can span long distances.
/** The last cells reach the horizon of somebody high above the roofs. */
const AFAR=[6,6000] as const
function seaGrid(rings:readonly (readonly [count:number,pitch:number])[]=[[36,.5],[16,1],[12,2],[8,8],[6,64],[19,500],AFAR]){
  const axis=[0]
  for(const [count,pitch] of rings){
    for(let i=0;i<count;i++)axis.push(axis[axis.length-1]+pitch)
  }
  const half=axis.length-1,grid=new PlaneGeometry(2,2,2*half,2*half)
  const p=grid.attributes.position
  const at=(i:number)=>Math.sign(i)*axis[Math.abs(i)]
  for(let i=0;i<p.count;i++)p.setXY(i,at(i%(half*2+1)-half),at(half-Math.floor(i/(half*2+1))))
  grid.computeBoundingSphere()
  return grid
}

/** One endless plane of water with the sky, the sun and the shore in it. */
export function createSea(u:SkyUniforms,{grains,waves,mirror,sun,renderer,keep,coast,drift,protection}:Around){
  const {noise,gradient,glow}=createAir(u,grains)
  const {night,cloud,sunBright,sunDir,sunlight,amber,skyMid,horizon,wind}=u
  const clearSea=number(),sunVisibility=number(),sunClip=matrix(sun.shadow.matrix),mirrorClip=matrix(),mirrorMetres=four(0,0,0,1),empty=number()
  const mirrorSize=pair(),towardsSun=number(),noShadow=lightMap(renderer).depthTexture,seaShadow=pictureNode(noShadow)
  seaShadow.mergeable=false
  const reflection=pictureNode(mirror.texture),mirrorDepth=depthOf(mirror)
  const surface=positionWorld
  // These projections are linear. Interpolate them over the plane,
  // leaving perspective division until after rasterisation.
  const vSun=varying(sunClip.mul(vec4(surface,1)).xyz),vMirror=varying(mirrorClip.mul(vec4(surface,1)))
  const vRay=varying(mirrorClip.mul(vec4(surface.sub(cameraPosition).mul(vec3(1,-1,1)),0)))
  const slope=(p:V2)=>texture(waves,p).bias(float(.08)).rg.sub(.5) as V2

  // Height and gradient use the same travelling gravity waves. Each
  // train dies out while its wavelength still spans several grid cells.
  // Local z points up after the sea mesh is rotated into the horizontal.
  const relief=!initialLevel.compact
  const wavesAt=Fn(()=>{
    const p=modelWorldMatrix.mul(vec4(positionLocal,1)).xz.toVar()
    const d=length(vec3(p.x,0,p.y).sub(cameraPosition)).toVar()
    const sum=vec3(0).toVar()
    const wave=(x:number,z:number,amplitude:number,end:number)=>{
      const frequency=Math.sqrt(9.81*Math.hypot(x,z))
      const phase=dot(p,vec2(x,z)).sub(u.t.mul(frequency)).toVar()
      const a=one.sub(smoothstep(end*.54,end,d)).mul(amplitude)
      const slope=cos(phase).mul(a)
      sum.addAssign(vec3(slope.mul(-x),slope.mul(-z),sin(phase).mul(a)))
    }
    wave(.48,.74,.112,50)
    wave(-.66,1.14,.073,33)
    wave(1.46,1.17,.041,20)
    const strength=wind.mul(1.36).add(.13).mul(one.sub(u.snow))
    return sum.mul(strength)
  })()
  const swellField=relief?varying(wavesAt):vec3(0)
  /** What lies below and beside the water: how far land shelters it, the bed that shows through, and the ice. */
  const bankAt=(uv:V2)=>{
    const shelter=smoothstep(.04,.51,coast(96).r).toVar()
    // Only the nearest three-metre cells can expose a natural bed.
    // The wider footprint is for sheltered ice, including at quays.
    const edge=coast(3).toVar(),bay=coast(9).toVar()
    const bank=edge.r.mul(.43).add(bay.r.mul(.57)).toVar()
    const cover=edge.gba.toVar()
    const amount=dot(cover,vec3(1)).toVar()
    const bedMix=cover.div(max(.001,amount)).toVar()
    const shallows=smoothstep(.008,.22,amount).mul(smoothstep(.22,.74,amount.div(max(.045,edge.r)))).toVar()
    const rime=noise(uv.mul(1.7)).mul(.38).add(noise(uv.mul(.36)).mul(.62)).toVar()
    // The outer belt breaks into individual floes before open water.
    const freeze=float(0).toVar(),sheet=float(0).toVar()
    If(u.snow.greaterThan(0),()=>{
      const field=protection().add(noise(uv.mul(.036)).sub(.5).mul(.08)).toVar()
      const floes=noise(uv.mul(.17)).add(rime.mul(.23))
      const solid=smoothstep(ICE_COVER-.046,ICE_COVER,field)
      sheet.assign(solid)
      const broken=smoothstep(.71,.81,floes).mul(smoothstep(.29,.44,field))
      freeze.assign(max(solid,broken))
    })
    return {shelter,amount,cover,bedMix,shallows,rime,freeze,sheet}
  }
  type Bank=ReturnType<typeof bankAt>
  /** Lets the bed show in shallow water. */
  const overBed=(deep:Node<'vec3'>,fresnel:F,{uv,d,c,r,amount,bedMix,shallows,rime,light}:Pick<Bank,'amount'|'bedMix'|'shallows'|'rime'>&{uv:V2;d:F;c:F;r:V2;light?:Node<'vec3'>})=>{
    // A low beach shelves more slowly than a skerry. Looking along
    // the surface adds a longer path through the water above the bed.
    const metres=max(0,float(.62).sub(amount)).mul(8).toVar()
    const depth=metres.mul(dot(bedMix,vec3(.17,.57,.23))).add(.035).toVar()
    const path=depth.div(c.mul(.28).add(.72))
    const bed=uv.add(r.mul(min(.56,depth.mul(.79)))).toVar()
    const chips=noise(turn(bed,.8,.6).mul(15)).toVar()
    // Offset each stone inside a skewed patch of bed. Fade its rim
    // before refraction can break it into glitter at grazing angles.
    const p=bed.mul(vec2(4.2,5.8)).add(vec2(chips.mul(.16),rime.mul(1.7))).toVar()
    p.x.addAssign(p.y.mul(.37))
    const cell=floor(p).toVar()
    const seed=fract(dot(fract(cell.mul(vec2(.1031,.11369))),cell.yx.add(19.19))).toVar()
    const centre=fract(vec2(seed.mul(17),seed.mul(41))).mul(.34).add(.33)
    const off=fract(p).sub(centre).toVar()
    const radius=seed.mul(.22).add(.08).add(chips.mul(.062)).toVar()
    const pebble=one.sub(smoothstep(radius.sub(.056),radius,length(off))).mul(one.sub(smoothstep(3,8,d)))
      .mul(smoothstep(.35,.68,fract(seed.mul(9)).add(rime.sub(.5).mul(.7))))
    const face=clamp(dot(off,vec2(-1.28,-1.62)).add(chips.mul(.38)).add(.64),.25,1.45)
    const granite=mix(vec3(.061,.067,.041),vec3(.236,.209,.179).mul(face),pebble)
    const ripple=sin(metres.mul(26).add(rime.mul(12))).mul(.07).mul(one.sub(smoothstep(4,11,d)))
    const sand=vec3(.54,.39,.18).mul(chips.mul(.28).add(.85).add(ripple))
    const stems=noise(turn(bed,.94,.34).mul(vec2(15,2)))
    const weed=mix(vec3(.051,.046,.017),vec3(.165,.228,.064),smoothstep(.39,.73,stems.mul(.56).add(rime.mul(.44))))
    const bottom=mix(sand,granite,pebble.mul(.19)).mul(bedMix.x).add(granite.mul(bedMix.y)).add(weed.mul(bedMix.z))
    // Suspended matter hides the bed quickly. In the first metre
    // the green light lasts a little longer than red or blue.
    const water=exp(vec3(-3.85,-3.36,-5.7).mul(path))
    // Only Ultra asks how much light falls on the bed. The other levels keep their look and their shader.
    const lit=(paint:Node<'vec3'>)=>light?paint.mul(light):paint
    deep.assign(mix(deep,lit(vec3(.047,.063,.021)),smoothstep(.004,.14,amount)))
    deep.assign(mix(deep,lit(bottom),water.mul(shallows)))
    fresnel.mulAssign(one.sub(shallows.mul(c).mul(.85)))
    return {metres,chips}
  }
  /** Lays the ice of the winter and its snow over the water. `sky` is what it mirrors. */
  const frozen=(col:Node<'vec3'>,{uv,d,sky,shade,fresnel,rime,freeze}:Pick<Bank,'rime'|'freeze'>&{uv:V2;d:F;sky:Node<'vec3'>;shade:F;fresnel:F})=>{
    // Wind scours long openings. Wide meanders separate the openings
    // while slender tongues of powder reach back across the glass.
    const folds=noise(uv.mul(vec2(.043,.31))).toVar()
    const drift=noise(uv.mul(vec2(.013,.026))).sub(.5).toVar()
    const sweep=uv.mul(vec2(.019,.094)).add(vec2(drift,drift.mul(1.7).add(folds.mul(.14))))
    const driftEdge=noise(sweep).mul(.79).add(folds.mul(.16)).add(rime.mul(.05)).toVar()
    const snow=smoothstep(.22,.273,driftEdge).toVar()
    // The same light as on the snow ashore, or the bay looks like another country at dusk and at sunrise.
    const light=mix(u.open,u.shaded,shade).toVar()
    // The snow on it is thin, so some of the dark below comes through.
    const powder=vec3(.74,.765,.8).mul(light).mul(folds.mul(.14).add(.91)).toVar()
    // The water pass already resolved the houses and lamps at this
    // angle. Keep their luminance in the dark polished ice.
    const ice=mix(vec3(.045,.062,.093).mul(light),sky,mix(.37,.84,fresnel)).toVar()
    If(d.lessThan(230),()=>{
      const grain=noise(uv.mul(16))
      const near=one.sub(smoothstep(24,205,d)).toVar()
      const shore=coast(24).r.add(folds.sub(.5).mul(.058)).add(rime.sub(.5).mul(.046)).toVar()
      const ridge=smoothstep(.387,.48,shore)
      // The wind sweeps loose snow off the raised shelf. Leave a
      // narrow band of glazed ice under the reflected quay lights.
      const margin=smoothstep(.325,.365,shore).mul(one.sub(smoothstep(.396,.445,shore)))
      snow.mulAssign(one.sub(margin.mul(near).mul(.94)))
      // Fractured plates crowd against one another at the bank.
      const slab=noise(turn(uv,.93,.368).mul(vec2(1.23,1.88)).add(rime.mul(.27))).toVar()
      const lip=one.sub(smoothstep(.012,.08,slab.sub(.55).abs()))
      const cracks=one.sub(smoothstep(.012,.069,slab.sub(.47).abs()))
      snow.mulAssign(one.sub(ridge.mul(smoothstep(.41,.59,slab)).mul(.47)))
      const crack=fract(uv.x.add(uv.y.mul(.46)).add(drift.mul(6)).add(rime.mul(.42)).mul(.077)).sub(.5).abs().mul(13)
      const split=one.sub(smoothstep(.012,.049,crack))
      ice.addAssign(light.mul(split.mul(near).mul(1.05)))
      const path=fract(uv.x.add(sin(uv.y.mul(.053)).mul(4)).add(sin(uv.y.mul(.27)).mul(.53)).mul(.0205)).sub(.5).abs().mul(48.78)
      const grooves=one.sub(smoothstep(.036,.104,path.sub(.14).abs()))
      const tracks=grooves.mul(.22).add(one.sub(smoothstep(.18,.39,path)).mul(.055)).mul(smoothstep(.78,.97,snow))
      const crust=grain.sub(.5).mul(.23).add(rime.sub(.5).mul(.13)).add(folds.sub(.5).mul(.09))
      const chipped=lip.mul(.36).sub(cracks.mul(.48)).mul(ridge)
      powder.mulAssign(one.add(crust.add(chipped).sub(split.mul(.22)).mul(near)))
      powder.mulAssign(vec3(1).sub(vec3(1,.75,.32).mul(tracks.mul(near))))
    })
    col.assign(mix(col,mix(ice,powder,snow),freeze))
  }
  /** Lays the air and the rain before the water. */
  const inAir=(col:Node<'vec3'>,v:Node<'vec3'>,d:F)=>{
    // Keep reflected islands attached to their banks. Clear air above
    // the water scatters like the same path over a headland.
    const pathLength=d.mul(u.haze).toVar()
    const fog=mix(one.sub(exp(pathLength.mul(pathLength).mul(-.9))),clearAir(pathLength),clearSea.mul(u.lofty.oneMinus()))
    const rim=rimmed(u,vec3(v.x.negate(),0,v.z.negate()),u.horizon).mul(initialLevel.passes===3?unlitAir(u.night):1)
    col.assign(mix(col,rim,fog))
    if(stormy()){
      // The rain of a storm walks over the water like over the streets.
      const veil=rainVeil(u)
      col.assign(mix(col,veil.colour,veil.amount))
    }
  }
  /** The share of the sun that something near by takes from the water. */
  const shadeHere=(aside:readonly V2[]=[vec2(0)])=>{
    const shade=float(0).toVar()
    If(sunVisibility.greaterThan(0),()=>{
      const q=vSun.toVar(),edge=min(q,vec3(1).sub(q)).toVar(),fade=smoothstep(0,.13,min(min(edge.x,edge.y),edge.z)).toVar()
      If(fade.greaterThan(0),()=>{
        for(const way of aside)shade.addAssign(one.sub(passes(seaShadow,q.add(sunClip.mul(vec4(way.x,0,way.y,0)).xyz).add(vec3(0,0,towardsSun)))).div(aside.length))
        shade.mulAssign(sunVisibility.mul(fade))
      })
    })
    return shade
  }
  const look3=Fn(()=>{
    const eye=cameraPosition.sub(surface).toVar(),d=length(eye).toVar(),v=eye.div(d).toVar()
    const uv=turn(surface.xz,.84,-.544).toVar(),phase=u.t.mul(wind.mul(.73).add(.35)).toVar()
    const {shelter,amount,cover,bedMix,shallows,rime,freeze}=bankAt(uv)
    const swell=slope(uv.mul(.017).add(vec2(.006,-.027).mul(phase))).toVar()
    // A second wave direction breaks up parallel, repeating crests.
    const chop=turn(slope(turn(uv,.938,-.347).mul(.059).add(swell.mul(.038)).add(vec2(-.013,-.044).mul(phase))),.938,.347).toVar()
    const fine=turn(slope(turn(uv,.8,.6).mul(.29).add(chop.mul(.026)).add(vec2(.03,-.125).mul(phase))),.8,-.6)
    // Gust fronts move with the wind, leaving long patches of smooth
    // water. Rotate the returning wave field independently of the wind.
    const gust=noise(uv.mul(vec2(.051,.139)).add(phase.mul(.03))).toVar()
    const lanes=initialLevel.compact?float(.52):smoothstep(.24,.74,noise(uv.mul(vec2(.043,.013)).add(swell.mul(.1)).add(vec2(.001,-.017).mul(phase)))).toVar()
    const cross=initialLevel.compact?vec2(0):turn(slope(turn(uv,.403,.915).mul(.033).add(swell.mul(.054)).add(vec2(.011,-.038).mul(phase))),.403,-.915).toVar()
    // Short transverse ripples catch the sky between the longer wave fronts.
    const capillary=slope(uv.mul(vec2(.19,.32)).add(swell.mul(.025)).add(vec2(-.02,-.11).mul(phase)))
    // Short ripples disappear before the swell. Beyond the quay the
    // horizon should still be legible through the reflected wave fronts.
    const short=smoothstep(12,115,d).oneMinus()
    const choppy=chop.mul(.24).add(fine.mul(.22).add(capillary.mul(.18)).mul(short))
      .mul(gust.mul(1.32).add(.16)).mul(lanes.mul(.91).add(.53)).add(cross.mul(.135))
      .mul(mix(1,.15,smoothstep(40,350,d)))
    const r=turn(swell.mul(mix(.083,.017,smoothstep(55,440,d))).add(choppy).mul(wind.add(.51)).mul(mix(1.26,.46,shelter)).mul(one.sub(freeze.mul(.94))),.84,.544).toVar()
    if(relief){
      const exposed=one.sub(shelter.mul(.71)).mul(one.sub(freeze))
      r.addAssign(swellField.xy.mul(exposed))
    }
    const n=normalize(vec3(r.x,1,r.y)).toVar(),ref=reflect(v.negate(),n).toVar(),c=clamp(dot(v,n),0,1).toVar()
    const fresnel=pow(one.sub(c),3.8).mul(.82).add(.09).toVar(),angle=max(0,one.sub(dot(ref,sunDir))).toVar()
    // Far waves are finer than a pixel and smear single clouds. A closed deck looks the same in them.
    const plain=gradient(ref).toVar(),above=mix(vec4(plain,1),cloudsOver(u,ref,plain),mix(1,mix(.25,1,smoothstep(.6,.9,cloud)),smoothstep(60,500,d))),sky=above.rgb.add(glow(angle).mul(.58).mul(above.a.mul(.47).add(.53))).toVar(),openSky=float(1).toVar()
    If(u.showMirror.greaterThan(0),()=>{
      const w=vMirror.w.toVar(),m=vMirror.xy.div(max(.02,w)).mul(.5).add(.5).toVar()
      // The projected surface tangent accounts for camera heading and roll.
      const delta=mirrorClip.mul(vec4(ref.sub(vec3(v.x.negate(),v.y,v.z.negate())),0)).toVar()
      // At the waterline the reflected object touches the surface, so
      // normal perturbations have no lever arm. Recover axial distance
      // from the existing mirror depth, also on skipped mirror frames.
      const depth=pick(mirrorDepth,m,mirrorSize).r.toVar(),z=mirrorMetres.w.div(depth.add(dot(mirrorMetres.xyz,vec3(m,1)))) as unknown as F
      const reach=select(depth.equal(empty),1,clamp(one.sub(w.div(max(z,.02))),0,1)).toVar()
      // Reproject along the current ray toward distant scenery. Close
      // footings stay registered to their world-space water intersection.
      m.assign(mix(m,vRay.xy.div(max(.02,vRay.w)).mul(.5).add(.5),reach))
      m.addAssign(delta.xy.sub(m.mul(2).sub(1).mul(delta.w)).mul(reach.mul(.245).add(.025)))
      // The horizon returns to the sky continuously, independently of
      // the last loaded shore tile or the mirror refresh cadence.
      const edge=min(m,vec2(1).sub(m))
      const valid=smoothstep(0,.065,min(edge.x,edge.y)).mul(step(0,w))
        .mul(u.showMirror).mul(one.sub(smoothstep(280,MIRROR_REACH,d))).toVar()
      // Hot reds clip first. Keep the silhouettes, then reconstruct the solar
      // streak below in scene light. The sky of a clear day is far brighter than one and keeps its colour.
      const most=max(1,max(max(horizon.r,horizon.g),horizon.b))
      const image=min(look(reflection,clamp(m,0,1)).rgb,most).toVar(),hot=amber.mul(smoothstep(.79,1,image.r)).toVar()
      image.assign(image.mul(vec3(1,one.sub(hot.mul(.21)),one.sub(hot.mul(.17)))))
      sky.assign(mix(sky,image,valid))
      openSky.assign(mix(1,smoothstep(.04,.44,image.r),valid))
    })
    const deep=mix(vec3(.019,.071,.093),vec3(.007,.039,.055),smoothstep(.04,.51,c)).toVar()
    // A sheltered harbour keeps reflected hulls and walls legible even
    // away from grazing incidence. Stones show through the thinner water.
    fresnel.assign(mix(fresnel,max(fresnel,.42),shelter.mul(one.sub(shallows.mul(.63)))))
    const breaker=float(0).toVar()
    If(shallows.greaterThan(.001),()=>{
      const {metres,chips}=overBed(deep,fresnel,{uv,d,c,r,amount,bedMix,shallows,rime})
      const wave=sin(metres.mul(4.8).add(phase.mul(3.8)).add(rime.mul(5)).add(chop.x.mul(1.2)))
      breaker.assign(smoothstep(.63,1,wave).mul(smoothstep(.16,.56,amount)).mul(bedMix.x)
        .mul(smoothstep(.21,.64,chips)).mul(one.sub(freeze)).mul(one.sub(smoothstep(12,40,d))))
    })
    const shade=shadeHere()
    openSky.mulAssign(one.sub(shade))
    // Wind lanes change the reflected slopes, not the colour of the sea.
    deep.mulAssign(one.sub(shade.mul(.56)).mul(gust.mul(.38).add(swell.y.mul(.31)).add(.78)))
    const col=mix(deep.mul(mix(one.sub(cloud.mul(.33)),.054,night)),sky,fresnel).toVar()
    if(relief){
      // A low eye looks through the shoulder of a crest into the sky.
      // Let the same height field darken troughs and transmit green light
      // at a crest. Only a steep, wind-ruffled cap breaks into foam.
      const moving=one.sub(freeze).mul(one.sub(shelter.mul(.74))).mul(one.sub(night))
      const high=smoothstep(.018,.19,swellField.z).mul(moving).toVar()
      const low=smoothstep(.008,.137,swellField.z.negate()).mul(moving)
      col.mulAssign(one.sub(low.mul(.38)))
      col.addAssign(vec3(.009,.034,.042).mul(high).mul(openSky.mul(.74).add(.26)))
      const broken=smoothstep(.17,.43,chop.y.add(fine.x.mul(.4)).add(gust.sub(.5).mul(.43)))
      const white=high.mul(broken).mul(smoothstep(.33,.86,wind))
      col.assign(mix(col,skyMid.mul(.63).add(vec3(.27,.29,.26)),white.mul(.74)))
    }
    // Subsurface scatter through sunlit wave crests
    // and subtle wind-driven whitecap flecks on choppy water.
    const crest=max(0,swell.y.mul(.7).add(chop.y.mul(.65))),sss=pow(max(0,dot(sunDir,v.negate())),3).mul(.55).add(.25)
    col.addAssign(mix(vec3(.02,.065,.083),vec3(.12,.15,.046),shallows).mul(sunBright).mul(openSky).mul(crest).mul(sss).mul(one.sub(fresnel.mul(.65))).mul(one.sub(night)))
    const foam=smoothstep(.42,.82,wind).mul(smoothstep(.34,.68,chop.y.mul(1.2).add(gust.mul(.55)))).mul(one.sub(smoothstep(40,650,d)))
    col.assign(mix(col,mix(skyMid,vec3(.92,.95,.97),.65).mul(one.sub(night.mul(.55))),foam.mul(.28).mul(one.sub(shelter))))
    col.assign(mix(col,vec3(.77,.85,.82).mul(one.sub(night.mul(.92))).mul(one.sub(shade.mul(.52))),breaker.mul(.62)))
    // A wide path of unresolved glints under the sun, crossed by crisp
    // individual facets. Foreshortening narrows the path toward the horizon.
    const crossSun=ref.xz.sub(sunDir.xz).add(vec2(v.z.negate(),v.x).mul(swell.y.mul(.097).add(chop.y.mul(.064)))).toVar()
    const path=exp(dot(crossSun,crossSun).mul(-214).sub(angle.mul(5)))
    const glitter=exp(angle.mul(-270)).mul(.24).add(exp(angle.mul(-2300)).mul(1.64)),gold=mix(sunlight,vec3(1,.61,.22),amber)
    col.addAssign(gold.mul(sunBright).mul(openSky).mul(glitter.add(path.mul(amber.mul(1.72).add(.06)).mul(max(0,chop.y.mul(1.84).add(swell.y.mul(1.12)).add(.5))))))
    If(night.greaterThan(.25),()=>{
      const moon=max(0,one.sub(dot(ref,u.moon))).toVar(),silver=exp(moon.mul(-66)).mul(.044).add(exp(moon.mul(-770)).mul(.64))
      col.addAssign(vec3(.64,.83,1).mul(silver).mul(u.moonlight).mul(smoothstep(.25,.94,night)).mul(one.sub(cloud)).mul(one.sub(u.mist)))
    })
    if(relief)If(flares.live.greaterThan(0),()=>{
      col.addAssign((flaresOnWater as unknown as (at:Node<'vec3'>,eye:Node<'vec3'>,ripple:V2,away:F)=>Node<'vec3'>)(surface,v,r,d).mul(fresnel.mul(.8).add(.12)).mul(one.sub(freeze.mul(.5))))
    })
    If(freeze.greaterThan(0),()=>{
      frozen(col,{uv,d,sky,shade,fresnel,rime,freeze})
    })
    inAir(col,v,d)
    return vec4(col,1)
  })()

  /** Ultra: the light on real waves. A pixel near by sees single faces. Far out it sees many at once, and the mean squares of their slopes
   * tell how they lean, how much sky they send and how wide the path of the sun is. */
  const openSea=(waves:Waves)=>{
    const flat=modelWorldMatrix.mul(vec4(positionLocal,1)).xz,strength=air.strength as unknown as F
    const read=(p:V2,i:number,layer:number)=>(texture(waves.map,p.div(SQUARES[i])) as unknown as {depth(n:Node):TextureNode}).depth(int(layer))
    /** Cat's paws: the marks of single gusts on the water, dark and without order, drawn out along the wind. From afar the even gusts of `blow` would lie on the bay like furrows. */
    const paws=(p:V2)=>{
      const q=turnBy(p,air.way).sub(vec2(u.t.mul(3.1),0)).toVar(),bent=noise(q.mul(.006)).sub(.5).toVar()
      return noise(q.mul(vec2(.0052,.013)).add(bent.mul(2.2))).mul(.62).add(noise(q.mul(vec2(.021,.055)).add(bent.mul(3))).mul(.38)).sub(.5).mul(3.4).add(.62).clamp(.1,1.2)
    }
    /** How high the waves of each square stand here: long ones by the open water around, the small ones by the wind of this moment. */
    const heights=(p:V2,shelter:F,freeze:F,wide:F)=>{
      const gust=blow(p).toVar(),share=mix(gust.div(max(strength,.05)),paws(p),wide).toVar(),open=one.sub(freeze).mul(mix(1,.42,shelter)).toVar()
      return vec3(open,open.mul(mix(.35,1.25,share)),smoothstep(1.2,5.5,breeze(gust)).mul(mix(.25,1.3,share)).mul(one.sub(freeze))).toVar()
    }
    /** A gale from the open sea raises its waves right up to a shore that faces it. Then only a bay with land on all sides stays quiet. */
    const gale=smoothstep(6,12,breeze(strength))
    const quiet=(p:V2)=>{
      const least=min(min(drift(p.add(vec2(620,0))),drift(p.sub(vec2(620,0)))),min(drift(p.add(vec2(0,620))),drift(p.sub(vec2(0,620)))))
      return mix(1,smoothstep(.12,.34,least),gale)
    }
    /** The share of the water that ice in pieces covers: in wide fields with open pools between them, and more the better a bay is sheltered. */
    const packed=(p:V2)=>{
      const fields=noise(p.mul(.0085)).mul(.65).add(noise(p.mul(.027).add(7)).mul(.35))
      // Wind and current tear the field open along leads: long, dark and a few metres wide, with branches.
      const bent=noise(p.mul(.013).add(3)).sub(.5).mul(.45).toVar(),tear=(x:F,wide:number)=>smoothstep(wide*.25,wide,x.sub(.5).abs())
      const leads=tear(noise(p.mul(vec2(.0043,.0062)).add(bent)),.035).mul(tear(noise(turn(p,.6,.8).mul(vec2(.0105,.0066)).add(bent).add(11)),.022))
      return smoothstep(.01,.13,drift(p)).mul(u.pack).mul(1.95).sub(fields.mul(1.25)).add(.08).clamp(0,.97).mul(leads)
    }
    const moved=Fn(()=>{
      const p=flat.toVar(),d=length(vec3(p.x,0,p.y).sub(cameraPosition)).toVar(),pitch=max(.25,d.div(45)).toVar()
      const shelter=smoothstep(.04,.51,coast(96,p).r).mul(quiet(p)),bank=smoothstep(.02,.4,coast(6,p).r).oneMinus()
      const a=heights(p,shelter,u.snow.mul(max(smoothstep(ICE_COVER-.1,ICE_COVER,protection(p)),packed(p).mul(.8))),smoothstep(15,70,d)).mul(mix(mix(.3,.7,gale),1,bank)).toVar(),sum=vec3(0).toVar()
      for(const i of [0,1])sum.addAssign((read(p,i,i).level(log2(pitch.mul(256/SQUARES[i])).max(0)) as unknown as Node<'vec4'>).xyz.mul(i?a.y:a.x))
      sum.y.addAssign(wakeAt(p,pitch.mul(1.4)).height)
      return sum
    })().toVar()
    const vQuiet=varying(quiet(flat)),vRest=varying(flat),vUp=varying(moved.y)
    const colour=Fn(()=>{
      const eye=cameraPosition.sub(surface).toVar(),d=length(eye).toVar(),v=eye.div(d).toVar(),p=vRest.toVar()
      const uv=turn(p,.84,-.544).toVar(),phase=u.t.mul(wind.mul(.73).add(.35)).toVar()
      const [big,middle,small]=[0,1,2].map(i=>(read(p,i,i+3) as unknown as Node<'vec4'>).toVar()) as unknown as [Node<'vec4'>,Node<'vec4'>,Node<'vec4'>]
      const foams=vec3((read(p,0,0) as unknown as Node<'vec4'>).a,(read(p,1,1) as unknown as Node<'vec4'>).a,(read(p,2,2) as unknown as Node<'vec4'>).a).toVar()
      const {shelter,amount,bedMix,shallows,rime,sheet}=bankAt(uv)
      shelter.mulAssign(vQuiet)
      // A gale stirs the bottom up until nothing of it shows.
      shallows.mulAssign(gale.mul(-.6).add(1))
      // Ice in pieces, which the wind moves along slowly, and a shelf of it that is frozen to every bank.
      const freeze=float(0).toVar(),pack=float(0).toVar(),ice=vec3(0).toVar(),slush=float(0).toVar(),edge=float(0).toVar(),pixel=length(vec2(length(p.dFdx()),length(p.dFdy()))).toVar()
      If(u.snow.greaterThan(0),()=>{
        freeze.assign(max(sheet,smoothstep(.1,.17,coast(9).r.add(rime.sub(.5).mul(.16)))))
        pack.assign(packed(p).mul(freeze.oneMinus()))
        If(pack.greaterThan(.01),()=>{
          const at=p.sub(air.way.mul(u.t.mul(.035))).add(vec2(rime,noise(uv.mul(1.3))).sub(.5).mul(.9)).toVar(),{cover,white,rim,slush:grey}=plates(at,pack,pixel)
          ice.assign(vec3(cover,white,rim))
          // Below the near edge of a plate one sees its side, a hand thick.
          If(d.lessThan(90),()=>{
            const away=v.xz.negate().div(max(length(v.xz),1e-4)).mul(min(length(v.xz).div(max(v.y,.02)).mul(.11),.7))
            edge.assign(plates(at.add(away),pack,pixel).cover.sub(cover).clamp(0,1).mul(smoothstep(50,90,d).oneMinus()))
          })
          slush.assign(grey)
        })
      })
      const a=heights(p,shelter,max(freeze.mul(.96),pack.mul(.8)),smoothstep(15,70,d))
      // The squares repeat, and from a bridge one sees twenty of them in a row. Patches of a second sea, turned and longer, lie between them.
      const other=smoothstep(.36,.64,noise(p.mul(.0137).add(.37))).mul(smoothstep(35,120,d)).toVar(),same=sqrt(one.sub(other)).toVar(),apart=sqrt(other).toVar()
      for(const [i,w] of [[0,big],[1,middle]] as const){
        const there=turn(p,.921,.3896).mul(.773).add(19),far=(read(there,i,i+3) as unknown as Node<'vec4'>).toVar(),foam=foams[i?'y':'x']
        foam.assign(mix(foam,(read(there,i,i) as unknown as Node<'vec4'>).a,other))
        w.assign(vec4(w.xy.mul(same).add(turn(far.xy,.921,-.3896).mul(apart)),mix(w.zw,far.zw,other)))
      }
      // Its foam goes with it. Which of the small crests break is up to the gusts, or their specks would stand in rows when seen from high above.
      const gust=p.sub(air.way.mul(u.t.mul(2.2))).toVar(),struck=smoothstep(.4,.62,noise(gust.mul(.047).add(7)).mul(.6).add(noise(gust.mul(.111).add(31)).mul(.4))).mul(2)
      foams.yz.mulAssign(mix(1,struck,smoothstep(40,140,d)))
      // Long slicks lie between the ripples of a light wind.
      const slick=smoothstep(.36,.6,noise(uv.mul(vec2(.031,.0085)).add(vec2(.002,-.01).mul(phase)))).mul(.62).add(.38)
      a.z.mulAssign(mix(slick,1,smoothstep(4,10,breeze(strength))))
      // On a calm evening, and in the lee of land in a light wind, smooth lanes carry the clouds and the far shore, between darker ones that the last air ruffles.
      const calm=stillAt(shelter,breeze(strength)).toVar(),lane=laneAt(p,calm).toVar(),bare=one.sub(max(freeze.mul(.96),pack.mul(.8)))
      a.y.assign(ruffled(a.y,lane,.85,calm).mul(mix(1,bare,calm)))
      a.z.assign(ruffled(a.z,lane,.6,calm).mul(mix(1,bare,calm)))
      const wake=wakeAt(p,pixel),stirred=wake.still.mul(smoothstep(.22,.72,noise(p.mul(.13)).mul(.5).add(noise(p.mul(.47)).mul(.5)))).toVar()
      a.yz.mulAssign(one.sub(stirred))
      const s=big.xy.mul(a.x).add(middle.xy.mul(a.y)).add(small.xy.mul(a.z)).add(wake.slope).toVar(),rain=pelted(p,pixel,d,air.way,noise as (p:V2)=>F)
      const rough=max(big.zw.sub(big.xy.mul(big.xy)),0).mul(a.x.mul(a.x)).add(max(middle.zw.sub(middle.xy.mul(middle.xy)),0).mul(a.y.mul(a.y)))
        .add(max(small.zw.sub(small.xy.mul(small.xy)),0).add(UNSEEN).mul(a.z.mul(a.z))).add(.00012).toVar()
      rough.addAssign(rain.rough.mul(bare))
      // Measured on real seas, the last air still leans the faces between the lanes this much. The spectrum has no such ripples in so light a wind.
      rough.addAssign(calm.sub(lane).max(0).mul(bare).mul(stirred.oneMinus()).mul(.006))
      // A face that turns within one point of the picture sends its light over a wider angle, or it sparkles.
      rough.addAssign(min(s.dFdx().pow2().add(s.dFdy().pow2()).mul(.3),.02))
      // The rings come after that. They are thin, and taken as roughness they would wipe out what the water mirrors.
      s.addAssign(rain.slope)
      const level=max(length(v.xz),1e-4).toVar(),ahead=v.xz.div(level).toVar(),cot=level.div(max(v.y,.002)).toVar()
      const spread=dot(rough,ahead.mul(ahead)).toVar(),sigma=sqrt(spread).toVar()
      // At a low angle the waves show the faces that lean towards the eye, and hide their backs.
      const lean=spread.mul(cot).div(sigma.mul(cot).mul(1.3).add(1)).toVar()
      const n=normalize(vec3(s.x.negate().add(ahead.x.mul(lean)),1,s.y.negate().add(ahead.y.mul(lean)))).toVar()
      const c=clamp(dot(v,n),.02,1).toVar()
      // This already knows how the faces lean that no pixel shows, so it takes the angle to the wave that one does see.
      const flatter=clamp(dot(v,normalize(vec3(s.x.negate(),1,s.y.negate()))),.01,1),fresnel=pow(one.sub(flatter),exp(sigma.mul(-2.69)).mul(5)).div(pow(sigma,1.5).mul(13).add(1))
        .mul(.98).add(.02).toVar()
      const ref=n.mul(dot(v,n).mul(2)).sub(v).toVar()
      ref.y.assign(ref.y.abs())
      ref.assign(normalize(ref))
      const angle=max(0,one.sub(dot(ref,sunDir))).toVar(),plain=gradient(ref).toVar()
      const above=cloudsOver(u,ref,plain).toVar()
      // Close by the edge of a cloud would lie on the water like a map.
      If(d.lessThan(70),()=>{above.assign(mix(above,cloudsOver(u,normalize(ref.add(vec3(ahead.x,1,ahead.y).mul(sigma.mul(1.7).add(.02)))),plain),.5))})
      // How far ripples blur what the water mirrors. A smooth lane shows every cloud, but the few that stand overhead only faintly.
      const ruffles=smoothstep(.035,.1,sigma).toVar()
      // Seen from above, ruffled water shows the depth and hardly a single cloud. A closed deck has no edges to show.
      above.assign(mix(vec4(plain,1),above,smoothstep(.12,.5,c).mul(smoothstep(.6,.9,cloud).oneMinus()).mul(max(ruffles,smoothstep(.24,.5,c).mul(.85))).mul(-.85).add(1).mul(mix(1,mix(.35,1,smoothstep(.6,.9,cloud)),smoothstep(120,900,d).mul(ruffles)))))
      const sky=above.rgb.add(glow(angle).mul(.22).mul(above.a)).toVar(),free=float(1).toVar(),gap=float(9).toVar()
      If(u.showMirror.greaterThan(0),()=>{
        const most=max(1.6,max(max(horizon.r,horizon.g),horizon.b).mul(1.3)),from=mirrorClip.mul(vec4(surface,1)).toVar()
        // One ray goes on until it is behind something in the mirror. At the foot of a pier the way is nothing, so there it meets its image. From there
        // four looks spread as wide as the ripples do that no pixel shows, or every edge would be cut out with scissors.
        const grain=fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715)).fract().mul(52.982).add(u.t.mul(37.3))).toVar()
        // Flat faces mirror more than steep ones, so low rays are the most. They find the shore, its trees and the piers.
        const flat=smoothstep(.03,.1,sigma).toVar(),ray=vec3(ref.x,ref.y.mul(mix(1,.45,flat)),ref.z),on=mirrorClip.mul(vec4(ray,0)).toVar()
        const see=(way:F|number)=>{const clip=from.add(on.mul(way)).toVar();return vec3(clip.xy.div(max(.02,clip.w)).mul(.5).add(.5),clip.w).toVar()}
        const q=see(5000),metres=float(0).toVar(),reach=float(.45).toVar()
        const depthAt=(m:V2)=>mirrorDepth.load(ivec2(vec2(m.x,m.y.oneMinus()).mul(mirrorSize).clamp(vec2(0),mirrorSize.sub(1)))).r as unknown as F
        /** Metres along the axis of the mirrored eye to what its picture shows. */
        const axial=(m:V2,depth:F)=>select(depth.equal(empty),float(1e9),mirrorMetres.w.div(depth.add(dot(mirrorMetres.xyz,vec3(m,1)))) as unknown as F)
        reach.mulAssign(grain.mul(.9).add(.7))
        Loop(5,()=>{
          const at=see(reach),there=axial(at.xy,depthAt(at.xy)).toVar()
          If(there.lessThan(at.z),()=>{q.assign(at);metres.assign(1);Break()})
          reach.mulAssign(4)
        })
        // What stands right behind this water in the mirror, or a hand's breadth beside it, is a wall, a pile or a hull in the water.
        If(d.lessThan(90),()=>{
          const aside=grain.sub(.5).mul(.44).toVar(),clip=from.add(mirrorClip.mul(vec4(ahead.y.negate().mul(aside),0,ahead.x.mul(aside),0))).toVar()
          const at=clip.xy.div(max(.02,clip.w)).mul(.5).add(.5).toVar(),behind=axial(at,depthAt(at)).sub(clip.w).toVar()
          gap.assign(select(behind.greaterThan(-.6),behind.max(0).add(aside.abs()),9))
        })
        const edge=min(q.xy,vec2(1).sub(q.xy)),way=select(metres.greaterThan(0),reach,5000).toVar(),image=vec4(0).toVar()
        // Across the ray and up. For one that goes straight up, that is sideways.
        const low=max(length(ref.xz),1e-3).toVar(),higher=mirrorClip.mul(vec4(ref.x.div(low).mul(ref.y).negate(),low,ref.z.div(low).mul(ref.y).negate(),0)).mul(way).toVar(),beside=mirrorClip.mul(vec4(ahead.y.negate(),0,ahead.x,0)).mul(way.mul(sigma).mul(level.mul(-.8).add(1))).toVar(),end=from.add(on.mul(way)).toVar()
        for(let i=0;i<4;i++){
          const part=grain.add(i).div(4).toVar(),up=mix(part.sub(.5).mul(sigma).mul(6),ref.y.mul(part.mul(part).mul(2.2).sub(.39)),flat)
          const clip=end.add(higher.mul(max(up,ray.y.mul(-.9)))).add(beside.mul(fract(grain.mul(7).add(i*.382)).sub(.5).mul(5))).toVar(),at=clip.xy.div(max(.02,clip.w)).mul(.5).add(.5).clamp(0,1).toVar()
          image.addAssign(vec4(min(look(reflection,at).rgb,most),1).mul(select(depthAt(at).equal(empty),0,1)))
        }
        const held=smoothstep(0,.05,min(edge.x,edge.y)).mul(step(.02,q.z)).mul(image.a.mul(.25)).mul(u.showMirror).mul(smoothstep(280,MIRROR_REACH,d).oneMinus()).toVar()
        sky.assign(mix(sky,image.rgb.div(max(image.a,1)),held))
        free.assign(held.oneMinus())
      })
      const clouds=u.clouds.value,shade=shadeHere(),sunny=one.sub(shade).toVar()
      // The light in the water comes from a metre or two below, so a shadow has a soft edge there, which the waves bend.
      // Every point of the picture looks in other directions, or four looks would leave four steps.
      const turned=hash(uint(screenCoordinate.x).add(uint(screenCoordinate.y).mul(uint(4096))).add(uint(u.t.mul(60)).mod(uint(64)).mul(uint(16777259)))).toVar(),round=turned.mul(Math.PI/2),far=sqrt(fract(turned.mul(7.31))).mul(1.5).add(.2)
      const dim=shadeHere([0,1,2,3].map(i=>vec2(cos(round.add(i*Math.PI/2)),sin(round.add(i*Math.PI/2))).mul(far).add(s.mul(5)))),within=one.sub(dim).toVar()
      if(clouds)If(clouds.bare.greaterThan(0),()=>{const open=mix(1,clouds.through(surface.xz),clouds.bare).toVar();sunny.mulAssign(open);within.mulAssign(open)})
      const light=mix(u.shaded,u.open,sunny).toVar(),up=clamp(vUp.div(.3),-1,1).toVar()
      // The bay gives back a fiftieth of the light, blue and green over the deep, and more where the sun comes through a crest. A low sun glances off and
      // hardly gets in, so the evening sea stays blue beside its golden path.
      const through=max(dot(sunDir.xz,v.xz.negate()),0).pow2().mul(sunny).mul(max(up.add(s.dot(ahead).mul(1.5)),0))
      const under=mix(u.shaded,u.open,within.mul(smoothstep(.02,.6,sunDir.y))).mul(mix(2.6,1,smoothstep(.05,.4,sunDir.y))).toVar()
      // On photographs of the bay from the air, evening water seen steeply is a hundredth to a thirtieth as bright as the sky, a little green and nearly black. This is far
      // brighter and bluer by choice, about half of the drawn sky overhead: with less, the water below a sunlit bridge looks like a hole.
      const evening=smoothstep(-.12,-.02,sunDir.y).mul(smoothstep(.05,.4,sunDir.y).oneMinus()).toVar()
      const deep=mix(vec3(.0135,.031,.0415),vec3(.024,.058,.066),evening).mul(under).mul(up.mul(.3).add(1)).add(vec3(.012,.036,.026).mul(light).mul(through)).add(vec3(.009,.024,.023).mul(under).mul(stirred)).toVar(),wash=float(0).toVar()
      If(shallows.greaterThan(.001),()=>{
        const {metres,chips}=overBed(deep,fresnel,{uv,d,c,r:turn(s,.84,-.544),amount,bedMix,shallows,rime,light:under.mul(.45) as Node<'vec3'>})
        wash.assign(smoothstep(.1,1,sin(metres.mul(3.4).add(u.t.mul(1.5)).add(rime.mul(4)).add(noise(uv.mul(.13)).mul(9)).add(up.mul(2)))).mul(smoothstep(.2,.62,amount)).mul(chips.mul(.5).add(.6)).mul(one.sub(freeze)).mul(smoothstep(20,60,d).oneMinus()))
      })
      const col=mix(deep,sky,fresnel).toVar()
      // The path of the sun: every face that sends it here.
      const beam=max(u.open.sub(u.shaded),0).mul(Math.PI).div(max(sunDir.y,.06)).toVar()
      // It is made of single faces, which turn away again within a second. Each cell of water holds one that leans by chance as
      // the roughness says. Seen flat a cell is a short dash, so it has to be long enough to fill one point of the picture from top to bottom. Only towards the
      // horizon there are so many to a point that they run together.
      // A high sun shines from below the eye, where the waves are large enough to show its light by themselves.
      const high=smoothstep(.12,.5,sunDir.y).toVar(),merged=max(smoothstep(9,70,cot).mul(.97).add(.03),high).toVar(),scale=log2(max(pixel.mul(cot.clamp(1,7)).mul(.7),.02)).toVar(),coarse=floor(scale).toVar()
      const face=(level:F)=>{
        const at=floor(p.div(exp2(level))).add(8192).mod(1024).toVar(),id=uint(at.x).add(uint(at.y).mul(uint(1024))).add(uint(level.add(16)).mul(uint(1048576))).mul(uint(3)).toVar()
        const round=hash(id).mul(2*Math.PI).add(u.t.mul(hash(id.add(uint(1))).mul(2.2).add(1))),far=sqrt(log(max(hash(id.add(uint(2))),1e-4)).mul(-2))
        // A glint is a point of light, not a tile.
        const shape=smoothstep(.12,.5,length(fract(p.div(exp2(level))).sub(.5))).oneMinus().mul(2.4)
        return vec3(vec2(cos(round),sin(round)).mul(far),mix(shape,1,merged)).toVar()
      }
      const faces=[face(coarse),face(coarse.add(1))] as const,between=fract(scale)
      // A smooth lane makes the path narrow, but some faces still lean there, so it does not break off.
      const path=(to:Node<'vec3'>)=>{
        const half=normalize(v.add(to)).toVar(),off=vec2(half.x,half.z).div(max(half.y,.02)).add(s).toVar(),wide=rough.add(.0006).add(lane.mul(.0024)).toVar(),narrow=wide.mul(merged).toVar(),reach=sqrt(wide.mul(merged.oneMinus())).toVar()
        const lit=(face:Node<'vec3'>)=>{const miss=off.add(face.xy.mul(reach)).toVar();return exp(miss.mul(miss).div(narrow).mul(-.5).dot(vec2(1))).mul(face.z)}
        // A little of the light comes from ripples too small for any of them, as a veil.
        const veil=mix(.05,1,max(merged,high)).mul(exp(off.mul(off).div(wide).mul(-.5).dot(vec2(1))).div(sqrt(wide.x.mul(wide.y))))
        const share=mix(lit(faces[0]),lit(faces[1]),between).div(sqrt(narrow.x.mul(narrow.y))).mul(.9).add(veil.mul(.1)).div(2*Math.PI).div(half.y.pow(4))
        return share.mul(one.sub(clamp(dot(half,v),0,1)).pow(5).mul(.98).add(.02)).div(max(c,.08).mul(4))
      }
      col.addAssign(beam.mul(path(sunDir).min(mix(mix(12,30,merged),9,high)).mul(mix(.62,1,high))).mul(sunny).mul(free))
      If(night.greaterThan(.25),()=>{
        col.addAssign(vec3(.64,.83,1).mul(path(u.moon).min(30)).mul(u.moonlight).mul(.055).mul(smoothstep(.25,.94,night)).mul(one.sub(cloud)).mul(one.sub(u.mist)).mul(free))
      })
      If(flares.live.greaterThan(0),()=>{
        col.addAssign((flaresOnWater as unknown as (at:Node<'vec3'>,eye:Node<'vec3'>,ripple:V2,away:F)=>Node<'vec3'>)(surface,v,s.negate(),d).mul(fresnel.mul(.8).add(.12)).mul(one.sub(freeze.mul(.5))))
      })
      // Foam is born where a crest breaks, stays in the water behind it and falls apart.
      const close=smoothstep(30,160,d).oneMinus(),lace=noise(uv.mul(3.1).add(s.mul(2))).mul(.6).add(noise(uv.mul(11)).mul(.4)).toVar()
      // Foam is a net with holes of all sizes, also where it is thick.
      const net=noise(uv.mul(1.2).add(s)).mul(.3).add(lace.mul(.5)).add(noise(uv.mul(23)).mul(.2)).sub(.5).mul(2.7).add(.54).toVar()
      const netted=(thick:F)=>smoothstep(net.sub(.06),net.add(.5),thick).mul(smoothstep(.04,.24,thick)) as F
      const born=foams.x.mul(a.x).add(foams.y.mul(a.y).mul(smoothstep(-.1,.5,up))).add(foams.z.mul(.35).mul(a.z)).clamp(0,1).toVar()
      // A gale combs old foam into long threads along the wind. From afar only their mean is left.
      const combed=smoothstep(9.5,16,breeze(strength)).mul(a.x).toVar()
      If(combed.greaterThan(.01),()=>{
        const q=turnBy(p,air.way).sub(vec2(u.t.mul(.4),0)).toVar(),bent=noise(q.mul(vec2(.011,.034))).sub(.5).toVar()
        const threads=noise(vec2(q.x.mul(.021),q.y.mul(.37).add(bent.mul(5)))).mul(.7).add(noise(vec2(q.x.mul(.063),q.y.mul(.93).add(bent.mul(9)))).mul(.3))
        const fields=smoothstep(.35,.7,noise(q.mul(vec2(.0061,.017)).add(5)))
        born.assign(max(born,mix(smoothstep(.56,.82,threads),.13,smoothstep(.5,2,pixel)).mul(fields).mul(combed).mul(.36)))
      })
      born.assign(max(born,wake.foam))
      // The waves of a gale break in rows before the shore and run up it.
      const shoal=smoothstep(.02,.3,coast(12).r).mul(gale).mul(shelter.oneMinus()).toVar()
      If(shoal.greaterThan(.01),()=>{
        const row=sin(coast(12).r.mul(17).sub(u.t.mul(1.15)).add(noise(p.mul(.045)).mul(11)))
        born.assign(max(born,smoothstep(-.1,.9,row.add(up.mul(.5))).mul(shoal).mul(.95)))
      })
      const white=mix(born,netted(born),close).mul(.9).toVar()
      // Along stone and piles a thin line of it comes and goes with the waves, and pale scum gathers where the water stands.
      const swash=up.mul(.17).add(sin(u.t.mul(1.9).add(noise(p.mul(.7)).mul(19))).mul(.1)).add(.2).mul(smoothstep(1.5,6,breeze(strength)).mul(.8).add(.2)).add(wake.height.abs().mul(2.4)),scum=smoothstep(.56,.75,noise(p.mul(.21))).mul(.4)
      const contact=smoothstep(swash.add(scum),swash.add(scum).mul(.25),gap.add(lace.sub(.5).mul(.42))).mul(smoothstep(.25,.6,lace.add(scum.mul(.5)))).mul(smoothstep(45,90,d).oneMinus()).toVar()
      // Right below a wall or a hull no sky reaches the water.
      col.mulAssign(mix(.5,1,smoothstep(.03,.5,gap.add(lace.sub(.5).mul(.24)).add(up.mul(.1)))))
      col.assign(mix(col,u.horizon.mul(.9),spattered(rain.heavy,cot,d).mul(one.sub(max(freeze,pack)))))
      const froth=max(white,max(netted(wash.mul(.8)).mul(.7),contact.mul(.72))).toVar()
      col.assign(mix(col,light.mul(mix(vec3(.4,.52,.53),vec3(.76,.79,.77),smoothstep(.1,.7,froth))).mul(lace.mul(.45).add(.76)),froth.mul(one.sub(max(freeze,pack)))))
      If(pack.greaterThan(.01),()=>{
        // Slush is water with ice in it: grey, and dull. A plate has snow on it, some wet and grey, and a pale rim where it rubs against the others.
        const lit=mix(u.shaded,u.open,sunny).toVar(),speckled=rime.sub(.5).mul(.22).add(noise(uv.mul(7)).sub(.5).mul(.16)).add(1)
        col.assign(mix(col,vec3(.2,.235,.26).mul(lit),slush.mul(.5)))
        const snowy=mix(vec3(.33,.375,.42),vec3(.72,.75,.79),smoothstep(.12,.6,ice.y)).mul(speckled).add(ice.z.mul(vec3(.13,.13,.12)))
        col.assign(mix(col,vec3(.21,.31,.36).mul(lit),edge.mul(.9)))
        col.assign(mix(col,snowy.mul(lit).add(sky.mul(fresnel).mul(.12)),ice.x))
      })
      If(freeze.greaterThan(0),()=>{frozen(col,{uv,d,sky,shade,fresnel,rime,freeze})})
      inAir(col,v,d)
      return vec4(col,1)
    })()
    // The plane lies on its side: its own third axis points up, and its second one to the north.
    /** How high the long waves lift something at `p` that is this many metres long. */
    const lift=(at:V2,size:number)=>{
      const p=at.toVar(),shelter=smoothstep(.04,.51,coast(96,p).r).mul(quiet(p)),up=(i:number)=>(read(p,i,i).level(float(Math.max(0,Math.log2(size/2*256/SQUARES[i])))) as unknown as Node<'vec4'>).y
      return up(0).mul(mix(1,.42,shelter)).add(up(1).mul(.6)).mul(one.sub(u.snow)) as F
    }
    return {colour,lift,place:positionLocal.add(vec3(moved.x,moved.z.negate(),moved.y))}
  }

  const material=new MeshBasicNodeMaterial()
  material.name='Sea'
  material.fog=false
  const swells=initialLevel.deep&&'compute' in renderer?createWaves():undefined,open=swells&&openSea(swells)
  material.colorNode=open?.colour??look3
  material.maskNode=keep
  // Bound triangle size at grazing angles. Clipping two 20 km triangles
  // through the eye loses enough depth precision to drown low skerries.
  if(open)material.positionNode=open.place
  else if(relief)material.positionNode=positionLocal.add(vec3(0,0,wavesAt.z))
  const water=new Mesh(open?seaGrid([[48,.25],[32,.5],[24,1],[16,2],[12,4],[8,16],[6,128],[19,500],AFAR]):relief?seaGrid():new PlaneGeometry(20000,20000,56,56),material)
  // Three creates the comparison texture during the first shadow pass.
  water.onBeforeRender=()=>{
    const depth=sun.shadow.map?.depthTexture,lit=renderer.shadowMap.enabled&&sun.shadow.intensity>0&&depth?.compareFunction!=null
    seaShadow.value=lit?depth:noShadow
    sunVisibility.value=lit?sunBright.value*u.high.value:0
    towardsSun.value=renderer.reversedDepthBuffer?.0004:-.0004
    empty.value=renderer.reversedDepthBuffer?0:1
    mirrorSize.value.set(mirror.width,mirror.height)
  }
  /** Look the picture of this mirrored eye up from now on. `clip` is its view before the near end was tilted. */
  function follow(clip:Matrix4,eye:PerspectiveCamera){
    mirrorClip.value.copy(clip)
    const p=eye.projectionMatrix.elements,half=eye.coordinateSystem===WebGLCoordinateSystem&&!eye.reversedDepth
    const a=-2*p[2]/p[0],b=-2*p[6]/p[5],c=p[10]+p[2]*(1-p[8])/p[0]+p[6]*(1-p[9])/p[5]
    mirrorMetres.value.set(a,b,c,p[14])
    if(half)mirrorMetres.value.set(a/2,b/2,(c-1)/2,p[14]/2)
  }
  return {water,swells,lift:open?.lift,clearSea,mirrorClip,follow,gridStep:relief?4:200}
}
