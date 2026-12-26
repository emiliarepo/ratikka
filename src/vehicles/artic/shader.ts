import {desk} from './geometry.js'
import {initialLevel} from '../../render/levels.js'
import {upholstery,moulding,tread,brushing,paneLight} from '../saloon/wear.js'
import {DoubleSide,Vector3,type Color,type MeshStandardMaterial,type Texture} from 'three'
import {Fn,If,abs,attribute,cameraViewMatrix,cameraWorldMatrix,clamp,cos,dFdx,dFdy,diffuseColor,dot,float,floor,fract,frontFacing,fwidth,length,max,min,mix,modelViewMatrix,modelWorldMatrix,normalView,normalWorldGeometry,
  normalize,positionGeometry,positionView,positionViewDirection,positionWorld,pow,reflect,select,sign,sin,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {raised} from '../../render/dress.js'
import {surroundings} from '../../render/rainlight/lacquer.js'
import {SheenMaterial,openSky,seen,shelter} from '../../render/gpu/lit.js'
import {tones,windowSun,glazing,pane,plainGlazing} from '../../render/rainlight/shaders.js'
import {PANE,WINDSCREEN,saloonBehind,type Room} from '../saloon/glass.js'
import {blankDrawing,ownNumber,ownTexture,ownTriple,steady} from '../../render/gpu/nodes.js'

/** What one vehicle has of its own. All vehicles share the shaders. */
interface Coat {daylight:{value:number};atlas:Texture;mark:Vector3;stable:boolean;room:Room}
type Sum=Parameters<Parameters<typeof seen>[0]>[0]
class TramMaterial extends SheenMaterial {
  constructor(readonly coat:Coat,shape:ConstructorParameters<typeof SheenMaterial>[0]){super(shape)}
  get room(){return this.coat.room}
}
const atlas=ownTexture<TramMaterial>(blankDrawing(),m=>m.coat.atlas),mark=ownTriple<TramMaterial>(m=>m.coat.mark)
const nose=ownNumber<TramMaterial>(m=>m.userData.deskTip??-100)
const windows=ownTriple<TramMaterial>(m=>m.room.heights)
const daylight=ownNumber<TramMaterial>(m=>m.coat.daylight.value)
const valmet=ownNumber<TramMaterial>(m=>Number(!!m.userData.valmet))
const calm=ownNumber<TramMaterial>(m=>Number(m.coat.stable))
/** What the house fronts of a street give back of the light that falls on them. */
const FRONTS=vec3(.52,.47,.4)
const one=float(1),place=varying(positionGeometry),surface=varying(attribute<'float'>('surfaceId','float'))

// Directional sky and distant roof silhouettes when the scene has no environment map.
const outer=(sum:Sum,stable:boolean,street=(ray:Node<'vec3'>)=>glazing(ray,positionWorld))=>{
  const facing=abs(dot(normalView,positionViewDirection)).toVar()
  const ray=normalize(cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(),normalView),0)).xyz).toVar()
  const {a}=diffuseColor
  If(frontFacing.not(),()=>{
    sum.assign(vec3(.064,.103,.119).add(paneLight))
    a.assign(.14)
  }).Else(()=>{
    const rim=pow(one.sub(clamp(facing,0,1)),3).toVar()
    if(stable){
      // The X34's long panes made a view-dependent Phong contribution
      // switch visibly on a small camera move. Keep the wash in reflection
      // space and leave transmission stable as the camera moves.
      const reflected=surroundings(ray,.055).mul(vec3(.78,.89,1))
      sum.assign(vec3(.009,.016,.024).add(reflected.mul(openSky).mul(rim.mul(.48).add(.32))))
      return
    }
    // The street beside the nearest vehicle, or the sky.
    sum.assign(min(sum,vec3(1.1)).mul(.16).add(mix(vec3(.058,.055,.048),street(ray),openSky).mul(vec3(.82,.92,1)).mul(rim.mul(.38).add(.68))))
    a.assign(min(.89,rim.mul(.27).add(mix(.50,.70,pane.live))))
  })
}
const glass=(stable:boolean)=>seen(sum=>{
  outer(sum,stable)
  // Only side windows seen from inside can mirror the seats and ceiling.
  const dark=one.sub(smoothstep(.04,.58,daylight))
  If(frontFacing.not().and(abs(place.x).greaterThan(1)).and(dark.greaterThan(0)),()=>{
    const reflected=saloonBehind(vec3(.015,.021,.036),vec3(.69,.57,.45),true)
    const grazing=one.sub(abs(dot(normalView,positionViewDirection)))
    const share=dark.mul(grazing.pow2().mul(.13).add(.05))
    sum.assign(mix(sum,reflected.mul(.34),dark))
    diffuseColor.a.assign(share.add(.14))
  })
})
const liveGlass=glass(false),stableGlass=glass(true)

