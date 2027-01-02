import {initialLevel} from '../levels.js'
import {houseView,vehicleView} from './fronts.js'
import {LinearMipmapLinearFilter,type RenderTarget,type Texture} from 'three'
import type {Node,UniformNode,TextureNode,VarNode} from 'three/webgpu'
import {If,cameraPosition,cameraViewMatrix,cameraWorldMatrix,clamp,diffuseColor,distance,dot,exp,float,floor,fract,length,log2,luminance,max,min,mix,normalView,normalViewGeometry,normalize,positionWorld,pow,
  reflect,select,sin,smoothstep,step,texture,vec2,vec3,vec4} from 'three/tsl'
import {four,colour,matrix,number,triple,unevenness} from '../gpu/nodes.js'
import {mirroredSky} from '../gpu/lit.js'
import {underLamps} from '../gpu/lamplight.js'
import {rimmed} from '../sky.js'
import {deepened} from '../soak.js'
import {storm} from '../storm.js'
import {viewsShown} from './around.js'
import {closedMirror,openMirror,plainGrey,skyPoints} from './road-film.js'
import {wavesAt} from '../water/seen.js'
import {shivers} from '../stir/tremor.js'
import {streakAt} from './streaks.js'
import {glassMirror,groundMirrors,nearMirrors,paintMirror} from './trace.js'
import {lightMap,passes,pictureNode,scenePicture} from '../gpu/passes.js'
import type {SkyUniforms} from '../weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1)

/** A picture of the street from behind a mirror. Only the eye it was made for,
 * `viewer`, sees it. Pictures from other places show the sky instead. */
export interface Probe {target:RenderTarget;image:TextureNode;clip:ReturnType<typeof matrix>;viewer:ReturnType<typeof triple>;live:ReturnType<typeof number>}
const probe=():Probe=>{
  const target=scenePicture(1,1,{generateMipmaps:true,minFilter:LinearMipmapLinearFilter}),image=pictureNode(target.texture)
  image.mergeable=false
  return {target,image,clip:matrix(),viewer:triple(),live:number()}
}
// Ground and vehicles each have one shader for all their materials, so these
// belong to the page and not to a stage.
export const street=probe(),pane=probe(),hall=probe()
/** For the ground, which has no room for another picture. On Ultra `street` holds the sheet of all mirrors. */
const groundMirror=groundMirrors(street.image),nearMirror=nearMirrors(street.image)
/** The light over a place on the ground, as rough wet things show it. */
export const groundStreak=(way:V3,tall:F,above?:F)=>streakAt(street.image,positionWorld.add(vec3(0,.02,0)),way,tall,above)
/** Radians above the eye at which a road by day looks for the houses. A house is as far off there as at its foot, and the road is not in the way. */
const OVER=.12
/** Light for a rough wet stone that gives back `share` of it. A lamp or a window stays below white on stone, so its colour shows up to its middle. */
const tempered=(light:V3,share:F)=>light.div(max(light.r,max(light.g,light.b)).mul(share).div(.6).add(1))
/** Horizontal normal, plane constant and a flag for shop rather than tram glass. */
export const shopPlane=four()
/** Which way the panes of the nearest vehicle face, and the sky they show. */
export const windowSun=number()
/** The map of what the sun reaches in the street, for its light in a cab. */
export const streetSun={map:pictureNode(lightMap({}).depthTexture),clip:matrix(),known:number(),
  /** Goes up when the map is another one. Steady materials that read it must watch this. */
  edition:{value:0}}
streetSun.map.mergeable=false
/** Whether the sun reaches a place in the world. Ask for one outside the vehicle, as its own roof throws a shadow too. */
export const sunReaches=(world:V3)=>{
  const at=streetSun.clip.mul(vec4(world,1)).xyz.toVar(),edge=min(at,at.oneMinus()).toVar()
  return mix(1,passes(streetSun.map,at),streetSun.known.mul(step(0,min(edge.x,min(edge.y,edge.z)))))
}
/** The light that comes in through a pane by day: that of the low sky, and all of a closed one, which is dim low down and bright above. */
export const skyIn=colour()
/** How far a closed sky over bare ground makes the eye open for the street, from 0 to 1. A cab around that eye stays as dark as it was. */
export const wideEye=number()
export const mirrorNormal=triple(1),tones={horizon:colour(),skyMid:colour(),skyTop:colour(),sunside:colour(),belt:colour(),rim:triple(0,3,5),sunDir:triple(0,1,0)}

type Tones=Record<keyof typeof tones,V3|UniformNode<'vec3',unknown>>
export const skyAt=(sky:Tones,ray:V3)=>
  rimmed(sky as Record<keyof Tones,V3>,ray,mix(mix(sky.horizon,sky.skyMid,smoothstep(-.05,.32,ray.y)),sky.skyTop,smoothstep(.22,.96,ray.y)) as V3)
/** The same with the clouds of the moment, for panes and wet ground. */
export const skySeen=(u:SkyUniforms,ray:V3)=>u.mirrored.value?.(ray)??skyAt(tones,ray)
const watched=({viewer}:Probe)=>distance(viewer,cameraPosition).lessThan(.01)

/** What a probe shows at a point of the world. Its outer edge fades into the
 * fallback instead of smearing its last pixels. */
export function seenIn(from:Probe,fallback:V3,point:V3,warp:V2|undefined,blur:F){
  const out=fallback.toVar()
  If(from.live.greaterThan(.001).and(watched(from)),()=>{
    const projected=from.clip.mul(vec4(point,1)).toVar()
    const uv=projected.xy.div(max(.01,projected.w)).mul(.5).add(.5).add(warp??vec2(0)).toVar(),edge=min(uv,one.sub(uv))
    const valid=smoothstep(0,from===street?.015:.085,min(edge.x,edge.y)).mul(step(.02,projected.w))
    const at=clamp(vec2(uv.x,one.sub(uv.y)),vec2(0),vec2(1))
    // Main clipped these pictures at white, and lamps would sparkle without it.
    const image=min((from.image.sample(at) as unknown as TextureNode).level(blur) as unknown as Node<'vec4'>,from===hall?5:1).rgb
    out.assign(mix(fallback,image,valid.mul(from.live)))
  })
  return out
}

