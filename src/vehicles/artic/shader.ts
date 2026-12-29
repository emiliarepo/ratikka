import {throughCab} from '../desk/light.js'
import {vehicleView} from '../../render/rainlight/fronts.js'
import {desk} from './geometry.js'
import {initialLevel} from '../../render/levels.js'
import {heater,upholstery,pile,moulding,tread,tramRibs,brushing,paneLight} from '../saloon/wear.js'
import {DoubleSide,Vector3,type Color,type MeshStandardMaterial,type Texture} from 'three'
import {Fn,If,abs,attribute,cameraViewMatrix,cameraWorldMatrix,clamp,cos,dFdx,dFdy,diffuseColor,dot,float,floor,fract,frontFacing,fwidth,length,max,min,mix,modelViewMatrix,modelWorldMatrix,normalView,normalWorldGeometry,
  normalize,positionGeometry,positionView,positionViewDirection,positionWorld,pow,reflect,select,sign,sin,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {surroundings} from '../../render/rainlight/lacquer.js'
import {SheenMaterial,openSky,seen,shelter} from '../../render/gpu/lit.js'
import {tones,windowSun,glazing,pane,skyAt} from '../../render/rainlight/shaders.js'
import {PANE,WINDSCREEN,saloonBehind,saloonReflection,type Room} from '../saloon/glass.js'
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
const one=float(1),place=varying(positionGeometry),surface=varying(attribute<'float'>('surfaceId','float'))

// A small fixed pitch error per pane, independent of the camera.
const paneRay=()=>{
  const ray=cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(),normalView),0)).xyz
  return normalize(ray.add(vec3(0,sin(floor(place.z.mul(.61)).mul(31.7)).mul(.008),0))).toVar()
}
const sideView=(ray:Node<'vec3'>)=>initialLevel.detail===2?glazing(ray,positionWorld):vehicleView(positionWorld,ray,skyAt(tones,ray),tones.sunDir)
const outer=(sum:Sum,stable:boolean,street=(ray:Node<'vec3'>)=>glazing(ray,positionWorld))=>{
  const facing=abs(dot(normalView,positionViewDirection)).toVar()
  const ray=paneRay()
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
      const reflected=sideView(ray).mul(vec3(.78,.89,1))
      sum.assign(vec3(.009,.016,.024).add(reflected.mul(openSky).mul(rim.mul(.59).add(.35))))
      return
    }
    // The street beside the nearest vehicle, or the sky.
    sum.assign(min(sum,vec3(1.1)).mul(.16).add(mix(vec3(.058,.055,.048),street(ray),openSky).mul(vec3(.82,.92,1)).mul(rim.mul(.38).add(.68))))
    a.assign(min(.89,rim.mul(.27).add(mix(.50,.70,pane.live))))
  })
}
const glass=(stable:boolean)=>seen(sum=>{
  outer(sum,stable)
  // Dust is fixed to the pane. Let the shelf reflect only in the lowest
  // part of the glass, fading towards the driver's line of sight.
  const old=valmet.greaterThan(.5)
  const front=select(old,place.z.lessThan(-4.18),place.z.lessThan(nose.add(1.02)))
  if(!initialLevel.compact)If(frontFacing.not().and(front).and(length(positionView).lessThan(2.2)),()=>{
    const edge=smoothstep(.57,1.08,abs(place.x))
    const sill=one.sub(smoothstep(0,.35,place.y.sub(select(old,1.76,1.345))))
    const cell=floor(place.xy.mul(396))
    const dust=smoothstep(.983,1,fract(fract(dot(cell,vec2(.06711,.005837))).mul(52.982)))
    const sun=dot(normalWorldGeometry,tones.sunDir).abs().mul(windowSun).mul(openSky)
    sum.addAssign(vec3(.18,.24,.29).mul(sill).mul(daylight))
    sum.addAssign(vec3(.64,.54,.39).mul(dust).mul(sun))
    diffuseColor.a.addAssign(edge.mul(.11).add(sill.mul(.041)).mul(daylight))
  })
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
  // The desk and bulkhead screen the floor from both the sky and the saloon.
  If(p.z.lessThan(-3.42).and(p.y.lessThan(1.5)).and(p.y.greaterThan(.89)).and(abs(p.x).lessThan(.8)),()=>{
    const shade=smoothstep(.90,1.48,p.y).mul(.36).add(.24)
    sum.assign(diffuseColor.rgb.mul(shade).mul(daylight.mul(.62).add(.38)).add(sum.mul(.12)))
  })
  If(surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(p.z.lessThan(-4)).and(p.y.greaterThan(1.5)),()=>{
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
    const top=sum.mul(rim.mul(.68).add(.42)).add(diffuseColor.rgb.mul(cabLight()).mul(rim)).add(reflected).mul(one.sub(contact.mul(.85)))
    const apron=one.sub(smoothstep(.03,.24,abs(p.z.add(4.44))))
    const pools=cos(p.x.add(.09).mul(32)).mul(.29).add(.71)
    const shelf=smoothstep(.35,.9,normalWorldGeometry.y).mul(one.sub(smoothstep(.45,.69,abs(p.x))))
    const glow=vec3(.092,.044,.014).mul(pools).mul(apron).mul(one.sub(daylight)).mul(rim).mul(shelf)
    sum.assign(mix(sum,top.add(glow),front))
  }).ElseIf(surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(length(p).lessThan(.32)),()=>{
    // Moving switches and the handle have their own origins. A curved
    // Bakelite face carries a narrow reflection from the side window.
    const facing=abs(dot(normalView,positionViewDirection))
    const roll=one.sub(smoothstep(.04,.31,abs(normalView.y.sub(.55))))
    const light=roll.mul(.12).add(pow(one.sub(facing),3).mul(.055)).mul(sky)
    // The pilot light catches the rolled rim, leaving a dark ring at the socket.
    const radius=length(p.xy),cap=one.sub(smoothstep(.031,.041,radius))
    const enamel=smoothstep(.012,.019,p.z).mul(cap).mul(one.sub(daylight))
    const ring=smoothstep(.022,.031,radius).mul(enamel)
    sum.addAssign(diffuseColor.rgb.mul(enamel).mul(.96).add(vec3(.26,.17,.08).mul(ring)))
    sum.assign(sum.mul(.73).add(vec3(.81,.88,.92).mul(light)).add(diffuseColor.rgb.mul(sky).mul(.78)))
  }).ElseIf(surface.lessThan(1.5).and(p.z.lessThan(-4.14)).and(p.y.greaterThan(1.4)),()=>{
    // The inside of the front surround sees the dark desk and the narrow
    // side lights. Its outside keeps the street reflection.
    const inset=one.sub(smoothstep(.012,.13,abs(abs(p.x).sub(.765))))
    const corner=one.sub(smoothstep(.015,.17,abs(p.y.sub(1.76))))
    const reveal=one.sub(smoothstep(.002,.021,abs(abs(p.x).sub(.744)))).mul(smoothstep(1.76,1.93,p.y))
    const tint=sum.mul(inset.mul(-.28).add(.54).sub(corner.mul(.14))).add(diffuseColor.rgb.mul(cabLight()).mul(.46))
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
const glazingLight=()=>{
  const old=valmet.greaterThan(.5)
  const p=initialLevel.compact?positionGeometry:place
  return throughCab(p,daylight,select(old,p.z.add(4.93),p.z.sub(nose)),
    select(old,.09,.345),select(old,.77,1.08),select(old,2.88,2.55))
}
// The Valmet surround and controls use the same interpolated vertex light.
// Share one varying between those branches and the Artic desk.
const interpolated=Fn(glazingLight).once()(),detailed=Fn(glazingLight)
const cabLight=()=>initialLevel.compact?interpolated:detailed()
const deskLight=Fn(()=>{
  const p=place,depth=p.z.sub(nose)
  // The screens sit on a sloping plane. Their bezels cast a short
  // shadow onto the shelf and catch light from the nearest LCD.
  const dy=p.y.sub(desk.height),dz=depth.sub(desk.depth)
  const v=dy.mul(Math.cos(desk.angle)).sub(dz.mul(Math.sin(desk.angle)))
  const out=dy.mul(Math.sin(desk.angle)).add(dz.mul(Math.cos(desk.angle)))
  const screenX=abs(p.x).sub(step(desk.step/2,abs(p.x)).mul(desk.step))
  const screenEdge=length(max(vec2(0),abs(vec2(screenX,v)).sub(vec2(.15,.084))))
  const spill=smoothstep(.006,.095,screenEdge).oneMinus().mul(smoothstep(.08,.19,abs(out)).oneMinus())
  const hood=smoothstep(.094,.118,v).mul(one.sub(smoothstep(.113,.129,v)))
  const shade=one.sub(hood.mul(.84)).mul(smoothstep(-.17,-.05,v).mul(.7).add(.3))
  const screens=vec3(.13,.74,1.06).mul(spill).mul(daylight.mul(-.87).add(1))
  return cabLight().mul(shade).add(screens)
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
    // The low-detail panes share the shader of every cab surface.
    // Keep the live side reflection on the separate close-up glass.
    const street=(ray:Node<'vec3'>)=>vehicleView(positionWorld,ray,skyAt(tones,ray),tones.sunDir)
    const outside=light.indirectDiffuse.div(max(rgb,vec3(.001))).toVar()
    const room=vec3(.014,.021,.027).toVar(),{a}=diffuseColor
    If(surface.lessThan(WINDSCREEN-.5),()=>{room.assign(saloonBehind(outside,lamps))}).Else(()=>{
      // Behind the windscreen, the top of the desk catches the light.
      const desk=one.sub(smoothstep(1.48,1.63,p.y))
      room.addAssign(outside.mul(vec3(.084,.093,.092)).mul(desk))
    })
    a.assign(.7)
    If(calm.greaterThan(.5),()=>{
      // The X34 has a continuous, slightly tinted glass wall. Keep its
      // reflection independent of the specular lighting on its body.
      const ray=paneRay()
      sum.assign(street(ray).mul(vec3(.65,.77,.84)).mul(openSky))
    }).Else(()=>outer(sum,false,street))
    const rim=pow(one.sub(abs(dot(normalView,positionViewDirection)).clamp(0,1)),3)
    sum.assign(mix(room,sum,select(surface.lessThan(WINDSCREEN-.5),saloonReflection(rim),a.mul(.78))))
    a.assign(1)
  }).ElseIf(surface.greaterThan(1.5),()=>{
    const wash=cos(p.z.mul(4.1).add(p.x.mul(1.7))).mul(.5).add(.5)
    const fill=wash.mul(.12).add(smoothstep(.72,1.58,p.y).mul(.12)).add(.19)
    const grazing=one.sub(abs(dot(normalView,positionViewDirection))).toVar()
    sum.addAssign(rgb.mul(fill).mul(vec3(1,.96,.89)))
    // The sun map covers 74 mm per texel, wider than a key. Model
    // diffuse cabin light on the desk and controls, retaining a soft direct accent.
    If(surface.greaterThan(2.5).and(surface.lessThan(3.5)),()=>{
      sum.subAssign(light.directDiffuse.add(light.directSpecular).mul(.36))
      sum.addAssign(rgb.mul(.088).mul(daylight))
    })
    const cloth=threads
    If(surface.lessThan(3.5),()=>{
      const clarity=resolved
      If(surface.lessThan(2.5),()=>{
        sum.mulAssign(upholstery)
        sum.addAssign(pile)
        // Double-stitched side panels, measured from the nearest seat centre.
        const x=abs(p.x),old=valmet.greaterThan(.5)
        const u=min(abs(x.sub(select(old,.427,.495))),abs(x.sub(select(old,.857,.926)))).toVar()
        const a=abs(u.sub(select(old,.17,.131))).toVar()
        const seam=one.sub(smoothstep(.001,.0035,a))
        const stitch=one.sub(smoothstep(.0006,.0017,abs(a.sub(.004)))).mul(smoothstep(-.4,.15,sin(cloth.y.mul(3.6))))
        const edge=smoothstep(.13,.144,u).mul(one.sub(valmet))
        sum.mulAssign(max(valmet,one.sub(smoothstep(1.39,1.43,p.y))).mul(edge.mul(-.13).add(clarity.mul(stitch.mul(.32).sub(seam.mul(.36))))).add(1))
      }).Else(()=>{
        // A broad ceiling reflection follows the moulding around each bend.
        const highlight=smoothstep(.35,.91,reflect(positionViewDirection.negate(),normalView).y)
        sum.addAssign(vec3(.045,.054,.058).mul(highlight).mul(grazing.add(.32)))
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
      const up=dot(normalView,cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
      If(abs(p.x).greaterThan(1.05).and(abs(p.x).lessThan(1.08)).and(p.y.lessThan(1.76)).and(abs(up).lessThan(.1)),()=>{
        sum.mulAssign(select(valmet.greaterThan(.5),heater(.91,.85,1.48),heater(.36,.77,1.53)))
      })
      // Matte flooring reflects a broad patch below each ceiling strip, never the outdoor panorama.
      const wash=one.sub(smoothstep(.04,.44,abs(abs(p.x).sub(.56))))
      const floor=step(.8,up).mul(step(p.y,1.15))
      const rubber=select(rgb.r.greaterThan(.5),one,tread.mul(tramRibs.mul(.54).add(1)))
      sum.assign(mix(sum,rgb.mul(.62).mul(rubber).add(vec3(.045,.044,.04).mul(wash).mul(grazing)),floor))
    })
    if(!initialLevel.compact){
      const onDesk=surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(p.z.lessThan(nose.add(1.62)))
      If(onDesk,()=>{
        const top=normalWorldGeometry.y.max(0)
        const glint=smoothstep(.66,.98,top).mul(daylight).mul(smoothstep(.78,1.16,abs(p.x)).oneMinus())
        sum.mulAssign(.84)
        sum.addAssign(rgb.mul(deskLight()).mul(moulding))
        // The curved instrument hood reflects the windscreen, with a
        // break at each A-pillar. Keep this on the moulding, off the LCDs.
        const reflected=reflect(positionViewDirection.negate(),normalView)
        const frame=smoothstep(.55,.93,abs(reflected.x)).oneMinus()
        const wash=frame.mul(smoothstep(-.1,.69,reflected.y)).mul(glint)
        // The narrow side windows break up the reflection on curved keys
        // and the return around the three instrument hoods.
        const side=abs(reflected.x.add(reflected.y.mul(.17)))
        const strip=smoothstep(.38,.57,side).mul(one.sub(smoothstep(.64,.82,side)))
        const shine=strip.mul(smoothstep(-.38,.26,reflected.y)).mul(daylight).mul(grazing.add(.12))
        sum.addAssign(vec3(.14,.20,.25).mul(shine).mul(moulding))
        sum.addAssign(vec3(.044,.075,.105).mul(glint).add(vec3(.21,.32,.43).mul(wash)))
      }).ElseIf(valmet.lessThan(.5).or(surface.lessThan(2.5)).or(surface.greaterThan(3.5)),()=>{
        const cushion=smoothstep(windows.x.sub(.87),windows.x.sub(.45),p.y)
        sum.mulAssign(cushion.mul(.26).add(.29).mul(daylight.mul(.54).add(.46)))
        sum.addAssign(rgb.mul(coachLight()))
      })
    }
    // The three screens pick out the rolled lip and the two switch banks.
    If(surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(p.z.lessThan(nose.add(1.62))),()=>{
      const depth=p.z.sub(nose)
      const lcd=one.sub(smoothstep(.04,.31,abs(depth.sub(.73))))
      const halo=cos(p.x.mul(2*Math.PI/desk.step)).mul(.36).add(.64)
      const upper=smoothstep(1.125,1.205,p.y).mul(one.sub(smoothstep(1.39,1.5,p.y)))
      const night=one.sub(daylight).mul(upper)
      const shelf=smoothstep(.06,.8,normalWorldGeometry.y).mul(one.sub(smoothstep(.49,.74,abs(p.x))))
      sum.addAssign(vec3(.041,.077,.102).mul(halo).mul(lcd).mul(night).mul(shelf))
      const keys=smoothstep(1.206,1.223,p.y).mul(smoothstep(.93,.99,depth))
      sum.addAssign(rgb.mul(keys).mul(night).mul(1.28))
      if(initialLevel.compact)sum.addAssign(rgb.mul(cabLight()))
    })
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
    const ray=paneRay()
    const coat=smoothstep(.035,.18,max(rgb.r,max(rgb.g,rgb.b)))
    // In shade the panorama can be several times brighter than the body.
    // Keep the grazing reflection, with a much fainter wash straight on.
    const share=pow(one.sub(face),4).mul(.71).add(.048).mul(coat).mul(openSky)
    const faceLight=light.indirectDiffuse.add(light.directDiffuse)
    const shadow=one.sub(smoothstep(.04,.33,max(faceLight.x,max(faceLight.y,faceLight.z))))
    sum.addAssign(rgb.mul(shadow).mul(daylight).mul(.24))
    // Black rubber stays dark beside the lacquer. The skirt turns under the body
    // and catches less light from the street than the waist of the car.
    const seal=one.sub(smoothstep(.014,.042,max(rgb.r,max(rgb.g,rgb.b))))
    const skirt=smoothstep(.16,1.08,p.y).mul(.68).add(.32)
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
const finish=select(surface.lessThan(1.5),.38,select(surface.lessThan(2.5),.88,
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
  paint.roughnessNode=finish
  paint.metalnessNode=metal
  paint.colorNode=coat
  paint.userData.panels=true
  const glass=new TramMaterial(own,stable?stableGlass:liveGlass)
  Object.assign(glass,{side:DoubleSide,vertexColors:true,transparent:true,opacity:.7,depthWrite:false,roughness:.16,forceSinglePass:true})
  return {paint:steady(paint,atlas,daylight),glass:steady(glass,atlas,daylight)}
}
