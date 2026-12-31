import type {Vector3} from 'three'
import {BATTERY,districts,mains} from '../../render/mains.js'
import {initialLevel} from '../../render/levels.js'
import type {SkyTime} from '../../render/weather.js'
import type {Happen} from '../ears/happenings.js'
import {HushLots,HushPlan,type District} from './plan.js'

/** Metres within which somebody hears the relay of a district, and how far away it sounds at least and at most. */
const HEARS=900,NEAR=9,FAR=34

/** A clear winter night on which the mains fail for a minute. One plan says when and where, and all that burns asks `ctx.mains` or `mainsAt`. */
export function createHush(happen?:Happen){
  const lots=new HushLots()
  let plan:HushPlan|undefined,t=NaN,ridden=0,placed=false
  function rest(){
    plan=undefined
    mains.on.value=mains.gone.value=mains.eyes.value=0
    mains.wire.value=1
  }
  /** A street cabinet switches the lamps of its district on. It stands on the way there. */
  function relay({x,z}:District,eye:Vector3){
    const far=Math.hypot(x-eye.x,z-eye.z)
    if(far>HEARS)return
    const way=Math.min(1,Math.max(NEAR,Math.min(FAR,far*.12))/Math.max(far,1))
    happen?.('relay',{x:eye.x+(x-eye.x)*way,y:eye.y-.6,z:eye.z+(z-eye.z)*way},.45+.55*(1-far/HEARS))
  }
  return {
    lots,
    /** Nothing drives a tram now. */
    get dead(){return !!plan&&plan.live(t)<.5},
    get now(){return plan&&{plan,t}},
    reset(){
      rest()
      lots.reset()
      ridden=0
      placed=false
    },
    /** After the storm has had its turn, and before anything asks for the light. */
    step(ctx:SkyTime,eye:Vector3,dt:number,away:boolean,busy:boolean){
      const {storm}=ctx
      ctx.hush=undefined
      ctx.mains=storm&&((x,z)=>storm.mains(x,z))
      if(away||initialLevel.compact)return rest()
      // The eye of the first picture is still where the last journey ended.
      if(!placed){placed=true;return}
      ridden+=dt
      const at=lots.at(ridden,{season:ctx.season,weather:ctx.weather,hour:ctx.hour,busy})
      if(at===undefined||plan&&at>plan.end)return rest()
      const own=plan??=new HushPlan(eye,lots.seed*2.4,lots.seed),was=t,now=t=at
      if(happen)for(const one of own.districts)if(was<one.on&&now>=one.on)relay(one,eye)
      own.districts.forEach((one,i)=>{districts[i].set(one.x,one.z,own.power(one,now),now<one.off?1e3:now<one.on?one.off-now:now-one.on)})
      mains.on.value=1
      mains.gone.value=own.gone(now)
      mains.wire.value=BATTERY+(1-BATTERY)*own.live(now)
      mains.eyes.value=own.eyes(now,eye.x,eye.z)
      ctx.hush={gone:mains.gone.value,eyes:mains.eyes.value}
      ctx.mains=(x,z,late=0)=>Math.min(own.mains(now,x,z),late?own.mains(now-late,x,z):1)*(storm?.mains(x,z)??1)
    },
  }
}