// Apply the original at its native aspect ratio, before decals receive
// lighting and shadows. Both sides read left to right from outside.
const coat=Fn(()=>{
  const colour=attribute<'vec3'>('color','vec3').toVar()
  const graphic=vec2(float(.641).sub(place.z).mul(sign(place.x)),place.y.sub(.8305)).toVar()
  const at=graphic.mul(vec2(.5/.728,.375/.273)).add(vec2(712/1024,233/512)).toVar(),dx=vec2(0).toVar(),dy=vec2(0).toVar()
  // Three writes a variable that only `grad` reads inside the branch, unless it is assigned.
  dx.assign(dFdx(at))
  dy.assign(dFdy(at))
  If(surface.greaterThan(.5).and(surface.lessThan(1.5)).and(abs(graphic.x).lessThan(.364)).and(abs(graphic.y).lessThan(.1365)),()=>{
    colour.assign(mix(colour,mark,atlas.sample(at).grad(dx,dy).a))
  })
  return colour
})()

const inside=step(1.5,surface).mul(step(surface,PANE-.5))
// Cast the controller and instrument hood onto the enamel below them.
// Both are built into the Valmet desk. Their local coordinates stay fixed
// as it turns, unlike the texels of the street shadow map.
function valmetCab(sum:Sum){
  const p=place,sky=daylight.mul(.86).add(.14).toVar()
  const front=one.sub(smoothstep(1.38,2.14,length(positionView)))
  If(surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(p.z.lessThan(-4)),()=>{
    const hood=max(abs(p.x.add(.049)).sub(.31),p.z.add(4.427))
    const socket=length(vec2(p.x.add(.457),p.z.add(4.306).mul(.61))).sub(.074)
    const switches=max(abs(p.x.sub(.529)).sub(.223),p.z.add(4.485))
    const joint=min(min(hood,socket),switches)
    const contact=one.sub(smoothstep(-.006,.082,joint)).mul(one.sub(smoothstep(1.63,1.67,p.y)))
    const ledge=one.sub(smoothstep(.03,.24,abs(p.z.add(4.56))))
    const scuff=one.sub(smoothstep(.015,.074,abs(p.z.add(4.263))))
    const facing=abs(dot(normalView,positionViewDirection))
    const sheen=pow(one.sub(facing),2).mul(ledge.mul(.38).add(.16)).add(scuff.mul(.04))
    const rim=smoothstep(1.54,1.635,p.y)
    const reflected=vec3(.54,.65,.71).mul(sheen).mul(rim).mul(sky)
    const top=sum.mul(rim.mul(.68).add(.42)).add(reflected).mul(one.sub(contact.mul(.85)))
    sum.assign(mix(sum,top,front))
  }).ElseIf(surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(length(p).lessThan(.32)),()=>{
    // Moving switches and the handle have their own origins. A curved
    // Bakelite face carries a narrow reflection from the side window.
    const facing=abs(dot(normalView,positionViewDirection))
    const roll=one.sub(smoothstep(.04,.31,abs(normalView.y.sub(.55))))
    const light=roll.mul(.12).add(pow(one.sub(facing),3).mul(.055)).mul(sky)
    sum.assign(sum.mul(.73).add(vec3(.81,.88,.92).mul(light)))
  }).ElseIf(surface.lessThan(1.5).and(p.z.lessThan(-4.14)).and(p.y.greaterThan(1.4)),()=>{
    // The inside of the front surround sees the dark desk and the narrow
    // side lights. Its outside keeps the street reflection.
    const inset=one.sub(smoothstep(.012,.13,abs(abs(p.x).sub(.765))))
    const corner=one.sub(smoothstep(.015,.17,abs(p.y.sub(1.76))))
    const reveal=one.sub(smoothstep(.002,.021,abs(abs(p.x).sub(.744)))).mul(smoothstep(1.76,1.93,p.y))
    const tint=sum.mul(inset.mul(-.28).add(.54).sub(corner.mul(.14)))
    const shine=vec3(.145,.134,.10).mul(sky).mul(reveal.mul(.48).add(.041))
    const inward=step(0,modelViewMatrix.mul(vec4(0,0,1,0)).xyz.dot(positionViewDirection))
    sum.assign(mix(sum,tint.add(shine),front.mul(inward)))
  })
}

