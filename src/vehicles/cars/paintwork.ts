import * as T from 'three'
import {Fn,attribute,distance,instanceColor,max,min,mix,positionLocal,smoothstep,step,varyingProperty,vec3} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {both,bodyPaint} from '../../render/rainlight/lacquer.js'
import {streetLight} from '../../render/lamplight.js'
import {alloy,chrome,driverShirts,driverSkin,glazing,lens,tailLamp} from './coachwork.js'
import {glass} from './hull.js'
import {steady} from '../../render/gpu/nodes.js'

/** Lacquer for many cars at once. White takes the paint of each car. Glass, tyres and grilles keep their own colour. */
function lacquer(){
  const coat=varyingProperty('vec3','carTint'),finish=varyingProperty('vec3','carFinish')
  const occupant=varyingProperty('float','carOccupant')
  const paint=new SheenMaterial(both(streetLight(),bodyPaint(finish.x,occupant)))
  paint.side=T.DoubleSide
  paint.roughnessNode=finish.y
  paint.metalnessNode=finish.z
  paint.positionNode=Fn(()=>{
    const base=attribute<'vec3'>('color','vec3')
    // Resolve the builder's swatches before the body takes its individual
    // colour. Dark blue paint and a rubber tyre can be equally dark.
    const is=(hex:number)=>step(distance(base,vec3(...new T.Color(hex).toArray())),.0001)
    occupant.assign(driverShirts.reduce((mask,shirt)=>max(mask,is(shirt)),is(driverSkin)))
    const pane=max(is(glazing),is(glass)),metal=max(is(alloy),is(chrome))
    const enamel=step(.999,min(base.r,min(base.g,base.b)))
    const gloss=max(pane,max(is(lens),is(tailLamp)))
    finish.assign(vec3(pane,mix(mix(.86,.29,max(enamel,metal)),.13,gloss),metal.mul(.79)))
    coat.assign(base.mul(mix(vec3(1),instanceColor,enamel)))
    // The road hides much of the sky at the tyre patch and under the sill.
    coat.mulAssign(mix(.33,1,smoothstep(.03,.68,positionLocal.y)))
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  paint.colorNode=coat
  steady(paint)
  return paint
}

let shared:SheenMaterial|undefined
/** The one lacquer of all moving and parked cars. It stays for as long as the page, so nobody disposes of it. */
export const paintwork=()=>shared??=lacquer()
