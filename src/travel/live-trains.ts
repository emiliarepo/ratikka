import {finite,list,record} from '../core/rc.js'
import {helsinkiTime} from './session.js'

/** A real train that stops at a station. Times are milliseconds since 1970. */
export interface LiveTrain {
  line:string
  /** Station codes after this one, up to where the train ends. */
  calls:readonly string[]
  track:string
  scheduled:number,expected:number
  cancelled:boolean
}
/** A whole trip of a real train, with one entry for each stop. */
export interface LiveTrip {
  /** Empty for a long-distance train. */
  line:string
  number:number
  /** What the signs call a long-distance train, such as IC 47. */
  name?:string
  stations:readonly string[]
  scheduled:{arrivals:number[],departures:number[]}
  expected:{arrivals:number[],departures:number[]}
  cancelled:boolean
  /** The first and the last station that it still calls at, when only a part of the trip runs. */
  part?:readonly [from:number,to:number]
  /** The track at each stop. */
  tracks:readonly string[]
}
/** The vehicles of a train from its front, and its length in metres. */
export interface Carriages {cars:string,length:number}
/** InterCity, Pendolino and night train. The rest without a line letter carry nobody, or are museum trains. */
const KINDS=new Set(['IC','S','PYO'])
const FRESH=3*60e3,EVERY=30e3,PATIENCE=6000,WEEK=7*86400
/** Carriages change seldom, and an older answer is better than none. */
const CARS_EVERY=15*60e3,CARS_FRESH=60*60e3
// A pause leaves the game's clock behind. Up to here the real trains still make sense beside it.
const DRIFT=300
const service='https://rata.digitraffic.fi/api/v1/live-trains/station/'
// Fintraffic counts the minutes before a departure, so these are the trains still to come.
const boards='?minutes_before_arrival=0&minutes_after_arrival=0&minutes_after_departure=0&minutes_before_departure=60&include_nonstopping=false'
/** Seconds from now in which every departure from a station is known, also from an answer that is a few minutes old. */
export const AHEAD=3600-FRESH/1e3
// Whole trips come from the service that sends only what we ask for. The usual one has five times as much for Pasila.
const trips='https://rata.digitraffic.fi/api/v2/graphql/graphql'
/** Where we ask for whole trips, with how many trains before and after now. That is about an hour ahead at the busiest time. */
const hubs={LEN:[15,20],PSL:[45,65]} as const
export type Hub=keyof typeof hubs
const query=(hub:Hub,fields:string)=>{
  const [gone,coming]=hubs[hub]
  return JSON.stringify({query:'{trains:trainsByStationAndQuantity(station:"'+hub+'",arrivedTrains:0,arrivingTrains:0,departedTrains:'+gone+
    ',departingTrains:'+coming+'){number:trainNumber type:trainType{name} '+fields+'}}'})
}
const place='{at:station{code:shortCode}}'
const tripFields='line:commuterLineid cancelled deleted rows:timeTableRows(where:{trainStopping:{equals:true}})'+
  '{type plan:scheduledTime actual:actualTime estimate:liveEstimateTime cancelled track:commercialTrack at:station{code:shortCode}}'
const carFields='made:compositions{sections:journeySections{length:totalLength from:startTimeTableRow'+place+' to:endTimeTableRow'+place+
  ' wagons{length type:wagonType} engines:locomotives{type:locomotiveType}}}'

/** The departures from one station in an answer from Fintraffic, soonest first. */
export function readTrains(value:unknown,station:string):LiveTrain[]|null{
  if(!list(value))return null
  const trains:LiveTrain[]=[]
  for(const train of value){
    if(!record(train)||!list(train.timeTableRows)||train.deleted===true)continue
    const line=typeof train.commuterLineID==='string'&&train.commuterLineID||
      (typeof train.trainType==='string'?train.trainType+' '+String(train.trainNumber):'')
    if(!line||!train.commuterLineID&&!KINDS.has(String(train.trainType)))continue
    const rows=train.timeTableRows.filter(record)
    rows.forEach((row,i)=>{
      if(row.stationShortCode!==station||row.type!=='DEPARTURE'||row.trainStopping===false||row.actualTime!==undefined)return
      const scheduled=Date.parse(String(row.scheduledTime)),estimate=Date.parse(String(row.liveEstimateTime))
      if(!Number.isFinite(scheduled))return
      const calls=rows.slice(i+1).filter(r=>r.type==='ARRIVAL'&&r.trainStopping!==false).map(r=>String(r.stationShortCode))
      trains.push({line,calls,track:typeof row.commercialTrack==='string'?row.commercialTrack:'',scheduled,
        expected:Number.isFinite(estimate)?estimate:scheduled,cancelled:row.cancelled===true||train.cancelled===true})
    })
  }
  return trains.sort((a,b)=>a.scheduled-b.scheduled)
}

const trainsIn=(value:unknown)=>record(value)&&record(value.data)&&list(value.data.trains)?value.data.trains.filter(record):null
const codeOf=(row:unknown)=>record(row)&&record(row.at)?String(row.at.code):''

