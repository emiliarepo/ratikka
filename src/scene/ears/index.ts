import type {Matrix4} from 'three'
import type {Route} from '../../core/route.js'
import type {Session} from '../../travel/session.js'
import type {CityView} from '../city.js'
import type {Fleet} from '../fleet.js'
import type {Neighbours} from '../street.js'
import type {PassingSound} from '../../vehicles/long-distance/index.js'
import type {WorkSound} from '../../vehicles/workcars/index.js'
import type {Bed} from '../../audio/axles.js'
import type {Call,Floor,Placed,SoundFrame} from '../../audio/index.js'
import {kinds} from '../../audio/engine/packet.js'
import {shellOf} from '../../audio/pack.js'
import {createEvents} from './events.js'
import {createMidnightEars,type MidnightMoment} from './midnight.js'
import {createThunderEars,type ThunderMoment} from './thunder.js'
import {createOverhead} from './overhead.js'
import {createRoofs,shade,Survey,type Spot} from './survey.js'
import {awayFrom,createTrams,type Heard} from './trams.js'

/** Places something in the world. `hidden` says whether houses can stand in its way. */
export type Put=(kind:Placed['kind'],id:number,x:number,y:number,z:number,hidden?:boolean)=>Placed
interface Sources {
  city:Pick<CityView,'active'|'horizon'|'ground'>
  fleet:Pick<Fleet,'visible'|'player'>
  life:Pick<Neighbours,'roadUsers'|'people'|'wildlife'>
  /** Stops with a roof, and the shops of the city. */
  stops:Parameters<typeof createOverhead>[0]['stops']
  fronts:unknown
  stations?:Parameters<typeof createOverhead>[0]['stations']
  routes?:Readonly<Record<string,Route|undefined>>
  /** The bed under each route, whose joints the wheels meet. */
  bed?:(key:string)=>Bed
}
export interface Hearing {
  game:Session
  camera:{matrixWorld:Matrix4}
  dt:number
  view:NonNullable<SoundFrame['view']>
  doors:number
  hour:number
  season:string
  weather:string
  wind?:number
  /** Rain that falls, from 0 to 1. */
  fall:number
  density:number
  watery:number
  water?:Spot
  /** How much ground is above the ears, from 0 to 1. */
  below:number
  hall:boolean
  work?:WorkSound
  train?:PassingSound
  /** Only in a night of rockets: its plan, and seconds after midnight. */
  night?:Pick<MidnightMoment,'plan'|'t'>
  /** Only while a thunderstorm is on: its plan, and seconds since it began. */
  thunder?:Pick<ThunderMoment,'plan'|'t'>
}
/** What was found out about one source, and when to look again. */
interface Known {gain:number;cut:number;due:number;way:number;ring:number;paved:number;setts:number}

const calls:Partial<Record<string,Call>>={pigeon:'pigeon',seagull:'gull',duck:'duck',mallard_hen:'duck',jackdaw:'crow',crow:'crow',goose:'goose',magpie:'magpie',great_tit:'tit'}
/** Metres within which cars, feet, voices and animals are looked for, and how many of each are followed. */
const ROAD=95,FEET=13,TALK=17,WILD=55,CARS=9,PEOPLE=4,ANIMALS=3
const LOOK=.35,MOVED=2.5,AGAIN=.3
/** Metres from one foot to the next. */
const STRIDE=.72

const floorOf=(kind:string|undefined):Floor=>{
  if(kind==='steps'||kind==='passage'||kind==='platform'||kind==='hall'||kind==='station'||kind==='vestibule')return 'hall'
  if(kind==='decking')return 'wood'
  if(kind==='gravel'||kind==='soil'||kind==='sand'||kind==='ballast'||kind==='ground')return 'grit'
  if(kind==='meadow'||kind==='trees'||kind==='shrub'||kind==='garden')return 'grass'
  if(kind?.startsWith('asphalt')||kind==='cycle'||kind==='crossing')return 'asphalt'
  return 'stone'
}

