import * as T from 'three'
import {Fn,attribute,distance,instanceColor,luminance,max,min,mix,normalLocal,positionLocal,sin,smoothstep,step,varyingProperty,vec3} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {dress} from '../../render/dress.js'
import {both,bodyPaint,clearGlass} from '../../render/rainlight/lacquer.js'
import {streetLight} from '../../render/lamplight.js'
import {alloy,chrome,driverShirts,driverSkin,glazing,lens,tailLamp} from './coachwork.js'
import {glass} from './hull.js'
import {number,steady} from '../../render/gpu/nodes.js'
import {keepTint} from '../../render/gpu/varyings.js'

export const roofSnow=number()

/** Lacquer for many cars at once. White takes the paint of each car. Glass, tyres and grilles keep their own colour. */
function lacquer(parked:boolean){
  const coat=varyingProperty('vec3','carTint'),finish=varyingProperty('vec3','carFinish')
  const occupant=varyingProperty('float','carOccupant')
  const paint=new SheenMaterial(both(streetLight(),bodyPaint(finish.x,occupant)))
  paint.side=T.DoubleSide
  paint.roughnessNode=finish.y
  paint.metalnessNode=finish.z
  paint.positionNode=Fn(builder=>{
    const base=attribute<'vec3'>('color','vec3')
    // Resolve the builder's swatches before the body takes its individual
    // colour. Dark blue paint and a rubber tyre can be equally dark.
    const is=(hex:number)=>step(distance(base,vec3(...new T.Color(hex).toArray())),.0001)
    occupant.assign(driverShirts.reduce((mask,shirt)=>max(mask,is(shirt)),is(driverSkin)))
    const pane=max(is(glazing),is(glass)),metal=max(is(alloy),is(chrome))
    const enamel=step(.999,min(base.r,min(base.g,base.b)))
    const gloss=max(pane,max(is(lens),is(tailLamp)))
    finish.assign(vec3(pane,mix(mix(.86,.29,max(enamel,metal)),.13,gloss),metal.mul(.79)))
    const spray=smoothstep(.1,.8,positionLocal.y.add(sin(positionLocal.z.mul(4.2)).mul(.078))).oneMinus().mul(enamel)
    const lacquer=mix(instanceColor,vec3(luminance(instanceColor)),.21)
    const road=mix(lacquer,lacquer.mul(.58).add(vec3(.039,.032,.024)),spray)
    finish.y.addAssign(spray.mul(.33))
    coat.assign(base.mul(mix(vec3(1),road,enamel)))
    // The road hides much of the sky at the tyre patch and under the sill.
    coat.mulAssign(mix(.33,1,smoothstep(.03,.68,positionLocal.y)))
    if(parked){
      // Snow settles on the upper pressings. The moving fleet keeps its cleared glass and roof.
      const dust=roofSnow.mul(enamel).mul(smoothstep(.72,.96,normalLocal.y.abs())).mul(smoothstep(.66,1.3,positionLocal.y))
      coat.assign(mix(coat,vec3(.78,.83,.88),dust))
      finish.y.assign(mix(finish.y,.94,dust))
    }
    keepTint(builder)
    return positionLocal
  })()
  paint.colorNode=coat
  steady(paint)
  return paint
}

let shared:SheenMaterial|undefined,standing:SheenMaterial|undefined
/** Each fleet shares one lacquer. It stays for as long as the page, so nobody disposes of it. */
export const paintwork=(parked=false)=>parked?(standing??=lacquer(true)):(shared??=lacquer(false))

/** Tinted windscreens reveal the shaded interior through the reflected street. */
export function windscreen(parked=false){
  return dress(new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:parked?.68:.38,
    depthWrite:false,shininess:65,specular:0x263039}),{},clearGlass)
}
