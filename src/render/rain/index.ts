import {MathUtils,type Object3D,type Vector3} from 'three'
import type {Display} from '../gpu/display.js'
import type {Cabin} from '../optics/cinema.js'
import type {Cover} from '../optics/cover.js'
import type {Over} from '../showers.js'
import type {Sky,SkyTime} from '../weather.js'
import {rainfall,wetness} from '../wetness.js'
import {raining,rainClock,soaking} from './air.js'
import type {RoadCar} from './cars.js'
import {drainWater} from './drains.js'
import {createSplashes,type Holds} from './splashes.js'
import {createSpray} from './spray.js'
import {createWater,type Lines,type Railed} from '../water/index.js'

interface Now extends Pick<SkyTime,'time'|'weather'|'turning'|'wet'|'season'> {night:number;below?:number;cabin?:Cabin|null}
/** What moves on the street in this picture. */
interface Street {
  eye:Vector3;/** Where it looks. */ahead:{x:number;z:number};/** How high the ground lies below the eye. */ground:number
  cars:Iterable<RoadCar>;trams:Iterable<Railed>;/** Everything that rain cannot fall into. */rooms:Iterable<Object3D>
  /** Whether the pictures that rain is drawn into are there, and seconds since the last one. */
  whole:boolean;step:number}

/** Everything that water does in a wet street and that only Ultra draws: it hangs behind wheels, leaps from whatever is hard, runs along the kerbs and
 * falls into the drains. All of it asks `wetness` and `falling` how much there is. */
export function createRain(display:Display,sky:Pick<Sky,'u'>,over:Over,lines:Lines,cover?:Cover,holds?:Holds){
  const spray=createSpray(sky,over,display.lamps),splashes=createSplashes(sky,over,cover,display.lamps,holds),water=createWater(display,sky,over,lines),drains=drainWater()
  return {
    spray,
    update(ctx:Now,{eye,ahead,ground,cars,trams,rooms,whole,step}:Street){
      const open=(ctx.below??0)<.5&&ctx.season!=='winter',rain=open?rainfall(ctx):0,wet=open?wetness(ctx):0,fresh=MathUtils.clamp(step,0,.5)
      raining.value=rain
      soaking.value=wet
      if(wet>0)rainClock.value=(rainClock.value+fresh)%600
      drains.visible=wet>.35
      splashes.update(ctx.time,whole?rain:0,ctx.night,eye,ground,rooms,cars,ctx.cabin)
      water.update(fresh,whole?wet:0,rain,eye,ahead,cars,trams)
    },
    /** The eye has gone to another place. */
    clear(){spray.clear();water.clear()},
    dispose(){spray.dispose();splashes.dispose();water.dispose()}
  }
}
