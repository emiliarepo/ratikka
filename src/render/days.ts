import {clamp,mix,smooth} from '../core/route.js'
import {LOOKS,type Turning} from './passing.js'
import type {Season,Weather} from './weather.js'

/* What stands in the sky on a day. The weather that the player picks, or that the station reports, only says how much of the sky is covered. What
 * covers it follows from the air: its pressure, how damp it is near the ground, half way up and where the ice clouds are, how hard it blows there,
 * and how long ago the last front passed. Nothing here is a picture of a sky. */

export interface Air {
  /** Hectopascals at the level of the sea. */
  pressure:number
  /** From 0 to 1, below two kilometres, up to six, and above. */
  damp:readonly [low:number,mid:number,high:number]
  /** Metres a second at the same heights. */
  wind:readonly [low:number,mid:number,high:number]
  /** Hours since the last front, and below 0 until the next. */
  front:number
}
/** What can stand in the sky, each from 0 to 1 where nothing else is said. */
export interface DaySky {
  /** The cloudiness of the weather that this day has, from which a shower or the next weather leads away. */
  from:number
  /** How far the sun and the deep blue of a clear day come through. */
  open:number
  /** The share of the sky with heaps, how wide and how tall they are beside the largest ones, and metres to their bases. */
  heaps:number;wide:number;tall:number;base:number
  /** How far wind has torn them. */
  torn:number
  /** Where they stand: 1 only inland, 0 everywhere and -1 only far out over the sea. */
  ashore:number
  /** Small clouds in rows and flocks half way up. */
  rows:number
  /** The milky veil of high cloud. */
  veil:number
  /** Threads of ice, how far the wind draws them into hooks, and how long the trails of planes last. */
  ice:number;hooks:number;trails:number
  /** How far a closed deck lies in rolls. */
  rolls:number
  /** Stale air: how far the pale edge of the sky reaches up. */
  pale:number
  /** Which part of all clouds is overhead, from 0 to 255. */
  field:number
}
/** The sun as the height of a unit vector to it, and how much warmer it makes the land than the sea is, from 0 to 1. */
export interface Ground {height:number;warm:number}
export const WARM:Readonly<Record<Season,number>>={spring:.75,summer:1,autumn:.4,winter:.05}
const ramp=(x:number,from:number,to:number)=>smooth((x-from)/(to-from))

/** A closed deck close to the ground: damp air under a lid of warmer air, or a front overhead. */
const lidOf=({damp,front}:Air)=>Math.max(ramp(damp[0],.7,.84),front<0?ramp(front,-2.5,-.5)*ramp(damp[1],.4,.7):0)

/** What this air makes of the sky over such a ground. */
export function skyOf(air:Air,{height,warm}:Ground,weather:Weather):DaySky{
  const {pressure,damp:[low,mid,high],wind:[breeze,aloft,jet],front}=air
  const sinking=ramp(pressure,1014,1030),near=front<0?ramp(front,-13,-1.5):0,behind=front<0?0:1-ramp(front,2,9)
  const heat=ramp(height,.12,.6)*warm,torn=behind*ramp(breeze,6,12)
  // Warm ground makes heaps from what is damp, and sinking air keeps them low or lets none grow.
  const grown=heat*ramp(low,.38,.72)*(1-.75*sinking)
  // The breeze from the sea holds the shore clear. In the evening the sea is the warmer one, and a bank stands far out.
  const calm=1-ramp(breeze,4,7),evening=warm*(1-ramp(height,.12,.4))*calm*ramp(low,.5,.7),ashore=heat*calm>evening?ramp(heat*calm,.45,.65):0-ramp(evening,.2,.45)
  const overcast=weather==='overcast'?1:0,veil=near*ramp(high,.4,.75)*(1-overcast),ice=ramp(high,.3,.75)*(1-.6*veil)*(1-overcast),rows=ramp(mid,.5,.82)*(1-.5*sinking)*(1-.7*veil)*(1-overcast)
  const heaps=clamp(Math.max(.72*grown,.7*torn,.75*Math.max(0,-ashore))*(1-ramp(veil,.1,.6))*(1-overcast),0,.8)
  return {
    from:LOOKS[weather].cloud,open:(1-overcast)*(1-.75*veil)*(1-.35*ramp(heaps,.4,.7)),
    heaps,wide:clamp(.42+.5*grown*(1-sinking)+.35*torn+.4*Math.max(0,-ashore),.35,1),tall:clamp(.45+.95*grown*(1-sinking)-.1*torn+1.1*Math.max(0,-ashore),.4,1.6),base:mix(mix(1700,800,low),620,torn),torn,ashore,
    rows,veil,ice,hooks:ramp(jet,22,42),trails:ramp(high,.3,.5)*(1-.8*veil)*(1-overcast),
    rolls:ramp(aloft-breeze,0,6)*mix(.45,1,ramp(breeze,2,7)),pale:sinking*(1-ramp(breeze,4,8))*(1-overcast),field:0,
  }
}