/** Metres from the eye over which the mirror in wet paving ends. Beyond it a wet street can only guess, and it guesses the sky: between two houses it
 * turned white where it could mirror nothing but their walls. A road seen that flat is a few rows of the picture, so it may go on to where the
 * haze has it. */
const MIRRORS=(end:0|1)=>initialLevel.compact?[46,96][end]:[220,400][end]
const within=(share:F,reach:F)=>share.mul(one.sub(smoothstep(MIRRORS(0),MIRRORS(1),reach))).mul(step(distance(street.viewer,cameraPosition),.01))
/** 1 where wet paving has the street in it, however wet it is, and 0 where it can only guess or where snow lies. */
export const mirrored=(snow:F,reach:F)=>within(one.sub(snow),reach)
/** Share of a place that the live street reflection covers. */
export const soaked=({rain,snow}:Record<'rain'|'snow',F>,reach:F)=>
  within(smoothstep(0,.35,rain).mul(one.sub(snow)),reach)

/** What the wet film needs to know of the paving below. */
export interface Wet {
  p:V2;world:V3
  /** How much of `p` one pixel covers. Take it before any branch. */
  metre:V2
  /** Towards the eye. */
  view:V3
  /** Smooth normal of the ground, from `slopeOf`. */
  up:V3
  moisture:F;patina:F;speck:F;scatter:F
  /** Fine grain, and the brightness and joint of this stone. */
  grain:F;tone:F;recess:F;near:F
  /** Submerged fraction and remaining slope of scanned paving. */
  flood?:F;lean?:V2
  /** How much of its water this place still holds. A street that dries as a whole goes by the rain. */
  held?:F
  /** Whether the paving is split stone. */
  setts?:F
  /** The water that stands there: metres deep, how it leans east and south, and how much of the place it has to say. And how it foams. */
  water?:Node<'vec4'>;foam?:F
  /** How much wheels have polished a carriageway here, and below zero where none drive. */
  worn?:F
  /** How far the rain closes over the stones of asphalt, from `closedFilm`. */
  closed?:F
}
/** Metres to what a wet street shows. On level ground at the height of the mirror any distance gives the same picture. */
const AWAY=14

/** Polished crowns reflect the same street as the water either side of them. */
export function steelReflection(ray:V3){
  const sky=skyAt(tones,ray)
  const mirror=seenIn(street,sky,positionWorld.add(ray.mul(AWAY)),undefined,float(.7)).toVar()
  // Wheels scratch the steel along its length, so a lamp ahead draws a line on it and never a picture.
  const share=street.live.mul(.86).toVar()
  if(!initialLevel.compact)If(viewsShown.greaterThan(0),()=>{
    If(share.greaterThan(0),()=>{mirror.assign(groundStreak(ray,float(.3)).min(.5))})
    // On a dry street only the steel shines. Between the houses it shows the houses, and the sky where there is sky. Worn steel gives
    // back little more than half of it. At night no lamp may burn it out.
    .Else(()=>{mirror.assign(paintMirror(positionWorld,ray,float(.3)).min(sky.mul(2.5).max(.5)).mul(.55));share.assign(1)})
  })
  return mix(sky,mirror,share)
}

/** What is left of the light of stone below a film by day. Close by, where the film shows only dark houses, asphalt with half of it was black. */
const DAMP=.8
/** What water does to the hue of the ground. It goes by the colour of the stone alone. When the lit colour was multiplied by itself, the colour of a
 * lamp and of the low sun was deepened with it, and setts glowed orange. */
const deeper=()=>{const wet=deepened(diffuseColor.rgb,1).div(diffuseColor.rgb.max(.004)).toVar();return wet.div(luminance(wet).max(.01))}
/** What a film of rain on raised stone shows, and its share of all light there. `still` is 1 where water stands level: a mirror. Elsewhere the
 * grain of the stone comes through the film, and leaves only long lines of light. `up` is how that stone faces in the world. */
export function filmReflection(up:V3,still:F):{image:V3;share:F}{
  const eye=normalize(positionWorld.sub(cameraPosition)).toVar(),face=normalize(mix(up,vec3(0,1,0),still)).toVar(),turned=reflect(eye,face).toVar()
  turned.y.assign(max(turned.y,.012))
  // Water gives back a fiftieth of what falls straight on it, and nearly all along the ground. Of rough stone some part always leans to the eye.
  const away=one.sub(clamp(dot(eye,face).negate(),0,1)),share=pow(away,mix(3.6,5,still)).mul(mix(.62,.95,still)).add(mix(.045,.025,still)).toVar()
  const ray=normalize(turned).toVar(),image=vec3(0).toVar()
  If(viewsShown.greaterThan(0),()=>{
    If(still.greaterThan(.01),()=>{image.assign(groundMirror(positionWorld.add(vec3(0,.02,0)),ray,float(.006)).min(6))})
    If(still.lessThan(.99),()=>{image.assign(mix(tempered(groundStreak(ray,float(.42)).toVar(),share),image,still))})
  }).Else(()=>{image.assign(seenIn(street,skyAt(tones,ray).mul(mirroredSky),positionWorld.add(ray.mul(AWAY)),undefined,mix(3.4,.8,still)))})
  return {image:image.mul(vec3(.87,.95,1)),share}
}

/** Paint follows the water surface over the adjacent pavement. The white
 * beads scatter the reflected light more widely than a flooded joint. */
