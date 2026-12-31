import type {Season,Weather} from './weather.js'

/** The season outside in Helsinki, by calendar month. */
export function seasonNow(date=new Date()):Season{
  const month=Number(new Intl.DateTimeFormat('en',{timeZone:'Europe/Helsinki',month:'numeric'}).format(date))
  return month<3||month===12?'winter':month<6?'spring':month<9?'summer':'autumn'
}
/** The sky to draw when nobody can tell us the real one. */
export const usualSky:Readonly<Record<Season,Weather>>={spring:'clouds',summer:'clouds',autumn:'overcast',winter:'overcast'}

const helsinki=new Intl.DateTimeFormat('en',{timeZone:'Europe/Helsinki',timeZoneName:'longOffset'})
type SunDay=Readonly<{declination:number;noon:number}>
const TYPICAL:Readonly<Record<Season,SunDay>>={spring:{declination:.151,noon:13.34},summer:{declination:.39,noon:13.34},autumn:{declination:-.062,noon:13.34},winter:{declination:-.395,noon:12.34}}
/** A day that has such a sun: month from 0, and day. */
const DAY:Readonly<Record<Season,readonly [number,number]>>={spring:[3,13],summer:[6,1],autumn:[9,2],winter:[0,2]}
let hourOf=NaN,real=TYPICAL.summer
/** How high the sun climbs and when it stands in the south. Without a real date, each season has a typical day. */
export function sunDay(season:Season,date?:Date):SunDay{
  if(!date)return TYPICAL[season]
  const hour=Math.floor(date.getTime()/36e5)
  if(hour!==hourOf){
    const day=(date.getTime()-Date.UTC(date.getUTCFullYear(),0,1))/864e5
    real={declination:-.4091*Math.cos(2*Math.PI*(day+10)/365.25),noon:helsinki.format(date).includes('+03')?13.34:12.34}
    hourOf=hour
  }
  return real
}
/** Universal time, in milliseconds, at `hour` on the clocks of Helsinki. Without a real date it is the typical day of the season in `year`.
 * The hours after midnight belong to the evening before, so that no moon jumps while the clock passes twelve. */
export function momentOf(hour:number,season:Season,date:Date|undefined,year:number){
  const ahead=sunDay(season,date).noon>13?3:2
  if(!date)return Date.UTC(year,...DAY[season])+(hour+(hour<12?24:0)-ahead)*36e5
  const local=new Date(date.getTime()+ahead*36e5)
  return Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate())+(hour-ahead)*36e5
}
/** How far a summer has dried the lawns: 0 until the start of July and 1 from the middle of August. */
export const drought=(date?:Date)=>date?Math.max(0,Math.min(1,((date.getTime()-Date.UTC(date.getUTCFullYear(),6,1))/864e5)/45)):0
function sunHeight(hour:number,season:Season,date?:Date){
  const {declination,noon}=sunDay(season,date)
  const latitude=60.17*Math.PI/180
  return Math.sin(latitude)*Math.sin(declination)+Math.cos(latitude)*Math.cos(declination)*Math.cos((hour-noon)*Math.PI/12)
}

export function nightAt(hour:number,season:Season,date?:Date){
  return sunHeight(hour,season,date)<0
}

// Shared by the first live frame and the still photographer in qa/menu_stills.py.
export const menuSkies={
  summer:{day:[13,'clear'],grey:[13,'overcast'],dusk:[22,'clouds'],night:[1,'clouds']},
  winter:{day:[12.5,'clear'],grey:[12.5,'overcast'],dusk:[14.75,'clear'],night:[18.5,'clouds']},
} as const

export function menuLight(hour:number,season:Season,weather:Weather,date?:Date){
  const height=sunHeight(hour,season,date)
  const trees=season==='winter'?'winter':'summer'
  // On the shortest days the sun barely clears six degrees even at noon.
  const light=height<-.065?'night':height<.07?'dusk':weather==='clear'||weather==='clouds'?'day':'grey'
  const [start,sky]=menuSkies[trees][light]
  return {season:trees,hour:start,weather:sky,light} as const
}

export interface Observation {weather:Weather;label:string;time:number;rained?:number;/** Degrees Celsius. */degrees?:number}
const FRESH=2*3600e3,EVERY=30*60e3,DAMP=30*60e3,PATIENCE=6000
// Kaisaniemi, the weather station beside the Central Railway Station.
const station='https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature'+
  '&storedquery_id=fmi::observations::weather::simple&fmisid=100971&parameters=t2m,n_man,wawa,vis,ri_10min&starttime='

