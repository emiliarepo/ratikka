import {sunDay} from '../../../render/helsinki.js'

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
export function sunset(date:Date){
  const {declination,noon}=sunDay('summer',date)
  const angle=(Math.sin(EDGE)-Math.sin(LATITUDE)*Math.sin(declination))/(Math.cos(LATITUDE)*Math.cos(declination))
  return noon+Math.acos(Math.max(-1,Math.min(1,angle)))*12/Math.PI
}

/** The flag days of the Ministry of the Interior and the University Almanac Office: https://intermin.fi/en/flag-and-arms/flag-flying-days
 * Days of elections are not in it, as they are set one by one. */
export function flagDay(date:Date):FlagDay|undefined{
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
  return {from:MORNING,to:key==='12-6'?20:Math.min(LATEST,sunset(date)),official:by}
}