export function wetMarking(lean:V2,wear:F){
  const view=normalize(positionWorld.sub(cameraPosition)).toVar()
  const ray=reflect(view,vec3(0,1,0)).toVar()
  const slope=cameraViewMatrix.mul(vec4(lean.x,0,lean.y,0)).xy
  const warp=slope.mul(vec2(.045,.15)).add(vec2(.01,.078).mul(wear.sub(.5)))
  const point=positionWorld.add(ray.mul(AWAY)).toVar()
  const image=seenIn(street,vec3(0),point,warp,wear.mul(-1.6).add(2)).toVar()
  const halo=seenIn(street,image,point,warp.add(vec2(0,.044)),float(3.2)).toVar()
  if(!initialLevel.compact)If(viewsShown.greaterThan(0),()=>{
    const way=reflect(view,normalize(vec3(lean.x.mul(.25),1,lean.y.mul(.25)))).toVar()
    way.y.assign(max(way.y,.012))
    image.assign(groundMirror(positionWorld.add(vec3(0,.02,0)),normalize(way),float(.03)))
    halo.assign(tempered(groundStreak(normalize(way),float(.3)).toVar(),one))
  })
  const lit=smoothstep(.1,.55,max(image.r,max(image.g,image.b)))
  const along=one.sub(clamp(ray.y,0,1)),shine=wear.mul(.54).add(.23).add(pow(along,3).mul(.22)).toVar()
  // The sky is brighter than any paint, by day and at dusk. A wet line mirrors no more of it than the stone beside it.
  const old=initialLevel.passes===3
  if(old)shine.assign(mix(pow(along,5).mul(.7).add(.03),pow(along,3).mul(.5).add(.1),smoothstep(0,.3,underLamps.wet)))
  return image.add(max(halo.sub(image),vec3(0)).mul(.65)).mul(shine).mul(lit.mul(underLamps.wet).mul(old?.6:2.35).add(1))
}
/** Which way the ground faces in the world. Take it before any branch. Walls count as level, and so does everything below High. */
export function slopeOf({high}:SkyUniforms):V3{
  const up=vec3(0,1,0).toVar()
  If(high.greaterThan(0),()=>{
    const face=normalize(cameraWorldMatrix.mul(vec4(normalViewGeometry,0)).xyz)
    up.assign(select(face.y.greaterThan(.6),face,vec3(0,1,0)))
  })
  return up
}
/** Drops that burst on the stone: a thin sheet that opens for a few hundredths of a second, uneven and half transparent, with a few beads
 * that fly on. Most drops are too small to have a shape. Each splash stands upright, so the ground behind it, seen from the eye, shows it.
 * That needs no height and no geometry. */
function crowns(grains:TextureNode,p:V2,view:V3,time:F,footprint:F){
  const away=view.xz.negate().div(max(.001,length(view.xz))).toVar(),rise=view.y.div(max(.05,length(view.xz))).toVar(),sum=float(0).toVar()
  for(const [scale,rate,shift] of [[3.7,2.3,.19],[5.3,2.9,.61]] as const){
    // The crown of a drop shows on the ground up to 9 cm / rise behind it, which is about one square further.
    for(const back of [0,1]){
      const cell=floor(p.mul(scale).sub(away.mul(back*.7))).toVar(),own=grains.sample(cell.add(.5).div(256).add(shift)).level(float(0)) as unknown as Node<'vec4'>
      const clock=time.mul(rate).add(own.b.mul(7.3)).toVar(),turn=floor(clock),age=fract(clock).mul(4.5).toVar()
      // Most of the time no drop falls here.
      If(age.lessThan(1),()=>{
        // Another place, size and outline for every drop.
        const pick=fract(vec4(own.rg.mul(vec2(3.7,5.3)),own.ga.mul(vec2(7.1,6.7))).add(turn.mul(vec4(.618,.414,.732,.236)))).toVar()
        const off=p.sub(cell.add(pick.xy.mul(.5).add(.25)).div(scale)).toVar(),far=dot(off,away),side=off.x.mul(away.y).sub(off.y.mul(away.x)).toVar(),high=far.mul(rise).toVar()
        const size=pick.w.pow2().mul(.02).add(.006).toVar(),open=size.mul(age.sqrt().mul(.9).add(.3)).toVar(),tall=size.mul(age.mul(age.oneMinus()).mul(4)).mul(pick.z.add(.5)).toVar()
        const blur=footprint.mul(.7).add(.0012),turned=side.div(open.max(.001)).toVar()
        const torn=sin(turned.mul(pick.z.mul(4).add(2)).add(pick.x.mul(40))).mul(.3).add(sin(turned.mul(pick.w.mul(6).add(7)).add(pick.y.mul(40))).mul(.22)).add(.62)
        const wall=smoothstep(blur.negate(),blur,tall.mul(torn).sub(high)).mul(smoothstep(-.004,0,high)).mul(smoothstep(open.add(blur),open.sub(blur),side.abs()))
        // The sheet is seen edge-on at its two sides and at the rim.
        const sheet=turned.pow2().mul(.7).add(smoothstep(0,1,high.div(tall.max(.001))).mul(.5)).add(.12)
        const bead=(x:F,y:F)=>one.sub(smoothstep(.0006,blur.add(.0014),length(vec2(side.sub(x),high.sub(y)))))
        const thrown=age.mul(age.mul(-1.2).add(1.5)).mul(size).mul(2.4),beads=bead(open.mul(pick.x.add(1)),thrown).add(bead(open.mul(pick.y.add(.7)).negate(),thrown.mul(pick.z)))
        // The ring it leaves on the water, wider than the crown.
        const ring=one.sub(smoothstep(0,blur.add(.0012),length(off).sub(size.mul(age.sqrt().mul(1.9).add(.2))).abs()))
        // A drop thinner than a pixel is only a flicker.
        sum.addAssign(wall.mul(sheet).add(beads.mul(.8)).add(ring.mul(.3)).mul(age.oneMinus()).mul(smoothstep(0,footprint.mul(2.5),size)))
      })
    }
  }
  return min(sum,1)
}

