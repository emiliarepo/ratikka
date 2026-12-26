import {Mesh,PlaneGeometry,Matrix4,WebGLCoordinateSystem,type DirectionalLight,type PerspectiveCamera,type RenderTarget,type Texture} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,cameraPosition,clamp,dot,exp,float,length,max,min,mix,normalize,positionWorld,pow,reflect,select,smoothstep,
  step,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {four,matrix,number,pair} from './gpu/nodes.js'
import {depthOf,lightMap,look,passes,pick,pictureNode} from './gpu/passes.js'
import type {Keep} from './gpu/openings.js'
import {createAir,moonPos,rimmed} from './sky.js'
import type {SkyRenderer,SkyUniforms} from './weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1)
/** A turn of `p`, and the same turn back. The first two numbers are the first column. */
const turn=(p:V2,a:number,b:number)=>vec2(p.x.mul(a).sub(p.y.mul(b)),p.x.mul(b).add(p.y.mul(a)))

interface Around {
  grains:Texture;waves:Texture;mirror:RenderTarget;sun:DirectionalLight;renderer:SkyRenderer
  /** True where the sea stays, see land.ts. */
  keep:Keep
  coast:(radius:number)=>F
}

/** One endless plane of water with the sky, the sun and the shore in it. */
export function createSea(u:SkyUniforms,{grains,waves,mirror,sun,renderer,keep,coast}:Around){
  const {noise,gradient,glow}=createAir(u,grains)
  const {night,cloud,sunBright,sunDir,sunlight,amber,skyMid,wind}=u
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

  const look3=Fn(()=>{
    const eye=cameraPosition.sub(surface).toVar(),d=length(eye).toVar(),v=eye.div(d).toVar()
    const uv=turn(surface.xz,.84,-.544).toVar(),phase=u.t.mul(wind.mul(.73).add(.35)).toVar()
    // The local fraction of dry land estimates shelter and the width
    // of the shallows. It is not a bathymetric survey.
    const shelter=smoothstep(.04,.51,coast(96)).toVar()
    const bank=coast(6).mul(.69).add(coast(12).mul(.31)).toVar()
    const shallows=smoothstep(.014,.34,bank).toVar()
    const rime=noise(uv.mul(1.7)).mul(.38).add(noise(uv.mul(.36)).mul(.62)).toVar()
    const freeze=u.snow.mul(smoothstep(.08,.38,bank.add(rime.sub(.5).mul(.39)))).toVar()
    const swell=slope(uv.mul(.017).add(vec2(.006,-.027).mul(phase))).toVar()
    // A second wave direction breaks up parallel, repeating crests.
    const chop=turn(slope(turn(uv,.938,-.347).mul(.059).add(swell.mul(.038)).add(vec2(-.013,-.044).mul(phase))),.938,.347).toVar()
    const fine=turn(slope(turn(uv,.8,.6).mul(.29).add(chop.mul(.026)).add(vec2(.03,-.125).mul(phase))),.8,-.6)
    const gust=noise(uv.mul(vec2(.051,.139)).add(phase.mul(.03))).toVar()
    // Short transverse ripples catch the sky between the longer wave fronts.
    const capillary=slope(uv.mul(vec2(.19,.32)).add(swell.mul(.025)).add(vec2(-.02,-.11).mul(phase)))
    // Short ripples disappear before the swell. Beyond the quay the
    // horizon should still be legible through the reflected wave fronts.
    const short=smoothstep(12,115,d).oneMinus()
    const choppy=chop.mul(.235).add(fine.mul(.145).add(capillary.mul(.16)).mul(short))
      .mul(gust.mul(1.29).add(.46)).mul(mix(1,.15,smoothstep(40,350,d)))
    const r=turn(swell.mul(mix(.125,.042,smoothstep(70,600,d))).add(choppy).mul(wind.add(.51)).mul(mix(1.26,.46,shelter)).mul(one.sub(freeze.mul(.94))),.84,.544).toVar()
    const n=normalize(vec3(r.x,1,r.y)).toVar(),ref=reflect(v.negate(),n).toVar(),c=clamp(dot(v,n),0,1).toVar()
    const fresnel=pow(one.sub(c),3.8).mul(.82).add(.09).toVar(),angle=max(0,one.sub(dot(ref,sunDir))).toVar()
    const sky=gradient(ref).add(glow(angle).mul(.58)).toVar(),openSky=float(1).toVar()
    If(u.showMirror.greaterThan(.5),()=>{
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
      const edge=min(m,vec2(1).sub(m)),valid=smoothstep(0,.065,min(edge.x,edge.y)).mul(step(0,w)).toVar()
      // Hot reds clip first. Keep the silhouettes, then reconstruct the solar
      // streak below in scene light.
      const image=min(look(reflection,clamp(m,0,1)).rgb,vec3(1)).toVar(),hot=amber.mul(smoothstep(.79,1,image.r)).toVar()
      image.assign(image.mul(vec3(1,one.sub(hot.mul(.21)),one.sub(hot.mul(.17)))))
      sky.assign(mix(sky,image,valid.mul(.95)))
      openSky.assign(mix(1,smoothstep(.04,.44,image.r),valid))
    })
    const deep=mix(vec3(.019,.071,.093),vec3(.007,.039,.055),smoothstep(.04,.51,c)).toVar()
    // Clear Baltic water has a cooler, green-blue body below the
    // reflected horizon. Keep the low sun and storm palette independent.
    deep.assign(mix(deep,vec3(.009,.076,.091),clearSea.mul(gust.mul(.36).add(.56))))
    fresnel.mulAssign(one.sub(clearSea.mul(smoothstep(.04,.44,c).mul(.17).add(.12))))
    // A sheltered harbour keeps reflected hulls and walls legible even
    // away from grazing incidence. Stones show through the thinner water.
    fresnel.assign(mix(fresnel,max(fresnel,.42),shelter.mul(one.sub(shallows.mul(.63)))))
    If(shallows.greaterThan(0),()=>{
      // Break up the bed with two crossing bands of gravel. An offset
      // sample shades the lee of each rock, even as the ripples move.
      const bed=uv.add(r.mul(.66)).mul(8.7).toVar()
      const chips=noise(turn(bed,.8,.6).mul(2.26)).toVar()
      const height=noise(bed).mul(.68).add(chips.mul(.32)).toVar()
      const slope=height.sub(noise(bed.add(vec2(.29,.26))))
      const rock=smoothstep(.57,.71,height.add(rime.sub(.5).mul(.39)))
      const face=vec3(.116,.153,.127).mul(clamp(slope.mul(2.2).add(.89),.37,1.58))
      const fine=mix(vec3(.045,.109,.088).mul(chips.mul(.36).add(.82)),face,rock.mul(one.sub(smoothstep(6,23,d))))
      deep.assign(mix(deep,fine.mul(rime.mul(.48).add(.76)),shallows))
    })
    const shade=float(0).toVar()
    If(sunVisibility.greaterThan(0),()=>{
      const q=vSun.toVar(),edge=min(q,vec3(1).sub(q)).toVar(),fade=smoothstep(0,.13,min(min(edge.x,edge.y),edge.z)).toVar()
      If(fade.greaterThan(0),()=>{shade.assign(sunVisibility.mul(fade).mul(one.sub(passes(seaShadow,q.add(vec3(0,0,towardsSun))))))})
    })
    openSky.mulAssign(one.sub(shade))
    deep.mulAssign(one.sub(shade.mul(.56)).mul(gust.mul(.38).add(swell.y.mul(.31)).add(.78)))
    const col=mix(deep.mul(mix(one.sub(cloud.mul(.33)),.054,night)),sky,fresnel).toVar()
    // Translucent Baltic turquoise subsurface scatter through sunlit wave crests
    // and subtle wind-driven whitecap flecks on choppy water.
    const crest=max(0,swell.y.mul(.7).add(chop.y.mul(.65))),sss=pow(max(0,dot(sunDir,v.negate())),3).mul(.55).add(.25)
    col.addAssign(vec3(.02,.19,.18).mul(sunBright).mul(openSky).mul(crest).mul(sss).mul(one.sub(fresnel.mul(.65))).mul(one.sub(night)))
    const foam=smoothstep(.42,.82,wind).mul(smoothstep(.34,.68,chop.y.mul(1.2).add(gust.mul(.55)))).mul(one.sub(smoothstep(40,650,d)))
    col.assign(mix(col,mix(skyMid,vec3(.92,.95,.97),.65).mul(one.sub(night.mul(.55))),foam.mul(.28).mul(one.sub(shelter))))
    // A wide path of unresolved glints under the sun, crossed by crisp
    // individual facets. Foreshortening narrows the path toward the horizon.
    const crossSun=ref.xz.sub(sunDir.xz).add(vec2(v.z.negate(),v.x).mul(swell.y.mul(.097).add(chop.y.mul(.064)))).toVar()
    const path=exp(dot(crossSun,crossSun).mul(-214).sub(angle.mul(5)))
    const glitter=exp(angle.mul(-270)).mul(.24).add(exp(angle.mul(-2300)).mul(1.64)),gold=mix(sunlight,vec3(1,.61,.22),amber)
    col.addAssign(gold.mul(sunBright).mul(openSky).mul(glitter.add(path.mul(amber.mul(1.72).add(.06)).mul(max(0,chop.y.mul(1.84).add(swell.y.mul(1.12)).add(.5))))))
    If(night.greaterThan(.25),()=>{
      const moon=max(0,one.sub(dot(ref,moonPos))).toVar(),silver=exp(moon.mul(-66)).mul(.044).add(exp(moon.mul(-770)).mul(.64))
      col.addAssign(vec3(.64,.83,1).mul(silver).mul(smoothstep(.25,.94,night)).mul(one.sub(cloud)).mul(one.sub(u.mist)))
    })
    If(freeze.greaterThan(0),()=>{
      const grain=noise(uv.mul(12)).toVar()
      const slush=smoothstep(.29,.77,grain.mul(.43).add(rime.mul(.57)))
      const ice=mix(vec3(.108,.175,.207),vec3(.71,.79,.82),slush).mul(one.sub(night.mul(.91)))
      col.assign(mix(col,ice,freeze.mul(.92)))
    })
    col.assign(mix(col,rimmed(u,vec3(v.x.negate(),0,v.z.negate()),u.horizon),one.sub(exp(d.mul(d).mul(u.haze).mul(u.haze).mul(-.9)))))
    return vec4(col,1)
  })()

  const material=new MeshBasicNodeMaterial()
  material.name='Sea'
  material.fog=false
  material.colorNode=look3
  material.maskNode=keep
  // Bound triangle size at grazing angles. Clipping two 20 km triangles
  // through the eye loses enough depth precision to drown low skerries.
  const water=new Mesh(new PlaneGeometry(20000,20000,56,56),material)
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
  return {water,clearSea,mirrorClip,follow}
}
