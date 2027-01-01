import type {Node,NodeBuilder} from 'three/webgpu'
import {Fn,If,atan,cameraPosition,cameraWorldMatrix,clamp,diffuseColor,distance,dot,float,fwidth,length,luminance,max,mix,normalFlat,normalView,normalize,positionWorld,reflect,select,sin,smoothstep,step,vec3,vec4} from 'three/tsl'
import {mirroredSky,seen,type Shape} from '../gpu/lit.js'
import {underLamps} from '../gpu/lamplight.js'
import {Surroundings} from '../gpu/surroundings.js'
import {initialLevel} from '../levels.js'
import {houseView} from './fronts.js'
import {skyAt,tones} from './shaders.js'
import {viewsShown} from './around.js'
import {glassMirror,paintMirror} from './trace.js'

type F=Node<'float'>
type V3=Node<'vec3'>

const plainRoad=()=>tones.skyMid.mul(.17)
/** What a car stands among: the sky, a row of roofs, the walls below it and the road.
 * `soft` blurs the roofs. A flat pane close by would show them as one hard line. */
export function surroundings(ray:V3,soft:number,road:V3=plainRoad()){
  // Whole turns, so that the row closes behind the car. It slides along as the car moves.
  const turn=atan(ray.x,ray.z),slide=positionWorld.x.add(positionWorld.z).mul(.09)
  const roofs=sin(turn.mul(5).add(slide)).mul(.045).add(sin(turn.mul(13).sub(slide.mul(1.7))).mul(.022)).add(.2)
  const walls=mix(tones.horizon.mul(vec3(.25,.24,.235)),tones.horizon.mul(vec3(.47,.445,.42)),smoothstep(-.02,.16,ray.y))
  return mix(mix(road,walls,smoothstep(-.04-soft,-.04+soft,ray.y)),skyAt(tones,ray),smoothstep(-soft,soft,ray.y.sub(roofs)))
}

/** Metres from the eye within which polish shows the street itself: a likeness of it on High, and what truly stands there on Ultra. */
const NEAR=32,TRUE=75
const beyond=(metres:number)=>smoothstep(metres*.75,metres,distance(cameraPosition,positionWorld))
/** What polish truly shows along `ray`, spread over `wide` metres for each metre of the way, or `plain` where nobody would see it.
 * What stands in is made only there: painted houses cost as much as the mirror. `paint` is where the polish lies on paint and not on glass:
 * a coat is never flat enough for more than a soft picture. A phone has `plain` alone. */
export function truly(ray:V3,plain:()=>V3,share:F,wide:F=float(0),paint?:Node<'bool'>):V3{
  if(initialLevel.compact)return plain()
  const image=vec3(0).toVar(),far=select(viewsShown.greaterThan(0).and(share.greaterThan(.012)),beyond(TRUE),1).toVar()
  If(far.greaterThan(0),()=>{image.assign(plain())})
  If(far.lessThan(1),()=>{
    const from=positionWorld.add(ray.mul(.06)).toVar(),seen=vec3(0).toVar(),pane=()=>{seen.assign(glassMirror(from,ray,wide))}
    if(paint)If(paint,()=>{seen.assign(paintMirror(from,ray,wide,wide))}).Else(pane)
    else pane()
    image.assign(mix(seen,image,far))
  })
  return image
}
/** The light on the asphalt that a ray meets some metres on: bright in the sun, dark between the houses. */
const roadAhead=Fn(([ray]:[V3],{renderer}:NodeBuilder)=>{
  const plain=plainRoad(),around='surroundings' in renderer&&renderer.surroundings
  if(!(around instanceof Surroundings))return plain
  // The body of a car is a metre above it.
  const seen=around.at(positionWorld.add(vec3(ray.x,0,ray.z).mul(float(.8).div(ray.y.negate().max(.06)))),vec3(0,1,0))
  return mix(plain,seen.rgb.mul(vec3(.0285,.0275,.0265)),around.share.mul(seen.w))
})
/** What polish shows along `ray`: the houses across the street with their windows, the trees, a passing tram, the road and the sky.
 * Where little of it is seen, and on phones, a row of roofs stands in for them. `clear` is how much of the detail comes through. */
function mirrored(ray:V3,share:F,soft:number,clear=1,paint?:Node<'bool'>){
  if(initialLevel.compact)return surroundings(ray,soft).toVar()
  const road=roadAhead(ray).toVar(),image=surroundings(ray,soft,road).toVar()
  const spread=length(fwidth(ray)).toVar(),near=beyond(NEAR).oneMinus().mul(smoothstep(.045,.075,share)).toVar()
  If(viewsShown.equal(0).and(near.greaterThan(0)),()=>{image.assign(mix(image,houseView(positionWorld,ray,skyAt(tones,ray),tones.sunDir,road,spread),near.mul(clear)))})
  return truly(ray,()=>image,share,spread.mul(.5),paint)
}
/** Which way a surface faces in the world, and the way from the eye to it. Where `round` paint turns away within one pixel, only a part of that
 * pixel is seen along the surface. Taken for the whole, it would be a white point. */
