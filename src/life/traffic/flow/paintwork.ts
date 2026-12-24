import * as T from 'three'
import {Fn,attribute,instanceColor,min,mix,positionLocal,step,varyingProperty,vec3} from 'three/tsl'
import {LitMaterial} from '../../../render/gpu/lit.js'
import {both,carPaint} from '../../../render/rainlight/lacquer.js'
import {streetLight} from '../../../render/lamplight.js'
import {steady} from '../../../render/gpu/nodes.js'

/** Lacquer for many cars at once. White takes the paint of each car. Glass, tyres and grilles keep their own colour. */
export function paintwork(side:T.Side=T.DoubleSide){
  const paint=new LitMaterial(both(streetLight(),carPaint)),coat=varyingProperty('vec3','carTint')
  paint.side=side
  paint.positionNode=Fn(()=>{
    const base=attribute<'vec3'>('color','vec3')
    coat.assign(base.mul(mix(vec3(1),instanceColor,step(.999,min(base.r,min(base.g,base.b))))))
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  paint.colorNode=coat
  steady(paint)
  return paint
}