/** The share of the sky that is covered, as an observer in the city would call it. Heaps that stand only inland or far out over the sea leave it blue. */
export const coverOf=({heaps,ashore,rows,veil,ice}:DaySky)=>1-(1-heaps*(1-.8*Math.abs(ashore)))*(1-.7*rows)*(1-.6*veil)*(1-.2*ice)
/** The weather that the station would report of such air. Rain and mist are not its business. */
export const reported=(air:Air,ground:Ground)=>lidOf(air)>.5?'overcast':coverOf(skyOf(air,ground,'clouds'))>.3?'clouds':'clear'

/** What somebody in the street would call such a day. */
export type Kind='lid'|'torn'|'rows'|'veil'|'bank'|'inland'|'hooks'|'ice'|'heaps'|'plain'
export const kindOf=(sky:DaySky):Kind=>sky.from===LOOKS.overcast.cloud?'lid':sky.torn>.4?'torn':sky.rows>.5?'rows':sky.veil>.4?'veil':
  sky.heaps>.12&&sky.ashore<-.5?'bank':sky.heaps>.15&&sky.ashore>.5?'inland':sky.ice>.45&&sky.hooks>.5?'hooks':sky.heaps>.15?'heaps':sky.ice>.45?'ice':'plain'

/** How damp the air near the ground is in each season. The dark months lie under low cloud. */
const DAMP:Readonly<Record<Season,number>>={spring:.52,summer:.55,autumn:.68,winter:.74}
/** Any air that Helsinki has in this season. Highs and lows pass every few days, each with its front. */
export function airOf(roll:()=>number,season:Season):Air{
  // Three even numbers make a bell that never runs far.
  const bell=()=>(roll()+roll()+roll()-1.5)*2/1.5
  const front=-20+84*roll(),near=Math.exp(-Math.abs(front)/9),pressure=1015+13*bell()-9*near,dry=(pressure-1015)*.011
  const damp=(mean:number,spread:number)=>clamp(mean+spread*bell()-dry,0,1),low=Math.max(1,5.5+4*bell()-dry*9+(front>0?6*near:0)),mid=low*1.5+3+4*bell()
  return {pressure,front,damp:[damp(DAMP[season],.24),damp(.36+(front<0?.3*near:0),.3),damp(.3+(front<0?.55*Math.exp(front/14):0),.34)],wind:[low,Math.max(low,mid),Math.max(8,24+16*bell())]}
}
/** Air from which such a weather comes. Whoever picks a clear sky gets one of the skies that people call clear. */
export function airFor(roll:()=>number,season:Season,weather:Weather,ground:Ground):Air{
  let best=airOf(roll,season)
  for(let i=0;i<60;i++){
    if(reported(best,ground)===weather)return best
    best=airOf(roll,season)
  }
  // Nothing fits, as in a white night: the plainest air of that weather.
  return weather==='overcast'?{pressure:1010,damp:[.9,.5,.3],wind:[5,9,20],front:30}:weather==='clouds'?{pressure:1012,damp:[.6,.72,.4],wind:[5,10,20],front:20}:{pressure:1030,damp:[.3,.2,.2],wind:[3,6,15],front:50}
}

const PARTS=['open','heaps','wide','tall','base','torn','ashore','rows','veil','ice','hooks','trails','rolls','pale'] as const
/** The largest step from one sky to another, for whoever has to notice that this is another day. */
export const apart=(a:DaySky,b:DaySky)=>Math.max(...PARTS.map(part=>Math.abs(a[part]-b[part])/(part==='base'?1500:1)))
/** How far a shower or another weather has closed the sky of the day. */
export const closing=(from:number,cloud:number)=>smooth((cloud-from)/.15)

