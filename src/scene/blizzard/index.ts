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
import {createBow,type Bow} from '../../render/stir/bow.js'
import {createDrifts,type Drifts} from '../../render/stir/drifts.js'
import type {Over} from '../../render/showers.js'
import type {Powder} from '../../life/answers/powder.js'
import type {Passer} from '../../render/stir/air.js'
import type {Sky,SkyTime} from '../../render/weather.js'
import {BlizzardLots,BlizzardPlan,LENGTH} from './plan.js'

/** The sky of the storm for all that knows only of weathers. */
const UNDER:Readonly<Look>={cloud:1,mist:.72,fall:1,fair:0,open:0,wind:1,air:.0009}
/** Seconds after it for which untouched snow still lies on ground that comes into view. */
const LEFT=900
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
interface City {/** The ground at a place, near a height. */height(x:number,z:number,y:number):number|undefined;active:ReadonlyMap<string,Tile>;layers:{bridges:Object3D}}
export interface Rules {/** The sky that the player has chosen, and whether it is the real one. */weather:string;live:boolean;/** There is no storm now, whatever the lot says. */away:boolean}

/** A snowstorm over the ride. Everything about it comes from one plan, and here the parts of the picture get what they need of it. */
export function createBlizzard(scene:Scene,display:Display,sky:Sky,level:Level,{city,routes,casters,standing,over,powder}:{over?:Over;powder?:Pick<Powder,'fling'>;city:City;routes:Routes;casters:Pick<Casters,'draw'|'due'|'complete'>;/** What else stands in a street and keeps the wind off. */standing:readonly Object3D[]}){
  const lots=new BlizzardLots(),near=passersOf(routes,NEAR)
  let plan:BlizzardPlan|undefined,drifts:Drifts|undefined,bow:Bow|undefined,t=NaN,ridden=0,chosen='',laid=0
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
    trod.x=eye.x;trod.z=eye.z
    drifts?.tread(out)
  }
  /** Stretches of track that somebody has opened since, by squares of three metres. */
  const opened=new Set<string>(),square=(x:number,z:number)=>Math.round(x/3)+' '+Math.round(z/3)
  /** Snow before the front of a tram, from 0 to 1, as nobody can ask the card in time. */
  const stands=(x:number,z:number)=>blizzard.rest.value*laid*(opened.has(square(x,z))?.15:1)
  /** The front that pushes snow near the eye. It stays with one tram until that is gone. */
  function push(dt:number,clock:number,eye:Point,all:readonly Passer[]){
    if(!drifts)return
    const fronts=all.filter(one=>one.nose&&one.bulk===1),at=(one:Passer)=>({x:one.x+one.tx*one.half,z:one.z+one.tz*one.half,tx:one.tx,tz:one.tz,speed:one.speed}),before=bow?.front
    const places=fronts.map(at),same=before&&places.find(p=>Math.hypot(p.x-before.x,p.z-before.z)<4),near=same??places.find(p=>Math.hypot(p.x-eye.x,p.z-eye.z)<NEAR.reach)
    if(!bow){
      if(!near||!stands(near.x,near.z))return
      bow=createBow(display,sky.u,{deep:p=>drifts!.deepAt(p).x,ground:drifts.groundAt},over)
      scene.add(bow.mesh)
    }
    bow.update(dt,near)
    if(!near)return
    const much=stands(near.x,near.z),fast=clamp((near.speed-3.2)/6,0,1),rand=Math.random,{x,z,tx,tz,speed}=near,y=city.height(x,z,eye.y)
    opened.add(square(x-tx*9,z-tz*9))
    if(!powder||dt<=0||dt>.5||y===undefined)return
    // The finest of it stays behind the crest and drifts off.
    for(let n=Math.floor(speed*dt*much*fast*5+rand());n>0;n--){
      const side=rand()<.5?-1:1,back=rand()*dt*speed+rand()*2.2,out=side*(1.3+.5*back*rand())
      powder.fling(clock,x-tx*back-tz*out,y+.3+.55*fast*rand(),z-tz*back+tx*out,tx*speed*.22-tz*side*(1+1.4*rand())*fast,.35+.9*rand()*fast,tz*speed*.22+tx*side*(1+1.4*rand())*fast,1.6+2.4*rand(),.5,1.5+1.1*rand(),(.12+.2*rand())*much)
    }
  }
  function rest(){
    blizzard.on.value=blizzard.hard.value=blizzard.gust.value=0
    blizzard.deep.value=DEPTH*laid
  }
  return {
    lots,
    /** The plan of the storm that is on, and seconds since it began. */
    get now(){return plan&&t<=LENGTH?{plan,t}:undefined},
    /** What deep snow before a tram there takes from its speed, in m/s². */
    drags({x,z}:Pick<Point,'x'|'z'>,speed:number){return speed<.1?0:stands(x,z)*(.035+.0022*speed)},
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
      opened.clear()
      drifts?.clear()
      bow?.clear()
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
      if(at===undefined||at>LENGTH){
        t=at??NaN
        if(t>LENGTH)laid=1
        blizzard.rest.value=t>LENGTH&&t<LENGTH+LEFT&&(lots.rests??(plan??=new BlizzardPlan(lots.seed)).rests)?1:0
        return rest()
      }
      if(!plan||at<t-1)plan=new BlizzardPlan(lots.seed)
      t=at
      const clock=lots.fixed&&lots.hurry!==1?lots.fixed+ridden:t
      const closed=plan.closed(t),{way}=plan
      laid=plan.laid(t)
      blizzard.rest.value=lots.rests??plan.rests?1:0
      blizzard.on.value=closed
      blizzard.way.value.set(way.x,way.z)
      blizzard.hard.value=plan.hard(t)
      blizzard.gust.value=plan.gust(t,clock)
      blizzard.deep.value=DEPTH*laid
      const base=ctx.turning??{...LOOKS[ctx.weather],weather:ctx.weather},look=(key:keyof Look)=>mix(base[key],UNDER[key],closed),hard=plan.hard(t)
      ctx.weather=hard>0?'snow':closed>.6?'overcast':base.weather
      ctx.turning={cloud:look('cloud'),mist:look('mist'),fair:look('fair'),open:look('open'),wind:look('wind'),air:look('air'),fall:hard>0?clamp(hard,.02,1):base.fall,weather:ctx.weather}
      // The lamps of the street and of the shops come on in the middle of the day.
      ctx.gloom=GLOOM*closed*(.75+.25*plan.hard(t))
      ctx.wind=mix(ctx.wind??.5,plan.wind(t,clock),closed)
      // It turns the short way round.
      const from=Math.atan2(...FAIR),to=Math.atan2(way.x,way.z),turn=Math.atan2(Math.sin(to-from),Math.cos(to-from)),now=from+turn*clamp(t/60,0,1)
      ctx.towards=[Math.sin(now),Math.cos(now)]
    },
    /** Once a picture, after the vehicles have moved. */
    lie(dt:number,eye:Point,outside:boolean,cars:Iterable<StreetVehicle>,trams:Iterable<Tram>,clock=0){
      blow(dt)
      if(level.passes!==3||display.api!=='WebGPU')return
      if(!blizzard.deep.value||!outside){drifts?.clear();bow?.clear();trod.x=NaN;return}
      if(!drifts){drifts=createDrifts(display,casters,sky.u);scene.add(drifts.mesh)}
      if(!blizzard.rest.value)tracks(eye)
      const passing=near(eye,cars,trams)
      drifts.update(dt,lots.hurry,eye,passing,()=>{
        const ground:Object3D[]=[city.layers.bridges],above:Object3D[]=[...standing]
        for(const {field,house,props} of city.active.values()){
          if(field)ground.push(field)
          for(const one of [house,props])if(one)above.push(one)
        }
        return {ground,standing:above}
      })
      push(dt,clock,eye,passing)
    },
    dispose(){bow?.dispose();drifts?.dispose()},
  }
}
export type Blizzard=ReturnType<typeof createBlizzard>
