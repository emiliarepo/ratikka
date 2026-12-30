import {seasonNow,sunDay} from '../../../render/helsinki.js'
import type {Season} from '../../../render/weather.js'

/** When the flags are out, in hours of the day in Helsinki. */
export interface FlagDay {from:number;to:number;
  /** By decree. The other days are customary, and fewer houses keep them. */
  official:boolean}

const helsinki=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',year:'numeric',month:'numeric',day:'numeric'})
const LATITUDE=60.17*Math.PI/180,
  /** The upper edge of the sun, bent by the air, is on the horizon. */
  EDGE=-.833*Math.PI/180
/** In summer they come in at nine even though the sun is still up. */
const LATEST=21,MORNING=8

const official:ReadonlySet<string>=new Set([
  '2-28', // Kalevala Day
  '5-1','6-4', // May Day and the day of the Defence Forces
  '12-6', // Independence Day
])
const customary:ReadonlySet<string>=new Set([
  '2-5','3-19','4-9','4-27', // Runeberg, Canth, Agricola and the veterans
  '5-9','5-12','7-6', // Europe, Snellman and Leino
  '10-1','10-10','10-24', // Sillanpää, Kivi and the United Nations
  '11-6','11-20','12-8', // Swedish Day, the rights of children and Sibelius
])

/** The hour at which the sun of the game goes down. */
export function sunset({declination,noon}:ReturnType<typeof sunDay>){
  const angle=(Math.sin(EDGE)-Math.sin(LATITUDE)*Math.sin(declination))/(Math.cos(LATITUDE)*Math.cos(declination))
  return noon+Math.acos(Math.max(-1,Math.min(1,angle)))*12/Math.PI
}

/** The flag days of the Ministry of the Interior and the University Almanac Office: https://intermin.fi/en/flag-and-arms/flag-flying-days
 * Days of elections are not in it, as they are set one by one. `sun` is the one in the sky of the game. */
export function flagDay(date:Date,sun=sunDay('summer',date)):FlagDay|undefined{
  const {year,month,day}=Object.fromEntries(helsinki.formatToParts(date).map(({type,value})=>[type,Number(value)]))
  const weekday=new Date(Date.UTC(year,month-1,day)).getUTCDay(),key=month+'-'+day
  /** Whether it is the `n`th Sunday of its month. */
  const sunday=(n:number)=>weekday===0&&Math.ceil(day/7)===n
  // The flag of Midsummer goes up on the eve and stays through the night.
  if(month===6&&weekday===5&&day>=19&&day<=25)return {from:18,to:24,official:true}
  if(month===6&&weekday===6&&day>=20&&day<=26)return {from:0,to:LATEST,official:true}
  const parents=(month===5||month===11)&&sunday(2),by=official.has(key)||parents
  // Those who fell in the wars, on the third Sunday of May, and nature, on the last Saturday of August.
  if(!by&&!customary.has(key)&&!(month===5&&sunday(3))&&!(month===8&&weekday===6&&day>24))return
  return {from:MORNING,to:key==='12-6'?20:Math.min(LATEST,sunset(sun)),official:by}
}

export interface When {clock:number;season:Season;/** Today, with the live clock. */date?:Date}
const DAY=864e5
/** Spring and summer have a flag day for at least this share of the rides. */
const LEAST:Readonly<Record<Season,number>>={spring:1/12,summer:1/12,autumn:0,winter:0}
const nightsOf=(clock:number)=>Math.floor(clock/86400)

/** The flag days of a season, at noon, and the share of its days that they are. */
export function flagDaysOf(season:Season,year:number){
  const all=Array.from({length:Math.round((Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/DAY)},(_,i)=>new Date(Date.UTC(year,0,1,10)+i*DAY)).filter(date=>seasonNow(date)===season)
  const days=all.filter(date=>flagDay(date))
  return {days,share:days.length/all.length}
}
/** Which day a ride has. With the live clock the calendar alone decides. A ride in a season that the player has picked draws once whether its day is
 * a flag day, and which one. It keeps the answer, so that nothing begins or ends in front of the player. */
export class FlagLots {
  /** Checks and films choose the day themselves, or none at all. */
  fixed?:Date|false
  private readonly drawn=new Map<Season,{date:Date|undefined;night:number}>()
  constructor(private readonly roll:()=>number=Math.random,private readonly year=new Date().getFullYear()){}
  /** A new ride or walk has a day of its own. */
  reset(){this.drawn.clear()}
  on({clock,season,date}:When):FlagDay|undefined{
    if(this.fixed===undefined&&date)return flagDay(date)
    let own=this.drawn.get(season)
    if(!own)this.drawn.set(season,own={date:this.fixed===undefined?this.draw(season):this.fixed||undefined,night:nightsOf(clock)})
    // Whoever rides past midnight is in the next day.
    return own.date&&flagDay(new Date(own.date.getTime()+(nightsOf(clock)-own.night)*DAY),sunDay(season))
  }
  private draw(season:Season){
    const {days,share}=flagDaysOf(season,this.year)
    return this.roll()<Math.max(share,LEAST[season])?days[Math.floor(this.roll()*days.length)]:undefined
  }
}
