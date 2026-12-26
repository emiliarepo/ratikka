import * as T from 'three'
import {Fn,attribute,instanceColor,max,min,mix,positionLocal,smoothstep,step,varyingProperty,vec3} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {both,carPaint} from '../../render/rainlight/lacquer.js'
import {streetLight} from '../../render/lamplight.js'
import {steady} from '../../render/gpu/nodes.js'

/** Lacquer for many cars at once. White takes the paint of each car. Glass, tyres and grilles keep their own colour. */
function lacquer(){
  const paint=new SheenMaterial(both(streetLight(),carPaint)),coat=varyingProperty('vec3','carTint')
  paint.side=T.DoubleSide
  paint.roughnessNode=mix(.85,.34,step(.045,max(coat.r,max(coat.g,coat.b))))
  paint.positionNode=Fn(()=>{
    const base=attribute<'vec3'>('color','vec3')
    coat.assign(base.mul(mix(vec3(1),instanceColor,step(.999,min(base.r,min(base.g,base.b))))))
    // The road hides much of the sky at the tyre patch and under the sill.
    coat.mulAssign(mix(.48,1,smoothstep(.02,.4,positionLocal.y)))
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
