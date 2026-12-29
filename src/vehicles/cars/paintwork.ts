import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,attribute,distance,float,floor,instanceColor,luminance,max,min,mix,normalGeometry,positionGeometry,positionLocal,property,sin,smoothstep,step,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {dress} from '../../render/dress.js'
import {bentGlass,both,bodyPaint} from '../../render/rainlight/lacquer.js'
import {streetLight} from '../../render/lamplight.js'
import {alloy,chrome,driverShirts,driverSkin,glazing,lens,tailLamp} from './coachwork.js'
import {glass} from './hull.js'
import {plateInk} from './plates.js'
import {number,steady} from '../../render/gpu/nodes.js'

export const roofSnow=number()
/** How wet the cars are, from 0 to 1. */
export const carRain=number()

type F=Node<'float'>
/** Film of the road on a car, from 0 to 1. `p` is a place on the body, from its middle on the ground, and `up` how far it faces the sky. */
function grime(p:Node<'vec3'>,up:F,marks:Node<'vec3'>){
  const own=marks.z.div(7),s=p.z.mul(5.3).add(marks.x)
  const ragged=sin(s).mul(.5).add(sin(s.mul(2.7).add(p.y.mul(9))).mul(.3)).add(sin(s.mul(6.1).sub(p.y.mul(21))).mul(.2))
  const sill=smoothstep(.12,.74,p.y.add(ragged.mul(.07))).oneMinus()
  // Each wheel throws its water backwards.
  const behind=(z:number)=>smoothstep(.12,.66,vec2(p.z.sub(z),p.y.sub(.4).mul(1.25)).length()).oneMinus()
  const tail=smoothstep(1.7,2.25,p.z).mul(smoothstep(.3,1.15,p.y).oneMinus())
  const settled=smoothstep(.5,.95,up).mul(.14)
  return max(sill.mul(.85),max(max(behind(-.93),behind(1.9)).mul(.62),max(tail.mul(.5),settled)))
    .add(ragged.mul(.05)).mul(own.mul(own).mul(.8).add(.16)).clamp(0,.94)
}

/** Lacquer for many cars at once. White takes the paint of each car. Glass, tyres and grilles keep their own colour. */
function lacquer(parked:boolean){
  const coat=varyingProperty('vec3','carTint'),finish=varyingProperty('vec3','carFinish'),kind=varyingProperty('vec3','carKind')
  const occupant=varyingProperty('float','carOccupant'),marks=varyingProperty('vec3','carMarks')
  const spot=varyingProperty('vec4','carSpot'),sheet=varyingProperty('vec2','carSheet')
  const film=property('float','carFilm')
  const enamel=kind.x,lamp=kind.y,flake=kind.z,pane=finish.x
  const paint=new SheenMaterial(both(streetLight(),bodyPaint({pane,occupant,enamel,lamp,flake,film,tint:coat,wet:carRain})))
  paint.side=T.DoubleSide
  paint.positionNode=Fn(()=>{
    const base=attribute<'vec3'>('color','vec3')
    // Resolve the builder's swatches before the body takes its individual
    // colour. Dark blue paint and a rubber tyre can be equally dark.
    const is=(hex:number)=>step(distance(base,vec3(...new T.Color(hex).toArray())),.0001)
    occupant.assign(driverShirts.reduce((mask,shirt)=>max(mask,is(shirt)),is(driverSkin)))
    const window=max(is(glazing),is(glass)),metal=max(is(alloy),is(chrome)),white=step(.999,min(base.r,min(base.g,base.b)))
    const lit=max(is(lens),is(tailLamp))
    // The plate and the dirt travel with the colour, as whole numbers on top of it.
    const code=floor(instanceColor.mul(.5)),own=instanceColor.sub(code.mul(2))
    const dye=mix(own,vec3(luminance(own)),.21)
    marks.assign(code)
    sheet.assign(attribute<'vec2'>('uv','vec2'))
    // The instance has already taken its place in the city here, so go by the shape itself.
    spot.assign(vec4(positionGeometry,normalGeometry.y))
    coat.assign(base.mul(mix(vec3(1),dye,white)))
    // White is a plain colour, and most others have flakes in them.
    const brightest=max(dye.r,max(dye.g,dye.b))
    kind.assign(vec3(white,lit,white.mul(step(.012,brightest)).mul(step(brightest,.6))))
    finish.assign(vec3(window,mix(mix(.86,.3,max(white,metal)),.13,max(window,lit)),metal.mul(.79)))
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  paint.colorNode=Fn(()=>{
    const c=coat.toVar(),p=spot.xyz
    // Wheels turn on their own, and nothing on them has a height.
    const placed=step(.5,marks.x)
    film.assign(mix(float(.3),grime(p,spot.w,marks),placed).mul(mix(float(.62),float(1),enamel)).mul(pane.mul(.7).oneMinus()).mul(occupant.oneMinus()))
    // Dust in summer, black slush off a wet street, and salt in the winter.
    const road=mix(mix(vec3(.135,.118,.096),vec3(.06,.052,.044),carRain),vec3(.36,.37,.385),roofSnow)
    c.assign(mix(c,road,film.mul(.78)))
    // The road hides much of the sky at the tyre patch and under the sill.
    c.mulAssign(mix(float(1),mix(float(.4),float(1),smoothstep(.02,.5,p.y)),placed))
    if(parked){
      // Snow settles on the upper pressings. The moving fleet keeps its cleared glass and roof.
      const snow=roofSnow.mul(enamel).mul(smoothstep(.72,.96,spot.w.abs())).mul(smoothstep(.66,1.3,p.y))
      c.assign(mix(c,vec3(.78,.83,.88),snow))
      film.assign(max(film,snow))
    }
    const at=sheet.toVar(),number=plateInk(at,marks.x,marks.y)
    c.assign(mix(c,number.mul(film.mul(-.35).add(1)),step(0,at.x)))
    return c
  })()
  paint.roughnessNode=mix(finish.y,.9,film.mul(.85))
  paint.metalnessNode=finish.z.mul(film.oneMinus())
  steady(paint,roofSnow,carRain)
  return paint
}

let shared:SheenMaterial|undefined,standing:SheenMaterial|undefined
/** Each fleet shares one lacquer. It stays for as long as the page, so nobody disposes of it. */
export const paintwork=(parked=false)=>parked?(standing??=lacquer(true)):(shared??=lacquer(false))

/** Tinted glass shows the street, and behind it a dark inside. */
export function windscreen(parked=false){
  return dress(new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:parked?.8:.5,
    depthWrite:false,shininess:65,specular:0x263039}),{},bentGlass)
}
