import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,attribute,cameraPosition,distance,float,floor,fwidth,instanceColor,luminance,max,min,mix,normalGeometry,positionGeometry,positionLocal,positionWorld,property,sin,smoothstep,step,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {dress} from '../../render/dress.js'
import {both,bodyPaint,plainPaint,tintedGlass} from '../../render/rainlight/lacquer.js'
import {streetLight} from '../../render/lamplight.js'
import {SEAM,alloy,chrome,driverShirts,driverSkin,glazing,lens,tailLamp} from './coachwork.js'
import {glass} from './hull.js'
import {plateInk,registered} from './plates.js'
import {number,steady,within} from '../../render/gpu/nodes.js'
import {keepTint} from '../../render/gpu/varyings.js'
import {initialLevel} from '../../render/levels.js'
import {cleared,fresh} from '../../render/winter-day.js'

export const roofSnow=number()
/** How far the wet streets of late autumn have greyed what drives there, from 0 to 1. */
export const muddy=number()
/** How wet the cars are, from 0 to 1. */
export const carRain=number()
/** How hard it rains or snows on the glass right now, and the clock that the wipers go by. */
export const falling=number(),wiperClock=number()

type F=Node<'float'>
/** Half the gap between two panels, in metres. */
const GAP=.0035
/** How much of a pixel the gap between two panels fills. A thin line grows fainter with distance and never breaks up. */
function gap(across:F){
  const wide=fwidth(across).mul(SEAM).max(1e-5).toVar()
  return float(GAP).add(wide.mul(.5)).sub(across.abs().mul(SEAM)).div(wide).clamp(0,1).mul(min(1,float(2*GAP).div(wide)))
}

/** Film of the road on a car, from 0 to 1. `p` is a place on the body, from its middle on the ground, and `up` how far it faces the sky. */
export function grime(p:Node<'vec3'>,up:F,marks:Node<'vec3'>){
  const {dirt,front,rear}=registered(marks),own=dirt.div(7),s=p.z.mul(5.3).add(marks.x)
  const ragged=sin(s).mul(.5).add(sin(s.mul(2.7).add(p.y.mul(9))).mul(.3)).add(sin(s.mul(6.1).sub(p.y.mul(21))).mul(.2))
  // Large wheels throw it higher.
  const reach=smoothstep(3.3,5,rear.sub(front)).mul(.6).add(1).toVar(),y=p.y.div(reach).toVar()
  const sill=smoothstep(.1,.8,y.add(ragged.mul(.07))).oneMinus()
  // Each wheel throws its water backwards.
  const behind=(axle:F)=>smoothstep(.18,.74,vec2(p.z.sub(axle).sub(.36).mul(.72),y.sub(.36).mul(1.2)).length()).oneMinus()
  const tail=smoothstep(.45,.95,p.z.sub(rear)).mul(smoothstep(.35,1.5,y.add(ragged.mul(.12))).oneMinus())
  const settled=smoothstep(.5,.95,up).mul(.14)
  return max(sill.mul(.85),max(max(behind(front),behind(rear)).mul(.7),max(tail.mul(.62),settled)))
    .add(ragged.mul(.05)).mul(own.mul(own).mul(.76).add(.15)).clamp(0,.94)
}

/** What a point of the body is made of. White takes the paint of each car. Glass, tyres and grilles keep their own colour. */
function swatch(){
  const base=attribute<'vec3'>('color','vec3')
  // Resolve the builder's swatches before the body takes its individual
  // colour. Dark blue paint and a rubber tyre can be equally dark.
  const is=(hex:number)=>step(distance(base,vec3(...new T.Color(hex).toArray())),.0001)
  const occupant=driverShirts.reduce((mask,shirt)=>max(mask,is(shirt)),is(driverSkin))
  const window=max(is(glazing),is(glass)),metal=max(is(alloy),is(chrome)),white=step(.999,min(base.r,min(base.g,base.b)))
  const lit=max(is(lens),is(tailLamp))
  // The plate and the dirt travel with the colour, as whole numbers on top of it.
  const code=floor(instanceColor.mul(.5)).toVar(),own=instanceColor.sub(code.mul(2)).toVar()
  // No white car in a street is as white as its chip.
  const grey=luminance(own).toVar(),dye=mix(own,vec3(grey),.21).mul(grey.mul(-.3).add(1)).toVar()
  return {occupant,window,metal,white,lit,code,dye,
    // Wheels carry the dust of their own brakes.
    colour:base.mul(mix(vec3(metal.mul(-.6).add(1)),dye,white)),
    roughness:mix(mix(.86,mix(.42,.17,white),max(white,metal)),.13,max(window,lit))}
}

/** Dust in summer, black slush off a wet street, and salt in the winter. */
export const roadFilm=()=>mix(mix(vec3(.135,.118,.096),vec3(.06,.052,.044),carRain),vec3(.36,.37,.385),roofSnow)