// Project the sun into the rotating section. Each vehicle supplies its own
// sill and lintel heights. The repeated mullions use a common pitch.
const localSun=varying(vec4(tones.sunDir,0).mul(modelWorldMatrix).xyz)
export function sidePane(at:Node<'vec2'>,heights:Node<'vec3'>){
  const lower=smoothstep(heights.y.sub(.09),heights.y.add(.09),at.x)
  const upper=smoothstep(heights.z.sub(.1),heights.z.add(.1),at.x).oneMinus()
  const frame=smoothstep(.018,.11,abs(fract(at.y.div(1.54)).sub(.5)))
  return lower.mul(upper).mul(frame)
}
const windowLight=Fn(()=>{
  const side=abs(localSun.x).max(.06)
  const travel=float(1.13).sub(place.x.mul(sign(localSun.x))).div(side).toVar()
  const at=place.yz.add(localSun.yz.mul(travel))
  const reach=smoothstep(3,6,travel).oneMinus().mul(smoothstep(.06,.32,side))
  const facing=dot(normalWorldGeometry,tones.sunDir).clamp(0,1)
  return sidePane(at,windows).mul(reach).mul(facing).mul(windowSun).mul(openSky)
})
// The front glass slopes back .345 m per metre above the waist.
// Intersect the ray from each control with that plane, then clip to the pillars.
const deskLight=Fn(()=>{
  const p=place,depth=p.z.sub(nose)
  const toward=localSun.y.mul(.345).sub(localSun.z)
  const travel=depth.sub(p.y.sub(.97).mul(.345)).div(max(.05,toward))
  const hit=p.xy.add(localSun.xy.mul(travel))
  const clear=smoothstep(.86,1.08,abs(hit.x)).oneMinus().mul(smoothstep(2.4,2.64,hit.y).oneMinus())
  const sun=clear.mul(smoothstep(.07,.38,toward)).mul(windowSun).mul(openSky)
  const up=normalWorldGeometry.y.max(0)
  // The screens sit on a sloping plane. Their bezels cast a short
  // shadow onto the shelf and catch light from the nearest LCD.
  const dy=p.y.sub(desk.height),dz=depth.sub(desk.depth)
  const v=dy.mul(Math.cos(desk.angle)).sub(dz.mul(Math.sin(desk.angle)))
  const out=dy.mul(Math.sin(desk.angle)).add(dz.mul(Math.cos(desk.angle)))
  const screenX=abs(p.x).sub(step(desk.step/2,abs(p.x)).mul(desk.step))
  const screenEdge=length(max(vec2(0),abs(vec2(screenX,v)).sub(vec2(.15,.084))))
  const spill=smoothstep(.006,.095,screenEdge).oneMinus().mul(smoothstep(.08,.19,abs(out)).oneMinus())
  const hood=smoothstep(.014,.064,out).mul(.67).add(.33)
  const sill=smoothstep(.55,1.08,abs(p.x)).oneMinus()
  const key=vec3(4.5,3.8,2.52).mul(sun).mul(dot(normalWorldGeometry,tones.sunDir).max(0))
  const sky=vec3(.68,.92,1.21).mul(daylight).mul(up.add(.09)).mul(sill)
  const screens=vec3(.23,1.02,1.35).mul(spill).mul(daylight.mul(-.87).add(1))
  return key.add(sky).mul(hood).add(screens)
})

