import type {Vector3} from 'three'
import type {Display} from '../../render/gpu/display.js'
import {initialLevel} from '../../render/levels.js'
import type {Over} from '../../render/showers.js'
import {createAir,stirs} from '../../render/stir/air.js'
import {createSettled} from '../../render/stir/settled.js'
import {shakes} from '../../render/stir/tremor.js'
import type {Sky,SkyTime} from '../../render/weather.js'
import {wetness} from '../../render/wetness.js'
import {fresh} from '../../render/winter-day.js'
import {shoes} from '../../town/track/wires/lift.js'
import type {StreetVehicle} from '../people/index.js'
import type {Tram} from '../winter/wake.js'
import {createCrumbs} from './crumbs.js'
import {passersOf} from './passers.js'
import {createPowder} from './powder.js'

type Routes=Parameters<typeof passersOf>[0]
type Now=Pick<SkyTime,'weather'|'wet'|'season'|'turning'>&{night:number}
/** What a street answers when something heavy drives by. One list of all that passes feeds the wind, the ground and whatever comes loose. */
export function createAnswers(display:Display,routes:Routes,sky:Sky,layer?:Over){
  if(!stirs()||display.api!=='WebGPU')return
  // Only Ultra draws that layer.
  const over=initialLevel.passes===3?layer:undefined
  const air=createAir(display),passing=passersOf(routes),powder=over&&createPowder(sky,over,display.lamps),crumbs=over&&createCrumbs(sky,over),settled=over&&createSettled()
  return {
    air,
    /** Once a picture, after the vehicles have moved. */
    update(clock:number,step:number,ctx:Now,eye:Vector3,cars:Iterable<StreetVehicle>,trams:Iterable<Tram>,ground:(x:number,z:number)=>number|undefined,/** Whether the graphics are at Ultra now. */whole:boolean){
      const passers=passing(eye,cars,trams),winter=ctx.season==='winter',wet=wetness(ctx)
      // Fresh snow is all powder. Days later some still lies between the rails and along the kerb.
      const loose=winter?(.62+.38*fresh.value)*(1-.45*wet):0,dust=ctx.season==='spring'&&wet<.03?1:0
      air.update(step,eye,passers,whole?loose:0)
      shakes(passers,eye)
      if(!whole){powder?.clear();crumbs?.clear();return}
      powder?.update(clock,step,ctx.night,eye,passers,ground,loose,dust)
      crumbs?.update(clock,step,ctx.night,eye,shoes(),winter?.4+.6*fresh.value:0,winter?0:wet)
    },
    /** Once a picture, after the mirrors have been drawn. */
    settle(step:number,winter:boolean){settled?.update(display,step,winter)},
    clear(){powder?.clear();crumbs?.clear();air.update(NaN,{x:0,z:0},[])},
    dispose(){air.dispose();powder?.dispose();crumbs?.dispose();settled?.dispose()}
  }
}