/** Lacquer for phones. The corners of the triangles know all that they can, and hand on no more than two values. */
function plainLacquer(parked:boolean){
  const coat=within('vec4','carTint'),finish=within('vec2','carFinish')
  const paint=new SheenMaterial(both(streetLight(),plainPaint(coat.a,step(.01,finish.y))))
  paint.side=T.DoubleSide
  paint.positionNode=Fn(builder=>{
    const {occupant,window,metal,white,lit,code,colour,roughness}=swatch(),p=positionGeometry,up=normalGeometry.y
    // Wheels are drawn apart and turn, so none of them has a lower half of its own.
    const known=step(.5,code.x),sheet=attribute<'vec2'>('uv','vec2').x,plate=step(0,sheet).mul(step(sheet,1.5))
    const film=smoothstep(.1,.8,p.y.add(sin(p.z.mul(4.2)).mul(.078))).oneMinus().mul(white).mul(known).mul(.45).toVar()
    const c=mix(mix(colour,roadFilm(),film),vec3(.7),plate).toVar()
    const low=smoothstep(.02,.5,p.y).mul(.42).add(smoothstep(.3,1.25,p.y).mul(.26)).add(.32)
    c.mulAssign(mix(float(1),mix(low,1,smoothstep(.45,.9,up)),known))
    if(parked){
      const snow=roofSnow.mul(white).mul(smoothstep(.72,.96,up.abs())).mul(smoothstep(.66,1.3,p.y))
      c.assign(mix(c,vec3(.78,.83,.88),snow))
      film.assign(max(film,snow))
    }
    coat.assign(vec4(c,max(white.mul(plate.oneMinus()),max(max(window,lit).mul(2),occupant.mul(3)))))
    finish.assign(vec2(mix(roughness,.9,film.mul(.85)),metal.mul(.79)))
    keepTint(builder)
    return positionLocal
  })()
  paint.colorNode=coat.rgb
  paint.roughnessNode=finish.x
  paint.metalnessNode=finish.y
  steady(paint,roofSnow,carRain)
  return paint
}

/** Lacquer for many cars at once. */
function lacquer(parked:boolean){
  const coat=within('vec3','carTint'),finish=within('vec3','carFinish'),kind=within('vec3','carKind')
  const occupant=varyingProperty('float','carOccupant'),marks=varyingProperty('vec3','carMarks')
  const spot=varyingProperty('vec4','carSpot'),sheet=varyingProperty('vec2','carSheet')
  const film=property('float','carFilm')
  const enamel=kind.x,lamp=kind.y,flake=kind.z,pane=finish.x
  const paint=new SheenMaterial(both(streetLight(),bodyPaint({pane,occupant,enamel,lamp,metal:step(.01,finish.z),flake,film,wet:carRain})))
  paint.side=T.DoubleSide
  paint.positionNode=Fn(builder=>{
    const {occupant:person,window,metal,white,lit,code,dye,colour,roughness}=swatch()
    marks.assign(code)
    sheet.assign(attribute<'vec2'>('uv','vec2'))
    // A separate head uses many skin and hair colours, all inside the glass.
    occupant.assign(initialLevel.deep&&!parked?max(person,step(sheet.x,-1.5)):person)
    // The instance has already taken its place in the city here, so go by the shape itself.
    spot.assign(vec4(positionGeometry,normalGeometry.y))
    coat.assign(colour)
    // White is a plain colour, and most others have flakes in them.
    const brightest=max(dye.r,max(dye.g,dye.b))
    kind.assign(vec3(white,lit,white.mul(step(.012,brightest)).mul(step(brightest,.6))))
    finish.assign(vec3(window,roughness,metal.mul(.79)))
    keepTint(builder)
    return positionLocal
  })()
  paint.colorNode=Fn(()=>{
    const c=coat.toVar(),p=spot.xyz,at=sheet.toVar(),line=gap(at.y).mul(step(2,at.x)).toVar(),{known,first,second}=registered(marks)
    film.assign(mix(float(.3),grime(p,spot.w,marks),known).mul(mix(float(.62),float(1),enamel)).mul(pane.mul(.7).oneMinus()).mul(occupant.oneMinus()))
    c.assign(mix(c,roadFilm(),film.mul(.78)))
    // The car itself keeps the sky from the road beside it, so its sides get less light the lower they are.
    const low=smoothstep(.02,.5,p.y).mul(.42).add(smoothstep(.3,1.25,p.y).mul(.26)).add(.32)
    c.mulAssign(mix(float(1),mix(low,1,smoothstep(.45,.9,spot.w)),known))
    c.assign(mix(c,vec3(.004),line))
    film.assign(max(film,line))
    if(parked){
      // Snow settles on the upper pressings. The moving fleet keeps its cleared glass and roof.
      // Close by on Ultra it lies on the car as a blanket of its own.
      const flat=cleared?max(fresh,smoothstep(70,100,distance(positionWorld,cameraPosition))):1
      const snow=roofSnow.mul(enamel).mul(smoothstep(.72,.96,spot.w.abs())).mul(smoothstep(.66,1.3,p.y)).mul(flat)
      c.assign(mix(c,vec3(.78,.83,.88),snow))
      film.assign(max(film,snow))
    }
    c.assign(mix(c,plateInk(at,first,second).mul(film.mul(-.35).add(1)),step(0,at.x).mul(step(at.x,1.5))))
    return c
  })()
  paint.roughnessNode=mix(finish.y,.9,film.mul(.85))
  paint.metalnessNode=finish.z.mul(film.oneMinus())
  steady(paint,roofSnow,carRain)
  return paint
}

let shared:SheenMaterial|undefined,standing:SheenMaterial|undefined
const mixed=(parked:boolean)=>initialLevel.compact?plainLacquer(parked):lacquer(parked)
/** Each fleet shares one lacquer. It stays for as long as the page, so nobody disposes of it. */
export const paintwork=(parked=false)=>parked?(standing??=mixed(true)):(shared??=mixed(false))

/** Glass that shows the street, and behind it a dark inside. The windows of a car are bent, and those of a van and a bus are flat.
 * `through` is how much light comes out. */
export function windscreen(through:number,curved=true){
  return dress(new T.MeshPhongMaterial({vertexColors:true,transparent:true,depthWrite:false,shininess:2600,specular:0x263039}),{},tintedGlass(through,curved))
}