const seenAt=(normal:V3,round=false)=>{
  const face=normalize(cameraWorldMatrix.mul(vec4(normal,0)).xyz).toVar(),eye=normalize(positionWorld.sub(cameraPosition)).toVar()
  const turned=round?length(fwidth(face)).mul(.5).min(.6):0,facing=clamp(dot(eye,face).negate().max(turned),0,1).toVar(),away=facing.oneMinus().toVar()
  return {face,ray:reflect(eye,face).toVar(),facing,away,steep:away.mul(away).mul(away).mul(away).toVar()}
}

/**
 * Lacquer over the colour of a car. The view along the surface shows the street,
 * and the view straight at it shows the paint. Tyres and bumpers stay dull.
 */
const lacquer=(straight:number,along:number,pane=false):Shape=>seen(sum=>{
  // A pane is flat. The round corners of its frame would squeeze the whole sky into one strip of it.
  const {ray,steep}=seenAt(pane?normalFlat:normalView)
  const smoothness:F=pane?float(1):mix(.15,1,smoothstep(.015,.045,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))))
  const share=steep.mul(along).add(straight).mul(smoothness).mul(mirroredSky).toVar()
  sum.assign(mix(sum,surroundings(ray,pane?.16:.03),share))
  if(pane)diffuseColor.a.assign(mix(diffuseColor.a,1,share))
})
/** What each point of an instanced car is made of, from 0 to 1. */
export interface Finish {pane:F;occupant:F;enamel:F;lamp:F;/** Bare metal. */metal:F;/** Metal flakes under the clear coat. */flake:F;/** Dirt over it. */film:F;wet:F;/** How much of the street a point sees, if the shape knows. */open?:F}
/** Colour under a clear coat, with glass, lamps and people in the same mesh. */
export const bodyPaint=({pane,occupant,enamel,lamp,metal,flake,film,wet,open}:Finish)=>seen((sum,{indirectSpecular})=>{
  const {face,ray,facing,away,steep}=seenAt(mix(normalView,normalFlat,pane),true),clean=film.oneMinus().toVar()
  // Water fills every scratch, and at night the street in the doors is far brighter than the paint.
  const wetNight=underLamps.wet.mul(wet).toVar()
  // Polish has one mirror. The blurred one of three would lie over it like a mist, and make tyres as pale as their rims.
  sum.subAssign(indirectSpecular.mul(metal.oneMinus()))
  // Cast aluminium in a wheel arch mirrors slush, tyres and walls, and hardly any of the open sky. With that alone it was lilac beside grey snow.
  sum.subAssign(indirectSpecular.sub(vec3(luminance(indirectSpecular).mul(.8))).mul(metal).mul(.85))
  // Flakes lie flat in the paint, so it is bright where one looks straight at it and dark along the side.
  sum.mulAssign(mix(float(1),facing.mul(facing).mul(.8).add(.52),flake.mul(clean)))
  // A lamp is a bowl behind glass. It is bright from the front and dark from the side.
  sum.mulAssign(mix(float(1),facing.pow(3).mul(.9).add(.16),lamp))
  // Skin and cloth have no clear coat. The instrument panel returns a little light into the shadow of the roof.
  sum.addAssign(diffuseColor.rgb.mul(vec3(.24,.22,.21)).mul(occupant))
  const varnish=steep.mul(away).mul(.88).add(.065).add(wet.mul(.05)).add(open?wetNight.mul(.15).add(.03):0).mul(clean)
  const glass=steep.mul(.69).add(.07).mul(film.mul(-.5).add(1))
  const plastic=steep.mul(.09).add(.008).mul(clean).add(wet.mul(.03))
  const share=mix(mix(plastic,varnish,enamel),glass,max(pane,lamp)).mul(occupant.oneMinus()).mul(mirroredSky).mul(open?open.mul(open):float(1)).toVar()
  // Pressed panels are crowned, so all that looks up gathers one clean sheet of sky. It ends where the panel turns down,
  // and the side below it shows the darker street. On a wet night the lit houses are the brightest thing up there.
  const up=open?smoothstep(.4,.62,face.y).mul(enamel).toVar():undefined,street=initialLevel.passes===3
  // Between houses that sheet ends at their eaves. A roof seen from the pavement was as white as snow, with a street of dark stone behind the car.
  if(up&&street)ray.assign(normalize(vec3(ray.x,mix(ray.y,max(ray.y,0).add(.14),up),ray.z)))
  const image=mirrored(ray,share,.03,.85,max(pane,lamp).lessThan(.5)).toVar()
  if(open&&up){
    image.mulAssign(mix(float(1),mix(wetNight.mul(.15).add(.85),1,smoothstep(-.1,.4,face.y)),enamel))
    image.assign(mix(image,skyAt(tones,normalize(vec3(ray.x,max(ray.y,0).add(.3),ray.z))),up.mul(wetNight.mul(-.7).add(.88)).mul(street?select(viewsShown.greaterThan(0),beyond(TRUE),1):1)))
    // The lit street shines back up on the sills and the lower half of the doors.
    sum.addAssign(tones.horizon.mul(vec3(.02,.0195,.0185)).mul(smoothstep(.25,-.35,ray.y)).mul(enamel).mul(open.mul(open)).mul(mirroredSky))
    share.assign(max(share,up.mul(away.mul(away).mul(.5).add(.16).add(wetNight.mul(.14))).mul(clean).mul(occupant.oneMinus()).mul(mirroredSky).mul(open.mul(open))))
  }
  sum.assign(mix(sum,image,share))
})
/** The same for phones. `kind` is 0 for plastic, 1 for enamel, 2 for a pane or a lamp and 3 for skin and cloth. */
export const plainPaint=(kind:F,metal:F)=>seen((sum,{indirectSpecular})=>{
  const person=step(2.5,kind).toVar(),pane=step(1.5,kind).sub(person).toVar(),enamel=step(.5,kind).sub(pane).sub(person)
  const {ray,away,steep}=seenAt(mix(normalView,normalFlat,pane))
  sum.subAssign(indirectSpecular.mul(metal.oneMinus()))
  sum.addAssign(diffuseColor.rgb.mul(vec3(.24,.22,.21)).mul(person))
  const share=steep.mul(.09).add(.008).add(steep.mul(away).mul(.88).add(.065).mul(enamel)).add(steep.mul(.69).add(.07).mul(pane))
    .mul(person.oneMinus()).mul(mirroredSky)
  sum.assign(mix(sum,surroundings(ray,.03),share))
})
/** Glass to see through. It adds nothing of its own but the street that it mirrors, and holds back the light from behind.
 * `through` is how much of that gets out. Curved glass needs normals that are those of the pane alone. */