/** Reads the newest value of each measurement. Returns null unless they describe the sky now. */
export function readObservation(xml:string,now:number):Observation|null{
  let rained:number|undefined
  const latest=new Map<string,{time:number;value:number}>()
  for(const [,at,name,text] of xml.matchAll(/<BsWfs:Time>([^<]+)<\/BsWfs:Time>\s*<BsWfs:ParameterName>(\w+)<\/BsWfs:ParameterName>\s*<BsWfs:ParameterValue>([^<]+)</g)){
    const time=Date.parse(at),value=Number(text)
    if(!Number.isFinite(value)||!(Math.abs(now-time)<FRESH))continue
    // Table 4680: 50 to 66 is drizzle and rain, 80 to 84 showers and 90 to 99 thunder.
    if(name==='ri_10min'?value>=.1:name==='wawa'&&(value>=50&&value<67||value>=80&&value<85||value>=90))rained=Math.max(rained??0,time)
    if(time<(latest.get(name)?.time??0))continue
    latest.set(name,{time,value})
  }
  const get=(name:string)=>latest.get(name)?.value
  const cloud=get('n_man'),code=get('wawa'),view=get('vis'),rain=get('ri_10min')??0,degrees=get('t2m'),cold=(degrees??5)<=1
  if(cloud===undefined&&code===undefined)return null
  const time=Math.max(...[...latest.values()].map(v=>v.time))
  const is=(weather:Weather,label:string)=>({weather,label,time,...!cold&&rained!==undefined&&{rained},...degrees!==undefined&&{degrees}})
  // WMO table 4680, present weather from an automatic station.
  const kind=code===undefined?0:Math.floor(code/10)
  const strength=(name:string,n:number)=>n===1?'light '+name:n===3?'heavy '+name:name
  if(kind===9)return is('rain','thunder')
  if(code===67||code===68)return is(cold?'snow':'rain','sleet')
  if(kind===7)return is('snow',strength('snow',code!%10))
  if(code!==undefined&&code>=85&&code<=87)return is('snow','snow showers')
  if(kind===8)return is('rain','showers')
  if(kind===5)return is('rain','drizzle')
  if(kind===6)return is('rain',strength('rain',code!%10))
  if(kind===4||rain>=.1)return cold?is('snow','snow'):is('rain','rain')
  if(kind===3||view!==undefined&&view<1000)return is('mist','fog')
  if(code===10||view!==undefined&&view<4000||cloud===9)return is('mist','mist')
  if(cloud===undefined)return null
  return cloud<=2?is('clear','clear'):cloud<=6?is('clouds','partly cloudy'):is('overcast','cloudy')
}

/** Today in Helsinki. The sky is the usual one for the season until the weather station answers. */
export class Today{
  onObservation?:(weather:Weather)=>void
  private seen:Observation|null=null
  private asked=-Infinity
  constructor(private readonly get:typeof fetch=(url,init)=>fetch(url,init),private readonly now=()=>Date.now()){}
  private get current(){return this.seen&&this.now()-this.seen.time<FRESH?this.seen:null}
  get season(){return seasonNow(new Date(this.now()))}
  get weather(){return this.current?.weather??usualSky[this.season]}
  /** How wet the streets are after rain within the last half hour, from 0 to 1. */
  get wet(){
    const age=this.now()-(this.current?.rained??-Infinity)
    return age<DAMP?Math.min(1,1-age/(2*DAMP)):0
  }
  /** Degrees Celsius outside, if the station has told. */
  get degrees(){return this.current?.degrees}
  /** Empty when unknown, so the menu never claims weather it has not been told about. */
  get label(){return this.current?.label??''}
  /** Asks at most every half hour. Never throws, and resolves to whether an answer arrived. */
  async refresh(){
    const now=this.now()
    if(now-this.asked<EVERY)return false
    this.asked=now
    // Whole ten minutes let everyone share the same cached answer.
    const start=new Date(Math.floor(now/600e3)*600e3-2400e3).toISOString().slice(0,19)+'Z'
    try{
      const response=await this.get(station+start,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(PATIENCE)})
      if(!response.ok)return false
      const found=readObservation((await response.text()).slice(0,1e5),this.now())
      if(found){
        this.seen=found
        this.onObservation?.(found.weather)
      }
      return !!found
    }catch{
      return false
    }
  }
}
