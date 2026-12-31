import type {Matrix4} from 'three'
import {clamp,mix,type Route} from '../../core/route.js'
import type {Session} from '../../travel/session.js'
import type {CityView} from '../city.js'
import type {Fleet} from '../fleet.js'
import type {Slim} from '../clearance.js'
import type {Neighbours} from '../street.js'
import type {PassingSound} from '../../vehicles/long-distance/index.js'
import type {WorkSound} from '../../vehicles/workcars/index.js'
import type {Bed} from '../../audio/axles.js'
import type {Call,Floor,Placed,Sole,SoundFrame} from '../../audio/index.js'
import {initialLevel} from '../../render/levels.js'
import {Cab} from '../../travel/drive.js'
import {kinds} from '../../audio/engine/packet.js'
import {shellOf} from '../../audio/pack.js'
import {clearsSnow} from '../../life/winter/plough.js'
import {puddle} from '../../life/winter/puddle.js'
import {lookOf} from '../../life/people/body/look.js'
import {createEvents} from './events.js'
import {createHushEars,type HushMoment} from './hush.js'
import {createDoors,type Fixture} from './fixtures.js'
import {Happenings} from './happenings.js'
import {createMidnightEars,type MidnightMoment} from './midnight.js'
import {createThunderEars,type ThunderMoment} from './thunder.js'
import {createRush,type Hull} from './rush.js'
import {Echoes} from './echoes.js'
import {Outlines} from './outlines.js'
import {createOverhead} from './overhead.js'
import {bend,createRoofs,roll,round,shade,Survey,type Spot} from './survey.js'
import {awayFrom,COMES,createTrams,type Heard} from './trams.js'

/** Places something in the world. `hidden` says whether houses can stand in its way. */
export type Put=(kind:Placed['kind'],id:number,x:number,y:number,z:number,hidden?:boolean)=>Placed
interface Sources {
  city:Pick<CityView,'active'|'horizon'|'ground'>&{layers?:Pick<CityView['layers'],'bridges'>;terminus?:Pick<CityView['terminus'],'rolling'>}
  fleet:Pick<Fleet,'visible'|'player'>
  life:Pick<Neighbours,'roadUsers'|'people'|'wildlife'>&{
    lights?:Pick<Neighbours['lights'],'rows'>
    /** How often a drawn shoe of this person has come down so far. Without it their steps are counted by the metres that they walk. */
    footfalls?(id:number):number|undefined
  }
  /** Stops with a roof, and the shops of the city. */
  stops:Parameters<typeof createOverhead>[0]['stops']
  fronts:unknown
  stations?:Parameters<typeof createOverhead>[0]['stations']
  routes?:Readonly<Record<string,Route|undefined>>
  /** The bed under each route, whose joints the wheels meet. */
  bed?:(key:string)=>Bed
  happenings?:Happenings
  /** What hangs on the houses beside a place, as it is drawn there. */
  fixtures?:(eye:Spot)=>readonly Fixture[]
  /** Masts, signs and shelters beside the tracks. */
  stands?:()=>Iterable<Slim>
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
  /** What is left of the current of the mains at a place. */
  mains?:(x:number,z:number)=>number
  /** Rain that falls, from 0 to 1. */
  fall:number
  /** How wet the street is, from 0 to 1. Without it, it is wet while it rains. */
  wet?:number
  density:number
  watery:number
  water?:Spot
  /** How much ground is above the ears, from 0 to 1. */
  below:number
  hall:boolean|'passage'
  work?:WorkSound
  train?:PassingSound
  /** Only in a night of rockets: its plan, and seconds after midnight. */
  night?:Pick<MidnightMoment,'plan'|'t'>
  /** Only while a thunderstorm is on: its plan, and seconds since it began. */
  thunder?:Pick<ThunderMoment,'plan'|'t'>
  /** Only on one night in many. */
  hush?:HushMoment
}
/** What was found out about one source, and when to look again. */
interface Known {gain:number;cut:number;/** How much of that has got through by now, for a sound does not step out of a side street. */open:number;bright:number;due:number;way:number;ring:number;paved:number;setts:number;feet?:number;still:number;stick?:boolean;floor?:Floor;sole?:Sole
  /** Whether it comes round a corner, the way to that one, and how far the ear has already turned there. */
  bent:boolean;wx:number;wz:number;ox:number;oz:number;turned:number
  /** Whether a cyclist is on the brake, and when it may squeal again. */
  pads?:boolean;squeals:number}

