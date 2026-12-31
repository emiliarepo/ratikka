import {smooth} from './route.js'

/* The one place that knows which day it is. Whatever stands outside for a part of the year, or only in some weather, asks here and nowhere
 * else, so that no city bike stands in the snow. All rules hold in the whole region. */

/** One day in Helsinki. */
export interface Day {
  /** Days since 1 January, from 0 to 364. */
  readonly yday:number
  /** Degrees Celsius that are usual on it, day and night together, and what the last days were. */
  readonly usual:number
  readonly mean:number
  /** How wet the rain of the last hour has left the street, from 0 to 1. */
  readonly rained:number
  /** False for the typical day of a season, which checks use. Things of a single week do not ask for more than the season then. */
  readonly known:boolean
}
export type SeasonOfDay='spring'|'summer'|'autumn'|'winter'

const LENGTHS=[31,28,31,30,31,30,31,31,30,31,30,31] as const
/** The number of a day, with January as 1. */
export const on=(month:number,date:number)=>LENGTHS.slice(0,month-1).reduce<number>((sum,n)=>sum+n,0)+Math.min(date,LENGTHS[month-1])-1
/** Whether a day is in a part of the year, which may go past New Year. Both ends count. */
export const within=(yday:number,from:number,to:number)=>from<=to?yday>=from&&yday<=to:yday>=from||yday<=to

/** Mean temperature of each month at Kaisaniemi, 1991 to 2020. https://en.ilmatieteenlaitos.fi/statistics-from-1961-onwards */
const MONTHS=[-3.1,-3.8,-.7,4.4,10.4,14.9,18.1,16.9,12.3,6.6,2.4,-.7] as const
/** Degrees that are usual on a day, from the middle of one month to the middle of the next. */
export function usualOn(yday:number){
  const x=(yday/365*12+11.5)%12,i=Math.floor(x)
  return MONTHS[i]+(MONTHS[(i+1)%12]-MONTHS[i])*(x-i)
}

/** March is still winter in Helsinki: the trees are bare and the banks of snow are grey. */
export const seasonOfMonth=(month:number):SeasonOfDay=>month<4||month===12?'winter':month<6?'spring':month<9?'summer':'autumn'
/** The day that stands for each season where nobody knows a better one. */
export const TYPICAL:Readonly<Record<SeasonOfDay,number>>={spring:on(4,13),summer:on(7,1),autumn:on(10,2),winter:on(1,2)}
export const typical=(season:SeasonOfDay):Day=>{
  const yday=TYPICAL[season],usual=usualOn(yday)
  return {yday,usual,mean:usual,rained:0,known:false}
}

const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',month:'numeric',day:'numeric'})
/** The day of the year in Helsinki. 29 February counts as the 28th. */
export function ydayOf(date:Date){
  const at=Object.fromEntries(parts.formatToParts(date).map(({type,value})=>[type,Number(value)]))
  return on(at.month,at.day)
}

/** The days on which something is worth a visit, and how many usual days each of them counts for in the draw. */
const FEASTS:readonly (readonly [from:number,to:number,weight:number])[]=[[on(4,30),on(5,1),5],[on(12,13),on(12,13),4],[on(12,31),on(12,31),3]]
/** The part of each season that a ride falls into. The young leaves of spring are not there before the middle of April. */
const SPANS:Readonly<Record<SeasonOfDay,readonly [from:number,to:number]>>={spring:[on(4,10),on(5,31)],summer:[on(6,1),on(8,31)],autumn:[on(9,1),on(11,30)],winter:[on(12,1),on(3,31)]}
const DAY=864e5
/** The last Sunday of a month with 31 days, when the clocks change. */
const lastSunday=(month:number,year:number)=>on(month,31-new Date(Date.UTC(year,month-1,31)).getUTCDay())

/** The day of a ride. With the live clock it is today. A ride in a season that the player has picked draws one real day of it and keeps it, so
 * that the sun, the moon, the ice, the flags and all that stands in the street agree. */
export class Calendar {
  /** Checks and films choose the day themselves: a day of the year, how much warmer than usual the last days were, or `false` for the typical
   * day of the season. */
  fixed?:{yday:number;warmer?:number}|false
  private readonly drawn=new Map<SeasonOfDay,{yday:number;warmer:number;night:number}>()
  private asked=NaN
  private today=0
  constructor(private readonly roll:()=>number=Math.random,private readonly year=new Date().getFullYear()){}
  /** A new ride or walk has a day of its own. */
  reset(){this.drawn.clear()}
  private draw(season:SeasonOfDay){
    const [from,to]=SPANS[season],days:number[]=[]
    for(let i=0;i<=(to-from+365)%365;i++){
      const yday=(from+i)%365
      for(let n=FEASTS.find(([a,b])=>within(yday,a,b))?.[2]??1;n>0;n--)days.push(yday)
    }
    // Two throws together are seldom far from the middle.
    return {yday:days[Math.floor(this.roll()*days.length)],warmer:(this.roll()+this.roll()-1)*8}
  }
  /** The moment on the calendar for a ride that does not follow the real one, or nothing where the typical day will do. */
  date(season:SeasonOfDay,clock:number):Date|undefined{
    if(this.fixed===false)return
    const own=this.own(season,clock),yday=own.yday+Math.floor(clock/86400)-own.night
    // Summer time lasts from the end of March to the end of October.
    const ahead=within((yday%365+365)%365,lastSunday(3,this.year),lastSunday(10,this.year)-1)?3:2
    return new Date(Date.UTC(this.year,0,1)+yday*DAY+((clock%86400+86400)%86400)*1000-ahead*36e5)
  }
  private own(season:SeasonOfDay,clock:number){
    const night=Math.floor(clock/86400)
    if(this.fixed)return {yday:this.fixed.yday,warmer:this.fixed.warmer??0,night}
    let own=this.drawn.get(season)
    if(!own)this.drawn.set(season,own={...this.draw(season),night})
    return own
  }
  /** What day it is. `degrees` is what the weather station reads, if the game follows the real weather. */
  day({season,clock,date,degrees,rained}:{season:SeasonOfDay;clock:number;date?:Date;degrees?:number;rained:number}):Day{
    if(!date)return {...typical(season),rained}
    const minute=Math.floor(date.getTime()/6e4)
    if(minute!==this.asked){this.asked=minute;this.today=ydayOf(date)}
    const yday=this.today,usual=usualOn(yday)
    // One reading says something of the days before it, and not all.
    const warmer=degrees!==undefined?(degrees-usual)*.6:this.fixed===false?0:this.own(season,clock).warmer
    return {yday,usual,mean:usual+warmer,rained,known:true}
  }
}
/** The day of a film in which a whole year goes by, by the days since midsummer. */
export function dayAfter(midsummer:number,rained:number):Day{
  const yday=Math.floor(on(6,21)+midsummer)%365,usual=usualOn(yday)
  return {yday,usual,mean:usual,rained,known:true}
}

