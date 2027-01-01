import type {Scene,Vector3} from 'three'
import type {StormNow} from '../../core/storm.js'
import {clamp,mix,mod,smooth} from '../../core/route.js'
import type {Level} from '../../render/levels.js'
import type {Look,Turning} from '../../render/passing.js'
import {LOOKS} from '../../render/passing.js'
import {stormy} from '../../render/sky.js'
import {REPEATS,storm} from '../../render/storm.js'
import {sunPosition,type Sky,type SkyTime} from '../../render/weather.js'
import {createBolts} from './bolt.js'
import {createLitter} from './litter.js'
import {EASES,GUST,LENGTH,LONG,StormLots,StormPlan,shine,swell} from './plan.js'

/** The sky of a storm for all that knows only of weathers. */
const UNDER:Readonly<Look>={cloud:1,mist:.34,fall:1,fair:0,open:0,wind:.86,air:.0009}
/** Metres a second at which its lumps climb, and metres towards it at which drops can already be seen. */
const CLIMBS=3.2,SIGHT=45
/** The share of a clear day that is left inside it. */
const DARK=.215
/** What a strike keeps for somebody who wants no flashes: a soft glow in the cloud. */
const SOFT=.3
/** What the first gust adds to the wind behind its front, and which way the wind of a fair day goes. */
const SQUALL=.9,FAIR=[.912,-.411] as const

type Frame=SkyTime&{night:number}
const fallsIn=({weather}:Turning)=>weather==='rain'||weather==='overcast'
/** A closed sky on its way, by `k`, to one with fair clouds. */
function opened(from:Turning,k:number):Turning{
  const to=LOOKS.clouds,look=(key:keyof Look)=>mix(from[key],to[key],k)
  return {cloud:look('cloud'),mist:look('mist'),fair:look('fair'),open:look('open'),wind:look('wind'),air:look('air'),fall:look('fall'),weather:k>.5?'clouds':from.weather}
}
export interface Rules {/** The sky that the player has chosen, and whether it is the real one. */weather:string;live:boolean;/** There is no storm now, whatever the plan says. */away:boolean}