const calls:Partial<Record<string,Call>>={pigeon:'pigeon',seagull:'gull',duck:'duck',mallard_hen:'duck',jackdaw:'crow',crow:'crow',goose:'goose',magpie:'magpie',great_tit:'tit'}
/** Metres within which cars, feet, voices and animals are looked for, and how many of each are followed. */
const ROAD=95,FEET=initialLevel.compact?13:25,TALK=17,WILD=55,CARS=initialLevel.compact?4:6,PEOPLE=initialLevel.compact?4:6,ANIMALS=3
/** Metres within which those who are not followed are still counted, and how many walkers make a street so quiet that one hears each of them from there. */
const STREET=70,LONELY=2
/** Metres within which a rain pipe and a drain are heard, and how many pipes. */
/** How hard the wind blows before a flag beats, and what the tyres of one car leave at a metre, with the houses that hide it. */
const FLIES=.12,TYRES=10**((93-100)/20)
const PIPES=16,DRAIN=11,DRIPPING=initialLevel.compact?1:2
/** Metres within which corners are looked for, and seconds in which a sound moves over to one. */
const CORNERS=140,TURNS=.35
/** Seconds in which a sound opens up as it comes round a corner, milliseconds of a step for the walls around the ears, how many fronts answer, and rays in a step. */
const OPENS=.22,WALLED=.3,FRONTS=6,RAYS=16
/** Metres within which people who wait together are heard as many, how close they stand, and how many it takes. */
const CROWD=30,CLOSE=5,MANY=4
/** How much of the wind the ears forget when the city around them falls still, in a street and high over the roofs. */
const WINDS=[.6,.9] as const
const LOOK=.35,MOVED=2.5,AGAIN=.3
/** Seconds after which a walker whose drawn feet do not move is one that nobody sees. What somebody pushes counts on from here. */
const UNSEEN=1.2,PUSHED=3e8
/** Crossings have numbers below this one, and what happens once has them above. */
const HAPPENED=5e8
/** What the floor and the roof of a car let in of the water under its own wheels and the arc on its own wire. */
const FLOOR={gain:.35,cut:4200}
/** Metres within which a bicycle's brake and a suitcase are heard, and where the numbers of suitcases begin. */
const BRAKE=26,CASES=30,ROLLING=3.2e8
/** Half the length and half the width of a vehicle, and how much air it pushes. */
const HULLS:Partial<Record<string,readonly [half:number,wide:number,big:number]>>={car:[2.2,.9,.12],van:[2.6,1,.35],lorry:[4.6,1.25,.8],bus:[5.9,1.27,.85],artic:[8.6,1.27,.9]}
/** Metres from one foot to the next. */
const STRIDE=.72
/** Seconds for which two are side by side before they are heard to talk. */
const TOGETHER=2.5
/** Half the length of a tram and of the width of its floor, in metres, how far its passengers are heard through open doors, and their number among the crowds. */
const HALF=12,ON=1.3,THROUGH=30,ABOARD=7e7
/** Metres within which the bell of a tram is looked for, how near to its middle somebody walks in its way, how far ahead, and seconds until it warns again and until the bell has rung out. A stroke needs a place among the sounds first, so none comes at once. */
const BELLS=90,WAY=1.7,AHEAD=[14,30] as const,PATIENT=45,RINGS=3.8,GONG=7e7,STROKES=[.3,.72] as const
/** Metres within which a crossing ticks, and a bird that takes off is heard. */
const TICKS=17,WINGS=32
/** How hard a bird beats its wings next to a pigeon, and how often in a second they are drawn to. */
const wings:Partial<Record<string,readonly [strong:number,pace:number]>>={pigeon:[1,5],great_tit:[.18,9],seagull:[.55,3.2],jackdaw:[.6,3.2],crow:[.65,3.2],magpie:[.5,3.2],
  duck:[.7,3.2],mallard_hen:[.7,3.2],goose:[1,3.2]}

const floorOf=(kind:string|undefined):Floor=>{
  if(kind==='steps'||kind==='passage'||kind==='platform'||kind==='hall'||kind==='station'||kind==='vestibule')return 'hall'
  if(kind==='decking')return 'wood'
  if(kind==='gravel'||kind==='soil'||kind==='sand'||kind==='ballast'||kind==='ground')return 'grit'
  if(kind==='meadow'||kind==='trees'||kind==='shrub'||kind==='garden')return 'grass'
  if(kind?.startsWith('asphalt')||kind==='cycle'||kind==='crossing')return 'asphalt'
  return 'stone'
}

