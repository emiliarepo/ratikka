import type {Object3D,Scene} from 'three'
import {clamp,mix,type Pose,type Route} from '../../core/route.js'
import type {StreetVehicle} from '../../life/people/index.js'
import {passersOf} from '../../life/answers/passers.js'
import type {Tram} from '../../life/winter/wake.js'
import {DEPTH,blizzard,blow} from '../../render/blizzard.js'
import type {Display} from '../../render/gpu/display.js'
import type {Level} from '../../render/levels.js'
import type {Casters} from '../../render/optics/distance.js'
import {LOOKS,type Look} from '../../render/passing.js'
import {createDrifts,type Drifts} from '../../render/stir/drifts.js'
import type {Passer} from '../../render/stir/air.js'
import type {Sky,SkyTime} from '../../render/weather.js'
import {BlizzardLots,BlizzardPlan,LENGTH} from './plan.js'

/** The sky of the storm for all that knows only of weathers. */
const UNDER:Readonly<Look>={cloud:1,mist:.72,fall:1,fair:0,open:0,wind:1,air:.0009}
/** How dark its clouds make a day. */
const GLOOM=.62
/** Which way the wind of a fair day goes. */
const FAIR=[.912,-.411] as const
/** Vehicles that press the snow at once, and how far away. */
const NEAR={reach:66,most:16}
/** Metres around the eye where trams have left tracks, to a piece of one, and how far the eye goes before the next are laid. */
const TRACKS=62,PIECE=12,ONWARDS=6

type Routes=Readonly<Record<string,Pick<Route,'pose'|'nearest'|'length'>>>
type Point={x:number;y:number;z:number}
interface Tile {field?:Object3D|null;house?:Object3D|null;props?:Object3D|null}
interface City {active:ReadonlyMap<string,Tile>;layers:{bridges:Object3D}}
export interface Rules {/** The sky that the player has chosen, and whether it is the real one. */weather:string;live:boolean;/** There is no storm now, whatever the lot says. */away:boolean}

/** A snowstorm over the ride. Everything about it comes from one plan, and here the parts of the picture get what they need of it. */
export function createBlizzard(scene:Scene,display:Display,sky:Sky,level:Level,{city,routes,casters,standing,lanes=()=>[]}:{city:City;/** Pieces of the lanes on which cars drive around a place. */lanes?:(eye:Point,reach:number)=>Iterable<Point&{tx:number;tz:number;half:number}>;routes:Routes;casters:Pick<Casters,'draw'>;/** What else stands in a street and keeps the wind off. */standing:readonly Object3D[]}){
  const lots=new BlizzardLots(),near=passersOf(routes,NEAR)
  let plan:BlizzardPlan|undefined,drifts:Drifts|undefined,t=NaN,ridden=0,chosen='',laid=0
  const trod={x:NaN,z:NaN},pose={} as Pose
  /** Trams ran here before the eye came. Their grooves are laid where the field has just begun to count. */
  function tracks(eye:Point){
    const gone=Math.max(Math.abs(eye.x-trod.x),Math.abs(eye.z-trod.z)),all=!(gone<40)
    if(gone<ONWARDS)return
    const laid=new Set<string>(),out:Passer[]=[]
    for(const route of Object.values(routes)){
      const near=route.nearest(eye.x,eye.z)
      if(near.distance>TRACKS)continue
      for(let s=Math.max(0,near.s-TRACKS*1.4);s<Math.min(route.length,near.s+TRACKS*1.4);s+=PIECE){
        const {x,y,z,tx,tz}=route.pose(s-s%PIECE+PIECE/2,0,pose),far=Math.max(Math.abs(x-eye.x),Math.abs(z-eye.z)),key=`${Math.round(x/3)} ${Math.round(z/3)}`
        if(far>TRACKS+PIECE||Math.abs(y-eye.y)>7||!all&&Math.max(Math.abs(x-trod.x),Math.abs(z-trod.z))<TRACKS-PIECE||laid.has(key))continue
        laid.add(key)
        out.push({x,z,tx,tz,half:PIECE/2+.3,wide:1.2,speed:0,bulk:.97-.05*Math.random(),nose:false,tail:false})
      }
    }
    // Cars did as well, most of them a while ago.
    for(const {x,y,z,tx,tz,half} of lanes(eye,TRACKS+PIECE)){
      if(Math.abs(y-eye.y)>7||!all&&Math.max(Math.abs(x-trod.x),Math.abs(z-trod.z))<TRACKS-PIECE)continue
      const aside=(Math.random()-.5)*.5
      out.push({x:x-tz*aside,z:z+tx*aside,tx,tz,half,wide:.95,speed:0,bulk:.06+.2*Math.random(),nose:false,tail:false})
    }
    trod.x=eye.x;trod.z=eye.z
    drifts?.tread(out)
  }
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
    /** The share of their usual speed that drivers keep: they see little, and later the street is deep. */
    get pace(){return 1-.3*Math.max(blizzard.hard.value*(.7+.3*blizzard.gust.value),laid*.6)},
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
      ctx.gloom=undefined
      if(ctx.season!=='winter')laid=0
      if(away)return rest()
      ridden+=dt
      const own=ctx.season+' '+weather+live
      if(chosen&&chosen!==own&&!live)lots.end()
      chosen=own
      const at=lots.at(ridden,{season:ctx.season,weather,live})
      if(at===undefined||at>LENGTH){t=at??NaN;if(t>LENGTH)laid=1;return rest()}
      if(!plan||at<t-1)plan=new BlizzardPlan(lots.seed)
      t=at
      const closed=plan.closed(t),{way}=plan
      laid=plan.laid(t)
      blizzard.on.value=closed
      blizzard.way.value.set(way.x,way.z)
      blizzard.hard.value=plan.hard(t)
      blizzard.gust.value=plan.gust(t)
      blizzard.deep.value=DEPTH*laid
      const base=ctx.turning??{...LOOKS[ctx.weather],weather:ctx.weather},look=(key:keyof Look)=>mix(base[key],UNDER[key],closed),hard=plan.hard(t)
      ctx.weather=hard>0?'snow':closed>.6?'overcast':base.weather
      ctx.turning={cloud:look('cloud'),mist:look('mist'),fair:look('fair'),open:look('open'),wind:look('wind'),air:look('air'),fall:hard>0?clamp(hard,.02,1):base.fall,weather:ctx.weather}
      // The lamps of the street and of the shops come on in the middle of the day.
      ctx.gloom=GLOOM*closed*(.75+.25*plan.hard(t))
      ctx.wind=mix(ctx.wind??.5,plan.wind(t),closed)
      // It turns the short way round.
      const from=Math.atan2(...FAIR),to=Math.atan2(way.x,way.z),turn=Math.atan2(Math.sin(to-from),Math.cos(to-from)),now=from+turn*clamp(t/60,0,1)
      ctx.towards=[Math.sin(now),Math.cos(now)]
    },
    /** Once a picture, after the vehicles have moved. */
    lie(dt:number,eye:Point,outside:boolean,cars:Iterable<StreetVehicle>,trams:Iterable<Tram>){
      blow(dt)
      if(level.passes!==3||display.api!=='WebGPU')return
      if(!blizzard.deep.value||!outside){drifts?.clear();trod.x=NaN;return}
      if(!drifts){drifts=createDrifts(display,casters,sky.u);scene.add(drifts.mesh)}
      tracks(eye)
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