// Two diffusers run parallel to the aisle. Integrate their spread across
// the seats and the arch of the ceiling in the car's own frame.
const coachLight=Fn(()=>{
  const p=place,n=vec4(normalWorldGeometry,0).mul(modelWorldMatrix).xyz
  const side=abs(p.x),height=windows.z.add(.28).sub(p.y)
  const direction=vec2(sign(p.x).mul(.565).sub(p.x),height)
  const direct=dot(n.xy,normalize(direction)).max(0)
  const tube=direct.add(.115).div(dot(direction,direction).mul(.86).add(.74))
  const outside=smoothstep(windows.y.sub(.5),windows.y.add(.23),p.y)
    .mul(smoothstep(windows.z.sub(.13),windows.z.add(.28),p.y).oneMinus())
  const sky=abs(n.x).mul(.71).add(.22).mul(side.mul(.63).add(.34)).mul(daylight).mul(outside)
  return vec3(.6,.79,1).mul(sky).add(vec3(1,.83,.57).mul(tube).mul(daylight.mul(-.87).add(1.09)))
})
const saloon=seen((sum,light)=>{
  const {rgb}=diffuseColor,p=place
  // Keep the furnished saloon readable after dusk without adding per-car lights.
  const cabin=one.sub(smoothstep(2.55,2.65,abs(p.z))).mul(one.sub(smoothstep(1.09,1.165,abs(p.x)))).mul(step(.351,p.y)).mul(one.sub(step(2.72,p.y)))
  // From the street, eyes used to the dark see a bright room.
  const lamps=vec3(.64,.60,.52).mul(one.sub(daylight)).mul(smoothstep(6,14,length(positionView)).mul(1.9).add(1)).toVar()
  sum.addAssign(rgb.mul(lamps).mul(cabin))
  // Interior surface codes travel in the same byte as the exterior print mask.
  // Anchor grain to the car and fade the weave before it aliases at distance.
  If(surface.greaterThan(PANE-.5),()=>{
    // The glass of a light model, with the saloon that would be behind it. The paint is itself drawn into
    // the pictures of the street and may not read them, so it reflects plain house fronts under the sky.
    // Far off they give way to the sky, as in the detailed model that is not beside a mirror.
    const outside=light.indirectDiffuse.div(max(rgb,vec3(.001))).toVar()
    const room=vec3(.014,.021,.027).toVar(),{a}=diffuseColor
    If(surface.lessThan(WINDSCREEN-.5),()=>{room.assign(saloonBehind(outside,lamps))}).Else(()=>{
      // Behind the windscreen, the top of the desk catches the light.
      const desk=one.sub(smoothstep(1.48,1.63,p.y))
      room.addAssign(outside.mul(vec3(.084,.093,.092)).mul(desk))
    })
    const houses=(ray:Node<'vec3'>)=>one.sub(smoothstep(.35,.6,ray.y)).mul(one.sub(smoothstep(50,95,length(positionView))))
    // Mirror a receding row of bays on the nearby frontage. The paint
    // also runs inside the street mirror, so it cannot sample that image.
    const street=(ray:Node<'vec3'>)=>{
      const reflected=surroundings(ray,.018)
      const span=positionWorld.add(ray.mul(13)).toVar()
      const bay=abs(fract(vec2(span.x.add(span.z).mul(.31),span.y.mul(.287))).sub(.5))
      const glass=one.sub(smoothstep(.155,.205,bay.x)).mul(one.sub(smoothstep(.25,.31,bay.y)))
      const mullion=one.sub(smoothstep(.008,.025,bay.x))
      const pane=glass.mul(one.sub(mullion.mul(.85)))
      const front=max(outside.mul(FRONTS),tones.horizon.mul(vec3(.39,.36,.33))).mul(one.sub(pane.mul(.86)))
      return mix(plainGlazing(ray),mix(reflected,front,smoothstep(-.20,-.11,ray.y).mul(one.sub(smoothstep(.22,.31,ray.y)))),houses(ray))
    }
    a.assign(.7)
    If(calm.greaterThan(.5),()=>{
      // The X34 has a continuous, slightly tinted glass wall. Keep its
      // reflection independent of the specular lighting on its body.
      const ray=normalize(cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(),normalView),0)).xyz)
      sum.assign(street(ray).mul(vec3(.65,.77,.84)).mul(openSky))
    }).Else(()=>outer(sum,false,street))
    // Keep the seat backs legible through the long side panes of the X34.
    sum.assign(mix(room,sum,select(calm.greaterThan(.5),.52,a.mul(.78))))
    a.assign(1)
  }).ElseIf(surface.greaterThan(1.5),()=>{
    const wash=cos(p.z.mul(4.1).add(p.x.mul(1.7))).mul(.5).add(.5)
    const fill=wash.mul(.12).add(smoothstep(.72,1.58,p.y).mul(.12)).add(.19)
    const grazing=one.sub(abs(dot(normalView,positionViewDirection))).toVar()
    sum.addAssign(rgb.mul(fill).mul(vec3(1,.96,.89)))
    // The sun map covers 74 mm per texel, wider than a key. Model
    // diffuse cabin light on the desk and controls, retaining a soft direct accent.
    If(surface.greaterThan(2.5).and(surface.lessThan(3.5)),()=>{
      sum.subAssign(light.directDiffuse.add(light.directSpecular).mul(.8))
      sum.addAssign(rgb.mul(.035).mul(daylight))
    })
    const cloth=threads,footprint=length(fwidth(cloth)).toVar()
    If(surface.lessThan(3.5),()=>{
      const clarity=resolved,thread=fibre
      const grain=fract(fract(dot(floor(cloth.mul(3)),vec2(.06711,.005837))).mul(52.982)).sub(.5).toVar()
      const weave=thread.x.mul(thread.y).mul(.12).add(thread.y.mul(.05)).add(grain.mul(.28))
        .add(sin(cloth.x.mul(1.7).add(sin(cloth.y.mul(.95)).mul(1.7))).mul(.055))
      // Moulded plastic grain is three times finer than the fabric; fade before Nyquist.
      const detail=one.sub(smoothstep(.08,.28,footprint.mul(3)))
      sum.mulAssign(select(surface.lessThan(2.5),clarity.mul(weave).add(upholstery),detail.mul(grain).mul(.22).add(moulding)))
      If(surface.lessThan(2.5),()=>{
        // Double-stitched side panels, measured from the nearest seat centre.
        const u=min(abs(abs(p.x).sub(.495)),abs(abs(p.x).sub(.926))).toVar(),a=abs(u.sub(.131)).toVar()
        const seam=one.sub(smoothstep(.001,.0035,a))
        const stitch=one.sub(smoothstep(.0006,.0017,abs(a.sub(.004)))).mul(smoothstep(-.4,.15,sin(cloth.y.mul(3.6))))
        const edge=smoothstep(.13,.144,u)
        sum.mulAssign(one.sub(smoothstep(1.39,1.43,p.y)).mul(edge.mul(-.13).add(clarity.mul(stitch.mul(.32).sub(seam.mul(.36))))).add(1))
      })
      sum.addAssign(rgb.mul(grazing.mul(grazing).mul(.25)))
    }).ElseIf(surface.lessThan(4.5),()=>{
      // A long reflection of the window and a narrower one of the ceiling strip in brushed steel.
      const ray=reflect(positionViewDirection.negate(),normalView)
      const band=abs(ray.x.add(ray.y.mul(.18))).toVar()
      const strip=one.sub(smoothstep(.035,.18,abs(band.sub(.42))))
      const window=smoothstep(.28,.92,band)
      // Compress the sun glint before adding the window and strip so their contours survive.
      const glint=sum.div(sum.add(.45)).mul(.21)
      const reflection=vec3(.055,.065,.078).add(vec3(.21,.24,.27).mul(window)).add(vec3(.32,.30,.25).mul(strip))
      sum.assign(glint.add(reflection.mul(brushing)))
    }).Else(()=>{
      // Matte flooring reflects a broad patch below each ceiling strip, never the outdoor panorama.
      const up=dot(normalView,cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
      const wash=one.sub(smoothstep(.04,.44,abs(abs(p.x).sub(.56))))
      const floor=step(.8,up).mul(step(p.y,1.15))
      sum.assign(mix(sum,rgb.mul(.62).mul(tread).add(vec3(.045,.044,.04).mul(wash).mul(grazing)),floor))
    })
    if(!initialLevel.compact){
      const onDesk=surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(p.z.lessThan(nose.add(1.62)))
      If(onDesk,()=>{
        const top=normalWorldGeometry.y.max(0)
        const glint=smoothstep(.66,.98,top).mul(daylight).mul(smoothstep(.78,1.16,abs(p.x)).oneMinus())
        sum.mulAssign(.31)
        sum.addAssign(rgb.mul(deskLight()))
        sum.addAssign(vec3(.08,.12,.17).mul(glint))
      }).ElseIf(valmet.lessThan(.5).or(surface.lessThan(2.5)).or(surface.greaterThan(3.5)),()=>{
        const cushion=smoothstep(windows.x.sub(.87),windows.x.sub(.45),p.y)
        sum.mulAssign(cushion.mul(.26).add(.29).mul(daylight.mul(.54).add(.46)))
        sum.addAssign(rgb.mul(coachLight()))
      })
    }
    // The cab desk has its own windscreen. Seats occlude the sides of
    // the floor while the aisle keeps the overhead light at dusk.
    If(surface.lessThan(2.5).or(surface.greaterThan(4.5)),()=>{
      const below=smoothstep(windows.y.sub(.73),windows.y.sub(.21),p.y).oneMinus()
      const under=below.mul(smoothstep(.32,.68,abs(p.x)))
      sum.mulAssign(under.mul(.56).oneMinus().mul(.79))
      sum.addAssign(rgb.mul(vec3(2.9,2.38,1.64)).mul(windowLight()).mul(under.oneMinus()))
      const aisle=smoothstep(.19,1.11,abs(p.x)).oneMinus()
      sum.addAssign(rgb.mul(vec3(.48,.4,.29)).mul(aisle).mul(one.sub(daylight)))
    })
  }).Else(()=>{
    const face=abs(dot(normalView,positionViewDirection)).toVar()
    const ray=normalize(cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(),normalView),0)).xyz)
    const coat=smoothstep(.035,.18,max(rgb.r,max(rgb.g,rgb.b)))
    // In shade the panorama can be several times brighter than the body.
    // Keep the grazing reflection, with a much fainter wash straight on.
    const share=pow(one.sub(face),3).mul(.25).add(.018).mul(coat).mul(openSky)
    const faceLight=light.indirectDiffuse.add(light.directDiffuse)
    const shadow=one.sub(smoothstep(.04,.33,max(faceLight.x,max(faceLight.y,faceLight.z))))
    sum.addAssign(rgb.mul(shadow).mul(daylight).mul(.13))
    // Black rubber stays dark beside the lacquer. The skirt turns under the body
    // and catches less light from the street than the waist of the car.
    const seal=one.sub(smoothstep(.014,.042,max(rgb.r,max(rgb.g,rgb.b))))
    const skirt=smoothstep(.16,1.08,p.y).mul(.52).add(.48)
    const spray=one.sub(smoothstep(.48,1.3,p.y.add(sin(p.z.mul(3.75)).mul(.064)))).mul(coat)
    const runoff=sin(p.z.mul(14).add(sin(p.z.mul(43)))).mul(.09).add(.84)
    const paint=mix(sum,sum.mul(vec3(.57,.48,.41)).add(vec3(.045,.037,.029)),spray.mul(runoff))
    sum.assign(mix(paint,surroundings(ray,.046),share.mul(one.sub(spray.mul(.67)))).mul(skirt).mul(one.sub(seal.mul(.72))))
  })
  If(valmet.greaterThan(.5).and(length(positionView).lessThan(2.14)),()=>{valmetCab(sum)})
})