export const tintedGlass=(through:number,curved=false)=>seen((sum,{directSpecular})=>{
  // No map of shadows is read for the few panes on a phone, so the sun would glint on them in the shade.
  const glint=initialLevel.compact?vec3(0):directSpecular.min(8)
  // The drawn roofs are fainter than real houses, and a small pane would look like a hole with so little on it.
  const [least,clear]=initialLevel.compact?[.11,through*.78]:[.075,through]
  const {ray,steep}=seenAt(curved?normalView:normalFlat),share=steep.mul(.7).add(least).mul(mirroredSky).toVar()
  const cover=share.oneMinus().mul(clear).oneMinus().toVar()
  sum.assign(glint.add(mirrored(ray,share,curved?.06:.16).mul(share)).div(cover))
  diffuseColor.a.assign(cover)
})
/** The same with a film on it: dust, frost or a red dye, in the colour of the material and in the light of the street.
 * `through`, `film` and `sky`, the share of a pane that leans back far enough to show nothing but sky, are set by the colour of the material, from 0 to 1. */
export const stainedGlass=({through,film,sky}:{through:F;film:F;sky:F})=>seen((sum,{directDiffuse,indirectDiffuse,directSpecular})=>{
  const {ray,steep}=seenAt(normalView),clean=film.oneMinus().toVar(),share=max(steep.mul(.72).add(.055),sky.mul(.46)).mul(mirroredSky).mul(clean).toVar()
  const cover=share.oneMinus().mul(through).mul(clean).oneMinus().toVar()
  // Dust on a pane catches the sun, but under a lamp the lit houses in it are far brighter.
  const dull=directDiffuse.add(indirectDiffuse).mul(initialLevel.passes===3?film.mul(underLamps.snow.mul(-.8).add(1)):film).toVar()
  sum.assign(directSpecular.min(8).mul(clean).add(dull).add(mix(mirrored(ray,share,.06),mix(tones.skyMid,tones.horizon,.6),sky).mul(share)).div(cover))
  diffuseColor.a.assign(cover)
})
export const carPaint=lacquer(.115,.54),carGlass=lacquer(.26,.64,true)

/** Two last words on the light of one material, in this order. */
export const both=(first:Shape|undefined,then:Shape):Shape=>first?light=>{first(light);then(light)}:then