/** Finds everything around the ears that makes a sound, and how the street answers. The same few objects are filled again in every step. */
export function createEars({city,fleet,life,stops,fronts,stations,bed,routes={},happenings=new Happenings(),stands=()=>[],fixtures=()=>[]}:Sources){
  const pool:Placed[]=[],placed:Placed[]=[],known=new Map<number,Known>()
  const roofs=createRoofs(city.active,key=>city.horizon?.skyline(key)),survey=new Survey(roofs),overhead=createOverhead({tiles:city.ground.tiles,stops,fronts,stations})
  // A phone keeps to the squares of the renderer.
  const outlines=initialLevel.compact?undefined:new Outlines(city.ground.tiles),echoes=outlines&&new Echoes(outlines)
  const eye={x:0,y:0,z:0},right={x:1,y:0,z:0},up={x:0,y:1,z:0},ahead={x:0,y:0,z:-1},from={x:Infinity,y:0,z:0}
  let time=0,pace=0,outside=false,gathered=0,vaulted=Infinity,covered=0,looked=-1,swept=0,floor:Floor='stone',shell=shellOf('walk',0)
  const over=(x:number,z:number)=>overhead.stone(x,z,eye.y)
  function remember(id:number){
    let row=known.get(id)
    if(!row)known.set(id,row={gain:1,cut:2e4,open:NaN,bright:2e4,due:-1,way:0,ring:0,paved:-1,setts:0,still:0,bent:false,wx:0,wz:0,ox:0,oz:0,turned:0,squeals:0})
    return row
  }
  const put:Put=(kind,id,x,y,z,hidden=true)=>{
    const sound=pool[placed.length]??={id:0,kind,x:0,y:0,z:0,gain:1,cut:2e4},dy=y-eye.y
    let dx=x-eye.x,dz=z-eye.z
    placed.push(sound)
    sound.id=id+1e9*kinds.indexOf(kind)
    sound.kind=kind
    sound.gain=1
    sound.cut=2e4
    const flat=Math.hypot(dx,dz)
    if(hidden&&flat>8){
      const row=remember(sound.id)
      if(row.due<time){
        shade(roofs,eye,x,y,z,row)
        row.bent=false
        const known=outside&&flat<CORNERS&&outlines?.ready&&echoes&&survey.exactly&&round(outlines,eye,echoes.corners,x,y,z,row)
        if(!known&&row.gain<1&&flat<CORNERS&&!initialLevel.compact)bend(roofs,eye,survey.gaps,x,y,z,row)
        // Not all of them in the same step.
        row.due=time+AGAIN*(1+.5*(id%7)/7)
      }
      const opens=Number.isNaN(row.open)?1:1-Math.exp(-pace/OPENS)
      row.open=Number.isNaN(row.open)?row.gain:row.open+(row.gain-row.open)*opens
      row.bright*=(row.cut/row.bright)**opens
      sound.gain=row.open
      sound.cut=row.bright
      const k=1-Math.exp(-pace/TURNS)
      row.turned+=(Number(row.bent)-row.turned)*k
      if(row.bent){
        const all=row.turned>.02?k:1
        row.ox+=(row.wx-row.ox)*all
        row.oz+=(row.wz-row.oz)*all
      }
      if(row.turned>.01){
        // It stays as far away as it is, or its pitch would jump. Only the direction moves.
        const ux=dx/flat*(1-row.turned)+row.ox*row.turned,uz=dz/flat*(1-row.turned)+row.oz*row.turned,long=Math.hypot(ux,uz)
        if(long>.05){dx=ux/long*flat;dz=uz/long*flat}
      }
    }
    sound.x=dx*right.x+dy*right.y+dz*right.z
    sound.y=dx*up.x+dy*up.y+dz*up.z
    sound.z=dx*ahead.x+dy*ahead.y+dz*ahead.z
    sound.type=sound.machine=sound.part=sound.speed=sound.power=sound.brake=sound.bend=sound.doors=sound.setts=sound.amount=sound.knocks=sound.foot=sound.sole=sound.deep=sound.long=sound.pace=sound.sand=sound.slip=sound.spin=sound.rough=sound.ground=sound.wavy=sound.filled=sound.keen=sound.rattle=undefined
    sound.indoor=sound.other=sound.ring=false
    sound.seed=0
    return sound
  }
  const rush=createRush(city.ground.tiles,happenings.add,stands,city.layers?.bridges)
  const trams=createTrams(bed,put,(x,y,z)=>city.ground.surface(x,z,y).kind),events=createEvents(put,survey,createDoors(city.ground.tiles,fronts),happenings.add)
  const current=createHushEars({put,spots:survey.spots,active:city.active,stops})
  let midnight:ReturnType<typeof createMidnightEars>|undefined,claps:ReturnType<typeof createThunderEars>|undefined
  const cars:Traffic[]=[],near:Walker[]=[],walkers:Walker[]=[],rest={walk:0,near:0,tyres:0}
  let hung:readonly Fixture[]=[],sought=-1,wetness=0
  const cast:Heard[]=[]

  /** How rough the ground is where somebody rolls, looked up a few times in a second. */
  function rough(row:Known,{id,x,y,z}:Spot&{id:number}){
    if(row.paved<time){
      const {kind}=city.ground.surface(x,z,y)
      row.setts=kind==='setts'||kind==='roadsetts'||kind==='granite'?.3:0
      row.paved=time+AGAIN*(1+.5*(id%5)/5)
    }
    return row.setts
  }
  function traffic({dt,season,weather}:Hearing){
    const wet=weather==='rain'
    nearest(life.roadUsers??[],ROAD,CARS,cars)
    rest.tyres=0
    let rolls=0
    for(const a of life.roadUsers??[]){
      const d2=(a.x-eye.x)**2+(a.z-eye.z)**2
      if(a.kind!=='cycle'&&d2<(2*ROAD)**2&&!cars.includes(a))rolls+=(a.speed/11)**3/d2
    }
    // Houses hide most of them.
    rest.tyres=TYRES*Math.sqrt(rolls)
    for(const a of cars){
      const sound=put('road',a.id,a.x,a.y+.5,a.z),cycle=a.kind==='cycle'
      sound.type=cycle?'cycle':season==='winter'&&clearsSnow(a)?'plough':a.type
      sound.speed=a.speed
      sound.brake=a.braking?.6:0
      sound.power=a.braking?0:.35
      sound.seed=a.id
      const row=remember(sound.id)
      sound.setts=rough(row,a)
      if(!cycle&&wetness>.1&&Math.hypot(sound.x,sound.z)<45)sound.deep=puddle(a.x-Math.sin(a.yaw)*1.3+Math.cos(a.yaw)*.75,a.z-Math.cos(a.yaw)*1.3-Math.sin(a.yaw)*.75,wetness)
      // Two cars of three have studs in their tyres. Buses and lorries have none.
      if(season==='winter'&&(a.type==='car'||a.type==='van'))sound.amount=a.id%3?1:0
      if(!cycle)continue
      // A hand on the lever before the lights. Some pads squeal, and all of them do in the rain.
      const pads=a.braking&&a.speed>2.2
      if(pads&&!row.pads&&row.squeals<time&&(a.id%3===0||wet)&&Math.hypot(sound.x,sound.z)<BRAKE){
        happenings.add('brake',a,.5+.1*Math.min(5,a.speed),{long:.35+.07*a.speed})
        row.squeals=time+15
      }
      row.pads=!!pads
      // Somebody who comes up close behind a walker rings once.
      const d=Math.hypot(sound.x,sound.z)
      if(row.ring<time&&d<11&&d>4&&a.speed>2.5&&dt>0){
        sound.ring=a.id%3===0
        row.ring=time+90
      }
    }
  }
  /** Whether a foot of this walker comes down now: the drawn one if somebody tells, or else one after every so many metres. */
  function lands(row:Known,{id,speed}:Walker,dt:number){
    const drawn=life.footfalls?.(id),was=row.feet,before=Math.floor(row.way/STRIDE)
    row.feet=drawn
    row.way+=speed*dt
    row.still=drawn===undefined||drawn!==was?0:row.still+dt
    // The limbs of whoever is out of sight wait, but one still hears them walk.
    if(drawn===undefined||row.still>UNSEEN)return Math.floor(row.way/STRIDE)!==before
    return was!==undefined&&drawn===was+1
  }
  /** What lies under somebody, looked up a few times in a second. */
  function under(row:Known,{id,x,y,z}:Spot&{id:number}){
    if(!row.floor||row.paved<time){
      row.floor=floorOf(city.ground.surface(x,z,y).kind)
      row.paved=time+AGAIN*(1+.5*(id%5)/5)
    }
    return row.floor
  }
  /** What the drawn shoes of a walker have under them. */
  function soleOf(row:Known,{id,officer,robe}:Walker,{season,weather}:Hearing):Sole{
    if(row.sole)return row.sole
    const {shoes,form,bottom}=lookOf(id,season,{proportions:true,rain:weather==='rain',officer,robe})
    // Of the low shoes of women every other pair has a heel that one hears.
    return row.sole=shoes==='shoes'?form>.5&&(id%2===0||bottom==='midi'||bottom==='skirt')?'heel':'leather':shoes==='boots'?'boot':shoes==='sneakers'?'rubber':'bare'
  }
  /** Everybody who walks: the nearest one by one, and how many more there are. In an empty street one hears a single pair of shoes from far away. */
  function feet(now:Hearing){
    const {dt}=now,all=life.people??[]
    walkers.length=0
    for(const a of all)if(a.speed>.3&&a.pose!=='cycle'&&!a.aboard&&Math.abs(a.y-eye.y)<9&&(a.x-eye.x)**2+(a.z-eye.z)**2<STREET**2)walkers.push(a)
    walkers.sort((a,b)=>(a.x-eye.x)**2+(a.z-eye.z)**2-(b.x-eye.x)**2-(b.z-eye.z)**2)
    const reach=walkers.length<=LONELY&&!initialLevel.compact?STREET:FEET
    let steps=0,walk=0,energy=0
    for(const a of walkers){
      const d=Math.hypot(a.x-eye.x,a.z-eye.z)
      if(d<.6)continue
      if(d<reach&&steps<PEOPLE){
        const sound=put('steps',a.id,a.x,a.y,a.z,reach===STREET),row=remember(sound.id)
        steps++
        sound.type=onStep(a)?'wood':under(row,a)
        // Nobody walks in a wheelchair.
        if(a.aid!=='chair'&&lands(row,a,dt)){
          sound.foot=a.speed>2.2?1:0
          sound.deep=wetness>.1&&sound.type!=='hall'?puddle(a.x,a.z,wetness):0
          // The stick comes down with every other foot.
          if(a.aid==='stick'&&(row.stick=!row.stick))happenings.add('stick',a,.8)
        }
        sound.sole=soleOf(row,a,now)
        if(a.aid==='pram'||a.aid==='chair'||a.cityBike==='pushing'){
          const wheels=put('road',PUSHED+a.id,a.x-Math.sin(a.yaw)*.6,a.y+.2,a.z-Math.cos(a.yaw)*.6,false)
          wheels.type=a.aid==='pram'||a.aid==='chair'?a.aid:'cycle'
          wheels.speed=a.speed
          wheels.seed=3*a.id
          wheels.setts=rough(remember(wheels.id),a)
        }
      }else{walk++;energy+=1/Math.max(9,d*d)}
    }
    rest.walk=walk
    rest.near=walk?Math.sqrt(energy/walk):0
  }
  function people(){
    nearest(life.people??[],TALK,10,near)
    let talks=0
    for(const [i,a] of near.entries()){
      const d=Math.hypot(a.x-eye.x,a.z-eye.z)
      if(d<.6||a.pose==='cycle'||a.aboard)continue
      // Two who stand or walk together have something to say to each other, or they are silent in good company.
      const other=near.find((b,j)=>j>i&&(b.x-a.x)**2+(b.z-a.z)**2<2.2&&Math.abs(b.speed-a.speed)<.4)
      if(!other||talks>1||(a.id+other.id)%5>2)continue
      // Whoever only passes somebody has nothing to say.
      const key=Math.min(a.id,other.id)*4096+Math.max(a.id,other.id)%4096,known=company.get(key),pair=known&&known.last>time-1?known:{from:time,last:time}
      pair.last=time
      company.set(key,pair)
      if(time-pair.from<TOGETHER&&time>TOGETHER)continue
      talks++
      for(const [k,who] of [a,other].entries()){
        const sound=put('talk',who.id,who.x,who.y+1.5,who.z)
        sound.seed=who.id*2+k
        sound.amount=(a.id%4)/4
      }
    }
  }
  /** Hard little wheels behind somebody who has a train to catch. */
  function cases(){
    let n=0
    for(const a of city.terminus?.rolling??[]){
      if((a.x-eye.x)**2+(a.z-eye.z)**2>CASES**2||n++>2)continue
      const sound=put('road',ROLLING+a.id%1e7,a.x,a.y+.1,a.z,false)
      sound.type='case'
      sound.speed=a.speed
      sound.seed=a.id
      sound.setts=rough(remember(sound.id),a)
    }
  }
  /** What drives beside the own car and pushes the air: trams, buses, lorries, and softly a car. */
  function* hulls(own:string|undefined):Generator<Hull>{
    for(const {entry,train:{route,sections},dist} of fleet.visible){
      if(dist>70**2||entry.uid===own)continue
      const {x,y,z,tx,tz}=route.pose(entry.s)
      yield {id:entry.uid,x,y:y+2,z,tx,tz,half:sections.reduce((sum,{length})=>sum+length/2,0),wide:1.2,big:1}
    }
    for(const {id,x,y,z,yaw,type='',kind} of life.roadUsers??[]){
      const hull=kind==='cycle'?undefined:HULLS[type]
      if(hull&&(x-eye.x)**2+(z-eye.z)**2<70**2)yield {id,x,y:y+1.5,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),half:hull[0],wide:hull[1],big:hull[2]}
    }
  }
  /** Where many wait close to each other, one hears that they talk, and nobody in particular. */
  function crowds(dt:number){
    nearest(life.people??[],CROWD,30,waiting)
    let most=MANY-1,x=0,y=0,z=0
    const stays=(a:Walker)=>a.speed<.5&&!a.aboard&&a.pose!=='cycle'
    for(const a of waiting)if(stays(a)){
      let n=0,ax=0,ay=0,az=0
      for(const b of waiting)if(stays(b)&&(b.x-a.x)**2+(b.z-a.z)**2<CLOSE**2&&Math.abs(b.y-a.y)<2){n++;ax+=b.x;ay+=b.y;az+=b.z}
      if(n>most){most=n;x=ax/n;y=ay/n;z=az/n}
    }
    const there=most>=MANY,jumps=(x-crowd.x)**2+(z-crowd.z)**2>64
    // Another group begins when the last one has faded.
    if(there&&jumps&&crowd.share<.03){Object.assign(crowd,{x,y,z});crowd.id++}
    const goal=there&&!((x-crowd.x)**2+(z-crowd.z)**2>64)?Math.min(1,.2+(most-MANY)/8):0,k=1-Math.exp(-dt/1.6)
    crowd.share+=(goal-crowd.share)*k
    if(goal){crowd.x+=(x-crowd.x)*k;crowd.y+=(y-crowd.y)*k;crowd.z+=(z-crowd.z)*k}
    if(crowd.share<.02)return
    const sound=put('crowd',crowd.id,crowd.x,crowd.y+1.5,crowd.z)
    sound.gain*=Math.min(1,crowd.share*4)
    sound.amount=crowd.share
    sound.seed=crowd.id*5
  }
  /** Whether somebody stands on the floor of a tram with open doors, which sounds hollow. */
  function onStep({x,z}:Spot){
    for(const {route,s,doors,far} of cast)if(doors>.3&&far<40){
      const p=route.pose(s),along=(x-p.x)*p.tx+(z-p.z)*p.tz,near=route.pose(s+along)
      if(Math.abs(along)<HALF&&Math.abs((x-near.x)*near.tz-(z-near.z)*near.tx)<ON)return true
    }
    return false
  }
  /** Those who sit in a tram are heard through its open doors, and softly behind whoever drives it. */
  function riders({view,density}:Hearing){
    const many=Math.min(1,.15+density*.7)
    if(view==='cab'){
      const sound=put('crowd',ABOARD,eye.x-ahead.x*3.5+right.x*.8,eye.y-.2,eye.z-ahead.z*3.5+right.z*.8,false)
      sound.indoor=true
      sound.gain=.2
      sound.cut=900
      sound.amount=.5*many
      sound.seed=9
      return
    }
    const tram=view==='saloon'?undefined:cast.find(({doors,far,speed})=>doors>.05&&far<THROUGH&&Math.abs(speed)<.1)
    if(!tram)return
    const {x,y,z,tx,tz}=tram.route.pose(tram.s),along=Math.max(-HALF,Math.min(HALF,(eye.x-x)*tx+(eye.z-z)*tz)),at=tram.route.pose(tram.s+along)
    const sound=put('crowd',ABOARD+1,at.x,y+1.9,at.z,false)
    sound.gain=.8*tram.doors
    sound.amount=many
    sound.seed=4
  }
  const waiting:Walker[]=[],crowd={x:Infinity,y:0,z:0,share:0,id:0}
  /** Crossings tick slowly while their lamp is red and fast while it is green, softer at night. */
  function crossings({hour,mains}:Hearing){
    let near=TICKS*TICKS,head:Spot|undefined,green=false,id=0
    for(const {walk,signals} of life.lights?.rows??[])for(const [i,at] of signals.walks.entries()){
      const d=(at.x-eye.x)**2+(at.z-eye.z)**2
      if(d>=near||Math.abs(at.y-eye.y)>4)continue
      near=d
      head=at
      green=walk==='go'
      id=Math.abs(Math.round(at.x*7+at.z*7919))*2+i%2
    }
    if(!head||(mains?.(head.x,head.z)??1)<.5)return
    const sound=put('thing',id,head.x,head.y+1.1,head.z)
    sound.type='beeper'
    sound.pace=Number(green)
    sound.gain*=hour<6.5||hour>=22?.45:1
  }
  const rung=new Map<string,number>()
  /** Who has been beside whom, and since when. */
  const company=new Map<number,{from:number;last:number}>()
  /** A driver rings for whoever walks in the way. */
  function warned(own:string|undefined,game:Session){
    const {rang}=game
    game.rang=undefined
    for(const [uid,at] of rung)if(at<time-PATIENT)rung.delete(uid)
    for(const {uid,stock,route,s,speed,far} of cast){
      const at=rung.get(uid)
      if(uid===own||far>BELLS||at===undefined&&Math.abs(speed)<2.5&&uid!==rang)continue
      const rings=uid===rang||at===undefined&&(life.people??[]).some(({x,z,speed:walks,aboard})=>{
        if(aboard||walks<.3)return false
        const p=route.pose(s),along=(x-p.x)*p.tx+(z-p.z)*p.tz
        if(along<AHEAD[0]||along>AHEAD[1])return false
        const there=route.pose(s+along)
        return Math.abs((x-there.x)*there.tz-(z-there.z)*there.tx)<WAY
      })
      if(rings)rung.set(uid,time)
      if(!rings&&(at===undefined||time-at>RINGS))continue
      const since=time-(rings?time:at!),{x,y,z,tx,tz}=route.pose(s),sound=put('gong',GONG+[...uid].reduce((h,c)=>(h*31+c.charCodeAt(0))%99991,7),x+tx*HALF,y+.6,z+tz*HALF)
      sound.type=stock
      sound.ring=STROKES.some(stroke=>since>=stroke&&since-pace<stroke)
    }
  }
  function takeOffs(){
    for(const a of life.wildlife.visible){
      const {flight,species}=a,beats=wings[species]
      if(!flight){flying.delete(a);continue}
      if(flying.get(a)===flight)continue
      flying.set(a,flight)
      if(beats&&flight.elapsed<.25&&(a.x-eye.x)**2+(a.z-eye.z)**2<WINGS**2)happenings.add('wings',a,beats[0],{long:flight.duration,pace:beats[1]})
    }
  }
  /** What the walls of the car leave of a sound outside. */
  function enclose(sound:Placed,{gain,cut}:typeof shell){
    sound.gain*=gain
    sound.cut=Math.min(sound.cut,cut)
  }
  const flying=new WeakMap<object,object>()
  function happened(inside:boolean){
    for(const {id,type,at,strong,long,pace,aboard,own} of happenings.now){
      if(aboard&&!inside)continue
      const sound=put('thing',HAPPENED+id,at.x,at.y,at.z,!aboard)
      sound.type=type
      sound.gain*=strong
      sound.long=long
      sound.pace=pace
      sound.indoor=aboard
      if(inside&&!aboard)enclose(sound,own?FLOOR:shell)
    }
  }
  function nature({season,watery,water,weather,fall,thunder,mains,wind=0}:Hearing){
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
    if(time-sought>LOOK){
      sought=time
      hung=fixtures(eye)
    }
    let vents=0,pipes=0,poles=0,well:Fixture|undefined,near=DRAIN**2
    for(const {x,y,z,id,roll} of survey.spots)if(roll<.035&&vents<1){
      const left=mains?.(x,z)??1
      if(left>.5)dead.delete(id)
      else if(!dead.has(id))dead.set(id,time)
      // Its blades still turn for a moment.
      if(time-(dead.get(id)??time)>4)continue
      vents++
      const sound=put('vent',id,x,y+1.6,z,false)
      sound.seed=id
      sound.amount=left
    }
    // Water runs for as long as it rains, and drips from the roofs while the street is wet or the snow on them melts.
    const flow=weather==='rain'?.35+.65*fall:season==='winter'?0:.09*wetness
    if(flow>.01)for(const one of hung){
      const {kind,x,y,z}=one
      if(kind==='drain'){
        const d=(x-eye.x)**2+(z-eye.z)**2
        if(d<near){near=d;well=one}
        continue
      }
      if(kind!=='pipe'||pipes>=DRIPPING||(x-eye.x)**2+(z-eye.z)**2>PIPES**2)continue
      const id=roll(x*10,z*10,6)*1e6|0
      // Not every pipe has something left after the rain.
      if(weather!=='rain'&&id%3===0)continue
      pipes++
      const sound=put('gutter',id,x,y,z,false)
      sound.type='pipe'
      sound.seed=id%997
      sound.amount=flow
    }
    if(well){
      const {x,y,z}=well,id=roll(x*10,z*10,8)*1e6|0,sound=put('gutter',1e7+id,x,y-.3,z,false)
      sound.type='drain'
      sound.seed=id%997
      sound.amount=flow
    }
    if(wind>FLIES)for(const {kind,flies,x,y,z} of hung)if(kind==='pole'&&flies&&!poles&&(x-eye.x)**2+(z-eye.z)**2<PIPES**2){
      poles++
      const sound=put('thing',roll(x*10,z*10,7)*1e6|0,x,y,z,false)
      sound.type='pole'
      sound.pace=wind
    }
  }
  const animals:Animals[number][]=[]
  /** Fans without current, and since when. */
  const dead=new Map<number,number>()
  /** Open doors let in more of what is on their side. `aside` points out of them. */
  function through(sound:Placed,open:number){
    const far=Math.hypot(sound.x,sound.z)+1,side=(sound.x*(aside.x*right.x+aside.z*right.z)+sound.z*(aside.x*ahead.x+aside.z*ahead.z))/far
    sound.gain*=1+.6*open*side
    sound.cut*=1+.4*open*side
  }
  const aside={x:0,z:0}

  return {
    /** Everything that there is to hear now. Only until the next call. */
    listen(now:Hearing):Pick<SoundFrame,'placed'|'room'|'floor'|'wind'|'rockets'|'rest'|'still'|'current'>{
      const {game,camera:{matrixWorld:{elements:e}},dt,view,doors,below,hall,season,hour,weather,density,watery,work,train}=now
      Object.assign(eye,{x:e[12],y:e[13],z:e[14]})
      Object.assign(right,{x:e[0],y:e[1],z:e[2]})
      Object.assign(up,{x:e[4],y:e[5],z:e[6]})
      Object.assign(ahead,{x:-e[8],y:-e[9],z:-e[10]})
      time+=dt
      pace=dt
      placed.length=0
      rest.walk=rest.near=rest.tyres=0
      wetness=now.wet??Number(weather==='rain')
      roofs.renew()
      const leafy=season==='winter'?.12:season==='autumn'?.6:1,inside=view==='cab'||view==='saloon',deep=below>.5,moved=Math.hypot(eye.x-from.x,eye.y-from.y,eye.z-from.z)
      shell=shellOf(view,doors)
      // In a car the walls beside the windows are what counts, and the squares are enough for them.
      outside=!inside&&!deep&&!hall
      if(outside)outlines?.gather(eye,WALLED)
      if(moved>12||outside&&gathered!==outlines?.count||time-looked>LOOK&&(moved>MOVED||time-looked>3)){
        looked=time
        Object.assign(from,eye)
        if(deep||hall)survey.enclose(deep?'tunnel':hall==='passage'?hall:'hall')
        else survey.look(eye,city.ground.tiles.get(Math.floor(eye.x/192)+'_'+Math.floor(eye.z/192)),leafy)
        const at=game.walker??eye,{kind}=city.ground.surface(at.x,at.z,at.y)
        floor=hall||deep?'hall':floorOf(kind)
        if(outside&&echoes&&outlines?.ready){
          if(moved>12)echoes.known=false
          echoes.look(eye,FRONTS)
          gathered=outlines.count
          survey.exact(echoes)
        }
      }
      // A phone only looks up in the rain.
      const above=!inside&&(weather==='rain'||view==='walk'&&!initialLevel.compact)?overhead.over(eye,leafy):undefined
      const stone=outside&&above?.share===1&&above.drum==='stone'?overhead.stone(eye.x,eye.z,eye.y):Infinity
      if(outside&&echoes&&gathered&&gathered===outlines?.count){
        if(stone<Infinity!==vaulted<Infinity)echoes.forget()
        vaulted=stone
        // After a sudden change it hurries.
        if(echoes.trace(Math.max(floor==='grass'||floor==='grit'?.8:0,season==='winter'&&weather==='snow'?.9:0),echoes.known?RAYS:3*RAYS,undefined,stone,over))survey.heard(echoes)
      }
      covered+=(Number((inside?rush.covered:!!above&&above.share===1&&above.drum==='stone')&&!deep&&!hall)-covered)*(1-Math.exp(-dt/.25))
      survey.cover(covered,survey.exactly&&!!echoes?.known&&vaulted<Infinity)
      survey.turn(from,eye,right,ahead)
      if(weather==='rain'&&above){
        const {room}=survey,{share,drum}=above
        room.roof=share
        if(share)room.drum=drum
        room.tin=0
        for(const {x,z} of survey.parked)room.tin=Math.max(room.tin,1.4-Math.hypot(x-eye.x,z-eye.z)/5)
      }
      if(time-swept>10){
        swept=time
        for(const [key,{last}] of company)if(last<time-10)company.delete(key)
        for(const [id,{due,ring}] of known)if(due<time-10&&ring<time)known.delete(id)
      }
      cast.length=0
      if(!game.walking){
        const {car,controlled,route,stock}=game,t=game.train
        cast.push({uid:controlled??'own',stock,wheels:fleet.player.springs.car.spec,route,s:car.s,speed:car.speed,doors:t.doors,flip:car.flip,far:awayFrom(eye,view,route,car.s),
          traction:t instanceof Cab?Math.max(0,t.wheels.heard):undefined,brake:t instanceof Cab?clamp(-t.wheels.heard,0,1):undefined,
          running:t instanceof Cab?t:undefined,rattle:inside&&dt>0?fleet.player.springs.rattled():0})
        if(inside){
          const {tx,tz}=route.pose(car.s),way=car.flip?-1:1
          rush.step(eye,tx*way,tz*way,hulls(controlled??'own'),dt)
        }else rush.rest()
        if(inside&&doors>0){
          const {tx,tz}=route.pose(car.s),way=(car.flip?-1:1)*('doorSide' in t&&t.doorSide===-1?-1:1)
          aside.x=-tz*way
          aside.z=tx*way
        }
      }
      if(!deep||inside)for(const {entry,stock,train:body,dist} of fleet.visible)
        if(dist<COMES**2&&entry.uid!==(game.walking?undefined:game.controlled??'own'))
          cast.push({uid:entry.uid,stock,wheels:body.springs.car.spec,route:body.route,s:entry.s,speed:entry.speed,doors:entry.doors,flip:entry.flip,far:Math.sqrt(dist)})
      cast.sort((a,b)=>a.far-b.far)
      trams(cast,view,dt,eye,season)
      if(!deep)riders(now)
      if(!deep){
        traffic(now)
        feet(now)
        people()
        crowds(dt)
        cases()
        if(!inside||doors>.3)nature(now)
        if(!inside&&!now.night&&(!initialLevel.compact||game.rang||rung.size))warned(game.walking?undefined:game.controlled??'own',game)
        if(!inside){
          takeOffs()
          crossings(now)
        }
        if(!hall)events({eye,dt,hour,season,wet:weather==='rain'||weather==='snow',density,watery,clock:game.clock,wind:now.wind??0,ahead,fixtures:hung})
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
      const {still,current:hums}=deep||hall?{still:1,current:0}:current.listen({eye,dt,hour,street:!inside||doors>.3,mains:now.mains,hush:now.hush})
      rest.tyres*=still
      happenings.pass(dt)
      if(inside)for(const sound of placed)if(!sound.indoor){
        enclose(sound,shell)
        if(doors>0)through(sound,doors)
      }
      happened(inside)
      // Houses all around take half of the wind.
      return {rockets,placed,rest,still,current:hums,room:survey.room,floor,wind:(now.wind??0)*(1-.5*survey.closed)*mix(1,still,view==='exterior'&&eye.y>120?WINDS[1]:WINDS[0])}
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