/** Numbers from 0 to 1 that follow from a seed alone. */
export const dice=(seed:number)=>()=>{
  seed=seed+0x6d2b79f5|0
  let t=Math.imul(seed^seed>>>15,1|seed)
  t=t+Math.imul(t^t>>>7,61|t)^t
  return ((t^t>>>14)>>>0)/4294967296
}
/** How high the sun stands at noon, which decides what a day may bring. */
const NOON:Readonly<Record<Season,number>>={spring:.66,summer:.79,autumn:.42,winter:.14}
/** How much there is to see in a sky. */
const sights=({rows,torn,veil,heaps,ashore,ice,hooks,trails,pale,rolls}:DaySky)=>3*rows+2*torn+2*veil+1.6*heaps*(1+.5*Math.abs(ashore))+ice*(1.2+.4*hooks)+.5*trails+.3*rolls-.6*pale
const DRAWN=24
/** The air at noon of a date, counted in days. Each date draws a few and ranks them by what there is to see. Steps of the golden section choose the rank: over
 * a year all ranks come equally often, so rare skies stay rare, and within a week no two are neighbours. */
export function airOn(today:number,season:Season,weather:Weather):Air{
  const roll=dice(today*7+[...`${season} ${weather}`].reduce((sum,c)=>sum*31+c.charCodeAt(0)|0,0)),ground={height:NOON[season],warm:WARM[season]}
  const drawn=Array.from({length:DRAWN},()=>{const air=airFor(roll,season,weather,ground);return {air,seen:sights(skyOf(air,ground,weather))}}).sort((a,b)=>a.seen-b.seen)
  return drawn[Math.floor(today*.6180339887%1*DRAWN)]!.air
}
/** How fast the sky follows the sun and the front, as a share of the way in a second. */
const PACE=1/240
export interface Asked {season:Season;weather:Weather;/** The height of the sun. */height:number;hour:number;live?:boolean;date?:Date;turning?:Turning}
/** The day of a trip. A real date has the same sky for everybody, and every other trip draws one. The air moves on with the clock, so a front that is a few
 * hours away comes nearer, and the heaps of the noon sink together in the evening. */
export function createDays(random:()=>number=Math.random){
  let air:Air|undefined,shown:DaySky|undefined,last:string|undefined,was=0,rained=false,field=0
  const days={
    /** Air that never changes, for pictures. */
    held:undefined as Air|undefined,
    /** The same day for every trip with such a season and weather, for pictures. */
    fixed:false,
    step(seconds:number,{season,weather,height,hour,live=false,date,turning}:Asked):DaySky{
      // Under rain, snow and mist lies a closed deck. What comes after rain comes behind a front.
      const wet=weather==='rain'||weather==='snow',base=wet||weather==='mist'?'overcast':weather,ground={height,warm:WARM[season]}
      // The day in Helsinki, two or three hours ahead, wherever the player is.
      const today=date?Math.round((date.getTime()/36e5-hour+2.5)/24):0,picked=`${season} ${weather} ${live}`,key=`${picked} ${today}`
      const behind=(from:Air):Air=>({...from,front:1,wind:[Math.max(from.wind[0],10),Math.max(from.wind[1],14),from.wind[2]]})
      if(!air||key!==last){
        const roll=days.fixed?dice([...`${season} ${weather}`].reduce((sum,c)=>sum*31+c.charCodeAt(0)|0,0)):random
        if(!air)field=today?today*97%256:Math.floor(roll()*256)
        if(today){const noon=airOn(today,season,base);air={...noon,front:noon.front+hour-12}}
        else air=airFor(roll,season,base,ground)
        if(rained&&!wet)air=behind(air)
        // The real weather turns slowly, and so does one date into the next. A choice of the player counts at once.
        if(!live&&!last?.startsWith(`${picked} `))shown=undefined
        last=key
      }
      rained=wet
      if(turning&&turning.fall>.5)air=behind(air)
      else if(seconds>0)air={...air,front:air.front+seconds/3600}
      const next={...skyOf(days.held??air,ground,base),field},gone=Math.abs(hour-was)%24,passed=Math.max(seconds,Math.min(gone,24-gone)*3600)
      was=hour
      // Where hours pass in seconds, the sky keeps up with them.
      if(!shown||days.held||!(passed>=0&&passed<1200))return shown=next
      const share=1-Math.exp(-passed*PACE)
      for(const part of PARTS)next[part]=mix(shown[part],next[part],share)
      return shown=next
    },
    /** Another trip, another day. */
    reset(){air=shown=last=undefined;rained=false},
    get air(){return days.held??air},
  }
  return days
}
