import {clamp,mix} from '../../core/route.js'
import {random} from '../../core/random.js'
import {initialLevel} from '../../render/levels.js'
import {spills} from '../../render/shop-hours.js'
import type {District,HushPlan} from '../hush/plan.js'
import type {Put} from './index.js'
import {roll,type Still,type Spot} from './survey.js'

/** Metres that a sound covers in a second. */
export const SOUND=343
/** Seconds in which a new sound comes in at its place, before it says anything. */
const COMES=.055
/** A district is so many metres around, so nobody hears its middle from nearer than that. */
const NEAR=25
/** Whatever is farther away than this stands here instead, as loud and as late as it is over there. */
const HOLDS=60
/** The power with which a blow gets weaker with its distance, over the roofs and the frozen air. In the open it would be 1. */
const CARRIES=.48
/** No house stands between the ears and a blow up in the air, so it is stronger by this part. */
const OPEN=.9
/** Seconds in which the bed of the city goes with a district, and in which it is there again, and how many dB go with all of them. */
const GOES=.4,RETURNS=1.6,FALLS=17
/** Metres within which a relay is heard. */
const RELAYS=900
/** Metres within which something hums, seconds between two looks around, and seconds for which a fan still turns. */
const REACH=22,LOOK=.35,TURNS=4
/** Between these hours the street is quiet enough for it. */
const EVENING=21,MORNING=5
/** Which of the spots on the walls have a transformer behind their grille. */
const GRILLES=[.035,.055] as const
/** Metres over the street from which the eye counts as up in the air. */
const ALOFT=45

export interface HushMoment {plan:HushPlan;/** Seconds of it. */t:number}
const farFrom=({x,z}:{x:number;z:number},eye:Spot)=>Math.hypot(x-eye.x,z-eye.z,Math.max(0,eye.y-ALOFT))
/** Seconds of the plan at which the ears hear what a district did at `at`. */
export const heardAt=(at:number,district:{x:number;z:number},eye:Spot)=>at+Math.max(NEAR,farFrom(district,eye))/SOUND
/** How much a district counts for the ears. The own one is most of what one hears in a street, and from far above they are all alike. */
const weighs=(one:District,eye:Spot)=>one.share/(40+farFrom(one,eye))**1.5
/** What is left of the bed of the city around the ears, from 0 to 1. Each district takes its part with it when that is heard. */
export function bedOf({plan,t}:HushMoment,eye:Spot){
  let sum=0,gone=0
  for(const one of plan.districts){
    const w=weighs(one,eye)
    sum+=w
    gone+=w*clamp((t-heardAt(one.off,one,eye))/GOES,0,1)*(1-clamp((t-heardAt(one.on,one,eye))/RETURNS,0,1))
  }
  return 10**(-FALLS*gone/sum/20)
}
/** What is left of the hum over the roofs. It has no end of its own, so each part of it stops at once. */
export function humOf({plan,t}:HushMoment,eye:Spot){
  let sum=0,left=0
  for(const one of plan.districts){
    const w=weighs(one,eye)
    sum+=w
    if(t<heardAt(one.off,one,eye)||t>heardAt(one.on,one,eye))left+=w
  }
  return left/sum
}

export interface Sign {what:'dog'|'alarm'|'door'|'talk';/** Seconds after it got dark here, and for how many it goes on. */at:number;long:number;/** Radians and metres to its place. */way:number;far:number}
const FAR:Readonly<Record<Sign['what'],readonly [number,number]>>={dog:[90,210],alarm:[70,160],door:[14,38],talk:[13,30]},LONG:Readonly<Record<Sign['what'],number>>={dog:7,alarm:9.5,door:4.6,talk:9}
/** Who is there once the city is still. At least two of them, one after the other, and another night they are others. */
export function lifeOf(seed:number):Sign[]{
  const roll=random(seed*7919+11),chances={dog:.8,door:.7,talk:.75,alarm:.4},all=Object.keys(chances) as Sign['what'][]
  const order=all.map(what=>({what,by:roll()})).sort((a,b)=>a.by-b.by).map(({what})=>what),there=order.filter(what=>roll()<chances[what])
  for(const what of order)if(there.length<2&&what!=='alarm'&&!there.includes(what))there.push(what)
  const sign=(what:Sign['what'],at:number):Sign=>({what,at,long:LONG[what],way:roll()*2*Math.PI,far:mix(...FAR[what],roll())})
  const out=there.map((what,i)=>sign(what,3+(i+.8*roll())/there.length*5))
  // Later on somebody is heard once more, but no second alarm.
  for(const what of there)if(what!=='alarm'&&roll()<.6)out.push(sign(what,mix(15,32,roll())))
  return out
}

interface Sources {
  put:Put
  /** Spots on the walls of houses around the ears. */
  spots:readonly Still[]
  /** Squares of the city with the lamps of their shops. */
  active:ReadonlyMap<string,unknown>
  stops:readonly {d:{points?:readonly (readonly number[])[]}}[]
}
type Shops=readonly (readonly [lamp:readonly number[],plan:number])[]
interface Lit {house?:{userData?:{shops?:Shops}}|null;props?:{userData?:{shops?:Shops}}|null}
interface Hums extends Spot {id:number;type:'shop'|'stop'|'grille'}
export interface Around {eye:Spot;dt:number;hour:number;/** Whether anything in the street can be heard one by one. */street:boolean;mains?:(x:number,z:number)=>number;hush?:HushMoment}