function mirroredFilm(u:SkyUniforms,noise:Texture,dry:V3,{p,metre,world,view,up,moisture,patina,speck,scatter,grain,tone,recess,near,flood=float(0),lean,held=u.rain}:Wet){
  const grains=texture(noise),at=(uv:V2,lod:F)=>grains.sample(uv.div(256)).level(lod) as unknown as Node<'vec4'>
  const {high,night,rain,falling}=u,{live}=street,footprint=max(metre.x,metre.y).toVar()
  const ray=reflect(view.negate(),up).toVar(),shown=world.add(ray.mul(AWAY)).toVar()
  const road=step(.5,moisture).toVar(),tile=mix(.5,tone,near).toVar(),joint=recess.mul(near).mul(one.sub(flood))
  // Flood shallow depressions first. Anisotropic breakup at the lip
  // gives long pools smaller islands of exposed aggregate.
  const lod=max(0,log2(max(.001,footprint.mul(8.7)))).toVar()
  const fleck=at(p.mul(vec2(4.2,8.7)).add(patina.mul(.43)),lod).gb.sub(.5).toVar()
  const cut=vec2(p.x.mul(.91).add(p.y.mul(.415)),p.y.mul(.91).sub(p.x.mul(.415)))
  const basin=patina.mul(.39).add(scatter.mul(.17)).add(speck.mul(.18)).add(fleck.x.mul(.11))
    .add(at(cut.mul(vec2(.78,2.1)).add(speck.mul(.21)),lod).a.mul(.26)).sub(one.sub(held).mul(.42)).toVar()
  const pool=max(flood,smoothstep(.51,.68,basin).mul(mix(.46,.79,road))).toVar()
  const film=max(flood,smoothstep(.28,.72,basin.add(tile.sub(.5).mul(.12)))).toVar()
  const grit=clamp(float(.82).sub(pool.mul(.71)).add(float(.5).sub(tile).mul(.25)),.06,1).toVar()
  const grazing=pow(one.sub(clamp(ray.y,0,1)),3).toVar()
  const warp=fleck.mul(vec2(.012,.087)).mul(grit).toVar()
  if(lean){
    const slope=cameraViewMatrix.mul(vec4(lean.x,0,lean.y,0)).xy
    warp.addAssign(slope.mul(vec2(.042,.09)).mul(grit))
  }
  warp.y.addAssign(tile.sub(.5).mul(.021).mul(near))
  if(!initialLevel.compact)warp.addAssign(ripples(u,at,p,pool,footprint))
  // Without a picture of the street, the wet air lit by the lamps stands in.
  const plain=()=>seenIn(street,skySeen(u,ray).mul(mirroredSky).mul(mix(night.mul(.5).add(.61),.61,live)),shown,warp,grit.mul(mix(1.45,3.25,high)))
  const sharp=plain(),env=initialLevel.compact?sharp:sharp.toVar()
  if(!initialLevel.compact){
    // Rough wet cobbles spread a window down the reflection. The wider
    // lobe uses the same guarded mirror and mips as the sharp centre.
    If(high.greaterThan(0).and(live.greaterThan(0)),()=>{
      const spread=grit.mul(.033).add(grazing.mul(.015)).add(.007)
      const halo=seenIn(street,env,shown,warp.add(vec2(fleck.x.mul(.018).mul(grit),spread)),grit.mul(2).add(2.4))
      env.assign(mix(env,halo,high.mul(grit.mul(.32).add(night.mul(.09)).add(.08))))
      env.addAssign(max(halo.sub(env),vec3(0)).mul(high).mul(night).mul(film.mul(.47).add(.53)))
    })
  }
  const shine=mix(.132,.156,road).add(grazing.mul(.21)).add(pool.mul(.36)).toVar()
  shine.mulAssign(mix(.18,.95,film).mul(one.sub(joint.mul(.84))).mul(mix(tile.mul(.72).add(.64),1,road)))
  shine.mulAssign(high.mul(live).mul(night.mul(.22).add(.11)).mul(film).add(1))
  // Small mirrors already spread a window across several pixels.
  // Keep the coloured light in the wet patches between lamp streaks.
  shine.mulAssign(mix(night.mul(.5).add(1),1,live))
  shine.addAssign(road.mul(film).mul(live).mul(one.sub(high)).mul(.18))
  let glitter:F=smoothstep(.78,.96,grain).mul(film).mul(one.sub(pool))
  // After the rain the sky is far brighter than the street. Seen from above, water then shows the dark stone below it.
  if(initialLevel.compact)shine.mulAssign(mix(1,grazing.mul(.85).add(.24).min(1),one.sub(falling).mul(one.sub(night))))
  else{
    // By day the angle decides. Still water is a mirror towards the horizon only. The round top of a stone leans every way and shares a
    // broken part of that shine, and the joint between two stones is the darkest place.
    const level=one.sub(clamp(ray.y,0,1)),tilt=lean?dot(lean,view.xz).mul(-.8).mul(one.sub(pool)):0
    const top=clamp(level.add(tilt),0,1).pow3().mul(.42).add(.035).mul(mix(.4,1,film)).mul(tile.mul(.6).add(.7))
    const bright=mix(top,level.pow(5).mul(.98).add(.02),pool).mul(one.sub(recess.mul(near).mul(.9)))
    shine.assign(mix(bright,shine,night))
    glitter=glitter.mul(night.mul(.7).add(.3))
  }
  const wet=mix(dry.mul(mix(.94,.56,film)).mul(one.sub(flood.mul(.12))),env.mul(vec3(.87,.95,1)),min(shine,.94)).toVar()
  // The sun reappears before the puddles dry. A broad reflection on
  // rough stone closes to a small bright core in still water.
  const clearing=film.mul(one.sub(falling)).mul(u.sunBright).mul(mirroredSky)
  const alignment=max(0,dot(ray,u.sunDir))
  const glint=smoothstep(.952,1,alignment).pow2().mul(.48).add(smoothstep(.997,1,alignment).mul(pool).mul(2.4))
  wet.addAssign(u.sunlight.mul(glint).mul(clearing).mul(one.sub(joint)))
  // The old lamp pass brightened mirrored windows along with the ground.
  wet.addAssign(env.mul(smoothstep(.1,.55,max(env.r,max(env.g,env.b)))).mul(shine).mul(underLamps.wet).mul(2.35))
  if(!initialLevel.compact)bursts(u,grains,wet,dry,env,p,view,footprint)
  // Only glint where the reflected sky or a window carries light.
  return wet.add(env.mul(glitter).mul(grazing.mul(.33).add(.22)))
}
/** Rings that refract the sky only where water collects. The cell, time offset and centre are world-locked.
 * The 192-pixel phone mirror cannot resolve the ring or a second lobe. */