/** The whole trips in an answer from Fintraffic. */
export function readTrips(value:unknown):LiveTrip[]|null{
  const found=new Map<string,LiveTrip>()
  const trains=trainsIn(value)
  if(!trains)return null
  for(const train of trains){
    const line=typeof train.line==='string'?train.line:'',kind=record(train.type)?String(train.type.name):''
    if(!list(train.rows)||train.deleted===true||!line&&!KINDS.has(kind))continue
    const stations:string[]=[],arrived=[false],times=()=>({arrivals:[] as number[],departures:[] as number[]})
    const scheduled=times(),expected=times(),tracks:string[]=[]
    let from=Infinity,to=-1
    for(const row of train.rows){
      if(!record(row))continue
      const station=codeOf(row),plan=Date.parse(String(row.plan)),now=Date.parse(String(row.actual??row.estimate??row.plan))
      let i=stations.length-1
      const departs=row.type==='DEPARTURE'
      if(!departs||i<0||stations[i]!==station||!arrived[i]){
        i=stations.push(station)-1
        scheduled.arrivals[i]=scheduled.departures[i]=plan
        expected.arrivals[i]=expected.departures[i]=now
      }
      arrived[i]=!departs
      if(departs){scheduled.departures[i]=plan;expected.departures[i]=now}
      tracks[i]=typeof row.track==='string'?row.track:''
      if(row.cancelled===true)continue
      if(departs)from=Math.min(from,i)
      else to=i
    }
    if(stations.length<2||![scheduled,expected].every(t=>[...t.arrivals,...t.departures].every(Number.isFinite)))continue
    const whole=from===0&&to===stations.length-1,number=Number(train.number)
    found.set(number+'/'+scheduled.departures[0],{line,number,...line?{}:{name:kind+' '+number},stations,scheduled,expected,
      cancelled:train.cancelled===true||from>=to,...whole||from>=to?{}:{part:[from,to] as const},tracks})
  }
  return [...found.values()]
}

/** What each long-distance train is made of near Helsinki, by its number. */
export function readCarriages(value:unknown):ReadonlyMap<number,Carriages>|null{
  const trains=trainsIn(value),found=new Map<number,Carriages>()
  if(!trains)return null
  for(const train of trains){
    if(!record(train.type)||!KINDS.has(String(train.type.name))||!list(train.made))continue
    const [made]=train.made,section=record(made)&&list(made.sections)?made.sections.filter(record).find(s=>
      codeOf(s.from)==='HKI'||codeOf(s.to)==='HKI'):undefined
    if(!section||!list(section.wagons)||!list(section.engines)||!finite(section.length))continue
    const wagons=section.wagons.filter(record),types=wagons.map(w=>String(w.type))
    const length=wagons.reduce((sum,w)=>sum+Number(w.length)/100,0)
    if(!types.length||!(length>0))continue
    if(types[0].startsWith('Sm')){
      found.set(Number(train.number),{cars:types.join(' '),length:Math.round(length*10)/10})
      continue
    }
    // The locomotives come first, also when they push. Then the train starts with its driving trailer.
    const engines=section.engines.filter(record).map(e=>String(e.type))
    found.set(Number(train.number),{cars:(types[0]==='Edo'?[...types,...engines]:[...engines,...types]).join(' '),length:section.length})
  }
  return found
}

/** The game clock of a moment, in the week that the clock is in. */
export function clockAt(time:number,near:number){
  const at=helsinkiTime(new Date(time))
  return at+Math.round((near-at)/WEEK)*WEEK
}

interface Answer<T> {asked:number,time:number,value?:T}

/** Real trains from Fintraffic's open data, for the stations somebody looks at. */
export class LiveTrains{
  private readonly answers=new Map<string,Answer<unknown>>()
  /** Called when a station has news. */
  onNews=()=>{}
  constructor(private readonly get:typeof fetch=(url,init)=>fetch(url,init),private readonly now=()=>Date.now()){}
  /** Whether the game's clock shows the real time. */
  present(clock:number){
    return Math.abs(clockAt(this.now(),clock)-clock)<=DRIFT
  }
  /** The trains still to leave, or nothing when that is not known or the game is at another time.
   *  Looking is what asks for news, so an unseen station is never asked about. */
  at(station:string,clock:number):readonly LiveTrain[]|undefined{
    const now=this.now(),trains=this.look(service+encodeURI(station+boards),'',clock,EVERY,value=>readTrains(value,station),()=>this.onNews())
    // Trains that call twice bring later departures with them, and those are not all.
    return trains?.filter(t=>t.scheduled<=now+AHEAD*1e3&&Math.max(t.scheduled,t.cancelled?0:t.expected)>now-30e3)
  }
  /** Whole trips of the trains that pass a station about now. The list changes only with news. */
  through(hub:Hub,clock:number):readonly LiveTrip[]|undefined{
    return this.look(trips,query(hub,tripFields),clock,2*EVERY,readTrips)
  }
  /** What the long-distance trains past Pasila are made of. */
  carriages(clock:number):ReadonlyMap<number,Carriages>|undefined{
    return this.look(trips,query('PSL',carFields),clock,CARS_EVERY,readCarriages,()=>{},CARS_FRESH)
  }
  private look<T>(address:string,body:string,clock:number,every:number,read:(value:unknown)=>T|null,news=()=>{},fresh=FRESH):T|undefined{
    if(!this.present(clock))return
    const now=this.now(),known=this.answers.get(address+body) as Answer<T>|undefined
    // Try again soon as long as nothing has come.
    if(now-(known?.asked??-Infinity)>=(known?.value===undefined?Math.min(every,2*EVERY):every))void this.ask(address,body,known??{asked:now,time:-Infinity},read,news)
    return known&&now-known.time<=fresh?known.value:undefined
  }
  private async ask<T>(address:string,body:string,known:Answer<T>,read:(value:unknown)=>T|null,news:()=>void){
    known.asked=this.now()
    this.answers.set(address+body,known)
    try{
      const response=await this.get(address,{...body?{method:'POST',body,headers:{'Content-Type':'application/json'}}:{},
        credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(PATIENCE)})
      if(!response.ok)return
      const value=read(await response.json())
      if(!value)return
      known.value=value
      known.time=this.now()
      news()
    }catch{
      // The stored timetable goes on.
    }
  }
}
