import {Vector3,type PerspectiveCamera} from 'three'
import {DEPTH,blizzard} from '../../render/blizzard.js'
import type {Display} from '../../render/gpu/display.js'
import {initialLevel} from '../../render/levels.js'
import type {Cabin} from '../../render/optics/cinema.js'
import type {Over} from '../../render/showers.js'
import {createAir,stirs} from '../../render/stir/air.js'
import {createSettled} from '../../render/stir/settled.js'
import {shakes} from '../../render/stir/tremor.js'
import type {Sky,SkyTime} from '../../render/weather.js'
import {rainfall,wetness} from '../../render/wetness.js'
import {SUNKEN,fresh,laden} from '../../render/winter-day.js'
import {shoes} from '../../town/track/wires/lift.js'
import type {StreetVehicle} from '../people/index.js'
import type {Tram} from '../winter/wake.js'
import {createBoughs} from './boughs.js'
import {createCrumbs} from './crumbs.js'
import {createFlock,type Floor} from './flock.js'
import {createGroove,type Wheeled} from './groove.js'
import {passersOf} from './passers.js'
import {createRattles,type Rattle} from './rattle.js'
import type {Site} from '../../town/buildings/shopfronts/pavement.js'
import type {Tile} from '../../town/ground/spatial.js'
import {createPowder} from './powder.js'

type Routes=Parameters<typeof passersOf>[0]&Parameters<typeof createFlock>[0]
type Now=Pick<SkyTime,'weather'|'wet'|'season'|'turning'>&{night:number;cabin?:Cabin|null}
/** Ground in which rails lie without a groove. */
const green=new Set(['meadow','garden','soil','ground','gravel','trees','shrub','ballast'])
/** What a street answers when something heavy drives by. One list of all that passes feeds the wind, the ground and whatever comes loose. */
export function createAnswers(display:Display,routes:Routes,sky:Sky,layer?:Over,/** What stands on the pavements near the eye, and where its sounds go. */street?:{standing():Iterable<Site>;happen:Rattle;/** The city around, with its trees. */tiles:ReadonlyMap<string,Tile>}){
  if(!stirs()||display.api!=='WebGPU')return
  // Only Ultra draws that layer.
  const over=initialLevel.passes===3?layer:undefined
  const air=createAir(display),passing=passersOf(routes),powder=over&&createPowder(sky,over,display.lamps),crumbs=over&&createCrumbs(sky,over,display.lamps),boughs=crumbs&&street&&createBoughs(crumbs.add),settled=over&&createSettled(),groove=over&&createGroove(sky,over,routes,display.lamps),flock=createFlock(routes),rattles=street&&createRattles(street.happen),around=passersOf(routes,{reach:115,most:80,still:true}),ahead=new Vector3()
  return {
    air,
    /** Birds between the rails, for whoever draws the animals. */
    birds:flock.shown,
    /** Once a picture, after the vehicles have moved. */
    update(clock:number,step:number,ctx:Now,camera:PerspectiveCamera,cars:Iterable<StreetVehicle>,trams:Iterable<Tram&Wheeled>,floor:(x:number,z:number)=>Floor,/** Whether the graphics are at Ultra now. */whole:boolean){
      const eye=camera.position,passers=passing(eye,cars,trams),winter=ctx.season==='winter',wet=wetness(ctx)
      // Fresh snow is all powder. Days later some still lies between the rails and along the kerb.
      const loose=winter?(.62+.38*fresh.value)*(1-.45*wet)*(1+.6*blizzard.deep.value/DEPTH):0,dust=ctx.season==='spring'&&wet<.03?1:0
      air.update(step,eye,passers,whole?loose:0)
      shakes(passers,eye)
      if(street)rattles?.update(step,eye,passers,street.standing())
      // By day, and few in heavy rain or in the cold.
      camera.getWorldDirection(ahead)
      flock.update(step,eye,ahead,around(eye,cars,trams),floor,ctx.night>.4?0:(1-.85*rainfall(ctx))*(winter?.6:1))
      if(!whole){powder?.clear();crumbs?.clear();groove?.clear();return}
      powder?.update(clock,step,ctx.night,eye,passers,(x,z)=>floor(x,z).y,loose,dust)
      groove?.update(clock,step,ctx.night,eye,trams,winter?0:wet,rainfall(ctx),(x,z)=>!green.has(floor(x,z).kind))
      crumbs?.update(clock,step,ctx.night,eye,shoes(),winter?.4+.6*fresh.value:0,winter?0:wet,Array.from(trams,({train})=>train.sections.flatMap(({group})=>group??[])).flat(),ctx.cabin)
      if(street)boughs?.update(clock,step,eye,passers,street.tiles.values(),winter?0:wet,winter?Math.max(0,laden.value-SUNKEN)/(1-SUNKEN):0,winter?+(ctx.weather==='snow'):rainfall(ctx))
    },
    /** Drops from a tree on the roof above the ears, from 0 to 1. */
    get patter(){return boughs?.patter??0},
    /** Once a picture, after the mirrors have been drawn. */
    settle(step:number,winter:boolean){settled?.update(display,step,winter)},
    powder,
    clear(){boughs?.clear();powder?.clear();crumbs?.clear();groove?.clear();flock.clear();rattles?.clear();air.update(NaN,{x:0,z:0},[])},
    dispose(){air.dispose();powder?.dispose();crumbs?.dispose();groove?.dispose();settled?.dispose()}
  }
}