function ripples({falling,t}:SkyUniforms,at:(uv:V2,lod:F)=>Node<'vec4'>,p:V2,pool:F,footprint:F){
  const out=vec2(0).toVar()
  If(falling.greaterThan(0).and(pool.greaterThan(.01)).and(footprint.lessThan(.06)),()=>{
    const pos=p.mul(1.63).toVar(),seed=at(floor(pos).add(.5),float(0)).rgb.toVar()
    const offset=fract(pos).sub(.5).sub(seed.xy.sub(.5).mul(.43)).toVar(),age=fract(t.mul(1.6).add(seed.z)).toVar()
    const delta=length(offset).sub(age.mul(.28)).toVar()
    const ring=exp(delta.mul(delta).mul(-1700)).mul(one.sub(age)).mul(smoothstep(0,.11,age))
    out.assign(offset.mul(ring).mul(pool).mul(.17).mul(one.sub(smoothstep(.012,.06,footprint))))
  })
  return out
}
/** Broken water throws the light of the place back in all directions. */
const bursts=({falling,high,t}:SkyUniforms,grains:TextureNode,wet:VarNode<'vec3',V3>,dry:V3,env:V3,p:V2,view:V3,footprint:F)=>
  If(falling.greaterThan(0).and(high.greaterThan(0)).and(footprint.lessThan(.026)),()=>{
    const burst=crowns(grains,p,view,t,footprint).mul(falling).mul(one.sub(smoothstep(.005,.011,footprint))).toVar()
    // Under a wall of water the ground is white with them.
    if(initialLevel.deep)If(storm.pour.greaterThan(0),()=>{
      for(const [size,off] of [[.81,19.1],[.46,7.3]] as const)burst.addAssign(crowns(grains,p.mul(size).add(off),view,t.mul(1.13).add(off),footprint.mul(size)).mul(storm.pour).mul(one.sub(smoothstep(.012,.026,footprint))))
    })
    wet.assign(mix(wet,dry.mul(3.1).add(env.mul(.5)).add(skyAt(tones,vec3(0,1,0)).mul(.18)),burst.min(1).mul(storm.pour.mul(.25).add(.6))))
  })
/** Where water stands: 0 at its edge. `low` is how much lower the ground lies there. */
export const standing=({patina,scatter,speck}:Pick<Wet,'patina'|'scatter'|'speck'>,low:F|number=0)=>patina.mul(.62).add(scatter.mul(.25)).add(speck.mul(.06)).add(low).sub(.63)
/** Where rain stands on bare earth: above zero in a puddle. `patina` is noise at .293 texels to the metre, and `hollow` at `HOLLOW`. */
export const HOLLOW=.9
export const earthPool=(patina:F,hollow:F)=>patina.mul(.38).add(hollow.mul(.62)).sub(.6)
/** How soon the light of a lamp in wet stone stops growing. With 2 a lamp was hardly brighter there than the wall beside it, and the road plain brown. */
const LAMPS=.9
/** Wet paving where the true mirror shows. Water fills the grain of a stone, so only its round shape leans the light, and one soft line lies on
 * its top. What is smaller than a pixel makes that line longer. It never moves it, or the street would sparkle. Sharp mirrors are for puddles. */
