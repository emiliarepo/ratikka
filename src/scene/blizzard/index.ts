import type {Object3D,Scene} from 'three'
import {clamp,mix} from '../../core/route.js'
import type {StreetVehicle} from '../../life/people/index.js'
import {passersOf} from '../../life/answers/passers.js'
import type {Tram} from '../../life/winter/wake.js'
import {DEPTH,blizzard,blow} from '../../render/blizzard.js'
import type {Display} from '../../render/gpu/display.js'
import type {Level} from '../../render/levels.js'
import type {Casters} from '../../render/optics/distance.js'
import {LOOKS,type Look} from '../../render/passing.js'
import {createDrifts,type Drifts} from '../../render/stir/drifts.js'
import type {Sky,SkyTime} from '../../render/weather.js'
import {BlizzardLots,BlizzardPlan,LENGTH} from './plan.js'

/** The sky of the storm for all that knows only of weathers. */
const UNDER:Readonly<Look>={cloud:1,mist:.72,fall:1,fair:0,open:0,wind:1,air:.0009}
/** Which way the wind of a fair day goes. */
const FAIR=[.912,-.411] as const
/** Vehicles that press the snow at once, and how far away. */
const NEAR={reach:66,most:16}

type Routes=Parameters<typeof passersOf>[0]
type Point={x:number;y:number;z:number}
interface Tile {field?:Object3D|null;house?:Object3D|null;props?:Object3D|null}
interface City {active:ReadonlyMap<string,Tile>;layers:{bridges:Object3D}}
export interface Rules {/** The sky that the player has chosen, and whether it is the real one. */weather:string;live:boolean;/** There is no storm now, whatever the lot says. */away:boolean}

/** A snowstorm over the ride. Everything about it comes from one plan, and here the parts of the picture get what they need of it. */
export function createBlizzard(scene:Scene,display:Display,sky:Sky,level:Level,{city,routes,casters,standing}:{city:City;routes:Routes;casters:Pick<Casters,'draw'>;/** What else stands in a street and keeps the wind off. */standing:readonly Object3D[]}){
  const lots=new BlizzardLots(),near=passersOf(routes,NEAR)
  let plan:BlizzardPlan|undefined,drifts:Drifts|undefined,t=NaN,ridden=0,chosen='',laid=0
  function rest(){
    blizzard.on.value=blizzard.hard.value=blizzard.gust.value=0
    blizzard.deep.value=DEPTH*laid
  }
  return {
    lots,
    /** The plan of the storm that is on, and seconds since it began. */
    get now(){return plan&&t<=LENGTH?{plan,t}:undefined},
    /** How far its snow swallows the sounds of the city, from 0 to 1. */
    get muffles(){return Math.min(1,laid*1.5)},
    reset(){
      lots.reset()
      plan=undefined
      t=NaN
      ridden=laid=0
      chosen=''
      rest()
      drifts?.clear()
    },
    /** Before everything else that asks for the weather. */
    step(ctx:SkyTime,dt:number,{weather,live,away}:Rules){
      if(ctx.season!=='winter')laid=0
      if(away)return rest()
      ridden+=dt
      const own=ctx.season+' '+weather+live
      if(chosen&&chosen!==own&&!live)lots.end()
      chosen=own
      const at=lots.at(ridden,{season:ctx.season,weather,live})
      if(at===undefined||at>LENGTH){t=at??NaN;return rest()}
      if(!plan||at<t-1)plan=new BlizzardPlan(lots.seed)
      t=at
      const closed=plan.closed(t),{way}=plan
      laid=plan.laid(t)
      blizzard.on.value=closed
      blizzard.hard.value=plan.hard(t)
      blizzard.gust.value=plan.gust(t)
      blizzard.deep.value=DEPTH*laid
      const base=ctx.turning??{...LOOKS[ctx.weather],weather:ctx.weather},look=(key:keyof Look)=>mix(base[key],UNDER[key],closed),hard=plan.hard(t)
      ctx.weather=hard>0?'snow':closed>.6?'overcast':base.weather
      ctx.turning={cloud:look('cloud'),mist:look('mist'),fair:look('fair'),open:look('open'),wind:look('wind'),air:look('air'),fall:hard>0?clamp(hard,.02,1):base.fall,weather:ctx.weather}
      ctx.wind=mix(ctx.wind??.5,plan.wind(t),closed)
      // It turns the short way round.
      const from=Math.atan2(...FAIR),to=Math.atan2(way.x,way.z),turn=Math.atan2(Math.sin(to-from),Math.cos(to-from)),now=from+turn*clamp(t/60,0,1)
      ctx.towards=[Math.sin(now),Math.cos(now)]
    },
    /** Once a picture, after the vehicles have moved. */
    lie(dt:number,eye:Point,outside:boolean,cars:Iterable<StreetVehicle>,trams:Iterable<Tram>){
      blow(dt)
      if(level.passes!==3||display.api!=='WebGPU')return
      if(!blizzard.deep.value||!outside){drifts?.clear();return}
      if(!drifts){drifts=createDrifts(display,casters,sky.u);scene.add(drifts.mesh)}
      drifts.update(dt,eye,near(eye,cars,trams),()=>{
        const ground:Object3D[]=[city.layers.bridges],above:Object3D[]=[...standing]
        for(const {field,house,props} of city.active.values()){
          if(field)ground.push(field)
          for(const one of [house,props])if(one)above.push(one)
        }
        return {ground,standing:above}
      })
    },
    dispose(){drifts?.dispose()},
  }
}
export type Blizzard=ReturnType<typeof createBlizzard>