// The merged body carries fabric, the cab desk, steel fittings and distant glazing.
const threads=vec2(place.x,place.y.add(place.z)).mul(172)
const resolved=one.sub(smoothstep(.10,.38,length(fwidth(threads))))
const fibre=sin(threads.mul(6.28318)).toVar()
const nap=fibre.x.mul(fibre.y).mul(resolved).mul(step(1.5,surface)).mul(step(surface,2.5)).toVar()
const seatNormal=raised(nap.mul(.00016))
const finish=select(surface.lessThan(1.5),.57,select(surface.lessThan(2.5),nap.mul(.08).add(.88),
    select(surface.lessThan(3.5),.68,select(surface.lessThan(4.5),.31,select(surface.lessThan(5.5),.78,.16)))))
const metal=select(surface.greaterThan(3.5).and(surface.lessThan(4.5)),.82,0)

const interiorLight:typeof saloon=light=>{
  const body=one.sub(step(1.5,surface))
  light.indirectSpecular.mulAssign(one.sub(body.mul(.89)))
  shelter(light,inside)
  saloon(light)
}

/** Paint and glass of one vehicle. `stable` is the calmer glass of the X34. */
export function tramMaterials(atlas:Texture,mark:Color,daylight:Coat['daylight'],stable:boolean,room:Room):Record<'paint'|'glass',MeshStandardMaterial|SheenMaterial>{
  const own:Coat={daylight,atlas,stable,room,mark:new Vector3(mark.r,mark.g,mark.b)}
  const paint=new TramMaterial(own,interiorLight)
  paint.side=DoubleSide
  paint.normalNode=seatNormal
  paint.roughnessNode=finish
  paint.metalnessNode=metal
  paint.colorNode=coat
  paint.userData.panels=true
  const glass=new TramMaterial(own,stable?stableGlass:liveGlass)
  Object.assign(glass,{side:DoubleSide,vertexColors:true,transparent:true,opacity:.7,depthWrite:false,roughness:.16,forceSinglePass:true})
  return {paint:steady(paint,atlas,daylight),glass:steady(glass,atlas,daylight)}
}