function trueFilm(u:SkyUniforms,noise:Texture,dry:V3,wetness:Wet){
  const {p,metre,world,view,up,moisture,patina,recess,near,flood,lean,worn,setts,closed=float(0),held=u.rain}=wetness,{night,falling,rain}=u,grains=texture(noise)
  const turned=lean?unevenness(lean).toVar():float(0)
  // A wet stone gives back the colours of windows, lit trams and the sky. While it pours, the water lies thicker than the grain of the stone,
  // on sawn slabs first and in heavy rain on the crowns of setts too. By day the sky would only make it pale.
  const slab=smoothstep(.24,.27,moisture).oneMinus().toVar(),dark=night.mul(.7).add(.3).toVar()
  const damp=smoothstep(.3,.55,rain).toVar(),pour=falling.mul(smoothstep(mix(.6,.3,slab),mix(1,.7,slab),rain)).toVar()
  const footprint=max(metre.x,metre.y).toVar(),away=smoothstep(.015,.09,footprint).toVar()
  // Drops keep the water moving, and most where it is shallow. So in rain a puddle has a wide soft edge.
  const tossed=falling.mul(rain).toVar()
  const pool=(flood??smoothstep(0,storm.pour.mul(.3).add(tossed.mul(.08)).add(.04),standing(wetness,storm.pour.mul(.6)))).toVar(),film=max(pool,smoothstep(.2,.7,held.add(patina.sub(.5).mul(.3)))).toVar()
  // Asphalt is thousands of small stones, and its film lies between them. It never is a mirror of its own, as the top of a sett is.
  const rough=setts?setts.oneMinus().mul(slab.oneMinus()).toVar():float(0)
  // By day the closed film of a wheel path shows a house as a long clear stripe, and the open stones beside it leave only a glow of it.
  const day=rough.mul(night.oneMinus()).toVar(),points=float(0).toVar()
  const {toss,stream,known}=moving(u,grains,wetness,pool,film,footprint)
  // Where its waves are known, the mirror breaks on them and on nothing else.
  tossed.mulAssign(known.oneMinus())
  // Close by, one sees the drops break the mirror. Further off they are smaller than a pixel, and it spreads like that of the stones, only less.
  // A sharp one there showed the gap between two houses as a pale block with straight edges.
  const still=pool.mul(smoothstep(0,.3,tossed).mul(mix(.6,1,smoothstep(.008,.04,footprint))).oneMinus()).toVar()
  toss.mulAssign(rough.mul(pool.oneMinus()).oneMinus())
  const joint=recess.mul(near).mul(one.sub(pool)).toVar()
  const level=reflect(view.negate(),normalize(up.add(vec3(toss.x,0,toss.y)))).toVar()
  level.y.assign(max(level.y,.012))
  // The water on a road is never quite flat, and by night the outline of a lit crown or a sign comes back soft and broken.
  const sway=grains.sample(p.mul(8.7).div(256)).level(float(0)).xy.sub(.5).mul(underLamps.wet).mul(smoothstep(.04,.2,footprint).oneMinus()).mul(.06)
  const tilt=(lean??vec2(0)).mul(away.mul(.9).oneMinus()).mul(mix(.65,.5,damp)).add(toss.mul(.6)).add(sway),facet=normalize(up.add(vec3(tilt.x,0,tilt.y))).toVar(),way=reflect(view.negate(),facet).toVar()
  // The side that falls away from the eye shows only the next stone.
  const free=mix(.15,1,smoothstep(-.1,.12,way.y)).toVar(),env=vec3(0).toVar()
  way.y.assign(max(way.y,.012))
  If(still.lessThan(1),()=>{
    const tall=away.mul(away).mul(mix(.25,.025,damp)).mul(one.sub(day.mul(closed).mul(.75))).add(mix(.05,.008,damp)).sub(pour.mul(.004)).add(rough.mul(mix(.035,mix(.05,.006,closed),night.oneMinus()))).add(turned.mul(.4)).sqrt().mul(pool.mul(.4).oneMinus()).toVar()
    // No light comes out of the road itself. Seen flat, the lower half of what a rough place gathers would, so its stones turn to what stands higher:
    // the walls and the sky. Half of a far road's own grey in its mirror hid all that differs in it.
    env.assign(groundStreak(normalize(vec3(way.x,mix(way.y,way.y.mul(way.y).add(tall.mul(tall).mul(.25)).sqrt(),day),way.z)),tall,mix(-1.5,OVER,day)))
  })
  If(still.greaterThan(0),()=>{env.assign(mix(env,groundMirror(world.add(vec3(0,.02,0)),normalize(level),mix(.06,tossed.mul(.022).add(.005),pool)).min(1.3),still))})
  // Without drops a puddle is a plain mirror: houses and sky stand in it upside down, and no lamp is drawn out.
  const close=vec4(0).toVar(),mirror=env.toVar(),calm=still.mul(tossed.oneMinus()).toVar()
  // A lamp or a lit window is many times as bright as white. It runs out long and softly, is white only near its lamp, and breaks up on the
  // ripples as long as an arm that the rain keeps on the water, also where a wheel would have to be near to see smaller ones.
  If(underLamps.wet.greaterThan(.01).and(calm.lessThan(.99)),()=>{
    const bright=(light:V3)=>max(light.r,max(light.g,light.b))
    env.assign(env.mul(.75).add(groundStreak(normalize(way),float(.55)).mul(.6)))
    const at=(k:F)=>grains.sample(p.mul(2.3).add(k.mul(vec2(.37,.71))).div(256)).level(float(0)).r.mul(.55).add(grains.sample(p.mul(5.7).add(k.mul(vec2(.53,.19))).div(256)).level(float(0)).g.mul(.45))
    const beat=u.t.mul(2.5),turn=floor(beat).toVar(),wave=mix(mix(at(turn),at(turn.add(1)),fract(beat)),.5,smoothstep(.15,.5,footprint)).toVar()
    const peak=bright(env).toVar(),over=max(peak.sub(.25),0).toVar(),less=over.div(over.mul(LAMPS).add(1)).add(min(peak,.25)).div(max(peak,.001))
    env.mulAssign(mix(1,less.mul(mix(1,smoothstep(.3,.7,wave).mul(.7).add(.42),smoothstep(.2,.8,peak))),night))
    env.assign(mix(env,mirror,calm))
    // Skip the 16-tap screen-space vehicle raymarch where its blend weight on line below is zero or beyond visible range.
    If(night.greaterThan(.01).and(film.greaterThan(.01)).and(view.y.lessThan(.45)).and(distance(world,cameraPosition).lessThan(90)),()=>{
      close.assign(nearMirror(world.add(vec3(0,.02,0)),normalize(way),float(.02)))
    })
  })
  // Water gives back a fiftieth of what falls straight on it, and nearly all along the ground. From the upright side of a kerb it runs off,
  // so there it never lies thick enough to be a mirror.
  const thick=dark.mul(smoothstep(.35,.75,facet.y)).toVar()
  const edge=one.sub(clamp(dot(view,facet),0,1)),stone=pow(edge,mix(4.6,3.9,away).sub(damp.mul(3).add(pour).mul(thick)).max(.6)).mul(.8).add(.02).add(damp.mul(.16).add(pour.mul(.12)).mul(thick)).mul(free).mul(one.sub(joint.mul(.92))).mul(film).toVar()
  // Along the ground a slab is not one mirror: its film breaks over every grain, so by day it gives back half of a grey sky and not all of it. Wet
  // paving under dark houses lay there as white as snow.
  if(initialLevel.passes===3)stone.mulAssign(mix(1,mix(.84,.6,slab),smoothstep(.72,.96,edge).mul(night.oneMinus())))
  // So wet asphalt is nearly black from above. Along the ground the tops of its stones show the sky and the trees, each for itself.
  if(setts)If(rough.greaterThan(.01),()=>{
    // Each size of grain goes over into its own mean before a pixel is as wide, or the smaller copies of the noise lie on the road as pale patches.
    const grain=(size:number)=>grains.sample(p.mul(size/256).add(size*.0137)) as unknown as Node<'vec4'>
    const grit=(size:number,channel:'r'|'g'|'b',from:number,to:number)=>mix(grain(size)[channel],.5,smoothstep(from,to,footprint))
    const tops=grit(230,'r',.0018,.0055).mul(.6).add(grit(97,'g',.004,.011).mul(.4)),worn=grit(1.7,'b',.2,.6).mul(.3).add(.85)
    const broken=pow(edge,4.6).mul(.62).add(.012).mul(smoothstep(.3,.8,tops).mul(1.15).add(.25)).mul(worn).toVar()
    // By day the stones that stand out each mirror a point of the sky. Between them the mirror is dull, and only a closed film gives back what plain water does.
    If(day.greaterThan(.01),()=>{
      const flat=view.xz.div(length(view.xz).max(.01)).toVar(),long=length(metre).toVar(),top=float(1).toVar()
      If(long.lessThan(.2),()=>{top.assign(skyPoints((stones,aside,on)=>(grains.sample(p.add(flat.mul(on)).mul(stones.div(256)).add(aside)).level(float(0)) as unknown as Node<'vec4'>).r,long.mul(view.y),long))})
      points.assign(top.mul(closed.oneMinus()).mul(pool.oneMinus()).mul(film).mul(day))
      const open=openMirror(edge).mul(top.mul(.2).add(.8)).mul(worn)
      broken.assign(mix(broken,mix(open,closedMirror(edge),closed),night.oneMinus()))
    })
    stone.assign(mix(stone,broken.mul(free).mul(film),rough.mul(night.mul(.6).oneMinus())))
  })
  // Looking down on a wet road at night one sees the road: chips stand out of the film, and between the smooth paths of the wheels it is broken.
  // Only along the ground does the water hide them.
  const down=smoothstep(.1,.34,view.y).mul(night).mul(slab.oneMinus()).toVar()
  If(down.greaterThan(.01),()=>{
    // The chips in asphalt are small. A sett keeps its shine in patches as large as a coin.
    const chip=(asphalt:number,sett:number)=>grains.sample(p.mul(setts?mix(asphalt,sett,setts).div(256):asphalt/256))
    const chips=smoothstep(.3,.72,chip(190,83).r.mul(.55).add(chip(97,31).g.mul(.45)))
    stone.mulAssign(mix(1,chips.mul(.9).add(.15),down.mul(.6)))
    if(worn)stone.mulAssign(mix(1,smoothstep(.04,.3,worn).mul(.9).add(.2),down.mul(.55).mul(step(0,worn))))
  })
  // As far as drops break its mirror, a puddle gives back as much as the wet stones, and lines of light run on through both.
  const flat=pow(one.sub(clamp(dot(view,up),0,1)),5).mul(.98).add(.02).toVar(),shine=mix(stone,flat,still).toVar()
  // Lamps graze the street, and part of their light stays on the water. Wet stone is dark in them too, but never black.
  // Water also takes the grey out of stone and leaves its colour.
  // By night little light comes out of it: in photographs wet asphalt between the lamps is nearly black. Below a lamp its colour still shows.
  // By night the mirror counts for more than water really gives back, so that lamps draw their lines. The stone below loses only the true share of its
  // light. When it lost as much as the mirror gained, paving that mirrored only the dark sky was black right under its lamp, and a red path was gone.
  const covered=mix(min(shine,.94),min(shine,flat),underLamps.wet)
  const grey=underLamps.wet.mul(film),rich=mix(mix(dry,dry.mul(deeper()),film.mul(grey.oneMinus())),vec3(luminance(dry)),grey.mul(.25)),wet=rich.mul(mix(.94,mix(DAMP,mix(.43,.75,underLamps.wet),night).sub(pour.mul(mix(.12,.05,underLamps.wet))).add(down.mul(.16)),film)).mul(one.sub(joint.mul(.35))).mul(one.sub(covered)).add(tempered(env,shine.mul(still.oneMinus())).mul(mix(vec3(.95,.95,1),vec3(1),day)).mul(min(shine,.94))).toVar()
  // What falls on the road there, without its paint. Grey asphalt stays grey in the rain: only red and green paths grow deeper. The points of the sky are as
  // bright as the light at that place, so there are none below a car.
  if(setts)If(day.greaterThan(.01),()=>{
    const paint=diffuseColor.rgb.max(.004).toVar(),light=dry.div(paint).toVar(),most=max(paint.r,max(paint.g,paint.b)),least=min(paint.r,min(paint.g,paint.b))
    const plain=smoothstep(.3,.55,most.sub(least).div(most)).oneMinus().mul(day).mul(film).mul(plainGrey(view.y))
    wet.addAssign(light.mul(luminance(paint)).mul(mix(1.1,DAMP,closed)).sub(rich.mul(DAMP)).mul(plain).mul(one.sub(covered)))
    wet.addAssign(light.mul(points).mul(.007).mul(one.sub(covered)))
  })
  const clearing=film.mul(one.sub(falling)).mul(u.sunBright).mul(mirroredSky)
  const glint=smoothstep(.93,1,dot(way,u.sunDir)).pow2().mul(.4).add(smoothstep(.997,1,dot(level,u.sunDir)).mul(pool).mul(2.4))
  wet.addAssign(u.sunlight.mul(glint).mul(clearing).mul(one.sub(joint)))
  wet.addAssign(env.mul(smoothstep(.1,.55,max(env.r,max(env.g,env.b)))).mul(shine).mul(underLamps.wet).mul(mix(.8,.1,still)))
  // A car stands on its own picture, in its own colours, over the long lines of the lamps.
  wet.assign(mix(wet,close.rgb.min(1.3).mul(.85),close.a.mul(calm.oneMinus()).mul(night).mul(film).mul(smoothstep(.05,.45,view.y).oneMinus())))
  // Broken water is pale: the threads by the kerb, and the haze of all the splashes over a street seen along the ground.
  const pale=skyAt(tones,vec3(0,1,0)).mul(.32).add(env.mul(.25)).toVar()
  wet.assign(mix(wet,pale,stream.mul(.5)))
  wet.assign(mix(wet,pale.mul(1.5),falling.mul(rain).mul(smoothstep(.03,.5,view.y).oneMinus()).mul(smoothstep(4,40,distance(world,cameraPosition))).mul(mix(.08,.05,day))))
  return wet
}
/** How the surface of the water leans, how white it is where it breaks, and how much of that is real and not guessed. */
function moving({falling,rain,t}:SkyUniforms,grains:TextureNode,{p,water,foam}:Wet,pool:ReturnType<F['toVar']>,film:ReturnType<F['toVar']>,footprint:F){
  const toss=vec2(0).toVar(),stream=float(0).toVar(),known=float(0).toVar(),near=smoothstep(.02,.1,footprint).oneMinus().toVar()
  const at=(q:V2)=>grains.sample(q.div(256)).level(float(0)) as unknown as Node<'vec4'>
  if(water&&foam)If(water.w.greaterThan(0),()=>{
    const waves=wavesAt(street.image,p).toVar()
    known.assign(waves.z.mul(water.w))
    toss.assign(clamp(water.yz,-.1,.1).add(waves.xy).mul(water.w).negate())
    // A tyre has pressed the film out of the grain, until rain fills it again.
    film.mulAssign(smoothstep(.0001,.00032,water.x).oneMinus().mul(falling).mul(water.w).mul(.55).oneMinus())
    stream.assign(smoothstep(.42,.8,at(p.mul(41)).x.mul(.5).add(at(p.mul(17)).y.mul(.5))).mul(foam).mul(.7))
  })
  // Drops that fall into it keep the water boiling, so what it shows is drawn out and broken.
  If(falling.mul(near).mul(film).mul(known.oneMinus()).greaterThan(.02),()=>{
    const beat=t.mul(7),turn=floor(beat).toVar(),stir=(k:F)=>at(p.mul(13).add(k.mul(vec2(.37,.71)))).xy.add(at(p.mul(31).add(k.mul(vec2(.53,.19)))).yz.mul(.6)).sub(.8)
    toss.addAssign(mix(stir(turn),stir(turn.add(1)),fract(beat)).mul(falling).mul(rain).mul(near).mul(known.oneMinus()).mul(.13))
  })
  // What stands beside the rails trembles before the tram is there, and the thin water on the paving a little less.
  if(initialLevel.passes===3)toss.addAssign(shivers(p,t,max(pool,film.mul(.6)),footprint,at))
  return {toss,stream,known}
}
/** What is left of the highlights of lamps and sun on every grain. The true mirror shows the lamps themselves, and among so many grains they would only sparkle. */
export const grainLight=(specular:V3)=>initialLevel.compact?specular:specular.mul(select(viewsShown.greaterThan(0),0,1))
/** Water on paving, for the light that already left it. */
export function wetPaving(u:SkyUniforms,noise:Texture,dry:V3,wetness:Wet){
  if(initialLevel.compact)return mirroredFilm(u,noise,dry,wetness)
  const out=vec3(0).toVar()
  If(viewsShown.greaterThan(0),()=>{out.assign(trueFilm(u,noise,dry,wetness))}).Else(()=>{out.assign(mirroredFilm(u,noise,dry,wetness))})
  return out
}