/** The current of the city as one hears it: a hum that nobody notices, the blow with which a district loses it, who is there afterwards, and the relays with which it comes back. */
export function createHushEars({put,spots,active,stops}:Sources){
  const near:Hums[]=[]
  let looked=Infinity,of:HushPlan|undefined,signs:readonly (Sign&{x:number;y:number;z:number})[]=[],here:District|undefined
  function look(eye:Spot,hour:number){
    near.length=0
    const add=(type:Hums['type'],x:number,y:number,z:number,most:number)=>{
      const d=Math.hypot(x-eye.x,z-eye.z)
      if(d>REACH||Math.abs(y-eye.y)>8)return
      const one={type,x,y,z,id:roll(x*10,z*10,12)*1e6|0},same=near.filter(o=>o.type===type)
      if(same.some(o=>Math.hypot(o.x-x,o.z-z)<5))return
      if(same.length>=most){
        const last=same.reduce((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)>Math.hypot(b.x-eye.x,b.z-eye.z)?a:b)
        if(Math.hypot(last.x-eye.x,last.z-eye.z)<=d)return
        near.splice(near.indexOf(last),1)
      }
      near.push(one)
    }
    for(const tile of active.values()){
      const {house,props}=tile as Lit
      for(const shops of [house?.userData?.shops,props?.userData?.shops])for(const [[x,y,z],plan] of shops??[])
        if(Math.abs(x-eye.x)<REACH&&Math.abs(z-eye.z)<REACH&&spills(plan,hour)>.3)add('shop',x,y,z,2)
    }
    for(const stop of stops){
      const {points}=stop.d
      if(!points?.length)continue
      const [x,y,z]=points[points.length>>1]
      if(Math.abs(x-eye.x)<REACH&&Math.abs(z-eye.z)<REACH)add('stop',x,y+2.2,z,1)
    }
    for(const {x,y,z,roll} of spots)if(roll>=GRILLES[0]&&roll<GRILLES[1])add('grille',x,y-.6,z,1)
  }
  /** Something at a place far away, heard as loud, as dull and as late as over there. `at` is when it happens, and the answer says whether it sounds now. */
  function carried(type:'drop'|'relay',id:number,one:District,at:number,t:number,eye:Spot,long:number,hold:number){
    const far=Math.max(NEAR,farFrom(one,eye)),stands=Math.min(far,hold),begins=heardAt(at,one,eye)-stands/SOUND-COMES
    if(t<begins||t>begins+long)return
    let dx=one.x-eye.x,dz=one.z-eye.z,dy=-Math.max(0,eye.y-ALOFT)
    const all=Math.hypot(dx,dy,dz)
    if(all<1){dx=1;dy=dz=0}else{dx/=all;dy/=all;dz/=all}
    const sound=put('thing',6e8+id,eye.x+dx*stands,eye.y+dy*stands,eye.z+dz*stands,false)
    sound.type=type
    return {sound,far,stands}
  }
  function blows({plan,t}:HushMoment,eye:Spot){
    for(const [i,one] of plan.districts.entries()){
      const drop=carried('drop',i,one,one.off,t,eye,2.6,HOLDS)
      if(drop){
        const {sound,far,stands}=drop
        sound.gain=stands/NEAR*(NEAR/far)**CARRIES*(1+OPEN*clamp((eye.y-ALOFT)/300,0,1))
        // Air and roofs keep what is high.
        sound.cut=11e3/(1+far/90)
        sound.pace=clamp(1.15-far/420,0,1)
      }
      if(farFrom(one,eye)>RELAYS)continue
      const relay=carried('relay',100+i,one,one.on,t,eye,.8,clamp(farFrom(one,eye)*.12,9,34))
      if(relay)relay.sound.gain=.45+.55*(1-relay.far/RELAYS)
    }
  }
  function life({plan,t}:HushMoment,eye:Spot){
    if(of!==plan){of=plan;signs=[];here=undefined}
    const own=plan.district(eye.x,eye.z),since=t-own.off
    if(since<0)return
    if(!here){
      // Each has its place from now on, whoever walks away.
      here=own
      signs=lifeOf(plan.seed).map(sign=>({...sign,x:eye.x+Math.cos(sign.way)*sign.far,y:Math.min(eye.y,ALOFT),z:eye.z+Math.sin(sign.way)*sign.far}))
    }
    const dark=t-here.off
    for(const [i,{what,at,long,x,y,z}] of signs.entries()){
      if(dark<at||dark>at+long)continue
      if(what==='alarm'){
        const sound=put('thing',6e8+200+i,x,y-.8,z)
        sound.type='alarm'
        sound.cut=Math.min(sound.cut,3200)
        continue
      }
      const sound=put(what,6e8+200+i,x,y,z)
      if(what==='dog'){sound.gain*=.8;sound.cut=Math.min(sound.cut,1900);sound.amount=.6}
      else if(what==='talk'){sound.seed=Math.floor(plan.seed)%7+i*3+(Math.floor(dark/3.1)&1);sound.amount=.2}
      else sound.amount=0
    }
  }
  return {
    /** How much of the bed and of the hum over the roofs is left. */
    listen({eye,dt,hour,street,mains,hush}:Around):{still:number;current:number}{
      const night=!initialLevel.compact&&(hour>=EVENING||hour<MORNING)
      if(!night&&!hush)return {still:1,current:0}
      if(street&&night){
        looked+=dt
        if(looked>LOOK){looked=0;look(eye,hour)}
        for(const {type,x,y,z,id} of near){
          const left=mains?.(x,z)??1,own=hush?.plan.district(x,z)
          if(left<=0&&!(hush&&own&&hush.t<own.off+TURNS))continue
          const sound=put('hum',id,x,y,z,false)
          sound.type=type
          sound.amount=left
          sound.seed=id
        }
      }
      if(!hush)return {still:1,current:1}
      blows(hush,eye)
      life(hush,eye)
      return {still:bedOf(hush,eye),current:humOf(hush,eye)}
    },
  }
}