/** Finds everything around the ears that makes a sound, and how the street answers. The same few objects are filled again in every step. */
export function createEars({city,fleet,life,stops,fronts,stations,bed,routes={}}:Sources){
  const pool:Placed[]=[],placed:Placed[]=[],known=new Map<number,Known>()
  const roofs=createRoofs(city.active,key=>city.horizon?.skyline(key)),survey=new Survey(roofs),overhead=createOverhead({tiles:city.ground.tiles,stops,fronts,stations})
  const eye={x:0,y:0,z:0},right={x:1,y:0,z:0},up={x:0,y:1,z:0},ahead={x:0,y:0,z:-1},from={x:Infinity,y:0,z:0}
  let time=0,looked=-1,swept=0,floor:Floor='stone',shell=shellOf('walk',0)
  function remember(id:number){
    let row=known.get(id)
    if(!row)known.set(id,row={gain:1,cut:2e4,due:-1,way:0,ring:0,paved:-1,setts:0})
    return row
  }
  const put:Put=(kind,id,x,y,z,hidden=true)=>{
    const sound=pool[placed.length]??={id:0,kind,x:0,y:0,z:0,gain:1,cut:2e4},dx=x-eye.x,dy=y-eye.y,dz=z-eye.z
    placed.push(sound)
    sound.id=id+1e9*kinds.indexOf(kind)
    sound.kind=kind
    sound.x=dx*right.x+dy*right.y+dz*right.z
    sound.y=dx*up.x+dy*up.y+dz*up.z
    sound.z=dx*ahead.x+dy*ahead.y+dz*ahead.z
    sound.gain=1
    sound.cut=2e4
    sound.type=sound.machine=sound.part=sound.speed=sound.power=sound.brake=sound.bend=sound.doors=sound.setts=sound.amount=sound.knocks=sound.foot=undefined
    sound.indoor=sound.other=sound.ring=false
    sound.seed=0
    if(hidden&&dx*dx+dz*dz>64){
      const row=remember(sound.id)
      if(row.due<time){
        shade(roofs,eye,x,y,z,row)
        // Not all of them in the same step.
        row.due=time+AGAIN*(1+.5*(id%7)/7)
      }
      sound.gain=row.gain
      sound.cut=row.cut
    }
    return sound
  }
  const trams=createTrams(bed,put),events=createEvents(put,survey)
  let midnight:ReturnType<typeof createMidnightEars>|undefined,claps:ReturnType<typeof createThunderEars>|undefined
  const cars:Traffic[]=[],near:Walker[]=[],cast:Heard[]=[]

  function traffic({dt}:Hearing){
    nearest(life.roadUsers??[],ROAD,CARS,cars)
    for(const a of cars){
      const sound=put('road',a.id,a.x,a.y+.5,a.z),cycle=a.kind==='cycle'
      sound.type=cycle?'cycle':a.type
      sound.speed=a.speed
      sound.brake=a.braking?.6:0
      sound.power=a.braking?0:.35
      sound.seed=a.id
      const row=remember(sound.id)
      if(row.paved<time){
        const {kind}=city.ground.surface(a.x,a.z,a.y)
        row.setts=kind==='setts'||kind==='roadsetts'||kind==='granite'?.3:0
        row.paved=time+AGAIN*(1+.5*(a.id%5)/5)
      }
      sound.setts=row.setts
      if(!cycle)continue
      // Somebody who comes up close behind a walker rings once.
      const d=Math.hypot(sound.x,sound.z)
      if(row.ring<time&&d<11&&d>4&&a.speed>2.5&&dt>0){
        sound.ring=a.id%3===0
        row.ring=time+90
      }
    }
  }
  function people({dt}:Hearing){
    nearest(life.people??[],TALK,10,near)
    let feet=0,talks=0
    for(const [i,a] of near.entries()){
      const d=Math.hypot(a.x-eye.x,a.z-eye.z)
      if(d<.6||a.pose==='cycle'||a.aboard)continue
      if(a.speed>.3&&d<FEET&&feet<PEOPLE){
        const sound=put('steps',a.id,a.x,a.y,a.z,false),row=remember(sound.id),before=Math.floor(row.way/STRIDE)
        feet++
        row.way+=a.speed*dt
        sound.type=floor
        if(Math.floor(row.way/STRIDE)!==before)sound.foot=a.speed>2.2?1:0
      }
      // Two who stand or walk together have something to say to each other, or they are silent in good company.
      const other=near.find((b,j)=>j>i&&(b.x-a.x)**2+(b.z-a.z)**2<2.2&&Math.abs(b.speed-a.speed)<.4)
      if(!other||talks>1||(a.id+other.id)%5>2)continue
      talks++
      for(const [k,who] of [a,other].entries()){
        const sound=put('talk',who.id,who.x,who.y+1.5,who.z)
        sound.seed=who.id*2+k
        sound.amount=(a.id%4)/4
      }
    }
  }
  function nature({season,watery,water,weather,fall,thunder}:Hearing){
    // Before a thunderstorm no bird sings.
    if(thunder&&thunder.plan.hushed(thunder.t,eye.x,eye.z))animals.length=0
    else nearest(life.wildlife.visible,WILD,ANIMALS,animals)
    for(const {seed,species,x,y,z} of animals){
      const call=calls[species]
      if(!call)continue
      const sound=put('bird',Math.floor(seed*1e6)%1e8,x,y+.3,z)
      sound.type=call
      sound.seed=seed
      sound.amount=.6
    }
    if(water&&watery>.2){
      const dx=eye.x-water.x,dz=eye.z-water.z,d=Math.hypot(dx,dz)
      // The nearest square of water is 12 m wide, and the waves break at its edge.
      if(d<70)put('shore',1,water.x+dx/Math.max(d,1)*6,water.y,water.z+dz/Math.max(d,1)*6,false)
    }
    let vents=0,pipes=0
    for(const {x,y,z,id,roll} of survey.spots){
      if(roll<.035&&vents<2){
        vents++
        const sound=put('vent',id,x,y+1.6,z,false)
        sound.seed=id
      }else if(roll>.8&&pipes<2&&(weather==='rain'||season==='spring'&&roll>.95)){
        pipes++
        const sound=put('gutter',id,x,y-1.3,z,false)
        sound.seed=id
        sound.amount=weather==='rain'?.35+.65*fall:.12
      }
    }
  }
  const animals:Animals[number][]=[]

  return {
    /** Everything that there is to hear now. Only until the next call. */
    listen(now:Hearing):Pick<SoundFrame,'placed'|'room'|'floor'|'wind'|'rockets'>{
      const {game,camera:{matrixWorld:{elements:e}},dt,view,doors,below,hall,season,hour,weather,density,watery,work,train}=now
      Object.assign(eye,{x:e[12],y:e[13],z:e[14]})
      Object.assign(right,{x:e[0],y:e[1],z:e[2]})
      Object.assign(up,{x:e[4],y:e[5],z:e[6]})
      Object.assign(ahead,{x:-e[8],y:-e[9],z:-e[10]})
      time+=dt
      placed.length=0
      roofs.renew()
      const leafy=season==='winter'?.12:season==='autumn'?.6:1,inside=view==='cab'||view==='saloon',deep=below>.5,moved=Math.hypot(eye.x-from.x,eye.y-from.y,eye.z-from.z)
      shell=shellOf(view,doors)
      if(moved>12||time-looked>LOOK&&(moved>MOVED||time-looked>3)){
        looked=time
        Object.assign(from,eye)
        if(deep||hall)survey.enclose(deep?'tunnel':'hall')
        else survey.look(eye,city.ground.tiles.get(Math.floor(eye.x/192)+'_'+Math.floor(eye.z/192)),leafy)
        const at=game.walker??eye,{kind}=city.ground.surface(at.x,at.z,at.y)
        floor=hall||deep?'hall':floorOf(kind)
      }
      survey.turn(from,eye,right,ahead)
      if(weather==='rain'&&!inside){
        const {room}=survey,{share,drum}=overhead.over(eye,leafy)
        room.roof=share
        if(share)room.drum=drum
        room.tin=0
        for(const {x,z} of survey.parked)room.tin=Math.max(room.tin,1.4-Math.hypot(x-eye.x,z-eye.z)/5)
      }
      if(time-swept>10){
        swept=time
        for(const [id,{due,ring}] of known)if(due<time-10&&ring<time)known.delete(id)
      }
      cast.length=0
      if(!game.walking){
        const {car,controlled,route,stock}=game,t=game.train
        cast.push({uid:controlled??'own',stock,wheels:fleet.player.springs.car.spec,route,s:car.s,speed:car.speed,doors:t.doors,flip:car.flip,far:awayFrom(eye,view,route,car.s),
          traction:'traction' in t?t.traction:undefined,brake:'brake' in t?t.brake:undefined})
      }
      if(!deep||inside)for(const {entry,stock,train:body,dist} of fleet.visible)
        if(dist<170**2&&entry.uid!==(game.walking?undefined:game.controlled??'own'))
          cast.push({uid:entry.uid,stock,wheels:body.springs.car.spec,route:body.route,s:entry.s,speed:entry.speed,doors:entry.doors,flip:entry.flip,far:Math.sqrt(dist)})
      cast.sort((a,b)=>a.far-b.far)
      trams(cast,view,dt)
      if(!deep){
        traffic(now)
        people(now)
        if(!inside||doors>.3)nature(now)
        if(!hall)events({eye,dt,hour,season,wet:weather==='rain'||weather==='snow',density,watery,clock:game.clock})
        for(const {x,y,z,id,roll} of survey.parked)if((roll*97+game.clock/240)%1<.04){
          // Somebody only wants to carry something in.
          const sound=put('road',5e6+id,x,y,z)
          sound.type='van'
          sound.speed=0
          sound.seed=5
          break
        }
        if(work){
          const sound=put('road',8e6,work.x,work.y+1,work.z)
          sound.type=work.stock
          sound.speed=work.speed
          sound.power=.5
        }
        if(train){
          const sound=put('road',9e6,train.x,train.y+1.5,train.z)
          sound.type='kauko'
          sound.speed=train.speed
        }
      }
      let rockets:SoundFrame['rockets']
      if(now.night&&!deep&&!hall)rockets=(midnight??=createMidnightEars({put,roofs,routes})).listen({...now.night,eye,ahead,dt,trams:game.mode==='drive'?game.traffic.filter(({uid})=>uid!==game.controlled&&uid!==game.displaced):game.traffic,
        driven:game.mode==='ride'?game.controlled??undefined:undefined,rang:game.lastBellTime})
      else midnight?.rest()
      // It is heard under a roof as well.
      if(now.thunder&&!deep)rockets??=(claps??=createThunderEars(roofs)).listen({...now.thunder,eye,ahead,dt})
      else claps?.rest()
      if(inside)for(const sound of placed)if(!sound.indoor){
        sound.gain*=shell.gain
        sound.cut=Math.min(sound.cut,shell.cut)
      }
      // Houses all around take half of the wind.
      return {rockets,placed,room:survey.room,floor,wind:(now.wind??0)*(1-.5*survey.closed)}
    },
  }
  type Animals=Neighbours['wildlife']['visible']
  type Traffic=NonNullable<Neighbours['roadUsers']>[number]
  type Walker=NonNullable<Neighbours['people']>[number]
  /** The nearest few, without a new list in every step. */
  function nearest<P extends Spot>(all:readonly P[],reach:number,most:number,out:P[]){
    out.length=0
    for(const p of all)if((p.x-eye.x)**2+(p.z-eye.z)**2<reach*reach)out.push(p)
    out.sort((a,b)=>(a.x-eye.x)**2+(a.z-eye.z)**2-(b.x-eye.x)**2-(b.z-eye.z)**2)
    if(out.length>most)out.length=most
  }
}