const dim=(ray:V3)=>mix(.35,1,smoothstep(-.29,.04,ray.y))
/** Street and sky in the glass of a vehicle. `ray` leaves the pane at `world`. */
export function glazing(ray:V3,world:V3){
  const planar=()=>{
    const sky=vehicleView(world,ray,skyAt(tones,ray),tones.sunDir).toVar()
    const face=cameraWorldMatrix.mul(vec4(normalView,0)).xyz
    const side=smoothstep(.72,.994,dot(mirrorNormal,face).abs()).mul(one.sub(shopPlane.w))
    // Sample the prefiltered mip level without world-space wobble so low-res
    // planar street reflections stay steady on moving tram windows.
    return mix(sky,seenIn(pane,sky,world.add(ray.mul(6)),undefined,float(1.35)),side).mul(dim(ray))
  }
  if(initialLevel.compact)return planar()
  const out=vec3(0).toVar()
  If(viewsShown.greaterThan(0),()=>{out.assign(glassMirror(world.add(ray.mul(.06)),ray))}).Else(()=>{out.assign(planar())})
  return out
}

/** Only panes in the chosen wall share its reflection. Across a corner
 * the reflected street gives way to the sky at the same hour. `warp` is how far the pane bends it, in parts of the picture. */
export function shopGlazing(ray:V3,world:V3,face:V3,warp?:V2){
  const sky=houseView(world,ray,skyAt(tones,ray),tones.sunDir).toVar()
  const offset=dot(shopPlane.xy,world.xz).add(shopPlane.z).abs()
  const onWall=shopPlane.w.mul(smoothstep(.992,.999,dot(face.xz,shopPlane.xy))).mul(one.sub(smoothstep(.15,.55,offset)))
  return mix(sky,seenIn(pane,sky,world,warp,float(.7)),onWall)
}