/** A thunderstorm over the ride. Everything about it comes from one plan, and here the parts of the picture get what they need of it. */
export function createThunderstorm(scene:Scene,sky:Sky,level:Level,ground:{height(x:number,z:number):number|undefined}){
  const lots=new StormLots(),drawn=stormy(),bolts=drawn?createBolts(scene,sky,ground):undefined,litter=drawn?createLitter(scene,sky,level.deep?1:.5,ground):undefined
  let plan:StormPlan|undefined,t=NaN,ridden=0,chosen='',on=false,placed=false
  const sight={x:0,z:0}
  function rest(){
    if(on){
      storm.on.value=storm.pour.value=storm.bow.value=storm.clear.value=storm.dip.value.w=0
      for(const place of storm.places)place.w=0
      bolts?.clear()
      litter?.clear()
    }
    on=false
  }
  return {
    lots,
    /** The plan of the storm that is on, and seconds since it began, for the thunder. */
    get now(){return on&&plan?{plan,t}:undefined},
    reset(){
      rest()
      lots.reset()
      plan=undefined
      ridden=0
      chosen=''
      placed=false
    },
    /** Before everything else that asks for the weather. */
    step(ctx:Frame,eye:Vector3,dt:number,{weather,live,away}:Rules){
      ctx.storm=undefined
      ctx.towards=FAIR
      if(away)return rest()
      // The eye of the first picture is still where the last journey ended.
      if(!placed){placed=true;return rest()}
      ridden+=dt
      const thunder=live&&!!lots.outside?.(),own=ctx.season+' '+weather+live+thunder
      if(chosen&&chosen!==own){
        // Real thunder brings one to a ride that has begun without.
        if(thunder&&!on){lots.reset();ridden=0}
        else if(!(live&&on))lots.end()
      }
      chosen=own
      const sun=sunPosition(ctx.hour,ctx.season,undefined,ctx.date),at=lots.at(ridden,{hour:ctx.hour,season:ctx.season,weather,live,thunder,sun})
      if(at===undefined||at>LENGTH)return rest()
      if(!plan||at<t-1)plan=new StormPlan({x:eye.x,z:eye.z},sun,lots.seed)
      t=at
      on=true
      plan.strike(t,eye,sight)
      const {x,z}=eye,{way,aside,inward,aim}=plan,b=plan.behind(t,x,z),left=plan.left(t,x,z),gloom=plan.gloom(t,x,z),wind=plan.wind(t,x,z),lead=plan.lead(t),grown=plan.grown(t)
      ctx.storm={...plan.news(t),...gloom} satisfies StormNow
      storm.pour.value=gloom.pour
      storm.foot.value=clamp(ground.height(x,z)??eye.y-2,eye.y-12,eye.y-1.2)
      if(drawn){
        storm.on.value=1
        storm.eye.value.set(x,z)
        storm.way.value.set(way.x,way.z)
        storm.aside.value.set(aside.x,aside.z)
        storm.inward.value.set(inward.x,inward.z)
        // The day fades where the eye is, and the storm stays as dark as it was.
        storm.level.value=Math.min(1,DARK/(1-.785*gloom.gloom))
        storm.behind.value=b
        storm.across.value=(x-aim.x)*aside.x+(z-aim.z)*aside.z
        storm.left.value=left
        storm.along.value=(z-aim.z-way.z*lead)*inward.x-(x-aim.x-way.x*lead)*inward.z
        storm.under.value=plan.under
        storm.grown.value=grown
        storm.shift.value.set(mod(x-way.x*lead,REPEATS),mod(z-way.z*lead,REPEATS))
        storm.churn.value=mod(-CLIMBS*t,REPEATS)
        storm.rain.value=grown*(1-.62*smooth((b-EASES)/900))
        storm.clear.value=plan.cleared(t,x,z)
        storm.bow.value=plan.bow?storm.clear.value:0
        const dip=plan.dip(t)
        storm.dip.value.set(dip?.x??0,dip?.z??0,dip?.reach??1,dip?.lost??0)
      }
      // Without a cloud of its own the whole sky darkens as it comes.
      const over=(drawn?smooth((b+70)/600):smooth((b+2600)/2700))*smooth((left-plan.under*(drawn?1:.4)-100)/700)
      const real:Turning=ctx.turning??{...LOOKS[ctx.weather],weather:ctx.weather}
      // Real thunder is told of as rain. The sky opens first, so that one can see the cloud come.
      const opens=live&&fallsIn(real)?smooth(t/40)*(1-smooth((t-LENGTH+60)/60)):0,base=opens?opened(real,opens):real,rain=Math.max(plan.rain(t,x,z),plan.rain(t,x-way.x*SIGHT,z-way.z*SIGHT))
      const look=(key:keyof Look)=>mix(base[key],UNDER[key],over)
      ctx.weather=rain>0?'rain':over>.6?'overcast':base.weather
      ctx.turning={cloud:look('cloud'),mist:look('mist'),fair:look('fair'),open:look('open'),wind:look('wind'),air:look('air'),fall:rain>0?Math.min(1,rain):base.fall,weather:ctx.weather}
      // The gust front is a line in the city, and all that bends asks the one wind how hard it blows there.
      const line=b+GUST
      ctx.wind=mix(ctx.wind??.5,wind.strength,wind.share)
      if(line>-900&&line<1400)ctx.squall={x:x+way.x*line,z:z+way.z*line,east:way.x,south:way.z,force:SQUALL}
      ctx.towards=[mix(FAIR[0],wind.x,wind.share),mix(FAIR[1],wind.z,wind.share)]
    },
    /** Before the sky works out its own light. */
    restore(){bolts?.restore()},
    /** After it. `open` is how much of the sky the eye could see, from 0 to 1. */
    light(ctx:Frame,eye:Vector3,forward:Vector3,clock:number,dt:number,open:number,reduced:boolean){
      sight.x=forward.x
      sight.z=forward.z
      if(!on||!plan||!drawn)return
      const {x,z}=eye,shining=plan.strikesSoFar.filter(({at})=>t-at<LONG)
      storm.places.forEach((place,i)=>{
        const one=shining[shining.length-1-i]
        if(one)place.set(one.x-x,one.top-eye.y,one.z-z,(reduced?swell(t-one.at)*SOFT:shine(t-one.at,one.id))*one.power)
        else place.w=0
      })
      const great=reduced?undefined:shining.find(one=>one.great)
      bolts?.light(great&&{strike:great,now:shine(t-great.at,great.id)*great.power,pieces:plan.channel(great,ground.height(great.x,great.z)??0)},eye,open,1-plan.sunny(t,x,z))
      litter?.update(clock,dt,ctx.night,eye,forward,plan.wind(t,x,z),clamp(1-plan.rain(t,x,z)*9,0,1)*open)
    },
    dispose(){bolts?.dispose();litter?.dispose()},
  }
}
export type Thunderstorm=ReturnType<typeof createThunderstorm>