// What is out on which days.

/** The city bikes stand in their racks from April to October. */
export const bikesOut=({yday}:Day)=>within(yday,on(4,1),on(10,31))
/** Which tables a café has out: none, those of an early or a late day with a blanket on each chair, or those of the summer. `one` is from 0 to 1
 * for each café. On the first warm day of April some cannot wait. */
export function terraceOut({yday,mean}:Day,one:number):'none'|'blankets'|'open'{
  if(within(yday,on(5,1),on(9,20)))return mean<8&&one<.6?'blankets':'open'
  if(within(yday,on(4,1),on(4,30)))return one<Math.max(0,Math.min(.75,(mean-5)*.2))?'blankets':'none'
  return within(yday,on(9,21),on(10,20))&&mean>5&&one<.5?'blankets':'none'
}
/** Awnings hang out from the middle of April to the end of September while the shops are open, and are rolled up for the night and the winter. */
export const awningsOut=({yday}:Day,hour:number)=>within(yday,on(4,15),on(9,30))&&hour>=8&&hour<21
/** Yellow boxes of grit stand at the corners while it can freeze, and sticks along the kerbs tell the plough where they are. */
export const gritOut=({yday}:Day)=>within(yday,on(11,1),on(4,20))
export const polesOut=({yday}:Day)=>within(yday,on(11,10),on(4,10))
/** A sledge waits at the door while there is snow for it. */
export const sledgesOut=({yday}:Day)=>within(yday,on(12,5),on(3,20))
/** Strings of light and stars hang from the end of November until the day of Nuutti, 13 January. `one` is from 0 to 1 for each home, and some need
 * another week. */
export const lightsUp=({yday}:Day,one=0)=>within(yday,on(11,20)+Math.floor(one*20),on(1,13)+Math.floor(one*one*9))
/** The works of light of the winter, which stay until the days are long again. */
export const worksOfLight=({yday}:Day)=>within(yday,on(11,25),on(2,15))
/** Small boats go into the water from the end of April, and come ashore from the end of September. `one` is from 0 to 1 for each boat, and by
 * November the last one stands under its cover. */
export const boatAfloat=({yday}:Day,one:number)=>within(yday,on(4,25)+Math.floor(one*35),on(9,25)+Math.floor(one*35))
/** Ice cream is on the boards. */
export const iceCream=({yday}:Day)=>within(yday,on(4,25),on(9,15))

/** How much of the sand of the winter lies on all paving, from 0 to 1. It comes out of the snow in March, and is swept up for May Day. */
export function sandOn({yday}:Day){
  const [start,full,sweeping,done]=[on(3,1),on(3,22),on(4,6),on(4,29)]
  return yday<start||yday>done?0:smooth((yday-start)/(full-start))*(1-smooth((yday-sweeping)/(done-sweeping)))
}
/** How far the snow of the streets has gone by the end of March, from 0 to 1. */
export const thawOn=({yday}:Day)=>within(yday,on(3,1),on(3,31))?smooth((yday-on(3,1))/36):0

/** Scenes and people with something of one week or month, by the name of the scene or of the part. */
const WEEKS:Readonly<Record<string,readonly [from:number,to:number]>>={
  'vappu-picnic':[on(4,29),on(5,3)],vappucap:[on(4,30),on(5,31)],'march-sun':[on(4,1),on(4,30)],tulip:[on(4,10),on(5,31)],
  'tuska-sunscreen':[on(6,20),on(7,10)],'helsinki-cup':[on(7,1),on(7,20)],berrybox:[on(7,1),on(8,31)],
  mushroom:[on(9,1),on(10,31)],apple:[on(9,1),on(10,15)],
  'lucia-procession':[on(12,10),on(12,16)],gluhwein:[on(11,20),on(1,6)],snowglobe:[on(11,20),on(1,10)],lantern:[on(11,1),on(1,13)],
  'ice-rink':[on(11,20),on(3,15)],'icebreaker-quay':[on(1,10),on(3,31)],
}
/** Whether something of its own week is due. Whatever has none always is. */
export const inItsWeek=(name:string,day?:Day)=>{
  const week=WEEKS[name]
  return !week||!day?.known||within(day.yday,...week)
}
